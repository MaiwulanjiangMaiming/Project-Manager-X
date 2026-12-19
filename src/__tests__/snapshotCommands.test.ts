import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { Container } from '../core/container';
import type { Storage } from '../core/storage';
import type { ContextSnapshot, Project } from '../types';
import { ProjectManager } from '../core/projectManager';
import { registerSnapshotCommands } from '../commands/snapshotCommands';

vi.mock('vscode', async () => ({
  ...(await import('../__mocks__/vscode')),
  TabInputText: class {
    constructor(public uri: vscode.Uri) {}
  },
  Range: class {
    constructor(
      public line: number,
      public column: number
    ) {}
  },
}));

function setup(projects: Project[]) {
  const snapshots: ContextSnapshot[] = [];
  const storage = {
    getProjects: () => projects,
    getSnapshots: () => snapshots,
    addSnapshot: async (entry: ContextSnapshot) => {
      snapshots.push(entry);
    },
  };
  const manager = new ProjectManager({} as vscode.ExtensionContext, storage as unknown as Storage);
  const refresh = vi.fn();
  registerSnapshotCommands({
    projectManager: manager,
    onRefreshNeeded: refresh,
  } as unknown as Container);
  const calls = vi.mocked(vscode.commands.registerCommand).mock.calls;
  const save = calls.find(([name]) => name === 'projectManagerPro.saveContextSnapshot')![1];
  const restore = calls.find(([name]) => name === 'projectManagerPro.restoreContextSnapshot')![1];
  return { save, restore, snapshots, refresh, manager };
}

describe('manual context snapshots', () => {
  let temp: string;
  let project: Project;
  const show = vi.fn();
  beforeEach(async () => {
    temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'pmx-snapshot-')));
    const root = path.join(temp, 'app');
    await fs.mkdir(root);
    project = {
      id: 'app',
      path: root,
      name: 'App',
      type: 'git',
      tags: [],
      enabled: true,
      lifecycle: 'active',
    };
    Object.assign(vscode.workspace, { workspaceFolders: [{ uri: vscode.Uri.file(root) }] });
    Object.assign(vscode.window, {
      activeTextEditor: undefined,
      tabGroups: { all: [] },
      showTextDocument: show,
    });
    vi.mocked(vscode.workspace.openTextDocument).mockImplementation(
      async () =>
        ({
          validateRange: (range: vscode.Range) => range,
        }) as vscode.TextDocument
    );
  });

  afterEach(async () => {
    vi.clearAllMocks();
    await fs.rm(temp, { recursive: true, force: true });
  });

  it('captures project text tabs, cursor, local branch and note, then reopens without closing existing tabs', async () => {
    const { save, restore, snapshots, refresh, manager } = setup([project]);
    await fs.mkdir(path.join(project.path, '.git'));
    await fs.writeFile(
      path.join(project.path, '.git', 'HEAD'),
      'ref: refs/heads/feature/snapshots\n'
    );
    const tabs = ['active.ts', 'docs #1.md', 'active.ts', '../other.ts'].map((file) => ({
      input: new vscode.TabInputText(vscode.Uri.file(path.resolve(project.path, file))),
    }));
    await fs.writeFile(tabs[0].input.uri.fsPath, 'one');
    await fs.writeFile(tabs[1].input.uri.fsPath, 'two');
    Object.assign(vscode.window, {
      tabGroups: { all: [{ tabs: [...tabs, { input: {} }] }] },
      activeTextEditor: {
        document: { uri: tabs[0].input.uri },
        selection: { active: { line: 0, character: 2 } },
      },
    });
    snapshots.push({ id: 'old', projectId: 'app', timestamp: 1, openFiles: ['obsolete.txt'] });
    expect(manager.getLatestSnapshot('app')?.id).toBe('old');
    vi.mocked(vscode.window.showInputBox).mockResolvedValueOnce(' Fix imports ');
    await save();
    expect(refresh).toHaveBeenCalledOnce();
    expect(snapshots[1]).toMatchObject({
      projectId: 'app',
      activeFile: 'active.ts',
      openFiles: ['active.ts', 'docs #1.md'],
      cursorPosition: { file: 'active.ts', line: 0, column: 2 },
      gitBranch: 'feature/snapshots',
      nextStep: 'Fix imports',
    });
    await restore();
    expect(vscode.workspace.openTextDocument).toHaveBeenNthCalledWith(1, tabs[1].input.uri);
    expect(vscode.workspace.openTextDocument).toHaveBeenNthCalledWith(2, tabs[0].input.uri);
    expect(show).toHaveBeenNthCalledWith(2, expect.anything(), {
      preview: false,
      preserveFocus: false,
      selection: expect.objectContaining({ line: 0, column: 2 }),
    });
    expect(vscode.window.showInformationMessage).toHaveBeenLastCalledWith(
      expect.stringContaining('Fix imports')
    );
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
    expect(vscode.workspace.fs.writeFile).not.toHaveBeenCalled();
  });

  it('rejects absolute paths, URI schemes, traversal and links to files outside this workspace', async () => {
    const { restore, snapshots } = setup([project]);
    await fs.writeFile(path.join(project.path, 'ok.md'), 'ok');
    const outside = path.join(temp, 'other');
    await fs.mkdir(outside);
    await fs.writeFile(path.join(outside, 'file.txt'), 'outside');
    await fs.symlink(outside, path.join(project.path, 'link'), 'junction');
    snapshots.push({
      id: 'imported',
      projectId: project.id,
      timestamp: 2,
      activeFile: '../other/file.txt',
      openFiles: [
        'ok.md',
        'ok.md',
        'command:test',
        'file:///other/file.txt',
        'https://example.com',
        '/etc/passwd',
        'C:\\Windows\\example.txt',
        '%2e%2e/file.txt',
        path.join(outside, 'file.txt'),
        'link/file.txt',
        'missing.md',
        '..\\other\\file.txt',
      ],
    });
    await restore();
    expect(vscode.workspace.openTextDocument).toHaveBeenCalledOnce();
    expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(
      vscode.Uri.file(path.join(project.path, 'ok.md'))
    );
    expect(show).toHaveBeenCalledOnce();
    expect(vscode.window.showWarningMessage).toHaveBeenCalledOnce();
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
  });

  it('does nothing if the current folder is unsaved or the input is cancelled', async () => {
    const { save, restore, snapshots } = setup([project]);
    vi.mocked(vscode.window.showInputBox).mockResolvedValueOnce(undefined);
    await save();
    Object.assign(vscode.workspace, { workspaceFolders: [{ uri: vscode.Uri.file(temp) }] });
    await save();
    await restore();
    expect(vscode.window.showInputBox).toHaveBeenCalledOnce();
    expect(snapshots).toEqual([]);
    expect(show).not.toHaveBeenCalled();
  });

  it('lets the user choose a saved folder and refuses to follow remote symlinks', async () => {
    const other: Project = {
      ...project,
      id: 'remote',
      path: '/app',
      remote: { type: 'ssh', host: 'two' },
    };
    const { restore, snapshots } = setup([project, other]);
    const root = {
      scheme: 'vscode-remote',
      authority: 'ssh-remote+two',
      path: '/app',
    } as vscode.Uri;
    Object.assign(vscode.workspace, {
      workspaceFolders: [{ uri: vscode.Uri.file(project.path) }, { uri: root }],
    });
    vi.mocked(vscode.window.showQuickPick).mockImplementationOnce(
      async (items) => (await items)[1]
    );
    vi.mocked(vscode.Uri.joinPath).mockImplementation(
      (base, ...parts) =>
        ({
          ...base,
          path: path.posix.join(base.path, ...parts),
        }) as vscode.Uri
    );
    vi.mocked(vscode.workspace.fs.stat).mockImplementation(async (uri) => ({
      type: uri.path.endsWith('/link')
        ? vscode.FileType.SymbolicLink | vscode.FileType.Directory
        : vscode.FileType.File,
      ctime: 0,
      mtime: 0,
      size: 1,
    }));
    snapshots.push({
      id: 'remote-snap',
      projectId: 'remote',
      timestamp: 42,
      openFiles: ['README.md', 'link/notes.txt', 'vscode-remote://ssh-remote+one/app/other.ts'],
    });
    await restore();
    expect(vscode.window.showQuickPick).toHaveBeenCalledOnce();
    expect(vscode.workspace.openTextDocument).toHaveBeenCalledOnce();
    expect(vscode.workspace.openTextDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        scheme: 'vscode-remote',
        authority: 'ssh-remote+two',
        path: '/app/README.md',
      })
    );
  });
});
