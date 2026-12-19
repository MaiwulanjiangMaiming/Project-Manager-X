import * as vscode from 'vscode';
import type { Task } from '../types';
import { t } from './i18n';

const MAX_TIMER_DELAY = 2_147_483_647;

export class ReminderSystem {
  private timer?: ReturnType<typeof setTimeout>;
  private pollTimer?: ReturnType<typeof setInterval>;
  private getTasks?: () => Task[];
  private notified = new Map<string, { dueDate: number; overdue: boolean }>();
  onViewTask?: (task: Task) => void;

  /** Schedule just the next event. Polling also catches changes and wake from sleep. */
  refreshReminders(tasks: Task[]): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    const config = vscode.workspace.getConfiguration('projectManagerPro');
    if (!config.get<boolean>('enableReminders', true)) return;
    const advanceMs = config.get<number>('reminderAdvanceHours', 24) * 3_600_000;
    const now = Date.now();
    let nextTime = Infinity;
    const notified = new Map<string, { dueDate: number; overdue: boolean }>();

    for (const task of tasks) {
      const { dueDate } = task;
      if (
        dueDate == null ||
        !Number.isFinite(dueDate) ||
        task.status === 'done' ||
        task.status === 'cancelled'
      )
        continue;
      const reminderTime = dueDate - advanceMs;
      if (now < reminderTime) {
        nextTime = Math.min(nextTime, reminderTime);
        continue;
      }
      const overdue = dueDate <= now;
      const last = this.notified.get(task.id);
      if (last?.dueDate !== dueDate || last.overdue !== overdue) {
        void this.showReminder(task, dueDate, overdue);
      }
      notified.set(task.id, { dueDate, overdue });
      if (!overdue) nextTime = Math.min(nextTime, dueDate);
    }
    this.notified = notified;
    if (Number.isFinite(nextTime)) {
      // Node clamps delays longer than ~25 days to 1 ms, which would fire immediately.
      const delay = Math.min(Math.max(1, nextTime - Date.now()), MAX_TIMER_DELAY);
      this.timer = setTimeout(() => this.refreshReminders(this.getTasks?.() ?? tasks), delay);
    }
  }

  startPolling(getTasks: () => Task[]): void {
    this.stopPolling();
    this.getTasks = getTasks;
    const config = vscode.workspace.getConfiguration('projectManagerPro');
    const interval = config.get<number>('reminderIntervalMinutes', 60) * 60_000;
    this.refreshReminders(getTasks());
    this.pollTimer = setInterval(() => this.refreshReminders(getTasks()), interval);
  }

  stopPolling(): void {
    clearInterval(this.pollTimer);
    this.pollTimer = undefined;
    this.getTasks = undefined;
  }

  private async showReminder(task: Task, dueDate: number, overdue: boolean): Promise<void> {
    const action = t('command.viewTask');
    const selected = overdue
      ? await vscode.window.showErrorMessage(t('reminder.overdue', task.title), action)
      : await vscode.window.showWarningMessage(
          t('reminder.due', task.title, new Date(dueDate).toLocaleDateString()),
          action
        );
    if (selected !== action) return;
    const current = this.getTasks ? this.getTasks().find((item) => item.id === task.id) : task;
    if (current) this.onViewTask?.(current);
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.notified.clear();
    this.onViewTask = undefined;
    this.stopPolling();
  }
}
