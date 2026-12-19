// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { gzipSync } from 'zlib';
import { build } from 'esbuild';
import type * as vscode from 'vscode';
import { Storage } from '../core/storage';
import { BackupManager } from '../core/backup';
import type { Project, Task } from '../types';

let root: string;
vi.mock('os', async (importOriginal) => ({
  ...(await importOriginal<typeof import('os')>()),
  homedir: () => root,
}));

const project: Project = {
  id: 'p',
  name: 'Project',
  path: '/app',
  tags: [],
  type: 'git',
  lifecycle: 'active',
  enabled: true,
};
const task = (id: string): Task => ({
  id,
  projectId: 'p',
  title: id,
  status: 'todo',
  category: 'bug',
  priority: 'medium',
  tags: [],
  createdAt: 1,
  updatedAt: 1,
});

function instance() {
  const storage = new Storage({
    globalState: { get: () => undefined },
  } as unknown as vscode.ExtensionContext);
  if (!storage.getProjectsFilePath().startsWith(root + path.sep))
    throw new Error('Expected isolated storage');
  storage.setBackupManager(
    new BackupManager(storage.getProjectsFilePath(), storage.getMetadataFilePath())
  );
  return storage;
}

describe('Shared project storage on disk', () => {
  let a: Storage;
  let b: Storage;
  let projects: string;
  let metadata: string;
  let backups: BackupManager;

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(tmpdir(), 'pmx-storage-'));
    a = instance();
    await a.init();
    await a.addProject(project);
    projects = a.getProjectsFilePath();
    metadata = a.getMetadataFilePath();
    backups = a.backupManager!;
    b = instance();
    await b.init();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(root, { recursive: true, force: true });
  });

  it('merges independent stale writes across and within instances', async () => {
    await Promise.all([
      a.addTask(task('one')),
      a.addTask(task('two')),
      b.addNote({
        id: 'note',
        projectId: 'p',
        title: 'Note',
        content: 'B',
        tags: [],
        createdAt: 1,
        updatedAt: 1,
      }),
      b.addTask(task('three')),
    ]);
    const fresh = instance();
    expect(fresh.getTasks().map((t) => t.id)).toEqual(['one', 'two', 'three']);
    expect(fresh.getNotes()[0].content).toEqual('B');
    expect(
      (await fs.readdir(path.dirname(projects))).filter((f) => /\.lock|\.tmp/.test(f))
    ).toEqual([]);
  });

  it('merges disjoint fields and rejects conflicting edits instead of silently overwriting', async () => {
    await a.addTask(task('first'));
    await b.forceReloadMetadata();
    await a.updateTask({ ...task('first'), title: 'Changed', updatedAt: 2 });
    await b.updateTask({ ...task('first'), status: 'done', updatedAt: 3 });
    expect(instance().getTasks()[0]).toMatchObject({
      title: 'Changed',
      status: 'done',
      updatedAt: 3,
    });
    await b.updateTask({ ...b.getTasks()[0], title: 'Edited by B' });
    await expect(a.updateTask({ ...a.getTasks()[0], title: 'Edited by A' })).rejects.toThrow(
      /Refresh/
    );
    expect(instance().getTasks()[0].title).toEqual('Edited by B');
  });

  it('does not orphan tasks when another editor tries to delete the project', async () => {
    await a.addTask(task('new'));
    await expect(b.deleteProject('p')).rejects.toThrow(/Refresh/);
    expect(instance().getProjects()).toHaveLength(1);
    expect(instance().getTasks()).toHaveLength(1);
  });

  it('rejects concurrent additions of the same URI with different identifiers', async () => {
    await a.addProject({ ...project, id: 'first', path: '/new' });
    await expect(b.addProject({ ...project, id: 'second', path: '/new' })).rejects.toThrow(
      /Refresh/
    );
    expect(
      instance()
        .getProjects()
        .map((p) => p.id)
    ).toEqual(['p', 'first']);
  });

  it('never replaces an unreadable shared file with cached metadata', async () => {
    await fs.writeFile(metadata, '{"tasks":[');
    await expect(a.addTask(task('new'))).rejects.toThrow();
    expect(await fs.readFile(metadata, 'utf8')).toEqual('{"tasks":[');
  });

  it('makes a restorable pair even for the first task, then backs up task edits', async () => {
    await a.addTask(task('original'));
    const [first] = await backups.listBackups();
    await a.deleteTask('original');
    const snapshots = await backups.listBackups();
    expect(snapshots).toHaveLength(2);
    const beforeDelete = snapshots.find((file) => file !== first)!;
    expect(await backups.restore(beforeDelete)).toBe(true);
    expect(instance().getTasks()[0].title).toBe('original');
    expect(await backups.restore(first)).toBe(true);
    expect(instance().getTasks()).toEqual([]);
    expect(instance().getProjects()).toHaveLength(1);
  });

  it.each(['missing', 'corrupt', 'bad schema', 'bad record'])(
    'does not partially restore a %s companion',
    async (reason) => {
      await a.addTask(task('original'));
      const file = (await backups.backup())!;
      const other = path.join(
        path.dirname(file),
        path.basename(file).replace('projects.', 'metadata.')
      );
      if (reason === 'missing') await fs.unlink(other);
      if (reason === 'corrupt') await fs.writeFile(other, 'invalid gzip');
      if (reason === 'bad schema') await fs.writeFile(other, gzipSync('{"tasks":false}'));
      if (reason === 'bad record')
        await fs.writeFile(other, gzipSync('{"tasks":[{"id":"incomplete"}]}'));
      await a.updateProject({ ...a.getProjects()[0], name: 'Keep me' });
      const before = await fs.readFile(metadata, 'utf8');
      expect(await backups.restore(file)).toBe(false);
      expect(instance().getProjects()[0].name).toEqual('Keep me');
      expect(await fs.readFile(metadata, 'utf8')).toBe(before);
    }
  );

  it('rolls back project replacement when metadata cannot be renamed', async () => {
    await a.addTask(task('original'));
    const file = (await backups.backup())!;
    await a.updateProject({ ...a.getProjects()[0], name: 'Keep me' });
    await a.deleteTask('original');
    const originalRename = fs.rename;
    vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (to === metadata) throw new Error('disk error');
      return originalRename(from, to);
    });
    expect(await backups.restore(file)).toBe(false);
    expect(instance().getProjects()[0].name).toEqual('Keep me');
    expect(instance().getTasks()).toHaveLength(0);
    await expect(a.deleteProject('p')).rejects.toThrow('disk error');
    expect(instance().getProjects()[0].name).toEqual('Keep me');
    expect(a.getProjects()[0].name).toEqual('Keep me');
  });

  it('can reuse the lock after the previous owner exited unexpectedly', async () => {
    const location = projects + '.lock';
    await fs.mkdir(path.join(location, '54321-dead'), { recursive: true });
    const probe = vi.spyOn(process, 'kill').mockImplementation(() => {
      throw Object.assign(new Error('owner exited'), { code: 'ESRCH' });
    });
    await a.addTask(task('recovered'));
    expect(probe).toHaveBeenCalledWith(54321, 0);
    expect(instance().getTasks()[0].id).toBe('recovered');
    await expect(fs.stat(location)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('leaves current data unchanged on a failed backup and allows the next save', async () => {
    await a.addTask(task('new'));
    vi.spyOn(backups, 'backupPair').mockResolvedValueOnce(null);
    await expect(a.deleteTask('new')).rejects.toThrow(/backup/);
    expect(instance().getTasks()).toHaveLength(1);
    expect(a.getTasks()).toHaveLength(1);
    await a.deleteTask('new');
    expect(instance().getTasks()).toHaveLength(0);
  });

  it('removes old backup pairs together and never leaves an orphaned companion', async () => {
    for (let i = 0; i < 12; i++) await a.addTask(task(String(i)));
    const pairs = await backups.listBackups();
    const files = await fs.readdir(path.dirname(projects));
    expect(pairs).toHaveLength(10);
    expect(files.filter((f) => f.endsWith('.gz'))).toHaveLength(20);
    for (const file of pairs) {
      expect(files).toContain(path.basename(file).replace('projects.', 'metadata.'));
    }
  });

  it('recomputes milestone progress after merging concurrent task edits', async () => {
    await a.addTask(task('first'));
    await a.addTask(task('second'));
    await a.addMilestone({
      id: 'm',
      title: 'Release',
      status: 'in_progress',
      taskIds: ['first', 'second'],
      projectId: 'p',
      totalTasks: 0,
      completedTasks: 0,
      progress: 0,
      createdAt: 0,
    });
    await b.forceReloadMetadata();
    await a.updateTask({ ...task('first'), status: 'done' });
    await b.updateTask({ ...task('second'), status: 'done' });
    expect(instance().getMilestones()[0]).toMatchObject({
      progress: 100,
      totalTasks: 2,
      completedTasks: 2,
    });
  });

  it('serializes writers from independent Node processes using the shared directory', async () => {
    const worker = path.join(root, 'worker.cjs');
    const shim = path.join(root, 'vscode.cjs');
    await fs.writeFile(
      shim,
      'exports.workspace = { getConfiguration: () => ({ get: () => "" }) };'
    );
    await build({
      stdin: {
        resolveDir: process.cwd(),
        contents: `
        const {Storage}=require('./src/core/storage');
        if(require('os').homedir() !== process.argv[2]) throw Error("test home mismatch");
        const db=new Storage({globalState:{get(){}}});
        db.init().then(async()=>{
          for (let i=0;i<4;i++) await db.addTask({...JSON.parse(process.argv[3]),id:process.argv[4]+i});
        }).catch(e=>{console.error(e);process.exitCode=1});
      `,
      },
      bundle: true,
      platform: 'node',
      format: 'cjs',
      outfile: worker,
      alias: { vscode: shim },
    });
    await Promise.all(
      ['a', 'b', 'c'].map((id) =>
        promisify(execFile)(process.execPath, [worker, root, JSON.stringify(task('child')), id], {
          env: { ...process.env, HOME: root, USERPROFILE: root },
        })
      )
    );
    const ids = instance()
      .getTasks()
      .map((t) => t.id);
    expect(new Set(ids).size).toBe(12);
  });
});
