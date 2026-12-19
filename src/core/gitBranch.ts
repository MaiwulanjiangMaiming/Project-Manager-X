import * as fs from 'fs';
import * as path from 'path';

/** Resolve ordinary repositories and worktrees without invoking Git. */
export async function getGitBranch(projectPath: string): Promise<string | undefined> {
  try {
    let gitDir = path.join(projectPath, '.git');
    const stat = await fs.promises.stat(gitDir);
    if (stat.isFile()) {
      const pointer = (await fs.promises.readFile(gitDir, 'utf8')).trimEnd();
      const match = /^gitdir: (.+)$/.exec(pointer);
      if (!match) return undefined;
      gitDir = path.resolve(projectPath, match[1]);
    } else if (!stat.isDirectory()) {
      return undefined;
    }

    const head = await fs.promises.readFile(path.join(gitDir, 'HEAD'), 'utf8');
    return parseGitHead(head);
  } catch {
    return undefined;
  }
}

export function parseGitHead(content: string): string | undefined {
  const head = content.trim();
  const ref = /^ref: refs\/heads\/(.+)$/.exec(head);
  if (ref) return ref[1];
  return /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/i.test(head) ? head.slice(0, 8) : undefined;
}
