import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Container } from '../core/container';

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
        const workspacePath = folder.uri.fsPath;
        const matched = projects.find((p) => p.path === workspacePath);
        if (!matched) continue;

        const updated = { ...matched, lastOpened: Date.now() };
        await container.projectManager.updateProject(updated);
        const openTasks = container.projectManager
          .getTasks(updated.id)
          .filter((t) => t.status !== 'done' && t.status !== 'cancelled').length;
        container.statusBar.update(updated, openTasks);
        vscode.window.setStatusBarMessage(`Matched: ${updated.name}`, 3000);
        matchedAny = true;
      }

      if (matchedAny) {
        container.onRefreshNeeded?.();
      }
    }),

    vscode.commands.registerCommand('projectManagerPro.restoreBackup', async () => {
      const backups = await container.backupManager.listBackups();
      if (backups.length === 0) {
        vscode.window.showInformationMessage('No backups available');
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
        placeHolder: 'Select a backup to restore...',
      });

      if (!selected) return;

      const confirm = await vscode.window.showWarningMessage(
        `Restore from ${selected.label}? Current data will be replaced.`,
        'Restore',
        'Cancel'
      );

      if (confirm === 'Restore') {
        const success = await container.backupManager.restore(selected.fullPath);
        if (success) {
          container.projectManager.invalidateCache();
          await Promise.all([
            container.projectManager.forceReloadProjects(),
            container.projectManager.forceReloadMetadata(),
          ]);
          container.onRefreshNeeded?.();
          vscode.window.showInformationMessage('Backup restored successfully');
        } else {
          vscode.window.showErrorMessage('Failed to restore backup');
        }
      }
    }),
  ];
}
