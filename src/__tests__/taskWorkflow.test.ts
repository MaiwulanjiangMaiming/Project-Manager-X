import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { getMessageHandler } from '../core/messageHandlers';
import { ProjectManager } from '../core/projectManager';
import { ReminderSystem } from '../core/reminderSystem';
import { t } from '../core/i18n';
import type { Container } from '../core/container';
import type { Storage } from '../core/storage';
import type { Milestone, Task, WebviewMessage } from '../types';
import { withMilestoneProgress } from '../utils/milestoneProgress';
import { daysUntil, parseDueDate, dateInputValue } from '../utils/dueDate';

const task: Task = {
  id: 'task-a',
  projectId: 'a',
  title: 'Task',
  status: 'todo',
  priority: 'medium',
  category: 'feature',
  createdAt: 0,
  updatedAt: 0,
  tags: [],
};

function setup() {
  const tasks: Task[] = [
    task,
    { ...task, id: 'done', status: 'done' },
    { ...task, projectId: 'b', id: 'foreign' },
  ];
  const milestones: Milestone[] = [];
  const storage = {
    getTasks: () => tasks,
    addTask: (item: Task) => tasks.push(item),
    addMilestone: (item: Milestone) => milestones.push(item),
    saveTasks: (items: Task[]) => tasks.splice(0, tasks.length, ...items),
  };
  const projectManager = new ProjectManager(
    {} as vscode.ExtensionContext,
    storage as unknown as Storage
  );
  const refresh = vi.fn();
  const container = { projectManager } as unknown as Container;
  const dispatch = (message: WebviewMessage) =>
    getMessageHandler(message.type)!(message, container, refresh);
  return { tasks, milestones, dispatch, refresh };
}

describe('task and milestone persistence', () => {
  it('uses the end of the chosen local day and compares calendar days', () => {
    const date = parseDueDate('2026-03-08')!;
    expect(date).toBe(new Date(2026, 2, 8, 23, 59, 59, 999).getTime());
    expect(dateInputValue(date)).toBe('2026-03-08');
    expect(daysUntil(date, new Date(2026, 2, 8, 0))).toBe(0);
    expect(daysUntil(date, new Date(2026, 2, 9, 0))).toBe(-1);
    expect(parseDueDate('')).toBeUndefined();
  });

  it('retains due dates through task and milestone handlers and derives progress from live tasks', async () => {
    const { tasks, milestones, dispatch, refresh } = setup();
    const data = {
      projectId: 'a',
      title: 'Release',
      description: 'Ship it',
      dueDate: parseDueDate('2026-11-01'),
    };
    await dispatch({ type: 'createTask', data });
    expect(tasks[3]).toMatchObject(data);
    expect(refresh).toHaveBeenCalledTimes(1);
    await dispatch({
      type: 'createMilestone',
      data: { ...data, taskIds: ['task-a', 'done', 'done', 'foreign', 'missing'] },
    });
    expect(milestones[0]).toMatchObject({
      ...data,
      taskIds: ['task-a', 'done'],
      progress: 50,
      totalTasks: 2,
      completedTasks: 1,
    });
    await dispatch({
      type: 'batchUpdateTaskStatus',
      data: { taskIds: ['task-a'], status: 'done' },
    });
    expect(withMilestoneProgress(milestones[0], tasks).progress).toBe(100);
    expect(milestones[0].progress).toBe(50);
    expect(withMilestoneProgress(milestones[0], [])).toMatchObject({
      taskIds: [],
      progress: 0,
      totalTasks: 0,
    });
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it('does not delete a batch unless confirmed and refreshes state after deletion', async () => {
    const { tasks, dispatch, refresh } = setup();
    const message = { type: 'batchDeleteTasks' as const, data: { taskIds: ['task-a', 'done'] } };
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce(undefined);
    await dispatch(message);
    expect(tasks).toHaveLength(3);
    expect(refresh).not.toHaveBeenCalled();
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce(t('command.delete') as never);
    await dispatch(message);
    expect(tasks.map((t) => t.id)).toEqual(['foreign']);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('reports a validation failure instead of acknowledging an unsaved note', async () => {
    const { dispatch } = setup();
    await expect(
      dispatch({
        type: 'createNote',
        data: { projectId: 'a', title: 'Note', content: 'x'.repeat(10001) },
      })
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });
});

describe('reminders', () => {
  let reminders: ReminderSystem;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    vi.mocked(vscode.workspace.getConfiguration).mockReturnValue({
      get: (_key: string, fallback: unknown) => fallback,
    } as vscode.WorkspaceConfiguration);
    reminders = new ReminderSystem();
  });
  afterEach(() => {
    reminders.dispose();
    vi.useRealTimers();
  });

  it('handles distant deadlines, deduplicates notifications and opens the selected task', async () => {
    const day = 86_400_000;
    const item = { ...task, dueDate: Date.now() + 32 * day };
    reminders.onViewTask = vi.fn();
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce(
      t('command.viewTask') as never
    );
    reminders.refreshReminders([item]);
    await vi.advanceTimersByTimeAsync(31 * day - 1);
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    reminders.refreshReminders([item]);
    expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(1);
    expect(reminders.onViewTask).toHaveBeenCalledWith(item);
    await vi.advanceTimersByTimeAsync(day);
    reminders.refreshReminders([item]);
    expect(vscode.window.showErrorMessage).toHaveBeenCalledTimes(1);
    expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(1);
  });

  it('reschedules an edited deadline, then cancels on completion or deletion', () => {
    reminders.refreshReminders([{ ...task, dueDate: Date.now() + 3000 }]);
    const revised = { ...task, dueDate: Date.now() + 5000 };
    reminders.refreshReminders([revised]);
    expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(2);
    reminders.refreshReminders([{ ...revised, status: 'done' }]);
    vi.advanceTimersByTime(5001);
    expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    reminders.refreshReminders([{ ...task, dueDate: Date.now() + 3000 }]);
    reminders.refreshReminders([]);
    vi.advanceTimersByTime(5001);
    expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
  });
});
