import * as os from 'os';
import * as path from 'path';
import { promises as fs } from 'fs';
import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGitBranch } from '../core/gitBranch';
import { registerProjectCommands } from '../commands/projectCommands';
import type { Container } from '../core/container';

describe('Quick Switch Git branch', () => {
  let root: string;
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'pmx-git-test-'));
  });

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  it('reads regular repositories, detached HEAD and missing metadata', async () => {
    const git = path.join(root, '.git');
    expect(await getGitBranch(root)).toBeUndefined();
    await fs.mkdir(git);
    await fs.writeFile(path.join(git, 'HEAD'), 'ref: refs/heads/feature/main\n');
    expect(await getGitBranch(root)).toBe('feature/main');
    await fs.writeFile(path.join(git, 'HEAD'), 'abcde012'.repeat(5));
    expect(await getGitBranch(root)).toBe('abcde012');
    await fs.writeFile(path.join(git, 'HEAD'), 'not a valid head');
    expect(await getGitBranch(root)).toBeUndefined();
  });

  it.each([true, false])('resolves worktree pointers (absolute=%s)', async (absolute) => {
    const git = path.join(root, 'repo', '.git', 'worktrees', 'work dir');
    const work = path.join(root, 'linked');
    await fs.mkdir(git, { recursive: true });
    await fs.mkdir(work);
    await fs.writeFile(path.join(git, 'HEAD'), 'ref: refs/heads/feature/worktree\n');
    await fs.writeFile(
      path.join(work, '.git'),
      'gitdir: ' + (absolute ? git : path.relative(work, git)) + '\r\n'
    );
    expect(await getGitBranch(work)).toBe('feature/worktree');
  });

  it('honors showGitStatus and skips local lookups for matching remote paths', async () => {
    await fs.mkdir(path.join(root, '.git'));
    await fs.writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/dev\n');
    const project = { name: 'Demo', path: root, id: 'a', type: 'git' };
    const container = {
      projectManager: {
        getTasks: () => [],
        getProjects: () => [
          project,
          { ...project, id: 'b', remote: { type: 'ssh', host: 'server' } },
        ],
      },
    } as unknown as Container;
    registerProjectCommands({} as vscode.ExtensionContext, container);
    const command = vi
      .mocked(vscode.commands.registerCommand)
      .mock.calls.find(([name]) => name === 'projectManagerPro.quickSwitch')![1];
    for (const enabled of [false, true]) {
      vi.mocked(vscode.workspace.getConfiguration).mockReturnValueOnce({
        get: () => enabled,
      } as unknown as vscode.WorkspaceConfiguration);
      await command();
      const calls = vi.mocked(vscode.window.showQuickPick).mock.calls;
      const [items] = calls[calls.length - 1];
      const [local, remote] = items as readonly vscode.QuickPickItem[];
      expect(local.description?.includes('$(git-branch) dev')).toBe(enabled);
      expect(remote.description).toContain('ssh:server');
      expect(remote.description).not.toContain('git-branch');
    }
  });
});
