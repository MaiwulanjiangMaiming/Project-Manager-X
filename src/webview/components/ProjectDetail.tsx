import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Project,
  Task,
  TaskStatus,
  TaskCategory,
  TaskPriority,
  Milestone,
  ChangelogEntry,
  ContextSnapshot,
  Note,
  Tag,
  STATUS_COLORS,
  PRIORITY_COLORS,
  LIFECYCLE_COLORS,
  PROJECT_ICONS,
} from '../../types';
import { useT } from '../hooks/useT';
import { useDraftSave } from '../hooks/useDraftSave';
import { dateInputValue, parseDueDate } from '../../utils/dueDate';
import { withMilestoneProgress } from '../../utils/milestoneProgress';
import { validateNote } from '../../utils/noteValidation';
import { DueDateInput, TaskDeadline } from './TaskDeadline';

type DetailTab = 'overview' | 'tasks' | 'milestones' | 'changelog' | 'notes';

const ALL_STATUSES: TaskStatus[] = [
  'backlog',
  'todo',
  'in_progress',
  'review',
  'done',
  'blocked',
  'cancelled',
];
const ALL_CATEGORIES: TaskCategory[] = [
  'bug',
  'feature',
  'refactor',
  'docs',
  'research',
  'chore',
  'experiment',
];
const ALL_PRIORITIES: TaskPriority[] = ['critical', 'high', 'medium', 'low'];

const STATUS_LABEL_KEYS: Record<TaskStatus, string> = {
  backlog: 'webview.backlog',
  todo: 'webview.todo',
  in_progress: 'webview.inProgress',
  review: 'webview.review',
  done: 'webview.done',
  blocked: 'webview.blocked',
  cancelled: 'webview.cancelled',
};

const PRIORITY_LABEL_KEYS: Record<TaskPriority, string> = {
  critical: 'webview.critical',
  high: 'webview.high',
  medium: 'webview.medium',
  low: 'webview.low',
};

const CATEGORY_LABEL_KEYS: Record<TaskCategory, string> = {
  bug: 'webview.category.bug',
  feature: 'webview.category.feature',
  refactor: 'webview.category.refactor',
  docs: 'webview.category.docs',
  research: 'webview.category.research',
  chore: 'webview.category.chore',
  experiment: 'webview.category.experiment',
};

const LIFECYCLE_LABEL_KEYS: Record<string, string> = {
  idea: 'webview.lifecycle.idea',
  planning: 'webview.lifecycle.planning',
  active: 'webview.lifecycle.active',
  maintenance: 'webview.lifecycle.maintenance',
  archived: 'webview.lifecycle.archived',
};

const MILESTONE_STATUS_LABEL_KEYS: Record<string, string> = {
  upcoming: 'webview.milestone.status.upcoming',
  in_progress: 'webview.milestone.status.in_progress',
  completed: 'webview.milestone.status.completed',
  overdue: 'webview.milestone.status.overdue',
};

interface ProjectDetailProps {
  focusTask?: { projectId: string; taskId: string };
  project: Project;
  tasks: Task[];
  milestones: Milestone[];
  changelog: ChangelogEntry[];
  snapshots: ContextSnapshot[];
  notes: Note[];
  tags: Tag[];
  onBack: () => void;
  onCopyAIContext: (projectId: string) => void;
  onOpenProject: (id: string) => void;
  onUpdateProject: (project: Project) => void;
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
  onCreateMilestone: (
    projectId: string,
    title: string,
    description?: string,
    dueDate?: number,
    taskIds?: string[]
  ) => Promise<void>;
  onUpdateMilestone: (milestone: Milestone) => Promise<void>;
  onDeleteMilestone: (milestoneId: string) => void;
  onCreateChangelog: (projectId: string, version: string, changes: Partial<ChangelogEntry>) => void;
  onDeleteChangelog: (changelogId: string) => void;
  onCreateNote: (projectId: string, title: string, content: string) => Promise<void>;
  onUpdateNote: (note: Note) => Promise<void>;
  onDeleteNote: (noteId: string) => void;
}

export default function ProjectDetail({
  focusTask,
  project,
  tasks,
  milestones,
  changelog,
  snapshots,
  notes,
  tags,
  onBack,
  onCopyAIContext,
  onOpenProject,
  onUpdateProject,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onBatchDeleteTasks,
  onBatchUpdateTaskStatus,
  onCreateMilestone,
  onDeleteMilestone,
  onUpdateMilestone,
  onCreateChangelog,
  onDeleteChangelog,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: ProjectDetailProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  useEffect(() => {
    if (focusTask?.projectId === project.id) setActiveTab('tasks');
  }, [focusTask, project.id]);
  const [showLifecyclePicker, setShowLifecyclePicker] = useState(false);
  const t = useT();

  const projectTasks = useMemo(
    () => tasks.filter((t) => t.projectId === project.id),
    [tasks, project.id]
  );
  const projectMilestones = useMemo(
    () =>
      milestones
        .filter((m) => m.projectId === project.id)
        .map((m) => withMilestoneProgress(m, projectTasks)),
    [milestones, project.id, projectTasks]
  );
  const projectChangelog = useMemo(
    () => changelog.filter((c) => c.projectId === project.id),
    [changelog, project.id]
  );
  const projectSnapshots = useMemo(
    () => snapshots.filter((s) => s.projectId === project.id),
    [snapshots, project.id]
  );
  const projectNotes = useMemo(
    () => notes.filter((n) => n.projectId === project.id),
    [notes, project.id]
  );

  const latestSnapshot = useMemo(
    () =>
      projectSnapshots.length > 0
        ? projectSnapshots.reduce((a, b) => (a.timestamp > b.timestamp ? a : b))
        : null,
    [projectSnapshots]
  );

  const tasksByStatus = useMemo(() => {
    const grouped = {} as Record<TaskStatus, Task[]>;
    for (const s of ALL_STATUSES) {
      grouped[s] = [];
    }
    for (const task of projectTasks) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [projectTasks]);

  const completionRate = useMemo(() => {
    if (projectTasks.length === 0) return 0;
    const done = projectTasks.filter((t) => t.status === 'done').length;
    return Math.round((done / projectTasks.length) * 100);
  }, [projectTasks]);

  const TAB_CONFIG: { key: DetailTab; label: string; count?: number }[] = [
    { key: 'overview', label: t('webview.tab.overview') },
    { key: 'tasks', label: t('webview.tasks'), count: projectTasks.length },
    { key: 'milestones', label: t('webview.milestones'), count: projectMilestones.length },
    { key: 'changelog', label: t('webview.changelog'), count: projectChangelog.length },
    { key: 'notes', label: t('webview.notes'), count: projectNotes.length },
  ];

  const typeInfo = PROJECT_ICONS[project.type] || PROJECT_ICONS.any;
  const lifecycleColor = LIFECYCLE_COLORS[project.lifecycle];

  return (
    <div className="project-detail">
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
            <h3>
              <span className="detail-type-icon" data-tip={typeInfo.label}>
                {typeInfo.paths ? (
                  <svg viewBox={typeInfo.viewBox || '0 0 16 16'} fill="currentColor">
                    {typeInfo.paths.map((d, i) => (
                      <path key={i} d={d} />
                    ))}
                  </svg>
                ) : (
                  typeInfo.icon
                )}
              </span>
              {project.name}
            </h3>
            <div className="detail-badges">
              <span
                className="lifecycle-indicator"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowLifecyclePicker(!showLifecyclePicker);
                }}
                data-tip={t('webview.detail.clickToChangeLifecycle')}
              >
                <span className="lifecycle-dot" style={{ backgroundColor: lifecycleColor }} />
                <span className="lifecycle-text">
                  {t(LIFECYCLE_LABEL_KEYS[project.lifecycle] || project.lifecycle)}
                </span>
                <svg viewBox="0 0 16 16" fill="currentColor" className="lifecycle-chevron">
                  <path d="M4.5 6l3.5 3.5L11.5 6" />
                </svg>
              </span>
              {showLifecyclePicker && (
                <div className="lifecycle-picker" onClick={(e) => e.stopPropagation()}>
                  {(['idea', 'planning', 'active', 'maintenance', 'archived'] as const).map(
                    (lc) => (
                      <button
                        key={lc}
                        className={`lifecycle-option ${project.lifecycle === lc ? 'current' : ''}`}
                        onClick={() => {
                          onUpdateProject({
                            ...project,
                            lifecycle: lc,
                            lifecycleOverride: lc,
                          });
                          setShowLifecyclePicker(false);
                        }}
                      >
                        <span
                          className="lifecycle-dot"
                          style={{ backgroundColor: LIFECYCLE_COLORS[lc] }}
                        />
                        {t(LIFECYCLE_LABEL_KEYS[lc] || lc)}
                      </button>
                    )
                  )}
                </div>
              )}
              {tags
                .filter((t) => project.tags.includes(t.id))
                .map((tag) => (
                  <span
                    key={tag.id}
                    className="detail-tag-badge"
                    style={{
                      backgroundColor: tag.color + '22',
                      color: tag.color,
                      borderColor: tag.color + '55',
                    }}
                    data-tip={t('webview.detail.tagLabel', tag.name)}
                  >
                    <span className="detail-tag-dot" style={{ backgroundColor: tag.color }} />
                    {tag.name}
                  </span>
                ))}
            </div>
          </div>
          <button
            className="open-project-btn"
            onClick={() => onOpenProject(project.id)}
            data-tip={t('webview.detail.openProjectTip')}
          >
            <svg viewBox="0 0 16 16" fill="currentColor">
              <path d="M8.53 3.22a.75.75 0 00-1.06 1.06L10.19 7H2.75a.75.75 0 000 1.5h7.44l-2.97 2.97a.75.75 0 101.06 1.06l4.25-4.25a.75.75 0 000-1.06L8.53 3.22z" />
            </svg>
          </button>
        </div>
        <button className="btn-secondary btn-sm" onClick={() => onCopyAIContext(project.id)}>
          {t('ai.copyContext')}
        </button>
        <div className="detail-header-bottom">
          <span className="detail-path">{project.path}</span>
        </div>
      </div>

      <div className="detail-tabs">
        {TAB_CONFIG.map((tab) => (
          <button
            key={tab.key}
            className={`detail-tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="tab-count" data-tip={String(tab.count)}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="detail-content">
        {activeTab === 'overview' && (
          <OverviewTab
            project={project}
            tasks={projectTasks}
            completionRate={completionRate}
            latestSnapshot={latestSnapshot}
            lifecycleColor={lifecycleColor}
            onUpdateProject={onUpdateProject}
          />
        )}
        {activeTab === 'tasks' && (
          <TasksTab
            project={project}
            focusTask={focusTask}
            tasksByStatus={tasksByStatus}
            onCreateTask={onCreateTask}
            onUpdateTask={onUpdateTask}
            onDeleteTask={onDeleteTask}
            onBatchDeleteTasks={onBatchDeleteTasks}
            onBatchUpdateTaskStatus={onBatchUpdateTaskStatus}
          />
        )}
        {activeTab === 'milestones' && (
          <MilestonesTab
            project={project}
            milestones={projectMilestones}
            tasks={projectTasks}
            onCreateMilestone={onCreateMilestone}
            onDeleteMilestone={onDeleteMilestone}
            onUpdateMilestone={onUpdateMilestone}
          />
        )}
        {activeTab === 'changelog' && (
          <ChangelogTab
            project={project}
            changelog={projectChangelog}
            onCreateChangelog={onCreateChangelog}
            onDeleteChangelog={onDeleteChangelog}
          />
        )}
        {activeTab === 'notes' && (
          <NotesTab
            project={project}
            notes={projectNotes}
            onCreateNote={onCreateNote}
            onUpdateNote={onUpdateNote}
            onDeleteNote={onDeleteNote}
          />
        )}
      </div>
    </div>
  );
}

function OverviewTab({
  project,
  tasks,
  completionRate,
  latestSnapshot,
  lifecycleColor,
  onUpdateProject,
}: {
  project: Project;
  tasks: Task[];
  completionRate: number;
  latestSnapshot: ContextSnapshot | null;
  lifecycleColor: string;
  onUpdateProject: (project: Project) => void;
}) {
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editDescriptionValue, setEditDescriptionValue] = useState('');
  const t = useT();
  const lastActive = project.health?.lastActiveAt || project.lastOpened;
  const statusCounts = useMemo(() => {
    const counts: Partial<Record<TaskStatus, number>> = {};
    for (const t of tasks) {
      counts[t.status] = (counts[t.status] || 0) + 1;
    }
    return counts;
  }, [tasks]);

  return (
    <div className="overview-tab">
      <div className="overview-health">
        <div className="stat-card">
          <span className="stat-value">{tasks.length}</span>
          <span className="stat-label">{t('webview.stat.totalTasks')}</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{completionRate}%</span>
          <span className="stat-label">{t('webview.stat.completion')}</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{statusCounts.in_progress || 0}</span>
          <span className="stat-label">{t('webview.stat.inProgress')}</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{lastActive ? timeAgo(lastActive, t) : '—'}</span>
          <span className="stat-label">{t('webview.stat.lastActive')}</span>
        </div>
      </div>

      <div className="overview-progress">
        <div className="progress-bar-track">
          <div
            className="progress-bar-fill"
            style={{ width: `${completionRate}%`, backgroundColor: lifecycleColor }}
          />
        </div>
      </div>

      {latestSnapshot && (
        <div className="snapshot-card">
          <h4 className="snapshot-title">{t('webview.snapshot.latestContext')}</h4>
          <div className="snapshot-fields">
            {latestSnapshot.lastThought && (
              <div className="snapshot-field">
                <span className="snapshot-label">{t('webview.snapshot.lastThought')}</span>
                <span className="snapshot-value">{latestSnapshot.lastThought}</span>
              </div>
            )}
            {latestSnapshot.nextStep && (
              <div className="snapshot-field">
                <span className="snapshot-label">{t('webview.snapshot.nextStep')}</span>
                <span className="snapshot-value">{latestSnapshot.nextStep}</span>
              </div>
            )}
            {latestSnapshot.activeFile && (
              <div className="snapshot-field">
                <span className="snapshot-label">{t('webview.snapshot.activeFile')}</span>
                <span className="snapshot-value snapshot-file">{latestSnapshot.activeFile}</span>
              </div>
            )}
            {latestSnapshot.gitBranch && (
              <div className="snapshot-field">
                <span className="snapshot-label">{t('webview.snapshot.branch')}</span>
                <span className="snapshot-value">{latestSnapshot.gitBranch}</span>
              </div>
            )}
          </div>
          <span className="snapshot-time">{timeAgo(latestSnapshot.timestamp, t)}</span>
        </div>
      )}

      <div className="overview-description">
        <h4>{t('webview.description')}</h4>
        {isEditingDescription ? (
          <div className="description-editor">
            <textarea
              value={editDescriptionValue}
              onChange={(e) => setEditDescriptionValue(e.target.value)}
              placeholder={t('webview.detail.addDescription')}
              autoFocus
              rows={3}
            />
            <div className="description-editor-actions">
              <button
                className="btn-primary btn-sm"
                onClick={() => {
                  onUpdateProject({
                    ...project,
                    description: editDescriptionValue.trim() || undefined,
                  });
                  setIsEditingDescription(false);
                }}
              >
                {t('webview.detail.save')}
              </button>
              <button
                className="btn-secondary btn-sm"
                onClick={() => {
                  setIsEditingDescription(false);
                  setEditDescriptionValue(project.description || '');
                }}
              >
                {t('webview.detail.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <p
            className="description-display"
            onClick={() => {
              setEditDescriptionValue(project.description || '');
              setIsEditingDescription(true);
            }}
          >
            {project.description || (
              <span className="description-placeholder">
                {t('webview.detail.clickToAddDescription')}
              </span>
            )}
          </p>
        )}
      </div>

      <div className="overview-status-breakdown">
        <h4>{t('webview.detail.taskBreakdown')}</h4>
        <div className="breakdown-bars">
          {ALL_STATUSES.map((status) => {
            const count = statusCounts[status] || 0;
            if (count === 0) return null;
            const pct = tasks.length > 0 ? (count / tasks.length) * 100 : 0;
            return (
              <div key={status} className="breakdown-row">
                <span className="breakdown-label" style={{ color: STATUS_COLORS[status] }}>
                  {t(STATUS_LABEL_KEYS[status])}
                </span>
                <div className="breakdown-bar-track">
                  <div
                    className="breakdown-bar-fill"
                    style={{ width: `${pct}%`, backgroundColor: STATUS_COLORS[status] }}
                  />
                </div>
                <span className="breakdown-count">{count}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TasksTab({
  project,
  focusTask,
  tasksByStatus,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
  onBatchDeleteTasks,
  onBatchUpdateTaskStatus,
}: {
  project: Project;
  focusTask: ProjectDetailProps['focusTask'];
  tasksByStatus: Record<TaskStatus, Task[]>;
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
}) {
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('feature');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [showForm, setShowForm] = useState(false);
  const { save, error, saving, clearError } = useDraftSave();
  const [dueDate, setDueDate] = useState('');
  const focusTarget = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focusTarget.current?.focus();
    focusTarget.current?.scrollIntoView?.({ block: 'center' });
  }, [focusTask]);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [batchStatus, setBatchStatus] = useState<TaskStatus>('todo');
  const t = useT();

  const handleAdd = async () => {
    if (newTitle.trim()) {
      const ok = await save(() =>
        onCreateTask(project.id, newTitle.trim(), newCategory, newPriority, parseDueDate(dueDate))
      );
      if (!ok) return;
      setDueDate('');
      setNewTitle('');
      setShowForm(false);
    }
  };

  const allTaskIds = useMemo(() => {
    const ids: string[] = [];
    for (const status of ALL_STATUSES) {
      for (const task of tasksByStatus[status]) {
        ids.push(task.id);
      }
    }
    return ids;
  }, [tasksByStatus]);

  const toggleSelectMode = () => {
    setIsSelectMode((prev) => !prev);
    setSelectedTaskIds(new Set());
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
    setSelectedTaskIds(new Set(allTaskIds));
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

  const handleBatchStatusChange = () => {
    if (selectedTaskIds.size > 0) {
      onBatchUpdateTaskStatus(Array.from(selectedTaskIds), batchStatus);
      setSelectedTaskIds(new Set());
    }
  };

  const orderedStatuses: TaskStatus[] = [
    'in_progress',
    'todo',
    'backlog',
    'review',
    'blocked',
    'done',
    'cancelled',
  ];

  return (
    <div className="tasks-tab">
      <div className="tasks-toolbar">
        {!showForm ? (
          <button
            className="btn-primary add-entity-btn"
            onClick={() => setShowForm(true)}
            data-tip={t('webview.task.createTaskTip')}
          >
            {t('webview.task.newTask')}
          </button>
        ) : (
          <fieldset className="add-task-form" disabled={saving}>
            <input
              type="text"
              className="task-input"
              placeholder={t('webview.titlePlaceholder')}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              autoFocus
            />
            <div className="task-form-row">
              <select
                className="task-select"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(CATEGORY_LABEL_KEYS[c])}
                  </option>
                ))}
              </select>
              <select
                className="task-select"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
              >
                {ALL_PRIORITIES.map((p) => (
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
            <div className="task-form-actions">
              <button className="btn-primary" onClick={handleAdd}>
                {t('webview.task.create')}
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  setShowForm(false);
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
        <button
          className={`manage-toggle-btn ${isSelectMode ? 'active' : ''}`}
          onClick={toggleSelectMode}
          data-tip={isSelectMode ? t('webview.task.exitManage') : t('webview.task.manageTasks')}
        >
          {isSelectMode ? t('webview.task.doneBtn') : t('webview.task.manageBtn')}
        </button>
      </div>

      {isSelectMode && (
        <div className="batch-action-bar">
          <div className="batch-action-left">
            <button
              className="btn-secondary batch-select-btn"
              onClick={selectedTaskIds.size === allTaskIds.length ? deselectAll : selectAll}
              data-tip={
                selectedTaskIds.size === allTaskIds.length
                  ? t('webview.task.deselectAllTasksTip')
                  : t('webview.task.selectAllTasksTip')
              }
            >
              {selectedTaskIds.size === allTaskIds.length
                ? t('webview.task.deselectAll')
                : t('webview.task.selectAll')}
            </button>
            <span className="batch-selected-count">
              {t('webview.task.selected', selectedTaskIds.size)}
            </span>
          </div>
          <div className="batch-action-right">
            <div className="batch-status-group">
              <select
                className="task-select batch-status-select"
                value={batchStatus}
                onChange={(e) => setBatchStatus(e.target.value as TaskStatus)}
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(STATUS_LABEL_KEYS[s])}
                  </option>
                ))}
              </select>
              <button
                className="btn-primary batch-status-btn"
                onClick={handleBatchStatusChange}
                disabled={selectedTaskIds.size === 0}
                data-tip={t('webview.task.setStatusTip')}
              >
                {t('webview.task.setStatus')}
              </button>
            </div>
            <button
              className="btn-danger batch-delete-btn"
              onClick={handleBatchDelete}
              disabled={selectedTaskIds.size === 0}
              data-tip={t('webview.task.deleteSelectedTip')}
            >
              {t('webview.deleteSelected')}
            </button>
          </div>
        </div>
      )}

      {orderedStatuses.map((status) => {
        const group = tasksByStatus[status];
        if (group.length === 0) return null;
        return (
          <div key={status} className="task-status-group">
            <div className="status-group-header">
              <span className="status-dot" style={{ backgroundColor: STATUS_COLORS[status] }} />
              <span className="status-group-label" style={{ color: STATUS_COLORS[status] }}>
                {t(STATUS_LABEL_KEYS[status])}
              </span>
              <span
                className="status-group-count"
                data-tip={t('webview.task.countTip', group.length, group.length !== 1 ? 's' : '')}
              >
                {group.length}
              </span>
            </div>
            <div className="task-list">
              {group.map((task) => (
                <div
                  key={task.id}
                  className="task-item"
                  tabIndex={-1}
                  ref={focusTask?.taskId === task.id ? focusTarget : undefined}
                >
                  <div className="task-main">
                    {isSelectMode && (
                      <input
                        type="checkbox"
                        className="task-checkbox"
                        checked={selectedTaskIds.has(task.id)}
                        onChange={() => toggleTaskSelection(task.id)}
                      />
                    )}
                    <span className="task-title">{task.title}</span>
                    <span
                      className="task-badge"
                      style={{
                        backgroundColor: PRIORITY_COLORS[task.priority] + '33',
                        color: PRIORITY_COLORS[task.priority],
                      }}
                      data-tip={t(
                        'webview.task.priorityTip',
                        t(PRIORITY_LABEL_KEYS[task.priority])
                      )}
                    >
                      {t(PRIORITY_LABEL_KEYS[task.priority])}
                    </span>
                    <span
                      className="task-badge task-category-badge"
                      data-tip={t(
                        'webview.task.categoryTip',
                        t(CATEGORY_LABEL_KEYS[task.category])
                      )}
                    >
                      {t(CATEGORY_LABEL_KEYS[task.category])}
                    </span>
                  </div>
                  <div className="task-actions">
                    <div className="status-dropdown-wrapper">
                      <button
                        className="status-toggle-btn"
                        style={{
                          borderColor: STATUS_COLORS[task.status],
                          color: STATUS_COLORS[task.status],
                        }}
                        onClick={() => setOpenDropdown(openDropdown === task.id ? null : task.id)}
                        data-tip={t(
                          'webview.task.changeStatusTip',
                          t(STATUS_LABEL_KEYS[task.status])
                        )}
                      >
                        {t(STATUS_LABEL_KEYS[task.status])}
                      </button>
                      {openDropdown === task.id && (
                        <div className="status-dropdown">
                          {ALL_STATUSES.map((s) => (
                            <button
                              key={s}
                              className={`status-option ${s === task.status ? 'current' : ''}`}
                              style={{ color: STATUS_COLORS[s] }}
                              onClick={() => {
                                onUpdateTask({ ...task, status: s });
                                setOpenDropdown(null);
                              }}
                            >
                              <span
                                className="status-dot"
                                style={{ backgroundColor: STATUS_COLORS[s] }}
                              />
                              {t(STATUS_LABEL_KEYS[s])}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      className="task-delete-btn"
                      onClick={() => onDeleteTask(task.id)}
                      data-tip={t('webview.task.deleteTip')}
                    >
                      <svg viewBox="0 0 16 16" fill="currentColor">
                        <path d="M8 0C3.58 0 0 3.58 0 8C0 12.42 3.58 16 8 16C12.42 16 16 12.42 16 8C16 3.58 12.42 0 8 0ZM11.71 10.29L10.29 11.71L8 9.41L5.71 11.71L4.29 10.29L6.59 8L4.29 5.71L5.71 4.29L8 6.59L10.29 4.29L11.71 5.71L9.41 8L11.71 10.29Z" />
                      </svg>
                    </button>
                  </div>
                  {!isSelectMode && (
                    <div className="task-deadline-row">
                      <TaskDeadline task={task} onUpdate={onUpdateTask} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}

      {orderedStatuses.every((s) => tasksByStatus[s].length === 0) && (
        <div className="empty-section">
          <p>{t('webview.task.noTasksCreate')}</p>
        </div>
      )}
    </div>
  );
}

function MilestoneEditor({
  tasks,
  milestone,
  onSave,
  onClose,
}: {
  tasks: Task[];
  milestone?: Milestone;
  onSave: (
    title: string,
    description: string,
    dueDate: number | undefined,
    taskIds: string[]
  ) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState(milestone?.title ?? '');
  const [description, setDescription] = useState(milestone?.description ?? '');
  const [dueDate, setDueDate] = useState(dateInputValue(milestone?.dueDate));
  const [taskIds, setTaskIds] = useState(milestone?.taskIds ?? []);
  const { save, error, saving } = useDraftSave();
  const handleSave = async () => {
    const due =
      dueDate === dateInputValue(milestone?.dueDate) ? milestone?.dueDate : parseDueDate(dueDate);
    if (await save(() => onSave(title.trim(), description.trim(), due, taskIds))) onClose();
  };
  return (
    <fieldset className="add-milestone-form" disabled={saving}>
      <input
        type="text"
        className="task-input"
        placeholder={t('webview.milestone.titlePlaceholder')}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
      />
      <textarea
        className="note-textarea"
        placeholder={t('webview.milestone.descPlaceholder')}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
      />
      <DueDateInput value={dueDate} onChange={setDueDate} />
      {tasks.length > 0 && (
        <fieldset className="milestone-task-links">
          <legend>{t('webview.milestone.linkTasks')}</legend>
          {tasks.map((task) => (
            <label key={task.id}>
              <input
                type="checkbox"
                checked={taskIds.includes(task.id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setTaskIds((ids) =>
                    checked ? [...ids, task.id] : ids.filter((id) => id !== task.id)
                  );
                }}
              />
              <span>{task.title}</span>
            </label>
          ))}
        </fieldset>
      )}
      {error && (
        <p className="draft-error" role="alert">
          {error}
        </p>
      )}
      <div className="task-form-actions">
        <button className="btn-primary" disabled={!title.trim()} onClick={handleSave}>
          {t(milestone ? 'webview.detail.save' : 'webview.task.create')}
        </button>
        <button className="btn-secondary" onClick={onClose}>
          {t('webview.detail.cancel')}
        </button>
      </div>
    </fieldset>
  );
}

function MilestonesTab({
  project,
  milestones,
  tasks,
  onCreateMilestone,
  onDeleteMilestone,
  onUpdateMilestone,
}: {
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
  onCreateMilestone: (
    projectId: string,
    title: string,
    description?: string,
    dueDate?: number,
    taskIds?: string[]
  ) => Promise<void>;
  onDeleteMilestone: (milestoneId: string) => void;
  onUpdateMilestone: (milestone: Milestone) => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState('');
  const t = useT();

  return (
    <div className="milestones-tab">
      {!showForm ? (
        <button
          className="btn-primary add-entity-btn"
          onClick={() => setShowForm(true)}
          disabled={!!editingId}
          data-tip={t('webview.milestone.createTip')}
        >
          {t('webview.milestone.new')}
        </button>
      ) : (
        <MilestoneEditor
          tasks={tasks}
          onSave={(...args) => onCreateMilestone(project.id, ...args)}
          onClose={() => setShowForm(false)}
        />
      )}

      {statusError && (
        <p className="draft-error" role="alert">
          {statusError}
        </p>
      )}
      {milestones.length === 0 ? (
        <div className="empty-section">
          <p>{t('webview.milestone.noMilestonesCreate')}</p>
        </div>
      ) : (
        <div className="milestones-list">
          {milestones.map((ms) =>
            editingId === ms.id ? (
              <MilestoneEditor
                key={ms.id}
                milestone={ms}
                tasks={tasks}
                onSave={(title, description, dueDate, taskIds) =>
                  onUpdateMilestone({ ...ms, title, description, dueDate, taskIds })
                }
                onClose={() => setEditingId(null)}
              />
            ) : (
              <div key={ms.id} className="milestone-item">
                <div className="milestone-header">
                  <span className={`milestone-status-dot ${ms.status}`} />
                  <h4 className="milestone-title">{ms.title}</h4>
                  <button
                    className="milestone-status-badge"
                    data-tip={t(
                      'webview.milestone.statusTip',
                      t(MILESTONE_STATUS_LABEL_KEYS[ms.status] || ms.status)
                    )}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      const statusCycle: Milestone['status'][] = [
                        'upcoming',
                        'in_progress',
                        'completed',
                        'overdue',
                      ];
                      const nextIdx = (statusCycle.indexOf(ms.status) + 1) % statusCycle.length;
                      setStatusError('');
                      onUpdateMilestone({ ...ms, status: statusCycle[nextIdx] }).catch((error) => {
                        setStatusError(String(error));
                      });
                    }}
                  >
                    {t(MILESTONE_STATUS_LABEL_KEYS[ms.status] || ms.status)}
                  </button>
                  <button
                    className="task-delete-btn"
                    onClick={() => onDeleteMilestone(ms.id)}
                    data-tip={t('webview.milestone.deleteTip')}
                  >
                    <svg viewBox="0 0 16 16" fill="currentColor">
                      <path d="M8 0C3.58 0 0 3.58 0 8C0 12.42 3.58 16 8 16C12.42 16 16 12.42 16 8C16 3.58 12.42 0 8 0ZM11.71 10.29L10.29 11.71L8 9.41L5.71 11.71L4.29 10.29L6.59 8L4.29 5.71L5.71 4.29L8 6.59L10.29 4.29L11.71 5.71L9.41 8L11.71 10.29Z" />
                    </svg>
                  </button>
                </div>
                {ms.description && <p className="milestone-desc">{ms.description}</p>}
                <div className="milestone-progress">
                  <div className="progress-bar-track">
                    <div className="progress-bar-fill" style={{ width: `${ms.progress}%` }} />
                  </div>
                  <span className="progress-label">
                    {t('webview.milestone.tasksProgress', ms.completedTasks, ms.totalTasks)}
                  </span>
                </div>
                <div className="milestone-meta">
                  <span className="milestone-linked">
                    {t('webview.milestone.linkedTasks', ms.taskIds.length)}
                  </span>
                  <button
                    className="milestone-edit"
                    disabled={showForm || !!editingId}
                    onClick={() => setEditingId(ms.id)}
                  >
                    {t('webview.milestone.edit')}
                  </button>
                  {ms.dueDate != null && (
                    <span className="milestone-due">
                      {t('webview.milestone.due', new Date(ms.dueDate).toLocaleDateString())}
                    </span>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

function ChangelogTab({
  project,
  changelog,
  onCreateChangelog,
  onDeleteChangelog,
}: {
  project: Project;
  changelog: ChangelogEntry[];
  onCreateChangelog: (projectId: string, version: string, changes: Partial<ChangelogEntry>) => void;
  onDeleteChangelog: (changelogId: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [version, setVersion] = useState('');
  const [addedText, setAddedText] = useState('');
  const [changedText, setChangedText] = useState('');
  const [fixedText, setFixedText] = useState('');
  const [removedText, setRemovedText] = useState('');
  const [changelogNotes, setChangelogNotes] = useState('');
  const t = useT();

  const handleAdd = () => {
    if (version.trim()) {
      const changes: Partial<ChangelogEntry> = {};
      if (addedText.trim()) changes.added = addedText.trim().split('\n').filter(Boolean);
      if (changedText.trim()) changes.changed = changedText.trim().split('\n').filter(Boolean);
      if (fixedText.trim()) changes.fixed = fixedText.trim().split('\n').filter(Boolean);
      if (removedText.trim()) changes.removed = removedText.trim().split('\n').filter(Boolean);
      if (changelogNotes.trim()) changes.notes = changelogNotes.trim();
      onCreateChangelog(project.id, version.trim(), changes);
      setVersion('');
      setAddedText('');
      setChangedText('');
      setFixedText('');
      setRemovedText('');
      setChangelogNotes('');
      setShowForm(false);
    }
  };

  const sorted = useMemo(() => [...changelog].sort((a, b) => b.date - a.date), [changelog]);

  return (
    <div className="changelog-tab">
      {!showForm ? (
        <button
          className="btn-primary add-entity-btn"
          onClick={() => setShowForm(true)}
          data-tip={t('webview.changelog.createTip')}
        >
          {t('webview.changelog.new')}
        </button>
      ) : (
        <div className="add-changelog-form">
          <input
            type="text"
            className="task-input"
            placeholder={t('webview.changelog.versionPlaceholder')}
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            autoFocus
          />
          <textarea
            className="note-textarea"
            placeholder={t('webview.changelog.addedPlaceholder')}
            value={addedText}
            onChange={(e) => setAddedText(e.target.value)}
            rows={2}
          />
          <textarea
            className="note-textarea"
            placeholder={t('webview.changelog.changedPlaceholder')}
            value={changedText}
            onChange={(e) => setChangedText(e.target.value)}
            rows={2}
          />
          <textarea
            className="note-textarea"
            placeholder={t('webview.changelog.fixedPlaceholder')}
            value={fixedText}
            onChange={(e) => setFixedText(e.target.value)}
            rows={2}
          />
          <textarea
            className="note-textarea"
            placeholder={t('webview.changelog.removedPlaceholder')}
            value={removedText}
            onChange={(e) => setRemovedText(e.target.value)}
            rows={2}
          />
          <textarea
            className="note-textarea"
            placeholder={t('webview.changelog.notesPlaceholder')}
            value={changelogNotes}
            onChange={(e) => setChangelogNotes(e.target.value)}
            rows={2}
          />
          <div className="task-form-actions">
            <button className="btn-primary" onClick={handleAdd}>
              {t('webview.task.create')}
            </button>
            <button
              className="btn-secondary"
              onClick={() => {
                setShowForm(false);
                setVersion('');
                setAddedText('');
                setChangedText('');
                setFixedText('');
                setRemovedText('');
                setChangelogNotes('');
              }}
            >
              {t('webview.detail.cancel')}
            </button>
          </div>
        </div>
      )}

      {sorted.length === 0 ? (
        <div className="empty-section">
          <p>{t('webview.changelog.noEntriesCreate')}</p>
        </div>
      ) : (
        <div className="changelog-list">
          {sorted.map((entry) => (
            <div key={entry.id} className="changelog-item">
              <div className="changelog-header">
                {entry.version && (
                  <span
                    className="changelog-version"
                    data-tip={t('webview.changelog.versionTip', entry.version)}
                  >
                    {entry.version}
                  </span>
                )}
                <span className="changelog-date" data-tip={new Date(entry.date).toLocaleString()}>
                  {new Date(entry.date).toLocaleDateString()}
                </span>
                <button
                  className="task-delete-btn"
                  onClick={() => onDeleteChangelog(entry.id)}
                  data-tip={t('webview.changelog.deleteTip')}
                >
                  <svg viewBox="0 0 16 16" fill="currentColor">
                    <path d="M8 0C3.58 0 0 3.58 0 8C0 12.42 3.58 16 8 16C12.42 16 16 12.42 16 8C16 3.58 12.42 0 8 0ZM11.71 10.29L10.29 11.71L8 9.41L5.71 11.71L4.29 10.29L6.59 8L4.29 5.71L5.71 4.29L8 6.59L10.29 4.29L11.71 5.71L9.41 8L11.71 10.29Z" />
                  </svg>
                </button>
              </div>
              <div className="changelog-sections">
                {entry.added && entry.added.length > 0 && (
                  <div className="changelog-section">
                    <span className="section-label section-added">
                      {t('webview.changelog.added')}
                    </span>
                    <ul className="section-list">
                      {entry.added.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.changed && entry.changed.length > 0 && (
                  <div className="changelog-section">
                    <span className="section-label section-changed">
                      {t('webview.changelog.changed')}
                    </span>
                    <ul className="section-list">
                      {entry.changed.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.fixed && entry.fixed.length > 0 && (
                  <div className="changelog-section">
                    <span className="section-label section-fixed">
                      {t('webview.changelog.fixed')}
                    </span>
                    <ul className="section-list">
                      {entry.fixed.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.removed && entry.removed.length > 0 && (
                  <div className="changelog-section">
                    <span className="section-label section-removed">
                      {t('webview.changelog.removed')}
                    </span>
                    <ul className="section-list">
                      {entry.removed.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.notes && <p className="changelog-notes">{entry.notes}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NotesTab({
  project,
  notes,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: {
  project: Project;
  notes: Note[];
  onCreateNote: (projectId: string, title: string, content: string) => Promise<void>;
  onUpdateNote: (note: Note) => Promise<void>;
  onDeleteNote: (noteId: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const t = useT();

  const { save, saving, error, clearError } = useDraftSave();

  const handleAdd = async () => {
    const ok = await save(
      () => onCreateNote(project.id, newTitle.trim(), newContent),
      validateNote(newTitle, newContent, t)
    );
    if (!ok) return;
    setNewTitle('');
    setNewContent('');
    setShowForm(false);
  };

  return (
    <div className="notes-tab">
      {!showForm ? (
        <button
          className="btn-primary add-entity-btn"
          disabled={!!editingNote}
          onClick={() => setShowForm(true)}
          data-tip={t('webview.note.createTip')}
        >
          {t('webview.note.new')}
        </button>
      ) : (
        <fieldset className="note-form" disabled={saving}>
          <input
            type="text"
            className="note-input"
            placeholder={t('webview.note.titlePlaceholder')}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            autoFocus
          />
          <textarea
            className="note-textarea"
            placeholder={t('webview.note.contentPlaceholder')}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            rows={4}
          />
          {error && (
            <p className="draft-error" role="alert">
              {error}
            </p>
          )}
          <div className="note-form-actions">
            <button className="btn-primary" onClick={handleAdd}>
              {t('webview.note.saveTip')}
            </button>
            <button
              className="btn-secondary"
              onClick={() => {
                clearError();
                setShowForm(false);
                setNewTitle('');
                setNewContent('');
              }}
            >
              {t('webview.detail.cancel')}
            </button>
          </div>
        </fieldset>
      )}

      {notes.length === 0 ? (
        <div className="empty-section">
          <p>{t('webview.note.noNotesCreate')}</p>
        </div>
      ) : (
        <div className="notes-list">
          {notes.map((note) => (
            <div key={note.id} className="note-item">
              <div className="note-header">
                <h4 className="note-title">{note.title}</h4>
                <div className="note-actions">
                  <button
                    className="note-action-btn"
                    disabled={saving || showForm || (!!editingNote && editingNote !== note.id)}
                    aria-label={t(
                      editingNote === note.id ? 'webview.note.saveTip' : 'webview.note.editTip'
                    )}
                    onClick={async () => {
                      if (editingNote === note.id) {
                        const ok = await save(
                          () => onUpdateNote({ ...note, content: editContent }),
                          validateNote(note.title, editContent, t)
                        );
                        if (ok) setEditingNote(null);
                      } else {
                        setEditingNote(note.id);
                        setEditContent(note.content);
                      }
                    }}
                    data-tip={
                      editingNote === note.id
                        ? t('webview.note.saveTip')
                        : t('webview.note.editTip')
                    }
                  >
                    {editingNote === note.id ? (
                      <svg viewBox="0 0 16 16" fill="currentColor">
                        <path d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 16 16" fill="currentColor">
                        <path d="M11.013 1.427a1.75 1.75 0 012.474 0l1.086 1.086a1.75 1.75 0 010 2.474l-8.61 8.61c-.21.21-.47.364-.756.445l-3.251.93a.75.75 0 01-.927-.928l.929-3.25c.081-.286.235-.547.445-.758l8.61-8.61zm1.414 1.06a.25.25 0 00-.354 0L10.811 3.75l1.439 1.44 1.263-1.263a.25.25 0 000-.354l-1.086-1.086zM11.189 6.25L9.75 4.81l-6.286 6.287a.25.25 0 00-.067.108l-.97 3.394 3.394-.97a.249.249 0 00.108-.067L11.19 6.25z" />
                      </svg>
                    )}
                  </button>
                  <button
                    className="note-action-btn danger"
                    disabled={editingNote === note.id}
                    onClick={() => onDeleteNote(note.id)}
                    data-tip={t('webview.note.deleteTip')}
                  >
                    <svg viewBox="0 0 16 16" fill="currentColor">
                      <path d="M8 0C3.58 0 0 3.58 0 8C0 12.42 3.58 16 8 16C12.42 16 16 12.42 16 8C16 3.58 12.42 0 8 0ZM11.71 10.29L10.29 11.71L8 9.41L5.71 11.71L4.29 10.29L6.59 8L4.29 5.71L5.71 4.29L8 6.59L10.29 4.29L11.71 5.71L9.41 8L11.71 10.29Z" />
                    </svg>
                  </button>
                </div>
              </div>
              {editingNote === note.id ? (
                <>
                  <textarea
                    disabled={saving}
                    className="note-edit-textarea"
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    rows={4}
                    autoFocus
                  />
                  {error && (
                    <p className="draft-error" role="alert">
                      {error}
                    </p>
                  )}
                  <button
                    className="btn-secondary btn-sm"
                    disabled={saving}
                    onClick={() => {
                      clearError();
                      setEditingNote(null);
                    }}
                  >
                    {t('webview.detail.cancel')}
                  </button>
                </>
              ) : (
                <p className="note-content">{note.content || t('webview.note.noContent')}</p>
              )}
              <span className="note-date">{new Date(note.updatedAt).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function timeAgo(
  timestamp: number,
  t?: (key: string, ...args: (string | number)[]) => string
): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return t ? t('webview.time.justNow') : 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t ? t('webview.time.minutesAgo', minutes) : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t ? t('webview.time.hoursAgo', hours) : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return t ? t('webview.time.daysAgo', days) : `${days}d ago`;
  const months = Math.floor(days / 30);
  return t ? t('webview.time.monthsAgo', months) : `${months}mo ago`;
}
