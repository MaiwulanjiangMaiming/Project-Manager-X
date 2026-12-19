import React, { useState, useMemo, useEffect } from 'react';
import {
  Task,
  Project,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  STATUS_COLORS,
  PRIORITY_COLORS,
  LIFECYCLE_COLORS,
} from '../../types';
import { useT } from '../hooks/useT';
import { useDraftSave } from '../hooks/useDraftSave';
import { daysUntil, parseDueDate } from '../../utils/dueDate';
import { DueDateInput, TaskDeadline } from './TaskDeadline';

const PRIORITY_ORDER: TaskPriority[] = ['critical', 'high', 'medium', 'low'];

const PRIORITY_LABEL_KEYS: Record<TaskPriority, string> = {
  critical: 'webview.critical',
  high: 'webview.high',
  medium: 'webview.medium',
  low: 'webview.low',
};

const STATUS_LABEL_KEYS: Record<TaskStatus, string> = {
  backlog: 'webview.backlog',
  todo: 'webview.todo',
  in_progress: 'webview.inProgress',
  review: 'webview.review',
  done: 'webview.done',
  blocked: 'webview.blocked',
  cancelled: 'webview.cancelled',
};

const ALL_STATUSES: TaskStatus[] = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
  'blocked',
  'cancelled',
];

const CATEGORY_EMOJI: Record<TaskCategory, string> = {
  bug: '🐛',
  feature: '✨',
  refactor: '🔧',
  docs: '📄',
  research: '🔬',
  chore: '🧹',
  experiment: '🧪',
};

interface GlobalTaskViewProps {
  tasks: Task[];
  projects: Project[];
  onBack: () => void;
  onCreateTask: (
    projectId: string,
    title: string,
    category: TaskCategory,
    priority: TaskPriority,
    dueDate?: number
  ) => Promise<void>;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onBatchDeleteTasks: (taskIds: string[]) => void;
  onBatchUpdateTaskStatus: (taskIds: string[], status: TaskStatus) => void;
}

type FilterMode = 'all' | 'today' | 'blocked' | 'in_progress';

export default function GlobalTaskView({
  tasks,
  projects,
  onBack,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onBatchDeleteTasks,
  onBatchUpdateTaskStatus,
}: GlobalTaskViewProps) {
  const t = useT();
  const [activeFilter, setActiveFilter] = useState<FilterMode>('all');
  const [statusDropdownTaskId, setStatusDropdownTaskId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const { save, saving, error, clearError } = useDraftSave();
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const timer = setTimeout(() => setToday(new Date()), tomorrow.getTime() - Date.now());
    return () => clearTimeout(timer);
  }, [today]);
  const [newCategory, setNewCategory] = useState<TaskCategory>('feature');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newProjectId, setNewProjectId] = useState<string>(projects[0]?.id ?? '');
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selection, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [batchStatusDropdownOpen, setBatchStatusDropdownOpen] = useState(false);

  useEffect(() => {
    setNewProjectId((prev) => {
      if (projects.length === 0) return '';
      if (prev && projects.some((p) => p.id === prev)) return prev;
      return projects[0].id;
    });
  }, [projects]);

  const projectMap = useMemo(() => {
    const map = new Map<string, Project>();
    for (const p of projects) {
      map.set(p.id, p);
    }
    return map;
  }, [projects]);

  const filteredTasks = useMemo(() => {
    switch (activeFilter) {
      case 'today':
        return tasks.filter((t) => t.dueDate != null && daysUntil(t.dueDate, today) === 0);
      case 'blocked':
        return tasks.filter((t) => t.status === 'blocked');
      case 'in_progress':
        return tasks.filter((t) => t.status === 'in_progress');
      default:
        return tasks;
    }
  }, [tasks, activeFilter, today]);

  // A refresh can change the result set, even if the user didn't touch the filters.
  const selectedTaskIds = useMemo(
    () => new Set(filteredTasks.filter((task) => selection.has(task.id)).map((task) => task.id)),
    [filteredTasks, selection]
  );

  const groupedByPriority = useMemo(() => {
    const groups = new Map<TaskPriority, Task[]>();
    for (const priority of PRIORITY_ORDER) {
      groups.set(priority, []);
    }
    for (const task of filteredTasks) {
      groups.get(task.priority)?.push(task);
    }
    return groups;
  }, [filteredTasks]);

  const handleStatusChange = (task: Task, newStatus: TaskStatus) => {
    onUpdateTask({ ...task, status: newStatus, updatedAt: Date.now() });
    setStatusDropdownTaskId(null);
  };

  const handleCreateTask = async () => {
    if (newTitle.trim() && newProjectId) {
      const ok = await save(() =>
        onCreateTask(newProjectId, newTitle.trim(), newCategory, newPriority, parseDueDate(dueDate))
      );
      if (!ok) return;
      setDueDate('');
      setNewTitle('');
      setShowCreateForm(false);
    }
  };

  const formatDueDate = (timestamp?: number) => {
    if (timestamp == null) return null;
    const days = daysUntil(timestamp, today);
    if (days < 0) return t('webview.global.overdue', Math.abs(days));
    if (days === 0) return t('webview.global.dueToday');
    if (days === 1) return t('webview.global.dueTomorrow');
    if (days <= 7) return t('webview.global.dueIn', days);
    return new Date(timestamp).toLocaleDateString();
  };

  const isOverdue = (task: Task) => {
    return (
      task.dueDate != null &&
      task.dueDate < Date.now() &&
      task.status !== 'done' &&
      task.status !== 'cancelled'
    );
  };

  const toggleSelectMode = () => {
    setIsSelectMode((prev) => !prev);
    setSelectedTaskIds(new Set());
    setBatchStatusDropdownOpen(false);
  };

  const toggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) {
        next.delete(taskId);
      } else {
        next.add(taskId);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelectedTaskIds(new Set(filteredTasks.map((t) => t.id)));
  };

  const deselectAll = () => {
    setSelectedTaskIds(new Set());
  };

  const handleBatchDelete = () => {
    if (selectedTaskIds.size > 0) {
      onBatchDeleteTasks(Array.from(selectedTaskIds));
      setSelectedTaskIds(new Set());
    }
  };

  const handleBatchStatusChange = (status: TaskStatus) => {
    if (selectedTaskIds.size > 0) {
      onBatchUpdateTaskStatus(Array.from(selectedTaskIds), status);
      deselectAll();
      setBatchStatusDropdownOpen(false);
    }
  };

  return (
    <div className="global-task-view">
      <div className="detail-header">
        <div className="detail-header-top">
          <button
            className="back-btn"
            onClick={onBack}
            data-tip={t('webview.detail.backToProjects')}
          >
            <svg viewBox="0 0 16 16" fill="currentColor">
              <path d="M7.78 12.53a.75.75 0 01-1.06 0L2.47 8.28a.75.75 0 010-1.06l4.25-4.25a.75.75 0 011.06 1.06L4.81 7h7.44a.75.75 0 010 1.5H4.81l2.97 2.97a.75.75 0 010 1.06z" />
            </svg>
          </button>
          <div className="detail-title">
            <h3>{t('webview.global.allTasks')}</h3>
          </div>
          <div className="detail-header-actions">
            <button
              className={`manage-toggle-btn ${isSelectMode ? 'active' : ''}`}
              onClick={toggleSelectMode}
              data-tip={isSelectMode ? t('webview.task.exitManage') : t('webview.task.manageTasks')}
            >
              <svg viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 1.5a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM0 8a8 8 0 1116 0A8 8 0 010 8zm6.5-.25A.75.75 0 017.25 7h1a.75.75 0 01.75.75v2.75h.25a.75.75 0 010 1.5h-2a.75.75 0 010-1.5h.25v-2h-.25a.75.75 0 01-.75-.75zM8 6a1 1 0 100-2 1 1 0 000 2z" />
              </svg>
              {isSelectMode ? t('webview.task.doneBtn') : t('webview.task.manageBtn')}
            </button>
            <button
              className="open-project-btn"
              disabled={saving}
              onClick={() => setShowCreateForm(!showCreateForm)}
              data-tip={t('webview.global.createTaskTip')}
            >
              <svg viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 2a.75.75 0 01.75.75v4.5h4.5a.75.75 0 010 1.5h-4.5v4.5a.75.75 0 01-1.5 0v-4.5h-4.5a.75.75 0 010-1.5h4.5v-4.5A.75.75 0 018 2z" />
              </svg>
            </button>
          </div>
        </div>
        <div className="detail-header-bottom">
          <span className="detail-path">
            {t('webview.global.tasksAcross', filteredTasks.length, projects.length)}
          </span>
        </div>
      </div>

      {isSelectMode && (
        <div className="batch-action-bar">
          <div className="batch-action-left">
            <button
              className="batch-action-btn"
              onClick={selectAll}
              data-tip={t('webview.task.selectAllTasksTip')}
            >
              {t('webview.task.selectAll')}
            </button>
            <button
              className="batch-action-btn"
              onClick={deselectAll}
              data-tip={t('webview.task.deselectAllTasksTip')}
            >
              {t('webview.task.deselectAll')}
            </button>
            <span className="batch-selected-badge">
              {t('webview.task.selected', selectedTaskIds.size)}
            </span>
          </div>
          <div className="batch-action-right">
            <div className="batch-status-dropdown-wrapper">
              <button
                className="batch-action-btn batch-status-btn"
                onClick={() => setBatchStatusDropdownOpen((prev) => !prev)}
                disabled={selectedTaskIds.size === 0}
                data-tip={t('webview.task.setStatusTip')}
              >
                {t('webview.task.setStatus')}
              </button>
              {batchStatusDropdownOpen && selectedTaskIds.size > 0 && (
                <div className="batch-status-dropdown">
                  {ALL_STATUSES.map((s) => (
                    <button
                      key={s}
                      className="batch-status-option"
                      style={{ color: STATUS_COLORS[s] }}
                      onClick={() => handleBatchStatusChange(s)}
                    >
                      <span className="group-dot" style={{ backgroundColor: STATUS_COLORS[s] }} />
                      {t(STATUS_LABEL_KEYS[s])}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              className="batch-action-btn batch-delete-btn"
              onClick={handleBatchDelete}
              disabled={selectedTaskIds.size === 0}
              data-tip={t('webview.task.deleteSelectedTip')}
            >
              {t('webview.deleteSelected')}
            </button>
          </div>
        </div>
      )}

      {showCreateForm && (
        <fieldset className="global-task-create-form" disabled={saving}>
          <div className="create-form-row">
            <select
              className="create-form-select"
              value={newProjectId}
              onChange={(e) => setNewProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              className="todo-input"
              placeholder={t('webview.titlePlaceholder')}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateTask()}
              autoFocus
            />
          </div>
          <div className="create-form-row">
            <select
              className="create-form-select"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
            >
              {(
                [
                  'bug',
                  'feature',
                  'refactor',
                  'docs',
                  'research',
                  'chore',
                  'experiment',
                ] as TaskCategory[]
              ).map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_EMOJI[c]} {t(`webview.category.${c}`)}
                </option>
              ))}
            </select>
            <select
              className="create-form-select"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
            >
              {PRIORITY_ORDER.map((p) => (
                <option key={p} value={p}>
                  {t(PRIORITY_LABEL_KEYS[p])}
                </option>
              ))}
            </select>
          </div>
          <DueDateInput value={dueDate} onChange={setDueDate} />
          {error && (
            <p className="draft-error" role="alert">
              {error}
            </p>
          )}
          <div className="create-form-row">
            <button className="btn-primary" onClick={handleCreateTask}>
              {t('webview.task.create')}
            </button>
            <button
              className="btn-secondary"
              onClick={() => {
                setShowCreateForm(false);
                setNewTitle('');
                setDueDate('');
                clearError();
              }}
            >
              {t('webview.detail.cancel')}
            </button>
          </div>
        </fieldset>
      )}

      <div className="global-task-filters">
        {[
          { key: 'all' as FilterMode, label: t('webview.global.filterAll') },
          { key: 'today' as FilterMode, label: t('webview.global.filterToday') },
          { key: 'blocked' as FilterMode, label: t('webview.global.filterBlocked') },
          { key: 'in_progress' as FilterMode, label: t('webview.global.filterInProgress') },
        ].map((f) => (
          <button
            key={f.key}
            className={`detail-tab ${activeFilter === f.key ? 'active' : ''}`}
            onClick={() => {
              if (activeFilter === f.key) return;
              deselectAll();
              setStatusDropdownTaskId(null);
              setBatchStatusDropdownOpen(false);
              setActiveFilter(f.key);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="global-task-content">
        {filteredTasks.length === 0 ? (
          <div className="empty-section">
            <p>{t('webview.global.noTasksFilter')}</p>
          </div>
        ) : (
          PRIORITY_ORDER.map((priority) => {
            const group = groupedByPriority.get(priority);
            if (!group || group.length === 0) return null;
            return (
              <div key={priority} className="global-task-priority-group">
                <div className="project-group-header" style={{ color: PRIORITY_COLORS[priority] }}>
                  <span
                    className="group-dot"
                    style={{ backgroundColor: PRIORITY_COLORS[priority] }}
                  />
                  {t(PRIORITY_LABEL_KEYS[priority])}
                  <span
                    className="group-count"
                    data-tip={t(
                      'webview.task.countTip',
                      group.length,
                      group.length !== 1 ? 's' : ''
                    )}
                  >
                    {group.length}
                  </span>
                </div>
                <div className="global-task-list">
                  {group.map((task) => {
                    const project = projectMap.get(task.projectId);
                    const dropdownOpen = statusDropdownTaskId === task.id;
                    const isSelected = selectedTaskIds.has(task.id);
                    return (
                      <div
                        key={task.id}
                        className={`global-task-item ${isOverdue(task) ? 'overdue' : ''} ${task.status === 'done' ? 'completed' : ''} ${isSelectMode && isSelected ? 'selected' : ''}`}
                        onClick={isSelectMode ? () => toggleTaskSelection(task.id) : undefined}
                        style={isSelectMode ? { cursor: 'pointer' } : undefined}
                      >
                        {isSelectMode && (
                          <div
                            className="global-task-checkbox"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div
                              className={`custom-checkbox ${isSelected ? 'checked' : ''}`}
                              onClick={() => toggleTaskSelection(task.id)}
                            >
                              {isSelected && (
                                <svg viewBox="0 0 16 16" fill="currentColor" width="10" height="10">
                                  <path d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z" />
                                </svg>
                              )}
                            </div>
                          </div>
                        )}
                        <div
                          className="global-task-priority-indicator"
                          style={{ backgroundColor: PRIORITY_COLORS[task.priority] }}
                        />
                        <div className="global-task-body">
                          <div className="global-task-top-row">
                            <span
                              className="global-task-project-badge"
                              style={{
                                backgroundColor:
                                  (project ? LIFECYCLE_COLORS[project.lifecycle] : '#858585') +
                                  '22',
                                color: project ? LIFECYCLE_COLORS[project.lifecycle] : '#858585',
                              }}
                            >
                              {project?.name ?? t('webview.global.unknown')}
                            </span>
                            <span className="global-task-title">{task.title}</span>
                          </div>
                          <div className="global-task-badges">
                            <span
                              className="global-task-category-badge"
                              style={{
                                backgroundColor: STATUS_COLORS[task.status] + '22',
                                color: STATUS_COLORS[task.status],
                              }}
                            >
                              {CATEGORY_EMOJI[task.category]}{' '}
                              {t(`webview.category.${task.category}`)}
                            </span>
                            {isSelectMode ? (
                              <span className="global-task-due">{formatDueDate(task.dueDate)}</span>
                            ) : (
                              <TaskDeadline
                                task={task}
                                onUpdate={onUpdateTask}
                                label={formatDueDate(task.dueDate)}
                              />
                            )}
                          </div>
                        </div>
                        <div className="global-task-status-area">
                          <button
                            className="global-task-status-btn"
                            style={{
                              backgroundColor: STATUS_COLORS[task.status] + '33',
                              color: STATUS_COLORS[task.status],
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setStatusDropdownTaskId(dropdownOpen ? null : task.id);
                            }}
                            data-tip={t(
                              'webview.task.changeStatusTip',
                              t(STATUS_LABEL_KEYS[task.status])
                            )}
                          >
                            {t(STATUS_LABEL_KEYS[task.status])}
                          </button>
                          {dropdownOpen && (
                            <div className="global-task-status-dropdown">
                              {ALL_STATUSES.map((s) => (
                                <button
                                  key={s}
                                  className={`global-task-status-option ${s === task.status ? 'current' : ''}`}
                                  style={{ color: STATUS_COLORS[s] }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStatusChange(task, s);
                                  }}
                                >
                                  <span
                                    className="group-dot"
                                    style={{ backgroundColor: STATUS_COLORS[s] }}
                                  />
                                  {t(STATUS_LABEL_KEYS[s])}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          className="global-task-delete-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTask(task.id);
                          }}
                          data-tip={t('webview.global.deleteTaskTip')}
                        >
                          <svg viewBox="0 0 16 16" fill="currentColor">
                            <path d="M4.646 4.646a.5.5 0 01.708 0L8 7.293l2.646-2.647a.5.5 0 01.708.708L8.707 8l2.647 2.646a.5.5 0 01-.708.708L8 8.707l-2.646 2.647a.5.5 0 01-.708-.708L7.293 8 4.646 5.354a.5.5 0 010-.708z" />
                          </svg>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
