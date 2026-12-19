import * as path from 'path';
import { promises as fs } from 'fs';
import { nanoid } from 'nanoid';
import * as vscode from 'vscode';
import type { Container } from '../core/container';
import { getGitBranch, parseGitHead } from '../core/gitBranch';
import { t } from '../core/i18n';
import { projectKey, workspaceKey } from '../core/projectIdentity';
import { SnapshotSchema } from '../core/transferSchemas';
import type { ContextSnapshot, Project } from '../types';

interface Target {
  root: vscode.Uri;
  project: Project;
}

async function chooseTarget(container: Container): Promise<Target | undefined> {
  const projects = new Map(container.projectManager.getProjects().map((p) => [projectKey(p), p]));
  const choices = (vscode.workspace.workspaceFolders ?? []).flatMap(({ uri }) => {
    const project = projects.get(workspaceKey(uri));
    if (!project) return [];
    const description = uri.scheme === 'file' ? uri.fsPath : uri.authority + uri.path;
    return [{ label: project.name, description, project, root: uri }];
  });
  if (!choices.length) {
    vscode.window.showWarningMessage(t('snapshot.saveProjectFirst'));
    return;
  }
  if (choices.length === 1) return choices[0];
  return vscode.window.showQuickPick(choices, { placeHolder: t('snapshot.chooseProject') });
}

function validRelative(file: string): boolean {
  return (
    !!file &&
    !file.includes('\0') &&
    !/[\\:]|%(?:2e|2f|5c)/i.test(file) &&
    file.split('/').every((part) => part && part !== '.' && part !== '..')
  );
}

function relativeFile(root: vscode.Uri, uri?: vscode.Uri): string | undefined {
  if (!uri || uri.scheme !== root.scheme || uri.authority !== root.authority) return;
  const relative =
    root.scheme === 'file'
      ? path.relative(root.fsPath, uri.fsPath).split(path.sep).join('/')
      : path.posix.relative(root.path, uri.path);
  return validRelative(relative) ? relative : undefined;
}

/** Imported snapshots are untrusted. Build addresses only from the selected workspace root. */
async function existingFile(root: vscode.Uri, file: string): Promise<vscode.Uri | undefined> {
  if (!validRelative(file)) return;
  if (root.scheme === 'file') {
    const realRoot = await fs.realpath(root.fsPath);
    const candidate = path.join(realRoot, file);
    const realFile = await fs.realpath(candidate);
    const relative = path.relative(realRoot, realFile).split(path.sep).join('/');
    if (!validRelative(relative) || !(await fs.stat(realFile)).isFile()) return;
    return vscode.Uri.file(realFile);
  }
  if (root.scheme !== 'vscode-remote') return;
  const parts = file.split('/');
  let uri = root;
  for (const [i, part] of parts.entries()) {
    uri = vscode.Uri.joinPath(uri, part);
    const stat = await vscode.workspace.fs.stat(uri);
    // Require a regular entry at every level, skipping symbolic links and unknown types.
    if (stat.type !== (i === parts.length - 1 ? vscode.FileType.File : vscode.FileType.Directory))
      return;
  }
  return uri;
}

async function branch(root: vscode.Uri): Promise<string | undefined> {
  const config = vscode.workspace.getConfiguration('projectManagerPro');
  if (config.get<boolean>('showGitStatus', true) === false) return;
  if (root.scheme === 'file') return getGitBranch(root.fsPath);
  try {
    const head = await existingFile(root, '.git/HEAD');
    if (head)
      return parseGitHead(Buffer.from(await vscode.workspace.fs.readFile(head)).toString('utf8'));
  } catch {
    // The project may have no repository or readable HEAD.
  }
}

async function save(container: Container, { root, project }: Target) {
  const editor = vscode.window.activeTextEditor;
  const activeFile = relativeFile(root, editor?.document.uri);
  const files = new Set<string>();
  for (const group of vscode.window.tabGroups.all) {
    for (const tab of group.tabs) {
      if (!(tab.input instanceof vscode.TabInputText)) continue;
      const file = relativeFile(root, tab.input.uri);
      if (file) files.add(file);
    }
  }
  if (activeFile) files.add(activeFile);
  const position = editor?.selection.active;
  const nextStep = await vscode.window.showInputBox({ prompt: t('snapshot.nextStep') });
  if (nextStep === undefined) return;
  const gitBranch = await branch(root);
  if (!files.size && !nextStep.trim() && !gitBranch) {
    vscode.window.showInformationMessage(t('snapshot.empty'));
    return;
  }
  const snapshot: ContextSnapshot = {
    id: 'snapshot-' + nanoid(),
    projectId: project.id,
    timestamp: Date.now(),
    openFiles: [...files],
    activeFile,
    cursorPosition:
      activeFile && position
        ? { file: activeFile, line: position.line, column: position.character }
        : undefined,
    gitBranch,
    nextStep: nextStep.trim() || undefined,
  };
  await container.projectManager.saveSnapshot(project.id, snapshot);
  container.onRefreshNeeded?.();
  vscode.window.showInformationMessage(t('snapshot.saved', project.name, files.size));
}

async function restore(container: Container, { root, project }: Target) {
  const latest = container.projectManager.getLatestSnapshot(project.id);
  if (!latest) {
    vscode.window.showInformationMessage(t('webview.noSnapshots'));
    return;
  }
  const parsed = SnapshotSchema.safeParse(latest);
  if (!parsed.success || parsed.data.projectId !== project.id) {
    vscode.window.showWarningMessage(t('snapshot.invalid'));
    return;
  }
  const { openFiles, activeFile, cursorPosition: cursor, nextStep } = parsed.data;
  const files = new Set(openFiles);
  if (activeFile) {
    files.delete(activeFile);
    files.add(activeFile); // Focus the active editor last.
  }
  let opened = 0;
  for (const file of files) {
    try {
      const uri = await existingFile(root, file);
      if (!uri) continue;
      const doc = await vscode.workspace.openTextDocument(uri);
      const active = file === activeFile;
      const selection =
        active &&
        cursor?.file === file &&
        [cursor.line, cursor.column].every((n) => Number.isSafeInteger(n) && n >= 0)
          ? doc.validateRange(
              new vscode.Range(cursor.line, cursor.column, cursor.line, cursor.column)
            )
          : undefined;
      await vscode.window.showTextDocument(doc, {
        preview: false,
        preserveFocus: !active,
        selection,
      });
      opened++;
    } catch {
      // Missing files and files that cannot be opened as text leave other tabs intact.
    }
  }
  const message =
    t('snapshot.restored', opened, files.size - opened) +
    (nextStep ? ' · ' + t('webview.snapshot.nextStep') + ' — ' + nextStep : '');
  if (opened < files.size) vscode.window.showWarningMessage(message);
  else vscode.window.showInformationMessage(message);
}

export function registerSnapshotCommands(container: Container): vscode.Disposable[] {
  const register = (name: string, action: typeof save) =>
    vscode.commands.registerCommand(name, async () => {
      const target = await chooseTarget(container);
      if (target) await action(container, target);
    });
  return [
    register('projectManagerPro.saveContextSnapshot', save),
    register('projectManagerPro.restoreContextSnapshot', restore),
  ];
}
