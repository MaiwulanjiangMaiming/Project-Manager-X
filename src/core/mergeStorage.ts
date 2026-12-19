import { isDeepStrictEqual as equal } from 'util';
import type { StorageData } from '../types';
import { withMilestoneProgress } from '../utils/milestoneProgress';
import { t } from './i18n';
import { projectKey } from './projectIdentity';

function conflict(): never {
  throw new Error(t('storage.conflict'));
}

// Apply only fields the caller actually changed. This preserves edits made
// since the caller's last file-watcher event, including changes to other
// fields on the same record.
function mergeFields<T extends object>(base: T, proposed: T, disk: T): T {
  const result = { ...disk };
  const fields = new Set([...Object.keys(base), ...Object.keys(proposed)] as (keyof T)[]);
  for (const key of fields) {
    if (equal(base[key], proposed[key]) || equal(disk[key], proposed[key])) continue;
    if (!equal(disk[key], base[key])) {
      const a = disk[key];
      const b = proposed[key];
      if (
        (key === 'updatedAt' || key === 'lastOpened') &&
        typeof a === 'number' &&
        typeof b === 'number'
      ) {
        result[key] = a > b ? a : b;
        continue;
      }
      conflict();
    }
    if (Object.prototype.hasOwnProperty.call(proposed, key)) result[key] = proposed[key];
    else delete result[key];
  }
  return result;
}

function byId<T extends { id: string }>(records: T[]): Map<string, T> {
  const map = new Map(records.map((item) => [item.id, item]));
  if (map.size !== records.length) conflict();
  return map;
}

function mergeList<T extends { id: string }>(base: T[], proposed: T[], disk: T[]): T[] {
  if (base === proposed) return disk;
  const original = byId(base);
  const wanted = byId(proposed);
  const current = byId(disk);

  for (const [id, previous] of original) {
    const next = wanted.get(id);
    const other = current.get(id);
    if (!next) {
      if (other && !equal(other, previous)) conflict();
      current.delete(id);
    } else if (!equal(previous, next)) {
      if (!other) conflict();
      current.set(id, mergeFields(previous, next, other));
    }
  }
  for (const [id, next] of wanted) {
    if (original.has(id)) continue;
    if (current.has(id) && !equal(current.get(id), next)) conflict();
    current.set(id, next);
  }

  // Respect explicit reordering, but never undo another writer's reorder
  // when the local operation only edited an item or appended new items.
  const order = (items: T[]) =>
    items.map((item) => item.id).filter((id) => original.has(id) && current.has(id));
  const baseOrder = order(base);
  const proposedOrder = order(proposed);
  const diskOrder = order(disk);
  if (equal(baseOrder, proposedOrder)) return [...current.values()];
  if (!equal(baseOrder, diskOrder) && !equal(proposedOrder, diskOrder)) conflict();
  const ids = new Set([...wanted.keys(), ...current.keys()]);
  return [...ids].filter((id) => current.has(id)).map((id) => current.get(id)!);
}

/** Three-way merge against files read under the shared directory lock. */
export function mergeStorage(
  base: StorageData,
  proposed: StorageData,
  disk: StorageData
): StorageData {
  if (base.projects !== proposed.projects) {
    const known = new Set(base.projects.map((p) => p.id));
    const added = new Map(
      disk.projects.filter((p) => !known.has(p.id)).map((p) => [projectKey(p), p.id])
    );
    for (const project of proposed.projects) {
      const id = added.get(projectKey(project));
      if (!known.has(project.id) && id && id !== project.id) conflict();
    }
  }
  const result: StorageData = {
    projects: mergeList(base.projects, proposed.projects, disk.projects),
    tasks: mergeList(base.tasks, proposed.tasks, disk.tasks),
    milestones: mergeList(base.milestones, proposed.milestones, disk.milestones),
    changelog: mergeList(base.changelog, proposed.changelog, disk.changelog),
    snapshots: mergeList(base.snapshots, proposed.snapshots, disk.snapshots),
    notes: mergeList(base.notes, proposed.notes, disk.notes),
    tags: mergeList(base.tags, proposed.tags, disk.tags),
    settings: mergeFields(base.settings, proposed.settings, disk.settings),
  };
  // A concurrent project deletion must not orphan new data or drop edits.
  const removed = new Set([...base.projects, ...disk.projects].map((p) => p.id));
  for (const project of result.projects) removed.delete(project.id);
  if (removed.size) {
    for (const list of [
      result.tasks,
      result.milestones,
      result.changelog,
      result.snapshots,
      result.notes,
    ]) {
      if (list.some((item) => removed.has(item.projectId))) conflict();
    }
  }
  if (base.tasks !== proposed.tasks || base.milestones !== proposed.milestones) {
    result.milestones = result.milestones.map((m) => withMilestoneProgress(m, result.tasks));
  }
  return result;
}
