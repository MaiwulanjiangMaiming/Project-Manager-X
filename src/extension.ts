/**
 * Project Manager X
 * Copyright (c) 2026 Maiwulanjiang Maiming <mawlan.momin@gmail.com>
 * SPDX-License-Identifier: LicenseRef-MITNC-1.0
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import { MessageQueue } from './core/messageQueue';
import { Container } from './core/container';
import { getMessageHandler } from './core/messageHandlers';
import { registerAllCommands } from './commands';
import { currentProjects, isRemoteProject, projectKey } from './core/projectIdentity';
import { WebviewMessage, Project, Task, ContextSnapshot, StorageData } from './types';
import { RpcError } from './webview/rpc/RpcError';
import { initI18n, getLocale, getTranslations, t } from './core/i18n';

interface RpcSuccessResponse {
  _rpcSuccess: true;
  data: unknown;
}

interface RpcErrorResponse {
  _rpcError: true;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

type RpcResponse = RpcSuccessResponse | RpcErrorResponse;

let container: Container;
const messageQueue = new MessageQueue();

export async function activate(context: vscode.ExtensionContext) {
  container = Container.init(context);

  // Initialise i18n with the user's VS Code locale
  initI18n(vscode.env.language);

  // Pre-load storage data using async I/O before any sync getter is used.
  // This ensures the cache is populated and all subsequent sync reads
  // (getProjects, getTasks, etc.) return from memory without blocking.
  await container.storage.init();
  container.storage.setBackupManager(container.backupManager);

  const provider = new ProjectManagerWebviewProvider(context.extensionUri, container, context);

  // Wire up the refresh callback so command handlers can push data to the
  // webview without needing a direct reference to the provider.
  container.onRefreshNeeded = () => provider.refresh();
  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => provider.refresh())
  );

  // After we write a data file ourselves, update the SmartFileWatcher's
  // content hash so the subsequent file-watcher event can be recognised as
  // a self-write and skipped (avoids an unnecessary disk reload).
  container.storage.onAfterWrite = (key: string, content: string) => {
    container.fileWatcher.updateHash(key, content);
  };

  // ─── File watchers ───────────────────────────────────────────────
  // projects.json watcher
  const projectsFilePath = container.projectManager.getProjectsFilePath();
  // The shared library normally lives outside the active workspace.
  const watchLibraryFile = (file: string) =>
    vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file))
    );
  const projectsWatcher = watchLibraryFile(projectsFilePath);
  const onProjectsFileChange = () => {
    container.fileWatcher.notifyChange();
  };
  projectsWatcher.onDidChange(onProjectsFileChange);
  projectsWatcher.onDidCreate(onProjectsFileChange);
  projectsWatcher.onDidDelete(() => {
    setTimeout(async () => {
      try {
        await fs.promises.access(projectsFilePath);
      } catch {
        container.projectManager.invalidateCache();
        provider.refresh();
      }
    }, 300);
  });
  context.subscriptions.push(projectsWatcher);

  // metadata.json watcher — tags, tasks, milestones, etc.
  const metadataFilePath = container.projectManager.getMetadataFilePath();
  const metadataWatcher = watchLibraryFile(metadataFilePath);
  const onMetadataFileChange = () => {
    container.fileWatcher.notifyChange();
  };
  metadataWatcher.onDidChange(onMetadataFileChange);
  metadataWatcher.onDidCreate(onMetadataFileChange);
  metadataWatcher.onDidDelete(() => {
    setTimeout(async () => {
      try {
        await fs.promises.access(metadataFilePath);
      } catch {
        container.projectManager.invalidateCache();
        provider.refresh();
      }
    }, 300);
  });
  context.subscriptions.push(metadataWatcher);

  container.fileWatcher.onChange = async () => {
    // Check which file(s) changed and reload only what's needed.
    // If the content matches what we last wrote (self-write), skip the
    // expensive disk reload — the in-memory cache is already authoritative.

    let projectsChanged = false;
    let metadataChanged = false;

    try {
      const content = await fs.promises.readFile(projectsFilePath, 'utf-8');
      if (!container.fileWatcher.isSameAsLastWrite('projects', content)) {
        projectsChanged = true;
      }
    } catch {
      projectsChanged = true; // file deleted or unreadable
    }

    try {
      const content = await fs.promises.readFile(metadataFilePath, 'utf-8');
      if (!container.fileWatcher.isSameAsLastWrite('metadata', content)) {
        metadataChanged = true;
      }
    } catch {
      metadataChanged = true; // file deleted or not yet created
    }

    // Reload only the changed file(s)
    if (projectsChanged && metadataChanged) {
      await Promise.all([
        container.projectManager.forceReloadProjects(),
        container.projectManager.forceReloadMetadata(),
      ]);
    } else if (projectsChanged) {
      await container.projectManager.forceReloadProjects();
    } else if (metadataChanged) {
      await container.projectManager.forceReloadMetadata();
    }
    // If neither changed (both matched our last write), just refresh the
    // webview with the current cache.
    provider.refresh();
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('projectManagerPro', provider, {
      webviewOptions: { retainContextWhenHidden: true },
    })
  );

  const commandDisposables = registerAllCommands(context, container);
  context.subscriptions.push(...commandDisposables);

  container.reminderSystem.onViewTask = async (task) => {
    await vscode.commands.executeCommand('projectManagerPro.focus');
    messageQueue.enqueue({
      type: 'focusTask',
      data: { projectId: task.projectId, taskId: task.id },
    });
  };
  const startReminders = () =>
    container.reminderSystem.startPolling(() => container.projectManager.getStorageData().tasks);
  startReminders();
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        ['enableReminders', 'reminderAdvanceHours', 'reminderIntervalMinutes'].some((key) =>
          event.affectsConfiguration('projectManagerPro.' + key)
        )
      )
        startReminders();
      if (event.affectsConfiguration('projectManagerPro.compactView')) provider.refresh();
    })
  );

  vscode.commands.executeCommand('projectManagerPro.autoMatchWorkspace');

  // Background auto-detect: only on the very first activation after install.
  // On later restarts the previous scan/choice is remembered and skipped.
  runAutoDetectIfEnabled(context, container, provider);
}

class ProjectManagerWebviewProvider implements vscode.WebviewViewProvider {
  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly container: Container,
    private readonly context: vscode.ExtensionContext
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ) {
    messageQueue.setView(webviewView);
    webviewView.onDidDispose(() => messageQueue.clearView(webviewView));

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.getHtml(webviewView.webview);

    const messageDisposable = webviewView.webview.onDidReceiveMessage(
      async (message: WebviewMessage) => {
        if (message.type === 'ready') {
          this.refresh();
          messageQueue.flush();
          return;
        }
        const response = await this.handleMessage(message);
        if (response !== undefined && message.id) {
          messageQueue.enqueue({
            type: 'rpc:response',
            data: response,
            id: message.id,
          });
        }
      }
    );

    const visibilityDisposable = webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        this.refresh();
      }
    });

    // Listen for VS Code theme changes
    const themeChangeDisposable = vscode.window.onDidChangeActiveColorTheme((theme) => {
      messageQueue.enqueue({
        type: 'themeChange',
        data: {
          kind: theme.kind,
          // 1 = light, 2 = dark, 3 = high contrast dark, 4 = high contrast light
        },
      });
    });
    webviewView.onDidDispose(() => {
      messageDisposable.dispose();
      visibilityDisposable.dispose();
      themeChangeDisposable.dispose();
    });

    // Send initial theme
    messageQueue.enqueue({
      type: 'themeChange',
      data: {
        kind: vscode.window.activeColorTheme.kind,
      },
    });
  }

  async handleMessage(message: WebviewMessage): Promise<RpcResponse | undefined> {
    try {
      const result = await this.handleMessageInner(message);
      if (message.id) {
        return { _rpcSuccess: true, data: result };
      }
      return undefined;
    } catch (error) {
      if (message.id) {
        const rpcError = error instanceof RpcError ? error : RpcError.unknown(String(error));
        return {
          _rpcError: true,
          error: {
            code: rpcError.code,
            message: rpcError.message,
            details: rpcError.details,
          },
        };
      }
      vscode.window.showErrorMessage(String(error));
      return undefined;
    }
  }

  private async handleMessageInner(message: WebviewMessage): Promise<unknown> {
    // Special case: getLatestSnapshot returns a value directly
    if (message.type === 'getLatestSnapshot') {
      return this.handleGetLatestSnapshot(message.data.projectId);
    }

    const handler = getMessageHandler(message.type);
    if (handler) {
      return handler(message, this.container, () => this.refresh());
    }

    throw new Error(`Unknown message type: ${message.type}`);
  }

  private handleGetLatestSnapshot(projectId: string): {
    projectId: string;
    snapshot: ContextSnapshot | undefined;
  } {
    const snapshot = this.container.projectManager.getLatestSnapshot(projectId);
    return { projectId, snapshot };
  }

  private pathCheckGeneration = 0;
  private scheduledTasks?: Task[];

  refresh(): void {
    const data = this.container.projectManager.getStorageData();
    if (this.scheduledTasks !== data.tasks) {
      this.container.reminderSystem.refreshReminders(data.tasks);
      this.scheduledTasks = data.tasks;
    }

    const matches = currentProjects(data.projects);

    // Do not block the extension host checking every project path synchronously.
    // Remote projects are always assumed reachable; local projects get an async
    // batched check that pushes a targeted update back to the webview.
    const projectsInitial = data.projects.map((p) => ({
      ...p,
      pathExists: isRemoteProject(p) ? true : undefined,
    }));

    this.enqueueStateUpdate(
      data,
      projectsInitial,
      matches.map((p) => p.id)
    );
    void this.checkProjectPathsAsync(data.projects, ++this.pathCheckGeneration);

    const matched = matches[0];
    const openTasks = matched
      ? data.tasks.filter(
          (t: Task) => t.projectId === matched.id && t.status !== 'done' && t.status !== 'cancelled'
        ).length
      : 0;
    this.container.statusBar.update(matched, openTasks);
  }

  private enqueueStateUpdate(
    data: StorageData,
    projects: Project[],
    currentProjectIds: string[]
  ): void {
    messageQueue.enqueue({
      type: 'stateUpdated',
      data: {
        projects,
        tasks: data.tasks,
        milestones: data.milestones,
        changelog: data.changelog,
        snapshots: data.snapshots,
        notes: data.notes,
        tags: data.tags,
        settings: data.settings,
        compactView: vscode.workspace
          .getConfiguration('projectManagerPro')
          .get<boolean>('compactView', false),
        version: this.context.extension.packageJSON.version,
        currentProjectIds,
        locale: getLocale(),
        i18n: getTranslations(),
      },
    });
  }

  private async checkProjectPathsAsync(projects: Project[], generation: number): Promise<void> {
    const localProjects = projects.filter((p) => !isRemoteProject(p));
    if (localProjects.length === 0) return;

    // Batch checks in chunks to avoid spawning too many fs operations at once.
    const BATCH_SIZE = 50;
    const results: { projectId: string; pathExists: boolean }[] = [];

    for (let i = 0; i < localProjects.length; i += BATCH_SIZE) {
      const batch = localProjects.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map(async (p) => {
          try {
            await fs.promises.access(p.path);
            return { projectId: p.id, pathExists: true };
          } catch {
            return { projectId: p.id, pathExists: false };
          }
        })
      );
      if (generation !== this.pathCheckGeneration) return;
      results.push(...batchResults);
    }

    messageQueue.enqueue({
      type: 'projectPathStatusUpdated',
      data: results,
    });
  }

  private getHtml(webview: vscode.Webview): string {
    const webviewJs = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js')
    );
    const webviewCss = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.css')
    );

    const scriptNonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${scriptNonce}'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} data:;">
  <title>Project Manager X</title>
  <link rel="stylesheet" href="${webviewCss}">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size);
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      margin: 0;
      padding: 0;
    }
    #root { width: 100%; height: 100vh; overflow: hidden; display: flex; flex-direction: column; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script nonce="${scriptNonce}" src="${webviewJs}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  return randomBytes(16).toString('base64');
}

// Persisted flag marking that the one-time startup auto-detect has already
// run. Set once so a restart (or reopening the IDE) never re-scans/re-prompts.
const AUTO_DETECT_RUN_KEY = 'autoDetectFirstRunDone';

async function runAutoDetectIfEnabled(
  context: vscode.ExtensionContext,
  container: Container,
  provider: ProjectManagerWebviewProvider
): Promise<void> {
  // Only scan on the first activation after install. Later restarts skip the
  // scan and prompt entirely — use the "Add Detect Folder" command to scan again.
  if (context.globalState.get<boolean>(AUTO_DETECT_RUN_KEY)) {
    return;
  }

  const config = vscode.workspace.getConfiguration('projectManagerPro');
  if (!config.get<boolean>('autoDetect', true)) {
    return;
  }

  try {
    const detected = await container.projectManager.autoDetectProjects();
    if (detected.length === 0) return;

    const existing = container.projectManager.getProjects();
    const existingPaths = new Set(existing.map(projectKey));
    const newProjects = detected.filter((p) => !existingPaths.has(projectKey(p)));
    if (newProjects.length === 0) return;

    const add = await vscode.window.showInformationMessage(
      t('detect.foundNew', newProjects.length, newProjects.length !== 1 ? 's' : ''),
      t('command.addAll'),
      t('command.review'),
      t('command.ignore')
    );

    if (add === t('command.ignore') || !add) return;

    let projectsToAdd = newProjects;
    if (add === t('command.review')) {
      const items = newProjects.map((p) => ({
        label: `$(repo) ${p.name}`,
        description: p.path,
        picked: true,
        project: p,
      }));
      const selected = await vscode.window.showQuickPick(items, {
        canPickMany: true,
        placeHolder: t('detect.selectProjects', newProjects.length),
      });
      if (!selected || selected.length === 0) return;
      projectsToAdd = selected.map((s) => s.project);
    }

    projectsToAdd = await container.projectManager.appendNewProjects(projectsToAdd);
    provider.refresh();
    vscode.window.showInformationMessage(
      t('detect.added', projectsToAdd.length, projectsToAdd.length !== 1 ? 's' : '')
    );
  } catch {
    // Auto-detect is best-effort; don't block activation on failure.
  } finally {
    // Record that the one-time startup scan has run, regardless of the
    // user's choice (add / review / ignore / dismiss), so it never repeats.
    await context.globalState.update(AUTO_DETECT_RUN_KEY, true);
  }
}

export function deactivate() {
  container?.dispose();
}
