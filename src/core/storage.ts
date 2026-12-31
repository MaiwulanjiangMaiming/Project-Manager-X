/**
 * Project Manager X
 * Copyright (c) 2026 Maiwulanjiang Maiming <mawlan.momin@gmail.com>
 * SPDX-License-Identifier: LicenseRef-MITNC-1.0
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { withDataLock } from './dataLock';
import { readOptional, replaceFiles } from './storageFiles';
import { mergeStorage } from './mergeStorage';
import { z } from 'zod';
import {
  StorageData,
  Project,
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
  health: z.unknown().optional(),
});

const ProjectsFileSchema = z.array(ProjectSchema);

const records = z.array(z.object({ id: z.string().min(1) }).passthrough()).optional();
const MetadataSchema = z
  .object({
    tasks: records,
    milestones: records,
    changelog: records,
    snapshots: records,
    notes: records,
    tags: records,
    settings: z.record(z.unknown()).optional(),
    dataVersion: z.number().int().min(0).max(DATA_VERSION).optional(),
  })
  .passthrough();

function parseProjects(text?: string): Project[] {
  if (text === undefined) return [];
  return ProjectsFileSchema.parse(JSON.parse(text)).map((item) => ({
    ...item,
    lastOpened: item.lastOpened ?? 0,
  })) as Project[];
}

function withDefaults(projects: Project[], metadata: StoredMetadata): StorageData {
  return {
    projects,
    tasks: metadata.tasks ?? [],
    milestones: metadata.milestones ?? [],
    changelog: metadata.changelog ?? [],
    snapshots: metadata.snapshots ?? [],
    notes: metadata.notes ?? [],
    tags: metadata.tags ?? [...DEFAULT_TAGS],
    settings: { ...DEFAULT_SETTINGS, ...metadata.settings },
  };
}

function serializeMetadata(data: StorageData, original?: StoredMetadata): string {
  return JSON.stringify(
    { ...original, ...data, projects: undefined, dataVersion: DATA_VERSION },
    null,
    2
  );
}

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
    const [rawProjects, rawMetadata] = await this.readPair();
    this.cache = this.initialData(rawProjects, rawMetadata);
    this.initialized = true;
    const legacy = this.context.globalState.get<StoredMetadata>(STORAGE_KEY);
    try {
      const version = this.parseMetadata(rawMetadata).dataVersion;
      if (
        (rawMetadata === undefined && legacy) ||
        (version !== undefined && version < DATA_VERSION)
      ) {
        await this.migrateIfNeeded();
      }
    } catch {
      // Invalid or read-only files remain untouched. A later save validates
      // again before it is allowed to replace either file.
    }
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

  private readPair() {
    return Promise.all([readOptional(this.projectsFilePath), readOptional(this.metadataFilePath)]);
  }

  private parseMetadata(text?: string): StoredMetadata {
    const value =
      text === undefined
        ? (this.context.globalState.get<StoredMetadata>(STORAGE_KEY) ?? {})
        : JSON.parse(text);
    return MetadataSchema.parse(value) as StoredMetadata;
  }

  private initialData(rawProjects?: string, rawMetadata?: string): StorageData {
    let projects: Project[] = [];
    let metadata: StoredMetadata = {};
    try {
      projects = parseProjects(rawProjects);
    } catch {
      vscode.window.showErrorMessage(t('project.validationFailed'));
    }
    try {
      metadata = this.parseMetadata(rawMetadata);
    } catch {
      vscode.window.showErrorMessage(t('project.metadataValidationFailed'));
    }
    return withDefaults(projects, metadata);
  }

  // Re-check after locking. Another IDE may have completed the migration
  // between startup and acquiring the lock.
  private async migrateIfNeeded(): Promise<void> {
    await withDataLock(this.projectsFilePath, async () => {
      const [rawProjects, rawMetadata] = await this.readPair();
      const metadata = this.parseMetadata(rawMetadata);
      const version = metadata.dataVersion ?? DATA_VERSION;
      const data = withDefaults(parseProjects(rawProjects), metadata);
      if (rawMetadata !== undefined && version >= DATA_VERSION) {
        this.cache = data;
        return;
      }
      const migrated = runMigrations(data, version);
      const content = serializeMetadata(migrated, metadata);
      await replaceFiles([{ path: this.metadataFilePath, before: rawMetadata, after: content }]);
      this.cache = migrated;
      if (rawMetadata === undefined) {
        await this.context.globalState.update(STORAGE_KEY, undefined);
        vscode.window.showInformationMessage(t('project.migrated'));
      }
    });
  }

  // ─── Force reload (with retry) ──────────────────────────────────

  async forceReloadProjects(options?: { attempts?: number; delayMs?: number }): Promise<Project[]> {
    const attempts = options?.attempts ?? 5;
    const delayMs = options?.delayMs ?? 50;

    let lastError: unknown = null;
    for (let i = 0; i < attempts; i++) {
      try {
        const content = await readOptional(this.projectsFilePath);
        const projects = parseProjects(content);
        this.cache = this.cache ? { ...this.cache, projects } : withDefaults(projects, {});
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
        const content = await readOptional(this.metadataFilePath);
        this.cache = withDefaults(this.cache?.projects ?? [], this.parseMetadata(content));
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
    const read = (file: string) =>
      fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : undefined;
    return this.initialData(read(this.projectsFilePath), read(this.metadataFilePath));
  }

  invalidateCache(): void {
    this.cache = null;
    this.initialized = false;
  }

  // ─── Save operations ────────────────────────────────────────────

  private async commit(
    base: StorageData,
    proposed: StorageData,
    target: 'projects' | 'metadata' | 'both'
  ): Promise<void> {
    await withDataLock(this.projectsFilePath, async () => {
      // Unlike the initial viewer load, never treat a failed read as an
      // empty file during a write.
      const [rawProjects, rawMetadata] = await this.readPair();
      const metadata = this.parseMetadata(rawMetadata);
      const disk = withDefaults(parseProjects(rawProjects), metadata);
      const data = mergeStorage(base, proposed, disk);
      const changes = [];
      if (target !== 'metadata') {
        changes.push({
          key: 'projects',
          path: this.projectsFilePath,
          before: rawProjects,
          after: JSON.stringify(data.projects, null, 2),
        });
      }
      if (target !== 'projects') {
        changes.push({
          key: 'metadata',
          path: this.metadataFilePath,
          before: rawMetadata,
          after: serializeMetadata(data, metadata),
        });
      }
      // Validate the exact persisted representation, including omitted
      // optional fields, before touching either file.
      const nextProjects = changes.find((change) => change.key === 'projects');
      const nextMetadata = changes.find((change) => change.key === 'metadata');
      const validated = withDefaults(
        nextProjects ? parseProjects(nextProjects.after) : disk.projects,
        nextMetadata ? this.parseMetadata(nextMetadata.after) : metadata
      );
      if (target !== 'projects' && this.backupManager) {
        const backup = await this.backupManager.backupPair(
          rawProjects ?? '[]',
          rawMetadata ?? serializeMetadata(disk)
        );
        if (!backup) throw new Error(t('storage.backupFailed'));
      }

      await replaceFiles(changes);
      this.cache = validated;
      for (const change of changes) this.onAfterWrite?.(change.key, change.after);
    });
  }

  private async saveMetadata(data: StorageData): Promise<void> {
    await this.commit(this.getData(), data, 'metadata');
  }

  async saveData(data: StorageData, base = this.getData()): Promise<void> {
    await this.commit(base, data, 'both');
  }

  getProjects(): Project[] {
    return this.getData().projects;
  }

  async saveProjects(projects: Project[]): Promise<void> {
    const base = this.getData();
    await this.commit(base, { ...base, projects }, 'projects');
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
