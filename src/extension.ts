/**
 * Project Manager X
 * Copyright (c) 2026 Maiwulanjiang Maiming <mawlan.momin@gmail.com>
 * Licensed under GPL-3.0
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import { Container } from './core/container';
import { getMessageHandler } from './core/messageHandlers';
import { registerAllCommands } from './commands';
import {
  WebviewMessage,
  ExtensionToWebview,
  Project,
  Task,
  ContextSnapshot,
  StorageData,
} from './types';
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

class MessageQueue {
  private queue: ExtensionToWebview[] = [];
  private ready = false;
  private view?: vscode.WebviewView;

  setView(view: vscode.WebviewView) {
    this.view = view;
  }

  enqueue(msg: ExtensionToWebview) {
    if (this.ready && this.view) {
      this.view.webview.postMessage(msg);
    } else {
      this.queue.push(msg);
    }
  }

  flush() {
    this.ready = true;
    while (this.queue.length > 0) {
      const msg = this.queue.shift()!;
      this.view?.webview.postMessage(msg);
    }
  }
}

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

  // After we write a data file ourselves, update the SmartFileWatcher's
  // content hash so the subsequent file-watcher event can be recognised as
  // a self-write and skipped (avoids an unnecessary disk reload).
  container.storage.onAfterWrite = (key: string, content: string) => {
    container.fileWatcher.updateHash(key, content);
  };

  // ─── File watchers ───────────────────────────────────────────────
  // projects.json watcher
  const projectsFilePath = container.projectManager.getProjectsFilePath();
  const projectsWatcher = vscode.workspace.createFileSystemWatcher(projectsFilePath);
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
  const metadataWatcher = vscode.workspace.createFileSystemWatcher(metadataFilePath);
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

  const data = container.projectManager.getStorageData();
  container.reminderSystem.refreshReminders(data.tasks);
  container.reminderSystem.startPolling(() => container.projectManager.getStorageData().tasks);

  vscode.commands.executeCommand('projectManagerPro.autoMatchWorkspace');

  // Background auto-detect: if enabled, scan configured folders and offer
  // to add any newly discovered projects without blocking activation.
  runAutoDetectIfEnabled(container, provider);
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

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.getHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage(async (message: WebviewMessage) => {
      if (message.type === 'ready') {
        messageQueue.flush();
        this.refresh();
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
    });

    webviewView.onDidChangeVisibility(() => {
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
          // 1 = dark, 2 = light, 3 = high contrast dark, 4 = high contrast light
        },
      });
    });
    this.context.subscriptions.push(themeChangeDisposable);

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
      throw error;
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

  refresh(): void {
    const data = this.container.projectManager.getStorageData();

    const workspaceFolders = vscode.workspace.workspaceFolders;
    const currentWorkspacePath =
      workspaceFolders && workspaceFolders.length > 0 ? workspaceFolders[0].uri.fsPath : null;

    // Do not block the extension host checking every project path synchronously.
    // Remote projects are always assumed reachable; local projects get an async
    // batched check that pushes a targeted update back to the webview.
    const projectsInitial = data.projects.map((p) => ({
      ...p,
      pathExists: p.remote ? true : undefined,
    }));

    this.enqueueStateUpdate(data, projectsInitial, currentWorkspacePath);
    this.checkProjectPathsAsync(data.projects);

    if (currentWorkspacePath) {
      const matched = data.projects.find((p: Project) => p.path === currentWorkspacePath);
      if (matched) {
        const openTasks = data.tasks.filter(
          (t: Task) => t.projectId === matched.id && t.status !== 'done' && t.status !== 'cancelled'
        ).length;
        this.container.statusBar.update(matched, openTasks);
      }
    }
  }

  private enqueueStateUpdate(
    data: StorageData,
    projects: Project[],
    currentWorkspacePath: string | null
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
        version: this.context.extension.packageJSON.version,
        currentWorkspacePath,
        locale: getLocale(),
        i18n: getTranslations(),
      },
    });
  }

  private async checkProjectPathsAsync(projects: Project[]): Promise<void> {
    const localProjects = projects.filter((p) => !p.remote);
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
    const styleNonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${scriptNonce}'; style-src 'nonce-${styleNonce}'; img-src https: data:; connect-src https:; font-src https:;">
  <title>Project Manager X</title>
  <link nonce="${styleNonce}" rel="stylesheet" href="${webviewCss}">
  <style nonce="${styleNonce}">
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
  const bytes = new Uint8Array(16);
  // Use the global crypto API available in Node 19+ and modern runtimes
  // instead of importing the heavier Node `crypto` module.
  globalThis.crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString('base64');
}

async function runAutoDetectIfEnabled(
  container: Container,
  provider: ProjectManagerWebviewProvider
): Promise<void> {
  const config = vscode.workspace.getConfiguration('projectManagerPro');
  if (!config.get<boolean>('autoDetect', true)) {
    return;
  }

  try {
    const detected = await container.projectManager.autoDetectProjects();
    if (detected.length === 0) return;

    const existing = container.projectManager.getProjects();
    const existingPaths = new Set(existing.map((p) => p.path));
    const newProjects = detected.filter((p) => !existingPaths.has(p.path));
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

    const allProjects = [...existing, ...projectsToAdd];
    await container.projectManager.getStorage().saveProjects(allProjects);
    provider.refresh();
    vscode.window.showInformationMessage(
      t('detect.added', projectsToAdd.length, projectsToAdd.length !== 1 ? 's' : '')
    );
  } catch {
    // Auto-detect is best-effort; don't block activation on failure.
  }
}

export function deactivate() {
  container?.dispose();
}
