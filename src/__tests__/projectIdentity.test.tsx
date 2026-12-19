import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import * as vscode from 'vscode';
import { ProjectManager } from '../core/projectManager';
import { registerWorkspaceCommands } from '../commands/workspaceCommands';
import type { Container } from '../core/container';
import {
  currentProjects,
  projectKey,
  projectUri,
  remoteFromUri,
  workspaceKey,
} from '../core/projectIdentity';
import type { Storage } from '../core/storage';
import type { Project } from '../types';
import ProjectList from '../webview/components/ProjectList';

function remoteUri(authority: string, path = '/work/app') {
  return { scheme: 'vscode-remote', authority, path, fsPath: path } as vscode.Uri;
}

const local: Project = {
  id: 'local',
  name: 'app',
  enabled: true,
  lifecycle: 'active',
  path: '/work/app',
  type: 'git',
  tags: [],
};

function makeManager(initial: Project[] = []) {
  let projects = initial;
  const storage = {
    getProjects: () => projects,
    saveProjects: async (next: Project[]) => {
      projects = next;
    },
  };
  return new ProjectManager({} as vscode.ExtensionContext, storage as unknown as Storage);
}

function workspace(...uris: vscode.Uri[]) {
  Object.assign(vscode.workspace, {
    workspaceFolders: uris.map((uri, index) => ({ uri, index, name: 'app' })),
  });
}

afterEach(() => {
  cleanup();
  Object.assign(vscode.workspace, {
    workspaceFolders: undefined,
    workspaceFile: undefined,
    updateWorkspaceFolders: undefined,
  });
  vi.clearAllMocks();
});

describe('workspace identity', () => {
  it('saves two SSH hosts and a local folder at the same path without duplicates', async () => {
    const manager = makeManager();
    for (const uri of [
      vscode.Uri.file(local.path),
      remoteUri('ssh-remote+one'),
      remoteUri('ssh-remote+two'),
      remoteUri('ssh-remote+two', '/work/./app/'),
    ]) {
      workspace(uri);
      await manager.saveCurrentProject();
    }
    expect(manager.getProjects().map((p) => p.remote?.host)).toEqual([undefined, 'one', 'two']);
    expect(currentProjects(manager.getProjects())).toEqual([manager.getProjects()[2]]);
  });

  it('scans a remote repo even when its path exists locally', async () => {
    const manager = makeManager([local]);
    vi.mocked(vscode.window.showOpenDialog).mockResolvedValueOnce([remoteUri('ssh-remote+two')]);
    const selectMany = vscode.window.showQuickPick as unknown as (
      items: readonly vscode.QuickPickItem[]
    ) => Promise<readonly vscode.QuickPickItem[]>;
    vi.mocked(selectMany).mockImplementationOnce(async (items) => {
      await manager.updateProject({ ...local, name: 'renamed during scan' });
      return items;
    });
    await manager.addDetectFolder();
    expect(manager.getProjects().map((p) => p.remote?.host)).toEqual([undefined, 'two']);
    expect(manager.getProjects()[0].name).toBe('renamed during scan');
  });

  it('only touches matched folders and refreshes after a scan or import from the command palette', async () => {
    const manager = makeManager([
      local,
      { ...local, id: 'one', remote: { type: 'ssh', host: 'one' } },
      { ...local, id: 'two', remote: { type: 'ssh', host: 'two' } },
    ]);
    workspace(remoteUri('ssh-remote+two'));
    const refresh = vi.fn();
    const container = { projectManager: manager, onRefreshNeeded: refresh } as unknown as Container;
    vi.spyOn(manager, 'addDetectFolder').mockResolvedValue(undefined);
    vi.spyOn(manager, 'importFromProjectManager').mockResolvedValue(undefined);
    registerWorkspaceCommands({} as vscode.ExtensionContext, container);
    const commands = vi.mocked(vscode.commands.registerCommand).mock.calls;
    for (const name of ['autoMatchWorkspace', 'addDetectFolder', 'importFromProjectManager']) {
      const command = commands.find(([id]) => id === 'projectManagerPro.' + name)![1];
      await command();
    }
    expect(refresh).toHaveBeenCalledTimes(3);
    expect(manager.getProjects().map((p) => p.lastOpened)).toEqual([
      undefined,
      undefined,
      expect.any(Number),
    ]);
  });

  it.each([
    ['ssh-remote', { type: 'ssh', host: 'foo+bar' }],
    ['wsl', { type: 'wsl', host: 'foo+bar' }],
    ['attached-container', { type: 'docker', container: 'foo+bar' }],
    ['dev-container', { type: 'devcontainer', container: 'foo+bar' }],
    ['codespaces', { type: 'codespaces', host: 'foo+bar' }],
  ] as const)('preserves %s authority and encodes special characters in paths', (kind, remote) => {
    const uri = remoteUri(kind + '+foo+bar', '/work/#app? 50%');
    const project = { path: uri.path, remote };
    expect(remoteFromUri(uri)).toEqual(remote);
    expect(workspaceKey(uri)).toEqual(projectKey(project));
    projectUri(project);
    expect(vscode.Uri.parse).toHaveBeenCalledWith(
      'vscode-remote://' + kind + '+foo%2Bbar/work/%23app%3F%2050%25'
    );
  });

  it('does not save unknown remote kinds as local folders', async () => {
    const manager = makeManager();
    workspace(remoteUri('unsupported+one'));
    await manager.saveCurrentProject();
    expect(manager.getProjects()).toHaveLength(0);
    expect(vscode.window.showWarningMessage).toHaveBeenCalled();
  });

  it('uses a remote URI when adding to the workspace and never reveals a local namesake', async () => {
    const project: Project = { ...local, remote: { type: 'ssh', host: 'one' } };
    const manager = makeManager([project]);
    const uri = remoteUri('ssh-remote+one');
    const add = vi.fn(() => true);
    Object.assign(vscode.workspace, { updateWorkspaceFolders: add });
    workspace(vscode.Uri.file(local.path));
    vi.mocked(vscode.Uri.parse).mockReturnValueOnce(uri);
    await manager.addToWorkspace(project.id);
    expect(add).toHaveBeenCalledWith(1, 0, { uri, name: 'app' });
    workspace(uri);
    await manager.addToWorkspace(project.id);
    expect(add).toHaveBeenCalledTimes(1);
    await manager.showInFolder(project.id);
    expect(vscode.commands.executeCommand).not.toHaveBeenCalled();
  });

  it('leaves lastOpened untouched on a remote connection error', async () => {
    const project: Project = { ...local, remote: { type: 'ssh', host: 'one' }, lastOpened: 1 };
    const manager = makeManager([project]);
    vi.mocked(vscode.commands.executeCommand).mockRejectedValueOnce(new Error('offline'));
    await manager.openProject(project.id, false);
    expect(vscode.window.showErrorMessage).toHaveBeenCalled();
    expect(manager.getProjects()[0].lastOpened).toBe(1);
  });

  it('matches the workspace file and all roots by ID, even with identical local and remote paths', () => {
    const projects: Project[] = [
      local,
      { ...local, id: 'ssh', remote: { type: 'ssh', host: 'one' } },
      { ...local, id: 'other', remote: { type: 'ssh', host: 'two' } },
      { ...local, id: 'file', path: '/dev/app.code-workspace' },
      { ...local, id: 'second', path: '/dev/second' },
    ];
    workspace(remoteUri('ssh-remote+one'), vscode.Uri.file('/dev/second'));
    Object.assign(vscode.workspace, { workspaceFile: vscode.Uri.file('/dev/app.code-workspace') });
    const ids = currentProjects(projects).map((p) => p.id);
    expect(ids).toEqual(['file', 'ssh', 'second']);
    const noop = vi.fn();
    const { container } = render(
      <ProjectList
        projects={projects}
        tags={[]}
        groupByTag={false}
        viewMode="detailed"
        currentProjectIds={new Set(ids)}
        onOpenProject={noop}
        onOpenInNewWindow={noop}
        onUpdateProject={noop}
        onDeleteProject={noop}
        onReorderProjects={noop}
        onShowInFolder={noop}
        onAddToWorkspace={noop}
        onOpenDetail={noop}
      />
    );
    const selected = Array.from(
      container.querySelectorAll('.current-workspace'),
      (node) => node.parentElement?.dataset.projectId
    );
    expect(selected).toEqual(['ssh', 'file', 'second']);
    expect(container).toHaveTextContent('ssh:one/work/app');
    expect(container).toHaveTextContent('ssh:two/work/app');
  });
});
