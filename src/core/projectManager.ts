/**
 * Project Manager X
 * Copyright (c) 2026 Maiwulanjiang Maiming <mawlan.momin@gmail.com>
 * SPDX-License-Identifier: LicenseRef-MITNC-1.0
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { nanoid } from 'nanoid';
import { mergeImport, readImportRows } from './projectTransfer';
import { Storage } from './storage';
import {
  isRemoteProject,
  projectKey,
  projectUri,
  remoteFromUri,
  workspaceKey,
} from './projectIdentity';
import { withMilestoneProgress } from '../utils/milestoneProgress';
import { t } from './i18n';
import {
  Project,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  Settings,
  Tag,
  Milestone,
  ChangelogEntry,
  ContextSnapshot,
  Note,
  StorageData,
  inferLifecycle,
} from '../types';

export class ProjectManager {
  private context: vscode.ExtensionContext;
  private storage: Storage;

  constructor(context: vscode.ExtensionContext, storage: Storage) {
    this.context = context;
    this.storage = storage;
  }

  getProjects(): Project[] {
    return this.storage.getProjects();
  }

  getTasks(projectId?: string): Task[] {
    const tasks = this.storage.getTasks();
    if (projectId) {
      return tasks.filter((t) => t.projectId === projectId);
    }
    return tasks;
  }

  getTags(): Tag[] {
    return this.storage.getTags();
  }

  getSettings(): Settings {
    return this.storage.getSettings();
  }

  getProjectsFilePath(): string {
    return this.storage.getProjectsFilePath();
  }

  getMetadataFilePath(): string {
    return this.storage.getMetadataFilePath();
  }

  invalidateCache(): void {
    this.storage.invalidateCache();
  }

  /**
   * Force a re-read of projects.json from disk, retrying through the
   * brief partial-write window that happens when another IDE saves the
   * same file. Replaces the old `refreshProjects` placeholder that only
   * invalidated the cache and showed a toast. The caller is responsible
   * for pushing the result to the webview.
   */
  async forceReloadProjects(): Promise<Project[]> {
    return this.storage.forceReloadProjects();
  }

  /**
   * Force a re-read of metadata.json from disk (with retry). Used when
   * the file watcher detects an external change to tags/tasks/etc.
   */
  async forceReloadMetadata(): Promise<void> {
    return this.storage.forceReloadMetadata();
  }

  getStorage(): Storage {
    return this.storage;
  }

  getStorageData(): StorageData {
    return this.storage.getData();
  }

  async openProject(projectId: string, newWindow: boolean): Promise<void> {
    const project = this.getProjects().find((p) => p.id === projectId);
    if (!project) return;

    if (isRemoteProject(project)) {
      const remoteLabel = project.remote?.host || project.remote?.container || project.type;
      try {
        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: t('progress.connecting', remoteLabel),
            cancellable: false,
          },
          () => vscode.commands.executeCommand('vscode.openFolder', projectUri(project), newWindow)
        );
      } catch (err) {
        vscode.window.showErrorMessage(t('error.openRemoteFailed', project.name, String(err)));
        return;
      }
    } else {
      await vscode.commands.executeCommand('vscode.openFolder', projectUri(project), newWindow);
    }

    await this.markProjectsOpened([projectId]);
  }

  async markProjectsOpened(ids: string[]): Promise<void> {
    if (!ids.length) return;
    const matched = new Set(ids);
    const lastOpened = Date.now();
    const projects = this.getProjects();
    if (projects.some((project) => matched.has(project.id))) {
      await this.storage.saveProjects(
        projects.map((project) => (matched.has(project.id) ? { ...project, lastOpened } : project))
      );
    }
  }

  /** A file watcher may have refreshed the library while the picker was open. */
  async appendNewProjects(candidates: Project[]): Promise<Project[]> {
    const existing = this.getProjects();
    const keys = new Set(existing.map(projectKey));
    const added = candidates.filter((project) => {
      const key = projectKey(project);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
    if (added.length) await this.storage.saveProjects([...existing, ...added]);
    return added;
  }

  async saveCurrentProject(): Promise<string | undefined> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders || workspaceFolders.length === 0) {
      vscode.window.showWarningMessage(t('project.noWorkspace'));
      return;
    }

    let foldersToSave = workspaceFolders;

    if (workspaceFolders.length > 1) {
      const picked = await vscode.window.showQuickPick(
        [
          { label: t('command.saveAllWorkspaceFolders'), value: 'all' },
          ...workspaceFolders.map((wf) => {
            const isRemote = wf.uri.scheme === 'vscode-remote';
            const displayPath = isRemote ? wf.uri.path : wf.uri.fsPath;
            return {
              label: path.basename(displayPath),
              description: isRemote ? wf.uri.authority + displayPath : displayPath,
              value: wf.uri.toString(),
            };
          }),
        ],
        { placeHolder: t('command.selectFolders') }
      );
      if (!picked) return;
      if (picked.value !== 'all') {
        foldersToSave = workspaceFolders.filter((wf) => wf.uri.toString() === picked.value);
      }
    }

    const existing = this.getProjects();
    const savedKeys = new Set(existing.map(projectKey));
    const newProjects: Project[] = [];

    for (const folder of foldersToSave) {
      const uri = folder.uri;
      const remote = remoteFromUri(uri);
      if (!remote && uri.scheme && uri.scheme !== 'file') {
        vscode.window.showWarningMessage(t('project.unsupportedUri', uri.toString()));
        return;
      }
      const key = workspaceKey(uri);
      if (savedKeys.has(key)) continue;
      savedKeys.add(key);
      const rootPath = remote ? uri.path : uri.fsPath;
      const name = remote ? path.posix.basename(rootPath) : path.basename(rootPath);
      newProjects.push({
        id: `proj-${nanoid()}`,
        name,
        path: rootPath,
        tags: [],
        enabled: true,
        type: await this.detectProjectType(rootPath, uri),
        lifecycle: 'active',
        lastOpened: Date.now(),
        ...(remote ? { remote } : {}),
      });
    }

    const added = await this.appendNewProjects(newProjects);
    if (!added.length) {
      vscode.window.showInformationMessage(t('project.alreadySaved'));
      return;
    }

    return added.map((project) => project.name).join(', ');
  }

  async deleteProject(projectId: string): Promise<void> {
    // Use storage's bulk delete which filters all associated data in one pass
    await this.storage.deleteProject(projectId);
  }

  async updateProject(project: Project): Promise<void> {
    const projects = this.getProjects();
    const index = projects.findIndex((p) => p.id === project.id);
    if (index === -1) return;

    const updated = { ...projects[index], ...project };
    const newProjects = [...projects];
    newProjects[index] = updated;
    await this.storage.saveProjects(newProjects);
  }

  async reorderProjects(reorderedProjects: Project[]): Promise<void> {
    const allProjects = this.getProjects();
    // Use only the requested order. Webview cards also carry stale derived fields.
    const byId = new Map(allProjects.map((p) => [p.id, p]));
    const ordered: Project[] = [];
    for (const { id } of reorderedProjects) {
      const project = byId.get(id);
      if (project) {
        ordered.push(project);
        byId.delete(id);
      }
    }
    await this.storage.saveProjects([...ordered, ...byId.values()]);
  }

  async moveProjectToTag(projectId: string, tagId: string): Promise<void> {
    const project = this.getProjects().find((p) => p.id === projectId);
    if (!project || project.tags.includes(tagId)) return;
    await this.updateProject({ ...project, tags: [...project.tags, tagId] });
  }

  async removeProjectFromTag(projectId: string, tagId: string): Promise<void> {
    const project = this.getProjects().find((p) => p.id === projectId);
    if (!project) return;
    await this.updateProject({ ...project, tags: project.tags.filter((t) => t !== tagId) });
  }

  async addTag(name: string, color: string): Promise<void> {
    const tag: Tag = {
      id: `tag-${nanoid()}`,
      name,
      color,
      order: this.getTags().length,
    };
    await this.storage.addTag(tag);
  }

  async updateTag(tag: Tag): Promise<void> {
    await this.storage.updateTag(tag);
  }

  async deleteTag(tagId: string): Promise<void> {
    await this.storage.deleteTag(tagId);

    // Batch-update all projects that referenced this tag in a single write
    // instead of calling updateProject() per project (which would write N times).
    const projects = this.getProjects();
    const needsUpdate = projects.some((p) => p.tags.includes(tagId));
    if (needsUpdate) {
      const updated = projects.map((p) => ({
        ...p,
        tags: p.tags.filter((t) => t !== tagId),
      }));
      await this.storage.saveProjects(updated);
    }
  }

  async reorderTags(tags: Tag[]): Promise<void> {
    await this.storage.saveTags(tags);
  }

  async showInFolder(projectId: string): Promise<void> {
    const project = this.getProjects().find((p) => p.id === projectId);
    if (!project || isRemoteProject(project)) return;
    await vscode.commands.executeCommand('revealFileInOS', projectUri(project));
  }

  async addToWorkspace(projectId: string): Promise<void> {
    const project = this.getProjects().find((p) => p.id === projectId);
    if (!project) return;
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (folders.some((folder) => workspaceKey(folder.uri) === projectKey(project))) return;
    const added = vscode.workspace.updateWorkspaceFolders(folders.length, 0, {
      uri: projectUri(project),
      name: project.name,
    });
    if (!added) vscode.window.showWarningMessage(t('project.addFailed', project.name));
  }

  async editProjectsFile(): Promise<void> {
    const filePath = this.getProjectsFilePath();
    const uri = vscode.Uri.file(filePath);
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
  }

  async createTask(projectId: string, task: Partial<Task>): Promise<void>;
  async createTask(
    projectId: string,
    title: string,
    category?: TaskCategory,
    priority?: TaskPriority
  ): Promise<void>;
  async createTask(
    projectId: string,
    titleOrTask: string | Partial<Task>,
    category?: TaskCategory,
    priority?: TaskPriority
  ): Promise<void> {
    const input =
      typeof titleOrTask === 'string' ? { title: titleOrTask, category, priority } : titleOrTask;
    const now = Date.now();
    await this.storage.addTask({
      id: `task-${nanoid()}`,
      projectId,
      title: input.title || 'New Task',
      description: input.description || '',
      status: input.status || 'backlog',
      priority: input.priority || 'medium',
      category: input.category || 'feature',
      dueDate: input.dueDate,
      estimatedMinutes: input.estimatedMinutes,
      tags: input.tags || [],
      createdAt: now,
      updatedAt: now,
    });
  }

  async updateTask(task: Task): Promise<void> {
    const updated = { ...task, updatedAt: Date.now() };
    await this.storage.updateTask(updated);
  }

  async deleteTask(taskId: string): Promise<void> {
    await this.storage.deleteTask(taskId);
  }

  async createMilestone(milestone: Milestone): Promise<void>;
  async createMilestone(
    projectId: string,
    title: string,
    description: string,
    dueDate?: number,
    taskIds?: string[]
  ): Promise<void>;
  async createMilestone(
    milestoneOrProjectId: Milestone | string,
    title?: string,
    description?: string,
    dueDate?: number,
    taskIds: string[] = []
  ): Promise<void> {
    if (typeof milestoneOrProjectId === 'string') {
      const milestone: Milestone = {
        id: `milestone-${nanoid()}`,
        projectId: milestoneOrProjectId,
        title: title || '',
        description: description || '',
        dueDate,
        taskIds,
        completedTasks: 0,
        totalTasks: 0,
        progress: 0,
        status: 'upcoming',
        createdAt: Date.now(),
      };
      await this.storage.addMilestone(
        withMilestoneProgress(milestone, this.getTasks(milestone.projectId))
      );
    } else {
      await this.storage.addMilestone(milestoneOrProjectId);
    }
  }

  async updateMilestone(milestone: Milestone): Promise<void> {
    await this.storage.updateMilestone(
      withMilestoneProgress(milestone, this.getTasks(milestone.projectId))
    );
  }

  async deleteMilestone(milestoneId: string): Promise<void> {
    await this.storage.deleteMilestone(milestoneId);
  }

  async addChangelogEntry(entry: ChangelogEntry): Promise<void> {
    await this.storage.addChangelogEntry(entry);
  }

  async createChangelog(
    projectId: string,
    version: string,
    changes: Partial<Pick<ChangelogEntry, 'added' | 'changed' | 'fixed' | 'removed' | 'notes'>>
  ): Promise<void> {
    const entry: ChangelogEntry = {
      id: `changelog-${nanoid()}`,
      projectId,
      version,
      date: Date.now(),
      added: changes.added && changes.added.length > 0 ? changes.added : undefined,
      changed: changes.changed && changes.changed.length > 0 ? changes.changed : undefined,
      fixed: changes.fixed && changes.fixed.length > 0 ? changes.fixed : undefined,
      removed: changes.removed && changes.removed.length > 0 ? changes.removed : undefined,
      notes: changes.notes,
      visibility: 'private',
    };
    await this.storage.addChangelogEntry(entry);
  }

  async updateChangelog(changelog: ChangelogEntry): Promise<void> {
    await this.storage.updateChangelogEntry(changelog);
  }

  async deleteChangelog(changelogId: string): Promise<void> {
    await this.storage.deleteChangelogEntry(changelogId);
  }

  async createNote(projectId: string, title: string, content: string): Promise<void> {
    const note: Note = {
      id: `note-${nanoid()}`,
      projectId,
      title,
      content,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      tags: [],
    };
    await this.storage.addNote(note);
  }

  async updateNote(note: Note): Promise<void> {
    await this.storage.updateNote(note);
  }

  async deleteNote(noteId: string): Promise<void> {
    await this.storage.deleteNote(noteId);
  }

  async saveContextSnapshot(snapshot: ContextSnapshot): Promise<void> {
    await this.storage.addSnapshot(snapshot);
  }

  async saveSnapshot(projectId: string, snapshot: ContextSnapshot): Promise<void> {
    const snapshotWithProject: ContextSnapshot = { ...snapshot, projectId };
    await this.storage.addSnapshot(snapshotWithProject);
    // Enforce retention: keep at most 50 snapshots per project to prevent
    // unbounded growth over time.
    await this.pruneSnapshots(projectId, 50);
  }

  /** Remove oldest snapshots beyond the retention limit for a project. */
  private async pruneSnapshots(projectId: string, maxKeep: number): Promise<void> {
    const snapshots = this.storage.getSnapshots().filter((s) => s.projectId === projectId);
    if (snapshots.length <= maxKeep) return;
    const sorted = snapshots.sort((a, b) => b.timestamp - a.timestamp);
    const toRemove = sorted.slice(maxKeep);
    const removeIds = new Set(toRemove.map((s) => s.id));
    const allSnapshots = this.storage.getSnapshots().filter((s) => !removeIds.has(s.id));
    await this.storage.saveSnapshots(allSnapshots);
  }

  getLatestSnapshot(projectId: string): ContextSnapshot | undefined {
    // Storage already caches the list and updates it after local saves and external reloads.
    let latest: ContextSnapshot | undefined;
    for (const entry of this.storage.getSnapshots()) {
      if (entry.projectId === projectId && (!latest || entry.timestamp >= latest.timestamp)) {
        latest = entry;
      }
    }
    return latest;
  }

  async updateSettings(settings: Partial<Settings>): Promise<void> {
    const current = this.getSettings();
    await this.storage.saveSettings({ ...current, ...settings });
  }

  async batchDeleteTasks(taskIds: string[]): Promise<void> {
    const idSet = new Set(taskIds);
    const tasks = this.storage.getTasks().filter((t) => !idSet.has(t.id));
    await this.storage.saveTasks(tasks);
  }

  async batchUpdateTaskStatus(taskIds: string[], status: TaskStatus): Promise<void> {
    const idSet = new Set(taskIds);
    const tasks = this.storage
      .getTasks()
      .map((t) => (idSet.has(t.id) ? { ...t, status, updatedAt: Date.now() } : t));
    await this.storage.saveTasks(tasks);
  }

  async batchDeleteProjects(projectIds: string[]): Promise<void> {
    const idSet = new Set(projectIds);
    const data = this.storage.getData();
    const newData: StorageData = {
      ...data,
      projects: data.projects.filter((p) => !idSet.has(p.id)),
      tasks: data.tasks.filter((t) => !idSet.has(t.projectId)),
      milestones: data.milestones.filter((m) => !idSet.has(m.projectId)),
      changelog: data.changelog.filter((c) => !idSet.has(c.projectId)),
      snapshots: data.snapshots.filter((s) => !idSet.has(s.projectId)),
      notes: data.notes.filter((n) => !idSet.has(n.projectId)),
    };
    await this.storage.saveData(newData);
  }

  async restoreProject(
    project: Project,
    tasks: Task[],
    milestones?: Milestone[],
    changelog?: ChangelogEntry[],
    snapshots?: ContextSnapshot[],
    notes?: Note[]
  ): Promise<void> {
    // One undo is one write. Partial undo used to leave an incomplete project
    // and rotate a whole backup generation for each restored task.
    const data = this.storage.getData();
    if (data.projects.some((p) => p.id === project.id || projectKey(p) === projectKey(project))) {
      throw new Error(t('storage.conflict'));
    }
    const append = <T extends { id: string; projectId: string }>(
      existing: T[],
      restored: T[] = []
    ) => {
      const ids = new Set(existing.map((item) => item.id));
      if (restored.some((item) => item.projectId !== project.id || ids.has(item.id))) {
        throw new Error(t('storage.conflict'));
      }
      return [...existing, ...restored];
    };
    await this.storage.saveData({
      ...data,
      projects: [...data.projects, project],
      tasks: append(data.tasks, tasks),
      milestones: append(data.milestones, milestones),
      changelog: append(data.changelog, changelog),
      snapshots: append(data.snapshots, snapshots),
      notes: append(data.notes, notes),
    });
  }

  private async detectProjectType(rootPath: string, uri?: vscode.Uri): Promise<Project['type']> {
    // When a URI is provided (e.g. remote workspace), use vscode.workspace.fs
    // which can access both local and remote file systems. Otherwise fall
    // back to fs.promises for local paths (faster, no URI overhead).
    const exists = async (p: string) => {
      if (uri) {
        try {
          await vscode.workspace.fs.stat(vscode.Uri.joinPath(uri, p));
          return true;
        } catch {
          return false;
        }
      }
      try {
        await fs.promises.access(path.join(rootPath, p));
        return true;
      } catch {
        return false;
      }
    };
    if (await exists('.git')) return 'git';
    if (await exists('.hg')) return 'mercurial';
    if (await exists('.svn')) return 'svn';
    if (await exists('.vscode')) return 'vscode';
    if (await exists('package.json')) return 'node';
    if (await exists('Cargo.toml')) return 'rust';
    if (await exists('go.mod')) return 'go';
    if (
      (await exists('requirements.txt')) ||
      (await exists('pyproject.toml')) ||
      (await exists('setup.py'))
    )
      return 'python';
    if (
      (await exists('pom.xml')) ||
      (await exists('build.gradle')) ||
      (await exists('build.gradle.kts'))
    )
      return 'java';
    return 'any';
  }

  private async getSuggestedFolders(): Promise<string[]> {
    const home = os.homedir();
    const suggestions: string[] = [];

    const commonFolders = [
      'Projects',
      'projects',
      'Workspace',
      'workspace',
      'Code',
      'code',
      'Dev',
      'dev',
      'Development',
      'development',
      'GitHub',
      'github',
      'GitLab',
      'gitlab',
      'Source',
      'source',
      'Repos',
      'repos',
      'Repositories',
    ];

    await Promise.all(
      commonFolders.map(async (folder) => {
        const fullPath = path.join(home, folder);
        try {
          await fs.promises.access(fullPath);
          suggestions.push(fullPath);
        } catch {
          /* ignore */
        }
      })
    );

    return suggestions;
  }

  private async findGitRepos(
    dir: string,
    maxDepth: number,
    currentDepth: number = 0
  ): Promise<Project[]> {
    if (currentDepth >= maxDepth) return [];

    try {
      await fs.promises.access(path.join(dir, '.git'));
    } catch {
      // not a git repo, continue scanning subdirectories
      try {
        const entries = await fs.promises.readdir(dir, { withFileTypes: true });
        const subDirs: string[] = [];
        for (const entry of entries) {
          if (
            entry.isDirectory() &&
            !entry.name.startsWith('.') &&
            entry.name !== 'node_modules' &&
            entry.name !== 'vendor' &&
            entry.name !== 'dist' &&
            entry.name !== 'build' &&
            entry.name !== 'out' &&
            entry.name !== '__pycache__'
          ) {
            subDirs.push(path.join(dir, entry.name));
          }
        }
        const results = await mapAsyncWithLimit(subDirs, 8, (subDir) =>
          this.findGitRepos(subDir, maxDepth, currentDepth + 1)
        );
        return results.flat();
      } catch {
        return [];
      }
    }

    const name = path.basename(dir);
    return [
      {
        id: `git-${nanoid()}`,
        name,
        path: dir,
        tags: [],
        enabled: true,
        type: 'git',
        lifecycle: inferLifecycle(Date.now()),
      },
    ];
  }

  /**
   * Remote-friendly version of findGitRepos that uses vscode.workspace.fs
   * to access files across local and remote file systems. Used when the
   * user selects a folder via the Open Dialog in a remote workspace.
   */
  private async findGitReposRemote(
    dirUri: vscode.Uri,
    maxDepth: number,
    currentDepth: number = 0
  ): Promise<Project[]> {
    if (currentDepth >= maxDepth) return [];

    // Check if this directory is a git repo
    try {
      await vscode.workspace.fs.stat(vscode.Uri.joinPath(dirUri, '.git'));
      const name = path.posix.basename(dirUri.path);
      const remote = remoteFromUri(dirUri);
      return [
        {
          id: `git-${nanoid()}`,
          name,
          path: dirUri.path,
          tags: [],
          enabled: true,
          type: 'git',
          lifecycle: inferLifecycle(Date.now()),
          ...(remote ? { remote } : {}),
        },
      ];
    } catch {
      // not a git repo — scan subdirectories
    }

    try {
      const entries = await vscode.workspace.fs.readDirectory(dirUri);
      const skipDirs = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', '__pycache__']);
      const subDirUris: vscode.Uri[] = [];
      for (const [name, type] of entries) {
        if (type === vscode.FileType.Directory && !name.startsWith('.') && !skipDirs.has(name)) {
          subDirUris.push(vscode.Uri.joinPath(dirUri, name));
        }
      }
      const results = await mapAsyncWithLimit(subDirUris, 8, (subUri) =>
        this.findGitReposRemote(subUri, maxDepth, currentDepth + 1)
      );
      return results.flat();
    } catch {
      return [];
    }
  }

  private async findVSCodeWorkspaces(
    dir: string,
    maxDepth: number,
    currentDepth: number = 0
  ): Promise<Project[]> {
    if (currentDepth >= maxDepth) return [];

    const projects: Project[] = [];

    try {
      const entries = await fs.promises.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith('.code-workspace')) {
          const workspacePath = path.join(dir, entry.name);
          const name = entry.name.replace('.code-workspace', '');
          projects.push({
            id: `vscode-${nanoid()}`,
            name,
            path: workspacePath,
            tags: [],
            enabled: true,
            type: 'vscode',
            lifecycle: inferLifecycle(Date.now()),
          });
        } else if (
          entry.isDirectory() &&
          !entry.name.startsWith('.') &&
          entry.name !== 'node_modules'
        ) {
          const subDir = path.join(dir, entry.name);
          const subProjects = await this.findVSCodeWorkspaces(subDir, maxDepth, currentDepth + 1);
          projects.push(...subProjects);
        }
      }
    } catch {
      /* ignore */
    }

    return projects;
  }

  async autoDetectProjects(): Promise<Project[]> {
    const settings = this.getSettings();
    const config = vscode.workspace.getConfiguration('projectManagerPro');
    const masterAutoDetect = config.get<boolean>('autoDetect', true);
    const detectGit = masterAutoDetect && settings.autoDetectGit;
    const detectVSCode = masterAutoDetect && settings.autoDetectVSCode;

    if (!detectGit && !detectVSCode) {
      return [];
    }

    const detected: Project[] = [];
    const detectedPaths = new Set<string>();

    let foldersToScan: string[];

    if (settings.gitBaseFolders.length > 0) {
      foldersToScan = settings.gitBaseFolders.map((f) => f.replace(/^~/, os.homedir()));
    } else {
      foldersToScan = await this.getSuggestedFolders();
    }

    if (foldersToScan.length === 0) {
      const home = os.homedir();
      try {
        const entries = await fs.promises.readdir(home, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() && !entry.name.startsWith('.')) {
            const fullPath = path.join(home, entry.name);
            foldersToScan.push(fullPath);
          }
        }
      } catch {
        /* ignore */
      }
    }

    if (detectGit) {
      for (const folder of foldersToScan) {
        try {
          await fs.promises.access(folder);
          const gitProjects = await this.findGitRepos(folder, settings.gitMaxDepth);
          for (const project of gitProjects) {
            const key = projectKey(project);
            if (!detectedPaths.has(key)) {
              detectedPaths.add(key);
              detected.push(project);
            }
          }
        } catch {
          /* ignore missing folder */
        }
      }
    }

    if (detectVSCode) {
      for (const folder of foldersToScan) {
        try {
          await fs.promises.access(folder);
          const vscodeProjects = await this.findVSCodeWorkspaces(folder, 2);
          for (const project of vscodeProjects) {
            const key = projectKey(project);
            if (!detectedPaths.has(key)) {
              detectedPaths.add(key);
              detected.push(project);
            }
          }
        } catch {
          /* ignore missing folder */
        }
      }
    }

    return detected;
  }

  async refreshProjects(): Promise<void> {
    // Real reload: force a disk read with retry for both projects and
    // metadata, so a partial-write window doesn't surface an empty list.
    // The caller (extension.ts handler) pushes the result to the webview
    // after this returns.
    await Promise.all([this.storage.forceReloadProjects(), this.storage.forceReloadMetadata()]);
  }

  async addDetectFolder(): Promise<void> {
    // Use the current workspace folder as the default location so the
    // dialog opens in the right place (local or remote file system).
    const defaultUri = vscode.workspace.workspaceFolders?.[0]?.uri || vscode.Uri.file(os.homedir());
    const result = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      defaultUri,
      openLabel: t('detect.selectFolder'),
    });

    if (!result || result.length === 0) return;

    const selectedUri = result[0];
    const isRemote = selectedUri.scheme === 'vscode-remote';
    if (selectedUri.scheme && selectedUri.scheme !== 'file' && !remoteFromUri(selectedUri)) {
      vscode.window.showWarningMessage(t('project.unsupportedUri', selectedUri.toString()));
      return;
    }
    const folderPath = isRemote ? selectedUri.path : selectedUri.fsPath;

    const detected = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: t('progress.scanning', path.basename(folderPath)),
        cancellable: false,
      },
      async () => {
        // Use vscode.workspace.fs for remote folders (works from a UI
        // extension); use fs.promises for local folders (faster).
        if (isRemote) {
          return this.findGitReposRemote(selectedUri, 3);
        }
        return this.findGitRepos(folderPath, 3);
      }
    );

    if (detected.length === 0) {
      vscode.window.showInformationMessage(t('detect.noGitRepos'));
      return;
    }

    const existing = this.getProjects();
    const existingKeys = new Set(existing.map(projectKey));
    const newDetected = detected.filter((d) => !existingKeys.has(projectKey(d)));

    if (newDetected.length === 0) {
      vscode.window.showInformationMessage(t('detect.allSaved'));
      return;
    }

    const items = newDetected.map((p) => ({
      label: `$(repo) ${p.name}`,
      description: p.path,
      picked: true,
      project: p,
    }));

    const selected = await vscode.window.showQuickPick(items, {
      canPickMany: true,
      placeHolder: t('detect.selectProjects', newDetected.length),
    });

    if (!selected || selected.length === 0) return;

    const projectsToAdd = await this.appendNewProjects(selected.map((s) => s.project));

    vscode.window.showInformationMessage(
      t('detect.added', projectsToAdd.length, projectsToAdd.length !== 1 ? 's' : '')
    );
  }

  private getIDEPaths(): { name: string; paths: string[] }[] {
    const home = os.homedir();
    const platform = os.platform();

    if (platform === 'darwin') {
      return [
        {
          name: 'VS Code',
          paths: [
            path.join(
              home,
              'Library',
              'Application Support',
              'Code',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'VS Code Insiders',
          paths: [
            path.join(
              home,
              'Library',
              'Application Support',
              'Code - Insiders',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'Trae',
          paths: [
            path.join(
              home,
              'Library',
              'Application Support',
              'Trae',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
            path.join(
              home,
              'Library',
              'Application Support',
              'Trae CN',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'Cursor',
          paths: [
            path.join(
              home,
              'Library',
              'Application Support',
              'Cursor',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'Windsurf',
          paths: [
            path.join(
              home,
              'Library',
              'Application Support',
              'Windsurf',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
      ];
    } else if (platform === 'win32') {
      return [
        {
          name: 'VS Code',
          paths: [
            path.join(
              home,
              'AppData',
              'Roaming',
              'Code',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'VS Code Insiders',
          paths: [
            path.join(
              home,
              'AppData',
              'Roaming',
              'Code - Insiders',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'Trae',
          paths: [
            path.join(
              home,
              'AppData',
              'Roaming',
              'Trae',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
            path.join(
              home,
              'AppData',
              'Roaming',
              'Trae CN',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
      ];
    } else {
      return [
        {
          name: 'VS Code',
          paths: [
            path.join(
              home,
              '.config',
              'Code',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'VS Code Insiders',
          paths: [
            path.join(
              home,
              '.config',
              'Code - Insiders',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
        {
          name: 'Trae',
          paths: [
            path.join(
              home,
              '.config',
              'Trae',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
            path.join(
              home,
              '.config',
              'Trae CN',
              'User',
              'globalStorage',
              'alefragnani.project-manager'
            ),
          ],
        },
      ];
    }
  }

  async importFromProjectManager(): Promise<void> {
    const idePaths = this.getIDEPaths();
    const foundSources: { name: string; path: string }[] = [];

    for (const ide of idePaths) {
      for (const dir of ide.paths) {
        const projectsJsonPath = path.join(dir, 'projects.json');
        try {
          await fs.promises.access(projectsJsonPath);
          foundSources.push({ name: ide.name, path: projectsJsonPath });
        } catch {
          /* ignore */
        }
      }
    }

    let foundPath: string | undefined;
    let sourceName = 'JSON';
    if (foundSources.length) {
      const picked = await vscode.window.showQuickPick(
        [
          ...foundSources.map((s) => ({ label: s.name, description: s.path, path: s.path })),
          { label: t('import.chooseJson'), description: '', path: '' },
        ],
        { placeHolder: t('import.selectIde') }
      );
      if (!picked) return;
      foundPath = picked.path;
      if (foundPath) sourceName = picked.label;
    }

    if (!foundPath) {
      const result = await vscode.window.showOpenDialog({
        canSelectFiles: true,
        canSelectFolders: false,
        canSelectMany: false,
        defaultUri: vscode.Uri.file(os.homedir()),
        filters: { JSON: ['json'] },
        openLabel: t('import.selectFile'),
      });
      if (!result?.length) return;
      foundPath = result[0].fsPath;
    }

    try {
      const data: unknown = JSON.parse(await fs.promises.readFile(foundPath, 'utf8'));
      if (!Array.isArray(data)) {
        vscode.window.showErrorMessage(t('import.invalidFormat'));
        return;
      }
      const { rows, invalid } = await readImportRows(data, this.getProjects());
      if (!rows.length) {
        if (invalid) vscode.window.showErrorMessage(t('import.invalidRecords'));
        else vscode.window.showInformationMessage(t('import.noNewProjects'));
        return;
      }
      const selected = await vscode.window.showQuickPick(
        rows.map((row) => ({
          label: '$(repo) ' + row.name,
          description: row.remote
            ? (row.remote.host || row.remote.container) + ' · ' + row.path
            : row.path,
          picked: true,
          row,
        })),
        { canPickMany: true, placeHolder: t('import.selectPlaceholder', sourceName, rows.length) }
      );
      if (!selected?.length) return;

      // The selection dialog can stay open while another window changes the library.
      const current = this.storage.getData();
      const updated = mergeImport(
        current,
        selected.map((item) => item.row)
      );
      const count = updated.projects.length - current.projects.length;
      if (!count) {
        vscode.window.showInformationMessage(t('import.noNewProjects'));
        return;
      }
      await this.storage.saveData(updated);
      const msg = t('import.success', count, count !== 1 ? 's' : '', sourceName);
      vscode.window.showInformationMessage(invalid ? msg + t('import.skipped', invalid) : msg);
    } catch (error) {
      vscode.window.showErrorMessage(t('import.failed', String(error)));
    }
  }
}

/**
 * Map an array through an async iterator while limiting the number of
 * in-flight promises. Prevents runaway concurrency during deep directory scans.
 */
async function mapAsyncWithLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const currentIndex = index++;
      results[currentIndex] = await fn(items[currentIndex]);
    }
  }

  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(limit, items.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}
