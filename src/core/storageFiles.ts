import * as fs from 'fs';
import { randomUUID } from 'crypto';

export async function readOptional(file: string): Promise<string | undefined> {
  try {
    return await fs.promises.readFile(file, 'utf-8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
}

interface Replacement {
  path: string;
  before?: string;
  after: string;
}

async function rename(source: string, target: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.promises.rename(source, target);
      return;
    } catch (error) {
      // Windows indexers and antivirus can hold a destination open briefly.
      // Never copy over a live file, as partial copies can damage it.
      const code = (error as NodeJS.ErrnoException).code ?? '';
      if (
        process.platform !== 'win32' ||
        attempt >= 3 ||
        !['EPERM', 'EACCES', 'EEXIST', 'EBUSY'].includes(code)
      )
        throw error;
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}

/** Stage both files and any rollback copies before changing either live file. */
export async function replaceFiles(files: Replacement[]): Promise<void> {
  const tempFiles = new Set<string>();
  const prepared: { path: string; next: string; rollback?: string }[] = [];
  let committed = 0;
  const stage = async (target: string, contents: string) => {
    const temp = target + '.' + randomUUID() + '.tmp';
    tempFiles.add(temp);
    await fs.promises.writeFile(temp, contents, 'utf-8');
    return temp;
  };
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const next = await stage(file.path, file.after);
      const rollback =
        i + 1 < files.length && file.before !== undefined
          ? await stage(file.path, file.before)
          : undefined;
      prepared.push({ path: file.path, next, rollback });
    }
    for (const entry of prepared) {
      await rename(entry.next, entry.path);
      tempFiles.delete(entry.next);
      committed++;
    }
  } catch (error) {
    for (const entry of prepared.slice(0, committed).reverse()) {
      if (entry.rollback) {
        // Preserve the recovery file if even the rollback rename fails.
        tempFiles.delete(entry.rollback);
        await rename(entry.rollback, entry.path);
      } else {
        await fs.promises.unlink(entry.path);
      }
    }
    throw error;
  } finally {
    await Promise.all([...tempFiles].map((temp) => fs.promises.unlink(temp).catch(() => {})));
  }
}
