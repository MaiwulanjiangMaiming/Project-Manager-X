import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { randomUUID } from 'crypto';
import { promisify } from 'util';
import { z } from 'zod';
import { DATA_VERSION, DEFAULT_SETTINGS, DEFAULT_TAGS } from '../types';
import { withDataLock } from './dataLock';
import { readOptional, replaceFiles } from './storageFiles';
import {
  ExportProjectSchema,
  TaskSchema,
  TagSchema,
  MilestoneSchema,
  ChangelogSchema,
  NoteSchema,
  SnapshotSchema,
} from './transferSchemas';

const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

const metadataSchema = z.object({
  tasks: TaskSchema.array(),
  milestones: MilestoneSchema.array().default([]),
  changelog: ChangelogSchema.array().default([]),
  notes: NoteSchema.array().default([]),
  snapshots: SnapshotSchema.array().default([]),
  tags: TagSchema.array().default([]),
  settings: z
    .object({ gitBaseFolders: z.array(z.string()).optional(), gitMaxDepth: z.number().optional() })
    .optional(),
  dataVersion: z.number().int().min(0).max(DATA_VERSION).optional(),
});

function validatePair(projects: string, metadata: string) {
  const rows = ExportProjectSchema.array().parse(JSON.parse(projects));
  const data = metadataSchema.parse(JSON.parse(metadata));
  const ids = new Set(rows.map((p) => p.id));
  for (const group of [
    rows,
    data.tags,
    data.tasks,
    data.milestones,
    data.changelog,
    data.notes,
    data.snapshots,
  ]) {
    if (new Set(group.map((item) => item.id)).size !== group.length)
      throw new Error('Duplicate backup IDs');
    if (group.some((item) => 'projectId' in item && !ids.has(item.projectId)))
      throw new Error('Orphaned backup records');
  }
}

function backupPath(file: string, timestamp: string): string {
  const { dir, name, ext } = path.parse(file);
  return path.join(dir, name + '.backup-' + timestamp + ext + '.gz');
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID();
}

async function readBackup(file: string): Promise<string> {
  const data = await fs.promises.readFile(file);
  return (file.endsWith('.gz') ? await gunzipAsync(data) : data).toString('utf8');
}

export class BackupManager {
  private static MAX_BACKUPS = 10;
  constructor(
    private dataPath: string,
    private metadataPath?: string
  ) {}

  async backup(): Promise<string | null> {
    try {
      if (this.metadataPath) {
        const metadataPath = this.metadataPath;
        return await withDataLock(this.dataPath, async () => {
          const projects = await readOptional(this.dataPath);
          const metadata = await readOptional(metadataPath);
          if (projects === undefined && metadata === undefined) return null;
          return this.backupPair(
            projects ?? '[]',
            metadata ??
              JSON.stringify({
                tasks: [],
                milestones: [],
                notes: [],
                changelog: [],
                snapshots: [],
                tags: DEFAULT_TAGS,
                settings: DEFAULT_SETTINGS,
                dataVersion: DATA_VERSION,
              })
          );
        });
      }
      await fs.promises.access(this.dataPath);
      const content = await fs.promises.readFile(this.dataPath, 'utf-8');
      const file = backupPath(this.dataPath, timestamp());
      await fs.promises.writeFile(file, await gzipAsync(content));
      await this.pruneOldBackups();
      return file;
    } catch {
      return null;
    }
  }

  /** Snapshot an already locked pair. Publish the projects entry last. */
  async backupPair(projects: string, metadata: string, prune = true): Promise<string | null> {
    if (!this.metadataPath) return this.backup();
    const stamp = timestamp();
    const main = backupPath(this.dataPath, stamp);
    const companion = backupPath(this.metadataPath, stamp);
    try {
      const [a, b] = await Promise.all([gzipAsync(projects), gzipAsync(metadata)]);
      await fs.promises.writeFile(companion, b);
      await fs.promises.writeFile(main, a);
      if (prune) await this.pruneOldBackups();
      return main;
    } catch {
      await Promise.all([main, companion].map((file) => fs.promises.unlink(file).catch(() => {})));
      return null;
    }
  }

  async restore(backup: string): Promise<boolean> {
    try {
      if (!this.metadataPath) {
        // Standalone backups from the original single-file API.
        if (backup.endsWith('.gz')) {
          const contents = await gunzipAsync(await fs.promises.readFile(backup));
          await fs.promises.writeFile(this.dataPath, contents);
        } else {
          await fs.promises.copyFile(backup, this.dataPath);
        }
        return true;
      }
      const metadataPath = this.metadataPath;
      return await withDataLock(this.dataPath, async () => {
        const matching = this.companion(backup);
        if (!matching) return false;
        const [projects, metadata] = await Promise.all([readBackup(backup), readBackup(matching)]);
        validatePair(projects, metadata);
        const [beforeProjects, beforeMetadata] = await Promise.all([
          readOptional(this.dataPath),
          readOptional(metadataPath),
        ]);
        if (beforeProjects !== undefined || beforeMetadata !== undefined) {
          const saved = await this.backupPair(
            beforeProjects ?? '[]',
            beforeMetadata ?? '{"tasks":[]}',
            false
          );
          if (!saved) return false;
        }
        await replaceFiles([
          { path: this.dataPath, before: beforeProjects, after: projects },
          { path: metadataPath, before: beforeMetadata, after: metadata },
        ]);
        // Keep the selected snapshot until both live files have committed.
        await this.pruneOldBackups();
        return true;
      });
    } catch {
      return false;
    }
  }

  private companion(file: string): string | undefined {
    if (!this.metadataPath) return;
    const stamp = path.basename(file).match(/\.backup-([^.]+)/)?.[1];
    if (stamp) return backupPath(this.metadataPath, stamp);
  }

  async listBackups(): Promise<string[]> {
    const { dir, name, ext } = path.parse(this.dataPath);
    try {
      const files = await fs.promises.readdir(dir);
      const names = new Set(files);
      return files
        .filter(
          (f) => f.startsWith(name + '.backup-') && (f.endsWith(ext) || f.endsWith(ext + '.gz'))
        )
        .filter((f) => !this.metadataPath || names.has(path.basename(this.companion(f) ?? '')))
        .sort()
        .reverse()
        .map((f) => path.join(dir, f));
    } catch {
      return [];
    }
  }

  private async pruneOldBackups(): Promise<void> {
    const backups = await this.listBackups();
    for (const file of backups.slice(BackupManager.MAX_BACKUPS)) {
      try {
        await fs.promises.unlink(file);
        const companion = this.companion(file);
        if (companion) await fs.promises.unlink(companion);
      } catch {
        // A pruning failure does not invalidate a newly completed backup.
      }
    }
  }
}
