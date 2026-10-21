import * as vscode from 'vscode';
import type { Container } from '../core/container';
import { buildAIContext } from '../core/aiContext';
import { t } from '../core/i18n';

export function registerAICommands(container: Container): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(
      'projectManagerPro.copyAIContext',
      async (projectId?: string) => {
        const data = container.projectManager.getStorageData();
        let project = data.projects.find((p) => p.id === projectId);
        if (!projectId) {
          const selected = await vscode.window.showQuickPick(
            data.projects.map((p) => ({ label: p.name, description: p.path, project: p })),
            { placeHolder: t('ai.selectProject') }
          );
          project = selected?.project;
          if (!project) return;
        }
        if (!project) throw new Error(t('ai.projectNotFound'));
        await vscode.env.clipboard.writeText(buildAIContext(project, data));
        vscode.window.showInformationMessage(t('ai.copied'));
      }
    ),
  ];
}
