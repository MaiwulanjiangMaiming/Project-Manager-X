import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { inferLifecycle, TAG_COLORS, type Project, type StorageData } from '../types';
import { withMilestoneProgress } from '../utils/milestoneProgress';
import { isRemoteProject, projectKey, remoteFromUri } from './projectIdentity';
import {
  ExportProjectSchema,
  TaskSchema,
  TagSchema,
  MilestoneSchema,
  ChangelogSchema,
  NoteSchema,
  SnapshotSchema,
} from './transferSchemas';

// Keep the project array readable by clients of the 1.3.0 JSON exporter.
const portable = ExportProjectSchema.extend({
  tasks: TaskSchema.array().default([]),
  tagDefinitions: TagSchema.array().default([]),
  milestones: MilestoneSchema.array().default([]),
  changelog: ChangelogSchema.array().default([]),
  notes: NoteSchema.array().default([]),
  snapshots: SnapshotSchema.array().default([]),
}).refine((row) => {
  if (isRemoteProject(row) && !row.remote) return false;
  return [row.tasks, row.milestones, row.changelog, row.notes, row.snapshots].every(
    (group) =>
      group.every((item) => item.projectId === row.id) &&
      new Set(group.map((item) => item.id)).size === group.length
  );
});
export type ImportRow = z.infer<typeof portable>;

export function exportProjects(data: StorageData, archive = false) {
  return data.projects.map((project) => {
    const belongs = (item: { projectId: string }) => item.projectId === project.id;
    const tasks = data.tasks.filter(belongs);
    const notes = archive ? data.notes.filter(belongs) : [];
    const tags = new Set([
      ...project.tags,
      ...tasks.flatMap((t) => t.tags),
      ...notes.flatMap((n) => n.tags),
    ]);
    const full = archive
      ? {
          notes,
          snapshots: data.snapshots.filter(belongs),
          changelog: data.changelog.filter(belongs),
          milestones: data.milestones.filter(belongs).map((m) => withMilestoneProgress(m, tasks)),
        }
      : {};
    return {
      ...project,
      pathExists: undefined,
      lifecycle: inferLifecycle(project.lastOpened, project.lifecycleOverride),
      tasks,
      tagDefinitions: data.tags.filter((t) => tags.has(t.id)),
      ...full,
    };
  });
}

const thirdParty = z.object({
  name: z.string().trim().min(1),
  rootPath: z
    .string()
    .min(1)
    .refine((p) => !p.includes('\0')),
  enabled: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1)).default([]),
  groupName: z.string().optional(),
  lastOpened: z.number().optional(),
});

async function readRow(input: unknown): Promise<ImportRow | undefined> {
  const native = portable.safeParse(input);
  if (native.success) return native.data;
  // Never fall back to a partial import if a native row contains invalid nested data.
  if (input && typeof input === 'object' && 'path' in input) return;
  const parsed = thirdParty.safeParse(input);
  if (!parsed.success) return;
  const item = parsed.data;
  let root = item.rootPath.replace(/^(~|\$home)(?=[/\\]|$)/, () => os.homedir());
  let remote: Project['remote'];
  let type: Project['type'] = item.groupName === 'Favorites' ? 'git' : 'any';
  if (root.startsWith('vscode-remote://')) {
    try {
      const uri = vscode.Uri.parse(root);
      remote = remoteFromUri(uri);
      if (!remote) return;
      root = uri.path || '/';
      type = remote.type;
    } catch {
      return;
    }
  } else if (
    await fs.access(path.join(root, '.git')).then(
      () => true,
      () => false
    )
  ) {
    type = 'git';
  }
  const tagDefinitions = item.tags.map((name, order) => ({
    id: 'tag-' + nanoid(),
    name,
    color: TAG_COLORS[order % TAG_COLORS.length],
    order,
  }));
  return portable.parse({
    id: 'imported-' + nanoid(),
    name: item.name,
    path: root,
    type,
    remote,
    enabled: item.enabled,
    lastOpened: item.lastOpened,
    lifecycle: inferLifecycle(item.lastOpened),
    tagDefinitions,
    tags: tagDefinitions.map((tag) => tag.id),
  });
}

export async function readImportRows(input: unknown[], projects: Project[]) {
  const rows: ImportRow[] = [];
  const keys = new Set(projects.map(projectKey));
  let invalid = 0;
  for (const item of input) {
    const row = await readRow(item);
    if (!row) {
      invalid++;
      continue;
    }
    const key = projectKey(row);
    if (keys.has(key)) continue;
    rows.push(row);
    keys.add(key);
  }
  return { rows, invalid };
}

function allocateId(items: { id: string }[], preferred: string) {
  return items.some((item) => item.id === preferred) ? 'imported-' + nanoid() : preferred;
}

/** Keep local data intact, including when unrelated imported IDs collide. */
export function mergeImport(data: StorageData, selected: ImportRow[]): StorageData {
  const out: StorageData = {
    ...data,
    projects: [...data.projects],
    tags: [...data.tags],
    tasks: [...data.tasks],
    milestones: [...data.milestones],
    notes: [...data.notes],
    changelog: [...data.changelog],
    snapshots: [...data.snapshots],
  };
  const keys = new Set(out.projects.map(projectKey));
  for (const row of selected) {
    const key = projectKey(row);
    if (keys.has(key)) continue;
    keys.add(key);
    const { tasks, tagDefinitions, notes, milestones, snapshots, changelog, ...project } = row;
    const projectId = allocateId(out.projects, project.id);
    function mapTags(list: string[]) {
      return [
        ...new Set(
          list.map((id) => {
            const def = tagDefinitions.find((t) => t.id === id);
            // 1.3.0 exported tag IDs only. Prefer existing labels when available.
            const name = def?.name ?? id;
            const old = out.tags.find(
              (t) => (!def && t.id === id) || t.name.toLowerCase() === name.toLowerCase()
            );
            if (old) return old.id;
            const tag = {
              id: allocateId(out.tags, id),
              name,
              order: out.tags.length,
              color: def?.color ?? TAG_COLORS[out.tags.length % TAG_COLORS.length],
            };
            out.tags.push(tag);
            return tag.id;
          })
        ),
      ];
    }
    out.projects.push({ ...project, id: projectId, tags: mapTags(project.tags) });
    const taskIds = new Map<string, string>();
    for (const task of tasks) {
      const id = allocateId(out.tasks, task.id);
      taskIds.set(task.id, id);
      out.tasks.push({ ...task, id, projectId, tags: mapTags(task.tags) });
    }
    const remap = (ids: string[]) => ids.flatMap((id) => taskIds.get(id) ?? []);
    for (const m of milestones) {
      out.milestones.push(
        withMilestoneProgress(
          {
            ...m,
            id: allocateId(out.milestones, m.id),
            projectId,
            taskIds: remap(m.taskIds),
          },
          out.tasks
        )
      );
    }
    for (const entry of changelog) {
      out.changelog.push({
        ...entry,
        id: allocateId(out.changelog, entry.id),
        projectId,
        relatedTaskIds: entry.relatedTaskIds && remap(entry.relatedTaskIds),
      });
    }
    for (const n of notes) {
      out.notes.push({ ...n, id: allocateId(out.notes, n.id), projectId, tags: mapTags(n.tags) });
    }
    for (const s of snapshots) {
      out.snapshots.push({ ...s, id: allocateId(out.snapshots, s.id), projectId });
    }
  }
  return out;
}
