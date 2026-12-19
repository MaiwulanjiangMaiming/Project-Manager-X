import * as vscode from 'vscode';
import type { Container } from '../core/container';
import { buildAIContext } from '../core/aiContext';
import { t } from '../core/i18n';

export function registerAICommands(container: Container): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(
      'projectManagerPro.copyAIContext',
      async (projectId?: string) => {
        if (!projectId) {
          const selected = await vscode.window.showQuickPick(
            container.projectManager.getProjects().map((p) => ({
              label: p.name,
              description: p.remote
                ? (p.remote.host || p.remote.container) + ' · ' + p.path
                : p.path,
              id: p.id,
            })),
            { placeHolder: t('ai.selectProject') }
          );
          if (!selected) return;
          projectId = selected.id;
        }
        // The picker may have been open during an external refresh.
        const data = container.projectManager.getStorageData();
        const project = data.projects.find((p) => p.id === projectId);
        if (!project) throw new Error(t('ai.projectNotFound'));
        await vscode.env.clipboard.writeText(buildAIContext(project, data));
        vscode.window.showInformationMessage(t('ai.copied'));
      }
    ),
  ];
}
