/**
 * Project Manager X
 * Copyright (c) 2026 Maiwulanjiang Maiming <mawlan.momin@gmail.com>
 * Licensed under GPL-3.0
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import {
  StorageData,
  Project,
  ProjectType,
  ProjectLifecycle,
  Tag,
  Settings,
  Task,
  Milestone,
  ChangelogEntry,
  ContextSnapshot,
  Note,
  DEFAULT_SETTINGS,
  DEFAULT_TAGS,
  DATA_VERSION,
} from '../types';
import { runMigrations } from './migrations';
import { BackupManager } from './backup';
import { t } from './i18n';

interface RawProject {
  id?: string;
  name?: string;
  path?: string;
  rootPath?: string;
  description?: string;
  nature?: Project['nature'];
  tags?: string[];
  enabled?: boolean;
  lastOpened?: number;
  type?: string;
  lifecycle?: string;
  lifecycleOverride?: string;
  remote?: Project['remote'];
  health?: Project['health'];
}

interface StoredMetadata {
  tasks?: Task[];
  milestones?: Milestone[];
  changelog?: ChangelogEntry[];
  snapshots?: ContextSnapshot[];
  notes?: Note[];
  tags?: Tag[];
  settings?: Settings;
  dataVersion?: number;
}

const STORAGE_KEY = 'projectManagerPro';
const PROJECTS_FILE = 'projects.json';
const METADATA_FILE = 'metadata.json';

const RemoteSchema = z
  .object({
    type: z.enum(['ssh', 'docker', 'wsl', 'devcontainer', 'codespaces']),
    host: z.string().optional(),
    container: z.string().optional(),
  })
  .optional();

const ProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  description: z.string().optional(),
  nature: z
    .enum([
      'research',
      'personal',
      'public-oss',
      'vscode-extension',
      'mobile-app',
      'web-app',
      'library',
      'content',
      'client-work',
      'experiment',
      'template',
      'monorepo',
    ])
    .optional(),
  tags: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
  lastOpened: z.number().optional(),
  type: z.string().default('any'),
  lifecycle: z.string().default('active'),
  lifecycleOverride: z.string().optional(),
  remote: RemoteSchema,
  health: z.any().optional(),
});

const ProjectsFileSchema = z.array(ProjectSchema);

const MetadataSchema = z
  .object({
    tasks: z.array(z.any()).optional(),
    milestones: z.array(z.any()).optional(),
    changelog: z.array(z.any()).optional(),
    snapshots: z.array(z.any()).optional(),
    notes: z.array(z.any()).optional(),
    tags: z.array(z.any()).optional(),
    settings: z.record(z.any()).optional(),
    dataVersion: z.number().optional(),
  })
  .passthrough();

export class Storage {
  private cache: StorageData | null = null;
  private projectsFilePath: string;
  private metadataFilePath: string;
  private initialized = false;
  backupManager?: BackupManager;
  /**
   * Called after a data file is successfully written to disk.
   * The key identifies which file ('projects' or 'metadata') and the
   * content is the raw JSON string — used by SmartFileWatcher to skip
   * self-writes.
   */
  onAfterWrite?: (key: string, content: string) => void;

  constructor(private context: vscode.ExtensionContext) {
    const configLocation = vscode.workspace
      .getConfiguration('projectManagerPro')
      .get<string>('projectsLocation', '');
    if (configLocation) {
      const base = expandHomePath(configLocation);
      if (!validatePathSafety(base)) {
        vscode.window.showWarningMessage(t('project.pathUnsafe'));
        const defaultBase = getAppDataDir();
        this.projectsFilePath = path.join(defaultBase, PROJECTS_FILE);
        this.metadataFilePath = path.join(defaultBase, METADATA_FILE);
      } else {
        this.projectsFilePath = path.join(base, PROJECTS_FILE);
        this.metadataFilePath = path.join(base, METADATA_FILE);
      }
    } else {
      const base = getAppDataDir();
      this.projectsFilePath = path.join(base, PROJECTS_FILE);
      this.metadataFilePath = path.join(base, METADATA_FILE);
    }
  }

  /**
   * Pre-load data from disk using async I/O. Must be called once during
   * activation before any sync getter is used.
   */
  async init(): Promise<void> {
    if (this.initialized) return;
    this.cache = await this.getDataInnerAsync();
    this.initialized = true;
  }

  setBackupManager(bm: BackupManager): void {
    this.backupManager = bm;
  }

  getProjectsFilePath(): string {
    return this.projectsFilePath;
  }

  getMetadataFilePath(): string {
    return this.metadataFilePath;
  }

  // ─── Projects file ──────────────────────────────────────────────

  private async loadProjectsFromFileAsync(): Promise<Project[]> {
    try {
      await fs.promises.access(this.projectsFilePath);
    } catch {
      return [];
    }
    try {
      const content = await fs.promises.readFile(this.projectsFilePath, 'utf-8');
      const raw = JSON.parse(content);
      if (!Array.isArray(raw)) return [];

      const result = ProjectsFileSchema.safeParse(raw);
      if (!result.success) {
        vscode.window.showErrorMessage(t('project.validationFailed'));
        return [];
      }

      return result.data.map((item: RawProject) => ({
        id: item.id || Date.now().toString(),
        name: item.name || '',
        path: item.path || item.rootPath || '',
        description: item.description,
        nature: item.nature,
        tags: item.tags || [],
        enabled: item.enabled !== false,
        lastOpened: item.lastOpened || 0,
        type: (item.type || 'any') as ProjectType,
        lifecycle: (item.lifecycle || 'active') as ProjectLifecycle,
        lifecycleOverride: item.lifecycleOverride as ProjectLifecycle | undefined,
        remote: item.remote,
        health: item.health,
      }));
    } catch {
      return this.cache ? this.cache.projects : [];
    }
  }

  // ─── Metadata file ──────────────────────────────────────────────

  private async loadMetadataFromFileAsync(): Promise<StoredMetadata> {
    try {
      await fs.promises.access(this.metadataFilePath);
    } catch {
      return {};
    }
    try {
      const content = await fs.promises.readFile(this.metadataFilePath, 'utf-8');
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Metadata root is not an object');
      }
      const result = MetadataSchema.safeParse(parsed);
      if (!result.success) {
        vscode.window.showErrorMessage(t('project.metadataValidationFailed'));
        throw new Error('Metadata schema validation failed');
      }
      return result.data as StoredMetadata;
    } catch {
      return this.cache
        ? {
            tasks: this.cache.tasks,
            milestones: this.cache.milestones,
            changelog: this.cache.changelog,
            snapshots: this.cache.snapshots,
            notes: this.cache.notes,
            tags: this.cache.tags,
            settings: this.cache.settings,
            dataVersion: DATA_VERSION,
          }
        : {};
    }
  }

  /**
   * One-time migration: if metadata.json does not exist yet but the old
   * globalState key has data, write it to metadata.json so other IDEs can
   * read it. After a successful write the globalState key is cleared to
   * avoid re-migrating on the next activation.
   */
  private async migrateGlobalStateToFile(): Promise<void> {
    try {
      await fs.promises.access(this.metadataFilePath);
      return; // file already exists
    } catch {
      // file doesn't exist, proceed with migration
    }

    const legacy = this.context.globalState.get<StoredMetadata>(STORAGE_KEY);
    if (!legacy || Object.keys(legacy).length === 0) return;

    // Only migrate if there is real user data (not just the version stamp
    // that getDataInner writes on first activation).
    const hasRealData =
      (legacy.tasks && legacy.tasks.length > 0) ||
      (legacy.milestones && legacy.milestones.length > 0) ||
      (legacy.changelog && legacy.changelog.length > 0) ||
      (legacy.snapshots && legacy.snapshots.length > 0) ||
      (legacy.notes && legacy.notes.length > 0) ||
      (legacy.tags &&
        legacy.tags.length > 0 &&
        legacy.tags.some((t) => t.id !== 'personal' && t.id !== 'work' && t.id !== 'learning')) ||
      (legacy.settings && JSON.stringify(legacy.settings) !== JSON.stringify(DEFAULT_SETTINGS));

    if (!hasRealData) return;

    try {
      const dir = path.dirname(this.metadataFilePath);
      await fs.promises.mkdir(dir, { recursive: true });
      const content = JSON.stringify(
        {
          tasks: legacy.tasks || [],
          milestones: legacy.milestones || [],
          changelog: legacy.changelog || [],
          snapshots: legacy.snapshots || [],
          notes: legacy.notes || [],
          tags: legacy.tags || [...DEFAULT_TAGS],
          settings: { ...DEFAULT_SETTINGS, ...(legacy.settings || {}) },
          dataVersion: legacy.dataVersion || DATA_VERSION,
        },
        null,
        2
      );
      const tmpPath = `${this.metadataFilePath}.${process.pid}.${randomUUID()}.tmp`;
      await fs.promises.writeFile(tmpPath, content, 'utf-8');
      await fs.promises.rename(tmpPath, this.metadataFilePath);
      // Clear globalState to avoid re-migrating
      await this.context.globalState.update(STORAGE_KEY, undefined);
      vscode.window.showInformationMessage(t('project.migrated'));
    } catch {
      // Non-fatal: the next activation will try again.
    }
  }

  // ─── Force reload (with retry) ──────────────────────────────────

  async forceReloadProjects(options?: { attempts?: number; delayMs?: number }): Promise<Project[]> {
    const attempts = options?.attempts ?? 5;
    const delayMs = options?.delayMs ?? 50;

    let lastError: unknown = null;
    for (let i = 0; i < attempts; i++) {
      try {
        await fs.promises.access(this.projectsFilePath);
      } catch {
        if (this.cache) {
          this.cache = { ...this.cache, projects: [] };
        }
        return [];
      }
      try {
        const content = await fs.promises.readFile(this.projectsFilePath, 'utf-8');
        const raw = JSON.parse(content);
        if (!Array.isArray(raw)) {
          throw new Error('Root is not an array');
        }
        const result = ProjectsFileSchema.safeParse(raw);
        if (!result.success) {
          throw new Error('Schema validation failed');
        }
        const projects = result.data.map((item: RawProject) => ({
          id: item.id || Date.now().toString(),
          name: item.name || '',
          path: item.path || item.rootPath || '',
          description: item.description,
          nature: item.nature,
          tags: item.tags || [],
          enabled: item.enabled !== false,
          lastOpened: item.lastOpened || 0,
          type: (item.type || 'any') as ProjectType,
          lifecycle: (item.lifecycle || 'active') as ProjectLifecycle,
          lifecycleOverride: item.lifecycleOverride as ProjectLifecycle | undefined,
          remote: item.remote,
          health: item.health,
        }));
        if (this.cache) {
          this.cache = { ...this.cache, projects };
        } else {
          this.cache = {
            projects,
            tasks: [],
            milestones: [],
            changelog: [],
            snapshots: [],
            notes: [],
            tags: [...DEFAULT_TAGS],
            settings: { ...DEFAULT_SETTINGS },
          };
        }
        return projects;
      } catch (e) {
        lastError = e;
        if (i < attempts - 1) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }
    vscode.window.showErrorMessage(t('project.readFailed', String(attempts), String(lastError)));
    return this.cache ? this.cache.projects : [];
  }

  /**
   * Force-reload metadata.json from disk (with retry). Used when the
   * file watcher detects an external change.
   */
  async forceReloadMetadata(options?: { attempts?: number; delayMs?: number }): Promise<void> {
    const attempts = options?.attempts ?? 5;
    const delayMs = options?.delayMs ?? 50;

    let lastError: unknown = null;
    for (let i = 0; i < attempts; i++) {
      try {
        await fs.promises.access(this.metadataFilePath);
      } catch {
        if (this.cache) {
          this.cache = {
            ...this.cache,
            tasks: [],
            milestones: [],
            changelog: [],
            snapshots: [],
            notes: [],
            tags: [...DEFAULT_TAGS],
            settings: { ...DEFAULT_SETTINGS },
          };
        }
        return;
      }
      try {
        const content = await fs.promises.readFile(this.metadataFilePath, 'utf-8');
        const raw = MetadataSchema.parse(JSON.parse(content)) as StoredMetadata;
        if (this.cache) {
          this.cache = {
            ...this.cache,
            tasks: raw.tasks || [],
            milestones: raw.milestones || [],
            changelog: raw.changelog || [],
            snapshots: raw.snapshots || [],
            notes: raw.notes || [],
            tags: raw.tags || [...DEFAULT_TAGS],
            settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
          };
        } else {
          this.cache = {
            projects: [],
            tasks: raw.tasks || [],
            milestones: raw.milestones || [],
            changelog: raw.changelog || [],
            snapshots: raw.snapshots || [],
            notes: raw.notes || [],
            tags: raw.tags || [...DEFAULT_TAGS],
            settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) },
          };
        }
        return;
      } catch (e) {
        lastError = e;
        if (i < attempts - 1) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }
    }
    vscode.window.showErrorMessage(
      t('project.metadataReadFailed', String(attempts), String(lastError))
    );
  }

  // ─── Atomic file writes ─────────────────────────────────────────

  /**
   * Atomically replace a file by writing to a temp file then renaming.
   * On Windows, rename() fails if the target already exists, so we
   * fall back to copyFile + unlink.
   */
  private async atomicWriteFile(targetPath: string, content: string): Promise<void> {
    const dir = path.dirname(targetPath);
    await fs.promises.mkdir(dir, { recursive: true });
    const tmpPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await fs.promises.writeFile(tmpPath, content, 'utf-8');
      try {
        await fs.promises.rename(tmpPath, targetPath);
      } catch (renameErr) {
        // On Windows, rename fails if target exists (EPERM / EEXIST).
        // Fall back to copyFile + unlink which works cross-platform.
        const err = renameErr as NodeJS.ErrnoException;
        if (err.code === 'EPERM' || err.code === 'EEXIST' || err.code === 'EACCES') {
          await fs.promises.copyFile(tmpPath, targetPath);
          try {
            await fs.promises.unlink(tmpPath);
          } catch {
            /* ignore */
          }
        } else {
          throw renameErr;
        }
      }
    } catch (e) {
      try {
        await fs.promises.unlink(tmpPath);
      } catch {
        /* ignore */
      }
      throw e;
    }
  }

  private async saveProjectsToFile(projects: Project[]): Promise<void> {
    const content = JSON.stringify(projects, null, 2);
    await this.atomicWriteFile(this.projectsFilePath, content);
    this.onAfterWrite?.('projects', content);
  }

  private async saveMetadataToFile(metadata: StoredMetadata): Promise<void> {
    const content = JSON.stringify(metadata, null, 2);
    await this.atomicWriteFile(this.metadataFilePath, content);
    this.onAfterWrite?.('metadata', content);
  }

  // ─── Cache / getData ────────────────────────────────────────────

  private async getDataInnerAsync(): Promise<StorageData> {
    let projects = await this.loadProjectsFromFileAsync();

    // On first activation, migrate legacy globalState data to metadata.json
    // so that tags/tasks/etc. are shared across IDEs.
    const fileMetadata = await this.loadMetadataFromFileAsync();
    const legacyMetadata = this.context.globalState.get<StoredMetadata>(STORAGE_KEY);

    // Determine which metadata source to use:
    // 1. If metadata.json exists and has data → use it (authoritative)
    // 2. Else if globalState has data → use it (and schedule migration)
    // 3. Else → use defaults
    let metadata: StoredMetadata;
    const fileHasData =
      (fileMetadata.tasks && fileMetadata.tasks.length > 0) ||
      (fileMetadata.milestones && fileMetadata.milestones.length > 0) ||
      (fileMetadata.changelog && fileMetadata.changelog.length > 0) ||
      (fileMetadata.snapshots && fileMetadata.snapshots.length > 0) ||
      (fileMetadata.notes && fileMetadata.notes.length > 0) ||
      (fileMetadata.tags && fileMetadata.tags.length > 0) ||
      fileMetadata.settings !== undefined;

    if (fileHasData) {
      metadata = fileMetadata;
    } else if (legacyMetadata && Object.keys(legacyMetadata).length > 0) {
      metadata = legacyMetadata;
      // Schedule async migration — don't block the initial load
      this.migrateGlobalStateToFile().catch(() => {});
    } else {
      metadata = {};
    }

    // Run migrations if needed
    const storedVersion = metadata.dataVersion;
    if (storedVersion !== undefined && storedVersion < DATA_VERSION) {
      const migrated = runMigrations(
        {
          projects,
          tasks: metadata.tasks || [],
          milestones: metadata.milestones || [],
          changelog: metadata.changelog || [],
          snapshots: metadata.snapshots || [],
          notes: metadata.notes || [],
          tags: metadata.tags || [...DEFAULT_TAGS],
          settings: { ...DEFAULT_SETTINGS, ...(metadata.settings || {}) },
        },
        storedVersion
      );
      projects = migrated.projects;
      // Write migrated data to metadata.json (fire-and-forget)
      this.saveMetadataToFile({
        tasks: migrated.tasks,
        milestones: migrated.milestones,
        changelog: migrated.changelog,
        snapshots: migrated.snapshots,
        notes: migrated.notes,
        tags: migrated.tags,
        settings: migrated.settings,
        dataVersion: DATA_VERSION,
      }).catch(() => {});
    }

    return {
      projects,
      tasks: metadata.tasks || [],
      milestones: metadata.milestones || [],
      changelog: metadata.changelog || [],
      snapshots: metadata.snapshots || [],
      notes: metadata.notes || [],
      tags: metadata.tags || [...DEFAULT_TAGS],
      settings: { ...DEFAULT_SETTINGS, ...(metadata.settings || {}) },
    };
  }

  getData(): StorageData {
    if (this.cache) {
      return this.cache;
    }
    // Cache is null (either not initialized or invalidated).
    // Fall back to sync read. In normal operation, init() pre-populates
    // the cache so this path is rarely hit.
    this.cache = this.getDataInnerSync();
    this.initialized = true;
    return this.cache;
  }

  /**
   * Synchronous fallback for getData() — only used if init() was not
   * called before a sync getter. Prefer calling init() during activation.
   */
  private getDataInnerSync(): StorageData {
    let projects: Project[] = [];
    if (fs.existsSync(this.projectsFilePath)) {
      try {
        const content = fs.readFileSync(this.projectsFilePath, 'utf-8');
        const raw = JSON.parse(content);
        if (Array.isArray(raw)) {
          const result = ProjectsFileSchema.safeParse(raw);
          if (result.success) {
            projects = result.data.map((item: RawProject) => ({
              id: item.id || Date.now().toString(),
              name: item.name || '',
              path: item.path || item.rootPath || '',
              description: item.description,
              nature: item.nature,
              tags: item.tags || [],
              enabled: item.enabled !== false,
              lastOpened: item.lastOpened || 0,
              type: (item.type || 'any') as ProjectType,
              lifecycle: (item.lifecycle || 'active') as ProjectLifecycle,
              lifecycleOverride: item.lifecycleOverride as ProjectLifecycle | undefined,
              remote: item.remote,
              health: item.health,
            }));
          } else {
            vscode.window.showErrorMessage(t('project.validationFailed'));
          }
        }
      } catch {
        // keep empty
      }
    }

    let metadata: StoredMetadata = {};
    const fileExists = fs.existsSync(this.metadataFilePath);
    if (fileExists) {
      try {
        const content = fs.readFileSync(this.metadataFilePath, 'utf-8');
        const parsed = JSON.parse(content);
        // Only use parsed data if it's a plain object (not an array)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          metadata = parsed as StoredMetadata;
        }
      } catch {
        // keep empty
      }
    }

    // If metadata.json has no real data, check globalState (same logic as async version)
    const metadataHasData =
      (metadata.tasks && metadata.tasks.length > 0) ||
      (metadata.milestones && metadata.milestones.length > 0) ||
      (metadata.changelog && metadata.changelog.length > 0) ||
      (metadata.snapshots && metadata.snapshots.length > 0) ||
      (metadata.notes && metadata.notes.length > 0) ||
      (metadata.tags && metadata.tags.length > 0) ||
      metadata.settings !== undefined;

    if (!metadataHasData) {
      const legacyMetadata = this.context.globalState.get<StoredMetadata>(STORAGE_KEY);
      if (legacyMetadata && Object.keys(legacyMetadata).length > 0) {
        metadata = legacyMetadata;
      }
    }

    return {
      projects,
      tasks: metadata.tasks || [],
      milestones: metadata.milestones || [],
      changelog: metadata.changelog || [],
      snapshots: metadata.snapshots || [],
      notes: metadata.notes || [],
      tags: metadata.tags || [...DEFAULT_TAGS],
      settings: { ...DEFAULT_SETTINGS, ...(metadata.settings || {}) },
    };
  }

  invalidateCache(): void {
    this.cache = null;
  }

  // ─── Save operations ────────────────────────────────────────────

  private async saveMetadata(data: StorageData): Promise<void> {
    await this.saveMetadataToFile({
      tasks: data.tasks,
      milestones: data.milestones,
      changelog: data.changelog,
      snapshots: data.snapshots,
      notes: data.notes,
      tags: data.tags,
      settings: data.settings,
      dataVersion: DATA_VERSION,
    });
    this.cache = { ...data };
  }

  async saveData(data: StorageData): Promise<void> {
    if (this.backupManager) {
      await this.backupManager.backup();
    }
    await this.saveProjectsToFile(data.projects);
    await this.saveMetadata({ ...data });
  }

  getProjects(): Project[] {
    return this.getData().projects;
  }

  async saveProjects(projects: Project[]): Promise<void> {
    await this.saveProjectsToFile(projects);
    if (this.cache) {
      this.cache = { ...this.cache, projects };
    }
  }

  getTasks(): Task[] {
    return this.getData().tasks;
  }

  async saveTasks(tasks: Task[]): Promise<void> {
    await this.saveMetadata({ ...this.getData(), tasks });
  }

  getMilestones(): Milestone[] {
    return this.getData().milestones;
  }

  async saveMilestones(milestones: Milestone[]): Promise<void> {
    await this.saveMetadata({ ...this.getData(), milestones });
  }

  getChangelog(): ChangelogEntry[] {
    return this.getData().changelog;
  }

  async saveChangelog(changelog: ChangelogEntry[]): Promise<void> {
    await this.saveMetadata({ ...this.getData(), changelog });
  }

  getSnapshots(): ContextSnapshot[] {
    return this.getData().snapshots;
  }

  async saveSnapshots(snapshots: ContextSnapshot[]): Promise<void> {
    await this.saveMetadata({ ...this.getData(), snapshots });
  }

  getNotes(): Note[] {
    return this.getData().notes;
  }

  async saveNotes(notes: Note[]): Promise<void> {
    await this.saveMetadata({ ...this.getData(), notes });
  }

  getTags(): Tag[] {
    return this.getData().tags;
  }

  async saveTags(tags: Tag[]): Promise<void> {
    await this.saveMetadata({ ...this.getData(), tags });
  }

  getSettings(): Settings {
    return this.getData().settings;
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.saveMetadata({ ...this.getData(), settings });
  }

  async addProject(project: Project): Promise<void> {
    const projects = [...this.getProjects(), project];
    await this.saveProjects(projects);
  }

  async updateProject(project: Project): Promise<void> {
    const projects = this.getProjects().map((p) => (p.id === project.id ? project : p));
    if (projects.some((p) => p.id === project.id)) {
      await this.saveProjects(projects);
    }
  }

  async deleteProject(id: string): Promise<void> {
    const data = this.getData();
    await this.saveData({
      ...data,
      projects: data.projects.filter((p) => p.id !== id),
      tasks: data.tasks.filter((t) => t.projectId !== id),
      milestones: data.milestones.filter((m) => m.projectId !== id),
      changelog: data.changelog.filter((c) => c.projectId !== id),
      snapshots: data.snapshots.filter((s) => s.projectId !== id),
      notes: data.notes.filter((n) => n.projectId !== id),
    });
  }

  async addTask(task: Task): Promise<void> {
    await this.saveTasks([...this.getTasks(), task]);
  }

  async updateTask(task: Task): Promise<void> {
    const tasks = this.getTasks().map((t) => (t.id === task.id ? task : t));
    if (tasks.some((t) => t.id === task.id)) {
      await this.saveTasks(tasks);
    }
  }

  async deleteTask(id: string): Promise<void> {
    const tasks = this.getTasks().filter((t) => t.id !== id);
    await this.saveTasks(tasks);
  }

  async addMilestone(milestone: Milestone): Promise<void> {
    await this.saveMilestones([...this.getMilestones(), milestone]);
  }

  async updateMilestone(milestone: Milestone): Promise<void> {
    const milestones = this.getMilestones().map((m) => (m.id === milestone.id ? milestone : m));
    if (milestones.some((m) => m.id === milestone.id)) {
      await this.saveMilestones(milestones);
    }
  }

  async deleteMilestone(id: string): Promise<void> {
    const milestones = this.getMilestones().filter((m) => m.id !== id);
    await this.saveMilestones(milestones);
  }

  async addChangelogEntry(entry: ChangelogEntry): Promise<void> {
    await this.saveChangelog([...this.getChangelog(), entry]);
  }

  async updateChangelogEntry(entry: ChangelogEntry): Promise<void> {
    const changelog = this.getChangelog().map((c) => (c.id === entry.id ? entry : c));
    if (changelog.some((c) => c.id === entry.id)) {
      await this.saveChangelog(changelog);
    }
  }

  async deleteChangelogEntry(id: string): Promise<void> {
    const changelog = this.getChangelog().filter((c) => c.id !== id);
    await this.saveChangelog(changelog);
  }

  async addSnapshot(snapshot: ContextSnapshot): Promise<void> {
    await this.saveSnapshots([...this.getSnapshots(), snapshot]);
  }

  async addNote(note: Note): Promise<void> {
    await this.saveNotes([...this.getNotes(), note]);
  }

  async updateNote(note: Note): Promise<void> {
    const notes = this.getNotes().map((n) => (n.id === note.id ? note : n));
    if (notes.some((n) => n.id === note.id)) {
      await this.saveNotes(notes);
    }
  }

  async deleteNote(id: string): Promise<void> {
    const notes = this.getNotes().filter((n) => n.id !== id);
    await this.saveNotes(notes);
  }

  async addTag(tag: Tag): Promise<void> {
    await this.saveTags([...this.getTags(), tag]);
  }

  async updateTag(tag: Tag): Promise<void> {
    const tags = this.getTags().map((t) => (t.id === tag.id ? tag : t));
    if (tags.some((t) => t.id === tag.id)) {
      await this.saveTags(tags);
    }
  }

  async deleteTag(id: string): Promise<void> {
    const tags = this.getTags().filter((t) => t.id !== id);
    const projects = this.getProjects().map((p) => ({
      ...p,
      tags: p.tags.filter((t) => t !== id),
    }));
    await this.saveData({ ...this.getData(), projects, tags });
  }
}

function expandHomePath(p: string): string {
  let expanded: string;
  if (p.startsWith('~')) {
    expanded = path.join(os.homedir(), p.slice(1));
  } else {
    expanded = p;
  }
  // Normalize and resolve to prevent path traversal
  expanded = path.resolve(path.normalize(expanded));
  return expanded;
}

function validatePathSafety(resolvedPath: string): boolean {
  const home = os.homedir();
  // Normalize both paths and ensure the resolved path is strictly under home.
  // Using path.relative catches both absolute escapes (~/../../etc) and
  // sibling-directory prefix collisions (e.g. /home/user vs /home/user2).
  const rel = path.relative(home, resolvedPath);
  if (rel === '' || rel.startsWith('..')) {
    return false;
  }
  return true;
}

function getAppDataDir(): string {
  const home = os.homedir();
  const dir = path.join(home, '.project-manager-pro');
  try {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // Non-fatal: if we can't create the directory now, file writes will
    // fail later and surface the error to the user at that point.
  }
  return dir;
}
