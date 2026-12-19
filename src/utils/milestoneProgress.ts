import type { Milestone, Task } from '../types';

/** Derive totals without mutating the cached milestone or counting stale or foreign links. */
export function withMilestoneProgress(milestone: Milestone, tasks: Task[]): Milestone {
  const linked = new Set(milestone.taskIds);
  const taskIds: string[] = [];
  let completedTasks = 0;
  for (const task of tasks) {
    if (task.projectId !== milestone.projectId || !linked.delete(task.id)) continue;
    taskIds.push(task.id);
    if (task.status === 'done') completedTasks++;
  }
  const totalTasks = taskIds.length;
  return {
    ...milestone,
    taskIds,
    totalTasks,
    completedTasks,
    progress: totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0,
  };
}
