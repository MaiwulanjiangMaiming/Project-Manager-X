import * as vscode from 'vscode';
import { t } from './i18n';

export async function confirmTaskDeletion(count: number): Promise<boolean> {
  if (!count) return false;
  const remove = t('command.delete');
  const action = await vscode.window.showWarningMessage(
    t('task.batchDeleteConfirm', count),
    { modal: true },
    remove
  );
  return action === remove;
}
