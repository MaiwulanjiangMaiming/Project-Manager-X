/**
 * Project Manager X — lightweight i18n module.
 *
 * Uses VS Code's `vscode.env.language` to detect the user's locale and
 * returns translated strings for all user-facing text.  Falls back to
 * English when a key is missing in the active locale.
 */

type TranslationKey = string;
type TranslationMap = Record<TranslationKey, string>;

const en: TranslationMap = {
  'snapshot.saveProjectFirst': 'Open a folder and save it in Project Manager X first.',
  'snapshot.chooseProject': 'Choose an open project',
  'snapshot.nextStep': 'Next step (optional). Press Enter to save or Esc to cancel.',
  'snapshot.empty': 'Open a project file or enter a next step before saving a snapshot.',
  'snapshot.saved': 'Saved a snapshot for {0} with {1} open file(s).',
  'snapshot.invalid': 'Unable to read the latest snapshot for this project.',
  'snapshot.restored': 'Opened {0} file(s) and skipped {1}.',
  'storage.conflict': 'Another window changed the same data. Refresh and try again.',
  'storage.busy': 'Another save is in progress. Please try again shortly.',
  'storage.backupFailed': 'Could not create a backup. Save cancelled.',
  'import.chooseJson': 'Choose a JSON file…',
  'import.invalidRecords': 'No valid projects found in this file.',
  'export.archive': 'Full project archive including notes, changelogs, milestones and snapshots',
  'export.json': 'Projects, tags and tasks',
  'ai.copyContext': 'Copy AI context',
  'ai.selectProject': 'Select a project to copy its AI context',
  'ai.projectNotFound': 'Project not found',
  'ai.copied':
    'Project context copied. Paste it into your coding assistant; review before sharing.',

  // Notifications
  'project.saved': 'Project "{0}" saved',
  'project.deleted': 'Project "{0}" deleted',
  'project.deleteConfirm': 'Delete project "{0}"? This cannot be undone.',
  'project.restored': 'Project "{0}" restored',
  'project.updated': 'Project updated',
  'project.reordered': 'Projects reordered',
  'project.validationFailed': 'Project data validation failed. Using empty project list.',
  'project.pathUnsafe':
    'projectManagerPro.projectsLocation must be under your home directory. Falling back to default.',
  'project.migrated': 'Project Manager X: migrated metadata to shared file for cross-IDE sync.',
  'project.readFailed':
    'Project Manager X: failed to read projects.json after {0} attempts. Keeping previous data. ({1})',
  'project.metadataReadFailed':
    'Project Manager X: failed to read metadata.json after {0} attempts. ({1})',
  'project.metadataValidationFailed':
    'Project Manager X: metadata.json validation failed. Using previous data.',
  'project.noWorkspace': 'No workspace folder open',
  'project.unsupportedUri': 'Unsupported or incomplete workspace address: {0}',
  'project.addFailed': 'Could not add "{0}" to this workspace.',
  'project.alreadySaved': 'Selected workspace folder(s) already saved',
  'project.noProjectsSaved': 'No projects saved yet',
  'project.noProjectsExport': 'No projects to export',
  'project.exportedTo': 'Projects exported to {0}',

  // Tags
  'tag.added': 'Tag "{0}" added',
  'tag.updated': 'Tag updated',
  'tag.deleted': 'Tag deleted',

  // Tasks
  'task.created': 'Task created',
  'task.updated': 'Task updated',
  'task.deleted': 'Task deleted',
  'task.titleRequired': 'Task title cannot be empty',
  'task.titleTooLong': 'Task title too long (max 500 chars)',
  'task.invalidTaskData': 'Invalid task data',
  'task.invalidStatus': 'Invalid task status',

  // Milestones
  'milestone.created': 'Milestone created',

  // Notes
  'note.created': 'Note created',

  // Batch
  'batch.deleteConfirm': 'Delete {0} project{1}? This cannot be undone.',
  'batch.deleting': 'Deleting {0} project{1}...',
  'batch.deleted': 'Deleted {0} project{1}',

  // Progress
  'progress.refreshing': 'Refreshing projects...',
  'progress.importing': 'Importing projects...',
  'progress.scanning': 'Scanning {0}...',
  'progress.connecting': 'Connecting to {0}...',

  // External
  'external.blocked': 'Blocked external URL: {0}',
  'external.invalid': 'Invalid URL: {0}',

  // Errors
  'error.webview': 'Webview error: {0}',
  'error.openRemoteFailed': 'Failed to open remote project "{0}": {1}',

  // Commands
  'command.quickSwitch': 'Quick Switch Project',
  'command.saveProject': 'Save Current Project',
  'command.autoMatch': 'Auto Match Workspace',
  'command.export': 'Export Projects',
  'command.restoreBackup': 'Restore Backup',
  'command.quickSwitchPlaceholder': 'Quick switch to project...',
  'command.selectFolders': 'Select workspace folders to save as projects',
  'command.exportFormat': 'Select export format',
  'command.selectBackup': 'Select a backup to restore...',
  'command.restoreConfirm': 'Restore from {0}? Current data will be replaced.',
  'command.restore': 'Restore',
  'command.cancel': 'Cancel',
  'command.openAnyway': 'Open Anyway',
  'command.delete': 'Delete',
  'command.undo': 'Undo',
  'command.viewTask': 'View Task',
  'command.addAll': 'Add All',
  'command.review': 'Review',
  'command.ignore': 'Ignore',

  // Validation
  'validation.nameEmpty': 'Name cannot be empty',
  'validation.nameTooLong': 'Name too long (max {0} chars)',
  'validation.titleEmpty': 'Title cannot be empty',
  'validation.titleTooLong': 'Title too long (max {0} chars)',
  'validation.noteTooLong': 'Note content too long (max {0} chars)',

  // Reminders
  'reminder.due': 'Task "{0}" is due {1}',
  'reminder.overdue': 'Task "{0}" is overdue!',

  // Quick switch detail labels
  'quickswitch.pending': '{0} pending',
  'quickswitch.lastOpened': 'Last opened: {0}',

  // Backup
  'backup.noBackups': 'No backups available',
  'backup.restoreSuccess': 'Backup restored successfully',
  'backup.restoreFailed': 'Failed to restore backup',

  // Auto-detect
  'detect.noGitRepos': 'No Git repositories found in selected folder',
  'detect.allSaved': 'All detected projects are already saved',
  'detect.selectProjects': 'Select projects to add ({0} found)',
  'detect.added': 'Added {0} project{1}',
  'detect.selectFolder': 'Select Folder to Scan',
  'detect.foundNew': 'Project Manager X found {0} new project{1}. Add them?',

  // Matched
  matched: 'Matched: {0}',

  // ─── Webview UI strings ──────────────────────────────────────────
  'webview.searchPlaceholder': 'Search projects...',
  'webview.sortBy': 'Sort projects',
  'webview.sortRecent': 'Recent',
  'webview.sortName': 'Name',
  'webview.sortPath': 'Path',
  'webview.sortCustom': 'Custom',
  'webview.clearSearch': 'Clear search',
  'webview.switchCompact': 'Switch to compact view',
  'webview.switchDetailed': 'Switch to detailed view',
  'webview.saveCurrentProject': 'Save current project',
  'webview.refresh': 'Refresh from projects.json',
  'webview.addFolderScan': 'Add folder to scan',
  'webview.editProjectsFile': 'Edit projects.json',
  'webview.importFromPM': 'Import from Project Manager',
  'webview.noProjectsTitle': 'No projects yet',
  'webview.noProjectsDesc': 'Add your first project to get started',
  'webview.saveCurrentWorkspace': 'Save Current Workspace',
  'webview.importExisting': 'Import from Project Manager',
  'webview.manageMode': 'Manage',
  'webview.selectAll': 'Select All',
  'webview.deselectAll': 'Deselect All',
  'webview.deleteSelected': 'Delete Selected',
  'webview.exitManage': 'Exit Manage',
  'webview.globalTasks': 'Global Tasks',
  'webview.settings': 'Settings',
  'webview.close': 'Close',
  'webview.tasks': 'Tasks',
  'webview.milestones': 'Milestones',
  'webview.changelog': 'Changelog',
  'webview.snapshots': 'Snapshots',
  'webview.notes': 'Notes',
  'webview.addTask': 'Add Task',
  'webview.addMilestone': 'Add Milestone',
  'webview.addNote': 'Add Note',
  'webview.saveSnapshot': 'Save Snapshot',
  'webview.restoreSnapshot': 'Restore',
  'webview.delete': 'Delete',
  'webview.edit': 'Edit',
  'webview.open': 'Open',
  'webview.openInNewWindow': 'Open in New Window',
  'webview.copyPath': 'Copy Path',
  'webview.noTasks': 'No tasks yet',
  'webview.noMilestones': 'No milestones yet',
  'webview.noNotes': 'No notes yet',
  'webview.noSnapshots': 'No snapshots yet',
  'webview.loading': 'Loading...',
  'webview.allTags': 'All Tags',
  'webview.untagged': 'Untagged',
  'webview.titleRequired': 'Title is required',
  'webview.titlePlaceholder': 'Task title...',
  'webview.description': 'Description',
  'webview.dueDate': 'Due Date',
  'webview.priority': 'Priority',
  'webview.status': 'Status',
  'webview.category': 'Category',
  'webview.critical': 'Critical',
  'webview.high': 'High',
  'webview.medium': 'Medium',
  'webview.low': 'Low',
  'webview.backlog': 'Backlog',
  'webview.todo': 'To Do',
  'webview.inProgress': 'In Progress',
  'webview.review': 'Review',
  'webview.done': 'Done',
  'webview.blocked': 'Blocked',
  'webview.cancelled': 'Cancelled',
  'webview.confirmDelete': 'Are you sure you want to delete this?',
  'webview.name': 'Name',
  'webview.path': 'Path',
  'webview.type': 'Type',
  'webview.lifecycle': 'Lifecycle',
  'webview.lastOpened': 'Last opened: {0}',
  'webview.pendingTasks': '{0} pending',
  'webview.pathNotFound': 'Path not found',
  'webview.remote': 'Remote',

  // Lifecycle values
  'webview.lifecycle.idea': '💡 Idea',
  'webview.lifecycle.planning': '📋 Planning',
  'webview.lifecycle.active': '🚀 Active',
  'webview.lifecycle.maintenance': '🔧 Maintenance',
  'webview.lifecycle.archived': '📦 Archived',

  // Task categories
  'webview.category.bug': 'Bug',
  'webview.category.feature': 'Feature',
  'webview.category.refactor': 'Refactor',
  'webview.category.docs': 'Docs',
  'webview.category.research': 'Research',
  'webview.category.chore': 'Chore',
  'webview.category.experiment': 'Experiment',

  // Project card / context menu
  'webview.project.pathNotFoundTip': 'Project path not found on disk',
  'webview.project.currentWorkspaceTip': 'Current workspace',
  'webview.project.openProjectTip': 'Open project',
  'webview.project.openInNewWindowTip': 'Open in new window',
  'webview.project.viewDetails': 'View Details',
  'webview.project.moreActions': 'More Actions',
  'webview.project.showInFolder': 'Show in Folder',
  'webview.project.addToWorkspace': 'Add to Workspace',
  'webview.project.rename': 'Rename',
  'webview.project.connect': 'Connect ({0})',
  'webview.project.copyConnectionInfo': 'Copy Connection Info',
  'webview.project.neverOpened': 'Never opened',
  'webview.project.taskCount': '{0} task{1}',

  // Detail view
  'webview.detail.backToProjects': 'Back to projects',
  'webview.detail.clickToChangeLifecycle': 'Click to change lifecycle',
  'webview.detail.tagLabel': 'Tag: {0}',
  'webview.detail.openProjectTip': 'Open project',
  'webview.detail.addDescription': 'Add a description...',
  'webview.detail.clickToAddDescription': 'Click to add a description...',
  'webview.detail.taskBreakdown': 'Task Breakdown',
  'webview.detail.save': 'Save',
  'webview.detail.cancel': 'Cancel',
  'webview.tab.overview': 'Overview',
  'webview.stat.totalTasks': 'Total Tasks',
  'webview.stat.completion': 'Completion',
  'webview.stat.inProgress': 'In Progress',
  'webview.stat.lastActive': 'Last Active',

  // Snapshots
  'webview.snapshot.latestContext': 'Latest Context',
  'webview.snapshot.lastThought': 'Last Thought',
  'webview.snapshot.nextStep': 'Next Step',
  'webview.snapshot.activeFile': 'Active File',
  'webview.snapshot.branch': 'Branch',

  // Task management
  'webview.task.createTaskTip': 'Create new task',
  'webview.task.newTask': '+ New Task',
  'task.batchDeleteConfirm': 'Delete the selected tasks ({0})?',
  'webview.task.dueDate': 'Due date',
  'webview.task.setDueDate': 'Set due date',
  'webview.task.clearDueDate': 'Clear due date',
  'webview.milestone.linkTasks': 'Link tasks',
  'webview.milestone.edit': 'Edit milestone',
  'webview.saveError': 'Could not save. Your draft is still here. {0}',
  'webview.task.create': 'Create',
  'webview.task.exitManage': 'Exit manage mode',
  'webview.task.manageTasks': 'Manage tasks',
  'webview.task.doneBtn': 'Done',
  'webview.task.manageBtn': 'Manage',
  'webview.task.selectAllTasksTip': 'Select all tasks',
  'webview.task.deselectAllTasksTip': 'Deselect all tasks',
  'webview.task.deselectAll': 'Deselect All',
  'webview.task.selectAll': 'Select All',
  'webview.task.selected': '{0} selected',
  'webview.task.setStatus': 'Set Status',
  'webview.task.setStatusTip': 'Set status for selected tasks',
  'webview.task.deleteSelectedTip': 'Delete selected tasks',
  'webview.task.deleteTip': 'Delete',
  'webview.task.noTasksCreate': 'No tasks yet. Create one above!',
  'webview.task.changeStatusTip': 'Change status (current: {0})',
  'webview.task.priorityTip': 'Priority: {0}',
  'webview.task.categoryTip': 'Category: {0}',
  'webview.task.countTip': '{0} task{1}',

  // Milestones
  'webview.milestone.createTip': 'Create new milestone',
  'webview.milestone.new': '+ New Milestone',
  'webview.milestone.titlePlaceholder': 'Milestone title...',
  'webview.milestone.descPlaceholder': 'Description (optional)...',
  'webview.milestone.deleteTip': 'Delete milestone',
  'webview.milestone.noMilestonesCreate': 'No milestones yet. Create one above!',
  'webview.milestone.statusTip': 'Status: {0}. Click to cycle.',
  'webview.milestone.tasksProgress': '{0}/{1} tasks',
  'webview.milestone.linkedTasks': '{0} linked tasks',
  'webview.milestone.due': 'Due: {0}',

  // Milestone statuses
  'webview.milestone.status.upcoming': 'Upcoming',
  'webview.milestone.status.in_progress': 'In Progress',
  'webview.milestone.status.completed': 'Completed',
  'webview.milestone.status.overdue': 'Overdue',

  // Changelog
  'webview.changelog.createTip': 'Create changelog entry',
  'webview.changelog.new': '+ New Entry',
  'webview.changelog.versionPlaceholder': 'Version (e.g. 1.2.0)...',
  'webview.changelog.addedPlaceholder': 'Added (one per line)...',
  'webview.changelog.changedPlaceholder': 'Changed (one per line)...',
  'webview.changelog.fixedPlaceholder': 'Fixed (one per line)...',
  'webview.changelog.removedPlaceholder': 'Removed (one per line)...',
  'webview.changelog.notesPlaceholder': 'Notes...',
  'webview.changelog.deleteTip': 'Delete changelog entry',
  'webview.changelog.noEntriesCreate': 'No changelog entries yet. Create one above!',
  'webview.changelog.versionTip': 'Version {0}',
  'webview.changelog.added': 'Added',
  'webview.changelog.changed': 'Changed',
  'webview.changelog.fixed': 'Fixed',
  'webview.changelog.removed': 'Removed',

  // Notes
  'webview.note.createTip': 'Create new note',
  'webview.note.new': '+ New Note',
  'webview.note.titlePlaceholder': 'Note title',
  'webview.note.contentPlaceholder': 'Note content...',
  'webview.note.noNotesCreate': 'No notes yet. Create one above!',
  'webview.note.saveTip': 'Save',
  'webview.note.editTip': 'Edit',
  'webview.note.deleteTip': 'Delete',
  'webview.note.noContent': 'No content',

  // Global task view
  'webview.global.allTasks': 'All Tasks',
  'webview.global.createTaskTip': 'Create task',
  'webview.global.tasksAcross': '{0} tasks across {1} projects',
  'webview.global.noTasksFilter': 'No tasks match the current filter.',
  'webview.global.unknown': 'Unknown',
  'webview.global.deleteTaskTip': 'Delete task',
  'webview.global.filterAll': 'All',
  'webview.global.filterToday': 'Today Due',
  'webview.global.filterBlocked': 'Blocked',
  'webview.global.filterInProgress': 'In Progress',
  'webview.global.dueToday': 'Due today',
  'webview.global.dueTomorrow': 'Due tomorrow',
  'webview.global.dueIn': 'Due in {0}d',
  'webview.global.overdue': '{0}d overdue',

  // Tag filter
  'webview.tag.all': 'All',
  'webview.tag.addNew': '+ Tag',
  'webview.tag.addNewTip': 'Add new tag',
  'webview.tag.tagName': 'Tag name',
  'webview.tag.customColor': 'Custom color',
  'webview.tag.invalidColor': 'Invalid color format',
  'webview.tag.add': 'Add',
  'webview.tag.save': 'Save',
  'webview.tag.cancel': 'Cancel',
  'webview.tag.edit': 'Edit',
  'webview.tag.delete': 'Delete',
  'webview.tag.dropAdd': 'Drop project here to tag as "{0}"',
  'webview.tag.dropAddHint': 'Add to "{0}"',
  'webview.tag.dropRemoveHint': 'Remove from "{0}"',
  'webview.tag.removeHint': '✕ Remove',
  'webview.tag.addHint': '✓ Add',
  'webview.tag.optionsTip': 'Options for "{0}"',

  // Error boundary
  'webview.error.title': 'Something went wrong',
  'webview.error.retry': 'Retry',

  // App-level UI
  'webview.viewAllTasksTip': 'View all tasks across projects',
  'webview.manageProjects': 'Manage projects',
  'webview.projectCount': '{0} project{1}',
  'webview.settingsInfo': 'Settings & Info',
  'webview.selected': '{0} selected',
  'webview.settings.version': 'Version',
  'webview.settings.github': 'GitHub',
  'webview.settings.getStarted': 'Get Started',
  'webview.settings.documentation': 'Documentation',
  'webview.settings.reportIssue': 'Report Issue',
  'webview.settings.openIssue': 'Open GitHub Issue',
  'webview.settings.feedback': 'Feedback',
  'command.saveAllWorkspaceFolders': 'Save all workspace folders',

  // Relative time
  'webview.time.justNow': 'just now',
  'webview.time.minutesAgo': '{0}m ago',
  'webview.time.hoursAgo': '{0}h ago',
  'webview.time.daysAgo': '{0}d ago',
  'webview.time.monthsAgo': '{0}mo ago',
  'webview.time.yesterday': 'Yesterday',
  'webview.time.daysAgoFull': '{0} days ago',
  'webview.time.weeksAgo': '{0} weeks ago',
  'webview.time.monthsAgoFull': '{0} months ago',

  // Import
  'import.dataNotFound': 'Could not find Project Manager data file',
  'import.invalidFormat': 'Invalid Project Manager data format',
  'import.noNewProjects': 'No new projects to import',
  'import.selectPlaceholder': 'Select projects to import from {0} ({1} found)',
  'import.success': 'Imported {0} project{1} from {2}',
  'import.skipped': ' ({0} skipped due to invalid data)',
  'import.failed': 'Failed to import: {0}',
  'import.selectIde': 'Select IDE to import from',
  'import.selectFile': 'Select JSON file',
};

const zh: TranslationMap = {
  'snapshot.saveProjectFirst': '请先打开文件夹，并在 Project Manager X 中保存该项目。',
  'snapshot.chooseProject': '选择一个已打开的项目',
  'snapshot.nextStep': '下一步打算做什么？可留空，按回车保存，按 Esc 取消。',
  'snapshot.empty': '请先打开项目文件或填写下一步计划。',
  'snapshot.saved': '已为 {0} 保存快照，记录了 {1} 个打开的文件。',
  'snapshot.invalid': '无法读取此项目的最近一次快照。',
  'snapshot.restored': '已打开 {0} 个文件，跳过 {1} 个。',
  'ai.copyContext': '复制 AI 项目上下文',
  'ai.selectProject': '选择要复制 AI 上下文的项目',
  'ai.projectNotFound': '找不到该项目',
  'ai.copied': '已复制项目上下文。可粘贴给编程助手，分享前请检查内容。',

  // Notifications
  'project.saved': '项目 "{0}" 已保存',
  'project.deleted': '项目 "{0}" 已删除',
  'project.deleteConfirm': '删除项目 "{0}"？此操作无法撤销。',
  'project.restored': '项目 "{0}" 已恢复',
  'project.updated': '项目已更新',
  'project.reordered': '项目已重新排序',
  'project.validationFailed': '项目数据验证失败，使用空项目列表。',
  'project.pathUnsafe': 'projectManagerPro.projectsLocation 必须在用户主目录下，回退到默认路径。',
  'project.migrated': 'Project Manager X：已将元数据迁移到共享文件以支持跨 IDE 同步。',
  'project.readFailed':
    'Project Manager X：读取 projects.json 失败（尝试 {0} 次），保留之前的数据。({1})',
  'project.metadataReadFailed': 'Project Manager X：读取 metadata.json 失败（尝试 {0} 次）。({1})',
  'project.metadataValidationFailed': 'Project Manager X：metadata.json 验证失败，使用之前的数据。',
  'project.noWorkspace': '没有打开的工作区文件夹',
  'project.unsupportedUri': '工作区地址不完整或暂不支持：{0}',
  'project.addFailed': '无法将“{0}”添加到当前工作区。',
  'project.alreadySaved': '所选工作区文件夹已保存',
  'project.noProjectsSaved': '尚未保存任何项目',
  'project.noProjectsExport': '没有可导出的项目',
  'project.exportedTo': '项目已导出到 {0}',

  // Tags
  'tag.added': '标签 "{0}" 已添加',
  'tag.updated': '标签已更新',
  'tag.deleted': '标签已删除',

  // Tasks
  'task.created': '任务已创建',
  'task.updated': '任务已更新',
  'task.deleted': '任务已删除',
  'task.titleRequired': '任务标题不能为空',
  'task.titleTooLong': '任务标题过长（最多 500 字符）',
  'task.invalidTaskData': '无效的任务数据',
  'task.invalidStatus': '无效的任务状态',

  // Milestones
  'milestone.created': '里程碑已创建',

  // Notes
  'note.created': '笔记已创建',

  // Batch
  'batch.deleteConfirm': '删除 {0} 个项目？此操作无法撤销。',
  'batch.deleting': '正在删除 {0} 个项目...',
  'batch.deleted': '已删除 {0} 个项目',

  // Progress
  'progress.refreshing': '正在刷新项目...',
  'progress.importing': '正在导入项目...',
  'progress.scanning': '正在扫描 {0}...',
  'progress.connecting': '正在连接到 {0}...',

  // External
  'external.blocked': '已阻止外部 URL：{0}',
  'external.invalid': '无效 URL：{0}',

  // Errors
  'error.webview': 'Webview 错误：{0}',
  'error.openRemoteFailed': '打开远程项目 "{0}" 失败：{1}',

  // Commands
  'command.quickSwitch': '快速切换项目',
  'command.saveProject': '保存当前项目',
  'command.autoMatch': '自动匹配工作区',
  'command.export': '导出项目',
  'command.restoreBackup': '恢复备份',
  'command.quickSwitchPlaceholder': '快速切换项目...',
  'command.selectFolders': '选择要保存为项目的工作区文件夹',
  'command.exportFormat': '选择导出格式',
  'command.selectBackup': '选择要恢复的备份...',
  'command.restoreConfirm': '从 {0} 恢复？当前数据将被替换。',
  'command.restore': '恢复',
  'command.cancel': '取消',
  'command.openAnyway': '仍然打开',
  'command.delete': '删除',
  'command.undo': '撤销',
  'command.viewTask': '查看任务',
  'command.addAll': '全部添加',
  'command.review': '查看',
  'command.ignore': '忽略',

  // Validation
  'validation.nameEmpty': '名称不能为空',
  'validation.nameTooLong': '名称过长（最多 {0} 字符）',
  'validation.titleEmpty': '标题不能为空',
  'validation.titleTooLong': '标题过长（最多 {0} 字符）',
  'validation.noteTooLong': '笔记内容过长（最多 {0} 字符）',

  // Reminders
  'reminder.due': '任务"{0}"将于 {1} 到期',
  'reminder.overdue': '任务"{0}"已逾期！',

  // Quick switch detail labels
  'quickswitch.pending': '{0} 个待办',
  'quickswitch.lastOpened': '上次打开：{0}',

  // Backup
  'backup.noBackups': '没有可用的备份',
  'backup.restoreSuccess': '备份恢复成功',
  'backup.restoreFailed': '备份恢复失败',

  // Auto-detect
  'detect.noGitRepos': '在所选文件夹中未找到 Git 仓库',
  'detect.allSaved': '所有检测到的项目已保存',
  'detect.selectProjects': '选择要添加的项目（找到 {0} 个）',
  'detect.added': '已添加 {0} 个项目',
  'detect.selectFolder': '选择要扫描的文件夹',
  'detect.foundNew': 'Project Manager X 发现 {0} 个新项目。是否添加？',

  // Matched
  matched: '已匹配：{0}',

  // ─── Webview UI strings ──────────────────────────────────────────
  'webview.searchPlaceholder': '搜索项目...',
  'webview.sortBy': '排序项目',
  'webview.sortRecent': '最近',
  'webview.sortName': '名称',
  'webview.sortPath': '路径',
  'webview.sortCustom': '自定义',
  'webview.clearSearch': '清除搜索',
  'webview.switchCompact': '切换到紧凑视图',
  'webview.switchDetailed': '切换到详细视图',
  'webview.saveCurrentProject': '保存当前项目',
  'webview.refresh': '从 projects.json 刷新',
  'webview.addFolderScan': '添加文件夹扫描',
  'webview.editProjectsFile': '编辑 projects.json',
  'webview.importFromPM': '从 Project Manager 导入',
  'webview.noProjectsTitle': '暂无项目',
  'webview.noProjectsDesc': '添加你的第一个项目以开始',
  'webview.saveCurrentWorkspace': '保存当前工作区',
  'webview.importExisting': '从 Project Manager 导入',
  'webview.manageMode': '管理',
  'webview.selectAll': '全选',
  'webview.deselectAll': '取消全选',
  'webview.deleteSelected': '删除选中',
  'webview.exitManage': '退出管理',
  'webview.globalTasks': '全局任务',
  'webview.settings': '设置',
  'webview.close': '关闭',
  'webview.tasks': '任务',
  'webview.milestones': '里程碑',
  'webview.changelog': '变更日志',
  'webview.snapshots': '快照',
  'webview.notes': '笔记',
  'webview.addTask': '添加任务',
  'webview.addMilestone': '添加里程碑',
  'webview.addNote': '添加笔记',
  'webview.saveSnapshot': '保存快照',
  'webview.restoreSnapshot': '恢复',
  'webview.delete': '删除',
  'webview.edit': '编辑',
  'webview.open': '打开',
  'webview.openInNewWindow': '在新窗口打开',
  'webview.copyPath': '复制路径',
  'webview.noTasks': '暂无任务',
  'webview.noMilestones': '暂无里程碑',
  'webview.noNotes': '暂无笔记',
  'webview.noSnapshots': '暂无快照',
  'webview.loading': '加载中...',
  'webview.allTags': '所有标签',
  'webview.untagged': '未标记',
  'webview.titleRequired': '标题不能为空',
  'webview.titlePlaceholder': '任务标题...',
  'webview.description': '描述',
  'webview.dueDate': '截止日期',
  'webview.priority': '优先级',
  'webview.status': '状态',
  'webview.category': '类别',
  'webview.critical': '紧急',
  'webview.high': '高',
  'webview.medium': '中',
  'webview.low': '低',
  'webview.backlog': '待办',
  'webview.todo': '待处理',
  'webview.inProgress': '进行中',
  'webview.review': '审查中',
  'webview.done': '已完成',
  'webview.blocked': '已阻塞',
  'webview.cancelled': '已取消',
  'webview.confirmDelete': '确定要删除吗？',
  'webview.name': '名称',
  'webview.path': '路径',
  'webview.type': '类型',
  'webview.lifecycle': '生命周期',
  'webview.lastOpened': '上次打开：{0}',
  'webview.pendingTasks': '{0} 个待办',
  'webview.pathNotFound': '路径不存在',
  'webview.remote': '远程',

  // Lifecycle values
  'webview.lifecycle.idea': '💡 创意',
  'webview.lifecycle.planning': '📋 规划中',
  'webview.lifecycle.active': '🚀 活跃',
  'webview.lifecycle.maintenance': '🔧 维护中',
  'webview.lifecycle.archived': '📦 已归档',

  // Task categories
  'webview.category.bug': '缺陷',
  'webview.category.feature': '功能',
  'webview.category.refactor': '重构',
  'webview.category.docs': '文档',
  'webview.category.research': '研究',
  'webview.category.chore': '杂务',
  'webview.category.experiment': '实验',

  // Project card / context menu
  'webview.project.pathNotFoundTip': '项目路径在磁盘上不存在',
  'webview.project.currentWorkspaceTip': '当前工作区',
  'webview.project.openProjectTip': '打开项目',
  'webview.project.openInNewWindowTip': '在新窗口打开',
  'webview.project.viewDetails': '查看详情',
  'webview.project.moreActions': '更多操作',
  'webview.project.showInFolder': '在文件夹中显示',
  'webview.project.addToWorkspace': '添加到工作区',
  'webview.project.rename': '重命名',
  'webview.project.connect': '连接 ({0})',
  'webview.project.copyConnectionInfo': '复制连接信息',
  'webview.project.neverOpened': '从未打开',
  'webview.project.taskCount': '{0} 个任务',

  // Detail view
  'webview.detail.backToProjects': '返回项目列表',
  'webview.detail.clickToChangeLifecycle': '点击更改生命周期',
  'webview.detail.tagLabel': '标签：{0}',
  'webview.detail.openProjectTip': '打开项目',
  'webview.detail.addDescription': '添加描述...',
  'webview.detail.clickToAddDescription': '点击添加描述...',
  'webview.detail.taskBreakdown': '任务分布',
  'webview.detail.save': '保存',
  'webview.detail.cancel': '取消',
  'webview.tab.overview': '概览',
  'webview.stat.totalTasks': '总任务数',
  'webview.stat.completion': '完成率',
  'webview.stat.inProgress': '进行中',
  'webview.stat.lastActive': '最近活跃',

  // Snapshots
  'webview.snapshot.latestContext': '最近上下文',
  'webview.snapshot.lastThought': '最后想法',
  'webview.snapshot.nextStep': '下一步',
  'webview.snapshot.activeFile': '活跃文件',
  'webview.snapshot.branch': '分支',

  // Task management
  'webview.task.createTaskTip': '创建新任务',
  'webview.task.newTask': '+ 新建任务',
  'task.batchDeleteConfirm': '确定删除选中的 {0} 个任务吗？',
  'webview.task.dueDate': '截止日期',
  'webview.task.setDueDate': '设置截止日期',
  'webview.task.clearDueDate': '清除截止日期',
  'webview.milestone.linkTasks': '关联任务',
  'webview.milestone.edit': '编辑里程碑',
  'webview.saveError': '保存失败，草稿已保留。{0}',
  'webview.task.create': '创建',
  'webview.task.exitManage': '退出管理模式',
  'webview.task.manageTasks': '管理任务',
  'webview.task.doneBtn': '完成',
  'webview.task.manageBtn': '管理',
  'webview.task.selectAllTasksTip': '全选任务',
  'webview.task.deselectAllTasksTip': '取消全选',
  'webview.task.deselectAll': '取消全选',
  'webview.task.selectAll': '全选',
  'webview.task.selected': '已选 {0} 个',
  'webview.task.setStatus': '设置状态',
  'webview.task.setStatusTip': '为选中任务设置状态',
  'webview.task.deleteSelectedTip': '删除选中任务',
  'webview.task.deleteTip': '删除',
  'webview.task.noTasksCreate': '暂无任务，在上方创建！',
  'webview.task.changeStatusTip': '更改状态（当前：{0}）',
  'webview.task.priorityTip': '优先级：{0}',
  'webview.task.categoryTip': '类别：{0}',
  'webview.task.countTip': '{0} 个任务',

  // Milestones
  'webview.milestone.createTip': '创建新里程碑',
  'webview.milestone.new': '+ 新建里程碑',
  'webview.milestone.titlePlaceholder': '里程碑标题...',
  'webview.milestone.descPlaceholder': '描述（可选）...',
  'webview.milestone.deleteTip': '删除里程碑',
  'webview.milestone.noMilestonesCreate': '暂无里程碑，在上方创建！',
  'webview.milestone.statusTip': '状态：{0}。点击切换。',
  'webview.milestone.tasksProgress': '{0}/{1} 个任务',
  'webview.milestone.linkedTasks': '{0} 个关联任务',
  'webview.milestone.due': '截止：{0}',

  // Milestone statuses
  'webview.milestone.status.upcoming': '即将开始',
  'webview.milestone.status.in_progress': '进行中',
  'webview.milestone.status.completed': '已完成',
  'webview.milestone.status.overdue': '已逾期',

  // Changelog
  'webview.changelog.createTip': '创建变更日志',
  'webview.changelog.new': '+ 新条目',
  'webview.changelog.versionPlaceholder': '版本号（例如 1.2.0）...',
  'webview.changelog.addedPlaceholder': '新增（每行一条）...',
  'webview.changelog.changedPlaceholder': '变更（每行一条）...',
  'webview.changelog.fixedPlaceholder': '修复（每行一条）...',
  'webview.changelog.removedPlaceholder': '移除（每行一条）...',
  'webview.changelog.notesPlaceholder': '备注...',
  'webview.changelog.deleteTip': '删除变更日志',
  'webview.changelog.noEntriesCreate': '暂无变更日志，在上方创建！',
  'webview.changelog.versionTip': '版本 {0}',
  'webview.changelog.added': '新增',
  'webview.changelog.changed': '变更',
  'webview.changelog.fixed': '修复',
  'webview.changelog.removed': '移除',

  // Notes
  'webview.note.createTip': '创建新笔记',
  'webview.note.new': '+ 新建笔记',
  'webview.note.titlePlaceholder': '笔记标题',
  'webview.note.contentPlaceholder': '笔记内容...',
  'webview.note.noNotesCreate': '暂无笔记，在上方创建！',
  'webview.note.saveTip': '保存',
  'webview.note.editTip': '编辑',
  'webview.note.deleteTip': '删除',
  'webview.note.noContent': '无内容',

  // Global task view
  'webview.global.allTasks': '所有任务',
  'webview.global.createTaskTip': '创建任务',
  'webview.global.tasksAcross': '{1} 个项目中的 {0} 个任务',
  'webview.global.noTasksFilter': '没有匹配当前筛选的任务。',
  'webview.global.unknown': '未知',
  'webview.global.deleteTaskTip': '删除任务',
  'webview.global.filterAll': '全部',
  'webview.global.filterToday': '今日到期',
  'webview.global.filterBlocked': '已阻塞',
  'webview.global.filterInProgress': '进行中',
  'webview.global.dueToday': '今日到期',
  'webview.global.dueTomorrow': '明日到期',
  'webview.global.dueIn': '{0} 天后到期',
  'webview.global.overdue': '逾期 {0} 天',

  // Tag filter
  'webview.tag.all': '全部',
  'webview.tag.addNew': '+ 标签',
  'webview.tag.addNewTip': '添加新标签',
  'webview.tag.tagName': '标签名称',
  'webview.tag.customColor': '自定义颜色',
  'webview.tag.invalidColor': '无效的颜色格式',
  'webview.tag.add': '添加',
  'webview.tag.save': '保存',
  'webview.tag.cancel': '取消',
  'webview.tag.edit': '编辑',
  'webview.tag.delete': '删除',
  'webview.tag.dropAdd': '将项目拖放到此处标记为"{0}"',
  'webview.tag.dropAddHint': '添加到"{0}"',
  'webview.tag.dropRemoveHint': '从"{0}"移除',
  'webview.tag.removeHint': '✕ 移除',
  'webview.tag.addHint': '✓ 添加',
  'webview.tag.optionsTip': '"{0}"的选项',

  // Error boundary
  'webview.error.title': '出错了',
  'webview.error.retry': '重试',

  // App-level UI
  'webview.viewAllTasksTip': '查看所有项目的任务',
  'webview.manageProjects': '管理项目',
  'webview.projectCount': '{0} 个项目',
  'webview.settingsInfo': '设置与信息',
  'webview.selected': '已选 {0} 个',
  'webview.settings.version': '版本',
  'webview.settings.github': 'GitHub',
  'webview.settings.getStarted': '快速开始',
  'webview.settings.documentation': '文档',
  'webview.settings.reportIssue': '报告问题',
  'webview.settings.openIssue': '在 GitHub 提交 Issue',
  'webview.settings.feedback': '反馈',
  'command.saveAllWorkspaceFolders': '保存所有工作区文件夹',

  // Relative time
  'webview.time.justNow': '刚刚',
  'webview.time.minutesAgo': '{0} 分钟前',
  'webview.time.hoursAgo': '{0} 小时前',
  'webview.time.daysAgo': '{0} 天前',
  'webview.time.monthsAgo': '{0} 个月前',
  'webview.time.yesterday': '昨天',
  'webview.time.daysAgoFull': '{0} 天前',
  'webview.time.weeksAgo': '{0} 周前',
  'webview.time.monthsAgoFull': '{0} 个月前',

  // Import
  'storage.conflict': '另一个窗口修改了同一条数据，请刷新后重试。',
  'storage.busy': '正在保存数据，请稍后重试。',
  'storage.backupFailed': '备份失败，已取消本次保存。',
  'import.chooseJson': '选择 JSON 文件…',
  'import.invalidRecords': '文件中没有格式正确的项目。',
  'export.archive': '完整项目归档，含笔记、更新日志、里程碑和快照',
  'export.json': '项目、标签和任务',
  'import.dataNotFound': '找不到 Project Manager 数据文件',
  'import.invalidFormat': '无效的 Project Manager 数据格式',
  'import.noNewProjects': '没有新项目可导入',
  'import.selectPlaceholder': '选择要从 {0} 导入的项目（找到 {1} 个）',
  'import.success': '从 {2} 导入了 {0} 个项目',
  'import.skipped': '（{0} 个因数据无效已跳过）',
  'import.failed': '导入失败：{0}',
  'import.selectIde': '选择要导入的 IDE',
  'import.selectFile': '选择 JSON 文件',
};

const locales: Record<string, TranslationMap> = { en, zh };

/** Detect the user's locale from VS Code and return the best matching translation map. */
function getLocaleMap(locale: string): TranslationMap {
  // e.g. "zh-cn" → "zh", "zh-tw" → "zh", "en" → "en", "en-us" → "en"
  const lang = locale.split('-')[0].toLowerCase();
  return locales[lang] ?? locales.en;
}

let currentLocale: string = 'en';
let currentMap: TranslationMap = locales.en;

/**
 * Initialise the i18n module with the given VS Code locale string.
 * Call once during activation.
 */
export function initI18n(locale: string): void {
  currentLocale = locale;
  currentMap = getLocaleMap(locale);
}

/** Get the current locale string (e.g. "zh-cn", "en"). */
export function getLocale(): string {
  return currentLocale;
}

/**
 * Look up a translated string by key.  Supports simple positional
 * placeholders: `{0}`, `{1}`, etc.  Falls back to English if the key
 * is not found in the active locale.
 */
export function t(key: string, ...args: (string | number)[]): string {
  let template = currentMap[key] ?? locales.en[key] ?? key;
  for (let i = 0; i < args.length; i++) {
    template = template.replace(`{${i}}`, String(args[i]));
  }
  return template;
}

/**
 * Return all translations for the current locale as a flat Record.
 * Useful for passing to the webview so it can render translated strings.
 */
export function getTranslations(): Record<string, string> {
  // Merge English (base) with current locale overrides
  return { ...locales.en, ...currentMap };
}
