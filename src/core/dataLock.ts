import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { t } from './i18n';

const writers = new Map<string, Promise<void>>();

// Remove only the exact owner we observed. If another writer won a race to
// replace a stale lock, its unique marker keeps the new directory nonempty.
async function removeOwner(dir: string, owner: string): Promise<void> {
  await fs.rmdir(path.join(dir, owner));
  await fs.rmdir(dir).catch((error: NodeJS.ErrnoException) => {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code ?? '')) throw error;
  });
}

async function cleanAbandonedLock(dir: string): Promise<void> {
  try {
    const entries = await fs.readdir(dir);
    if (!entries.length) {
      await fs.rmdir(dir);
      return;
    }
    const match = /^(\d+)-[\da-f-]+$/.exec(entries[0]);
    if (!match || entries.length !== 1) return;
    try {
      process.kill(Number(match[1]), 0); // Probe only. Never steal a live writer's lock.
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') await removeOwner(dir, entries[0]);
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? '';
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(code)) throw error;
  }
}

/** Publish a non-empty directory atomically, on the same volume as the data. */
async function runLocked<T>(key: string, action: () => Promise<T>): Promise<T> {
  const dir = key + '.lock';
  const owner = process.pid + '-' + randomUUID();
  const candidate = dir + '.' + owner;
  await fs.mkdir(path.join(candidate, owner), { recursive: true });
  let acquired = false;
  try {
    const deadline = Date.now() + 6000;
    while (!acquired) {
      try {
        await fs.rename(candidate, dir);
        acquired = true;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code ?? '';
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(code)) throw error;
        if (Date.now() >= deadline)
          throw Object.assign(new Error(t('storage.busy')), { cause: error });
        await cleanAbandonedLock(dir);
        await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 30));
      }
    }
    return await action();
  } finally {
    await removeOwner(acquired ? dir : candidate, owner);
  }
}

/** Queue in-process writes in request order and contend with other IDEs only once per writer. */
export async function withDataLock<T>(key: string, action: () => Promise<T>): Promise<T> {
  const previous = writers.get(key) ?? Promise.resolve();
  const work = previous.then(() => runLocked(key, action));
  const tail = work.then(
    () => {},
    () => {}
  );
  writers.set(key, tail);
  try {
    return await work;
  } finally {
    if (writers.get(key) === tail) writers.delete(key);
  }
}
