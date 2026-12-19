import * as vscode from 'vscode';
import { Container } from '../core/container';
import { Task, TaskCategory, TaskStatus, TaskPriority } from '../types';
import { t } from '../core/i18n';
import { confirmTaskDeletion } from '../core/taskChanges';

const VALID_CATEGORIES: TaskCategory[] = [
  'bug',
  'feature',
  'refactor',
  'docs',
  'research',
  'chore',
  'experiment',
];
const VALID_PRIORITIES: TaskPriority[] = ['critical', 'high', 'medium', 'low'];
const VALID_STATUSES: TaskStatus[] = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
  'blocked',
  'cancelled',
];

function isValidCategory(v: unknown): v is TaskCategory {
  return typeof v === 'string' && (VALID_CATEGORIES as string[]).includes(v);
}
function isValidPriority(v: unknown): v is TaskPriority {
  return typeof v === 'string' && (VALID_PRIORITIES as string[]).includes(v);
}
function isValidStatus(v: unknown): v is TaskStatus {
  return typeof v === 'string' && (VALID_STATUSES as string[]).includes(v);
}

export function registerTaskCommands(
  ctx: vscode.ExtensionContext,
  container: Container
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(
      'projectManagerPro.createTask',
      async (
        projectId?: string,
        title?: string,
        category?: string,
        priority?: string,
        dueDate?: number
      ) => {
        if (!projectId || typeof projectId !== 'string') return;
        if (!title || !title.trim()) {
          vscode.window.showWarningMessage(t('task.titleRequired'));
          return;
        }
        if (title.length > 500) {
          vscode.window.showWarningMessage(t('task.titleTooLong'));
          return;
        }
        const safeCategory = isValidCategory(category) ? category : 'feature';
        const safePriority = isValidPriority(priority) ? priority : 'medium';
        await container.projectManager.createTask(projectId, {
          title: title.trim(),
          category: safeCategory,
          priority: safePriority,
          dueDate: Number.isFinite(dueDate) ? dueDate : undefined,
        });
        container.onRefreshNeeded?.();
      }
    ),

    vscode.commands.registerCommand('projectManagerPro.updateTask', async (task?: Task) => {
      if (!task || typeof task !== 'object' || !task.id || !task.projectId) {
        vscode.window.showWarningMessage(t('task.invalidTaskData'));
        return;
      }
      if (task.title && task.title.length > 500) {
        vscode.window.showWarningMessage(t('task.titleTooLong'));
        return;
      }
      await container.projectManager.updateTask(task);
      container.onRefreshNeeded?.();
    }),

    vscode.commands.registerCommand('projectManagerPro.deleteTask', async (taskId?: string) => {
      if (!taskId || typeof taskId !== 'string') return;
      await container.projectManager.deleteTask(taskId);
      container.onRefreshNeeded?.();
    }),

    vscode.commands.registerCommand(
      'projectManagerPro.batchDeleteTasks',
      async (taskIds?: string[]) => {
        if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) return;
        const validIds = taskIds.filter((id) => typeof id === 'string' && id.length > 0);
        if (!(await confirmTaskDeletion(validIds.length))) return;
        await container.projectManager.batchDeleteTasks(validIds);
        container.onRefreshNeeded?.();
      }
    ),

    vscode.commands.registerCommand(
      'projectManagerPro.batchUpdateTaskStatus',
      async (taskIds?: string[], status?: TaskStatus) => {
        if (!taskIds || !Array.isArray(taskIds) || taskIds.length === 0) return;
        if (!isValidStatus(status)) {
          vscode.window.showWarningMessage(t('task.invalidStatus'));
          return;
        }
        const validIds = taskIds.filter((id) => typeof id === 'string' && id.length > 0);
        if (validIds.length === 0) return;
        await container.projectManager.batchUpdateTaskStatus(validIds, status);
        container.onRefreshNeeded?.();
      }
    ),
  ];
}
