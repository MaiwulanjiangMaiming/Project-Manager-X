import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Container } from '../core/container';
import { t } from '../core/i18n';

export function registerWorkspaceCommands(
  ctx: vscode.ExtensionContext,
  container: Container
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand('projectManagerPro.addDetectFolder', async () => {
      await container.projectManager.addDetectFolder();
    }),

    vscode.commands.registerCommand('projectManagerPro.editProjectsFile', async () => {
      await container.projectManager.editProjectsFile();
    }),

    vscode.commands.registerCommand('projectManagerPro.importFromProjectManager', async () => {
      await container.projectManager.importFromProjectManager();
    }),

    vscode.commands.registerCommand('projectManagerPro.autoMatchWorkspace', async () => {
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (!workspaceFolders || workspaceFolders.length === 0) return;

      const projects = container.projectManager.getProjects();
      let matchedAny = false;

      for (const folder of workspaceFolders) {
        const uri = folder.uri;
        const isRemote = uri.scheme === 'vscode-remote';
        // Use uri.path for remote, uri.fsPath for local — consistent with
        // how saveCurrentProject stores the path.
        const workspacePath = isRemote ? uri.path : uri.fsPath;

        // Parse remote authority (e.g. "ssh-remote+host" → type=ssh, host=host)
        // to match against project.remote metadata.
        let remoteKind = '';
        let remoteTarget = '';
        if (isRemote) {
          const authority = uri.authority;
          const plusIdx = authority.indexOf('+');
          if (plusIdx >= 0) {
            remoteKind = authority.slice(0, plusIdx);
            remoteTarget = decodeURIComponent(authority.slice(plusIdx + 1));
          }
        }

        const matched = projects.find((p) => {
          if (p.path !== workspacePath) return false;
          if (!isRemote) return !p.remote; // local: match projects without remote info
          // Remote: verify remote type and host/container match
          if (!p.remote) return false;
          switch (remoteKind) {
            case 'ssh-remote':
              return p.remote.type === 'ssh' && p.remote.host === remoteTarget;
            case 'wsl':
              return p.remote.type === 'wsl' && p.remote.host === remoteTarget;
            case 'dev-container':
              return p.remote.type === 'devcontainer' && p.remote.container === remoteTarget;
            case 'attached-container':
              return p.remote.type === 'docker' && p.remote.container === remoteTarget;
            case 'codespaces':
              return p.remote.type === 'codespaces' && p.remote.host === remoteTarget;
            default:
              return true;
          }
        });

        if (!matched) continue;

        const updated = { ...matched, lastOpened: Date.now() };
        await container.projectManager.updateProject(updated);
        const openTasks = container.projectManager
          .getTasks(updated.id)
          .filter((t) => t.status !== 'done' && t.status !== 'cancelled').length;
        container.statusBar.update(updated, openTasks);
        vscode.window.setStatusBarMessage(t('matched', updated.name), 3000);
        matchedAny = true;
      }

      if (matchedAny) {
        container.onRefreshNeeded?.();
      }
    }),

    vscode.commands.registerCommand('projectManagerPro.restoreBackup', async () => {
      const backups = await container.backupManager.listBackups();
      if (backups.length === 0) {
        vscode.window.showInformationMessage(t('backup.noBackups'));
        return;
      }

      const items = await Promise.all(
        backups.map(async (b) => ({
          label: path.basename(b),
          description: (await fs.promises.stat(b)).mtime.toLocaleString(),
          fullPath: b,
        }))
      );

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: t('command.selectBackup'),
      });

      if (!selected) return;

      const confirm = await vscode.window.showWarningMessage(
        t('command.restoreConfirm', selected.label),
        t('command.restore'),
        t('command.cancel')
      );

      if (confirm === t('command.restore')) {
        const success = await container.backupManager.restore(selected.fullPath);
        if (success) {
          container.projectManager.invalidateCache();
          await Promise.all([
            container.projectManager.forceReloadProjects(),
            container.projectManager.forceReloadMetadata(),
          ]);
          container.onRefreshNeeded?.();
          vscode.window.showInformationMessage(t('backup.restoreSuccess'));
        } else {
          vscode.window.showErrorMessage(t('backup.restoreFailed'));
        }
      }
    }),
  ];
}
