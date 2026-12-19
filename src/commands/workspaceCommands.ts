import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Container } from '../core/container';
import { t } from '../core/i18n';
import { currentProjects } from '../core/projectIdentity';

export function registerWorkspaceCommands(
  ctx: vscode.ExtensionContext,
  container: Container
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand('projectManagerPro.addDetectFolder', async () => {
      await container.projectManager.addDetectFolder();
      container.onRefreshNeeded?.();
    }),

    vscode.commands.registerCommand('projectManagerPro.editProjectsFile', async () => {
      await container.projectManager.editProjectsFile();
    }),

    vscode.commands.registerCommand('projectManagerPro.importFromProjectManager', async () => {
      await container.projectManager.importFromProjectManager();
      container.onRefreshNeeded?.();
    }),

    vscode.commands.registerCommand('projectManagerPro.autoMatchWorkspace', async () => {
      const matches = currentProjects(container.projectManager.getProjects());
      await container.projectManager.markProjectsOpened(matches.map((p) => p.id));
      if (matches.length > 0) {
        vscode.window.setStatusBarMessage(t('matched', matches[0].name), 3000);
      }
      container.onRefreshNeeded?.();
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
