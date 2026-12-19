import { describe, it, expect, vi } from 'vitest';
import * as vscode from 'vscode';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { exportProjects, mergeImport, readImportRows } from '../core/projectTransfer';
import { ProjectManager } from '../core/projectManager';
import type { Storage } from '../core/storage';
import { DEFAULT_SETTINGS, type StorageData } from '../types';

function empty(): StorageData {
  return {
    projects: [],
    tasks: [],
    milestones: [],
    changelog: [],
    notes: [],
    snapshots: [],
    tags: [],
    settings: DEFAULT_SETTINGS,
  };
}
const data: StorageData = {
  ...empty(),
  projects: [
    {
      id: 'p',
      name: 'App',
      path: '/app',
      enabled: true,
      tags: ['tag'],
      type: 'git',
      lifecycle: 'active',
      remote: { type: 'ssh', host: 'alpha' },
    },
  ],
  tasks: [
    {
      id: 't',
      projectId: 'p',
      title: 'Review',
      status: 'done',
      priority: 'high',
      category: 'bug',
      createdAt: 1,
      updatedAt: 2,
      dueDate: 99,
      tags: ['tag'],
    },
  ],
  tags: [{ id: 'tag', name: 'Client', color: '#00FF00', order: 0 }],
  milestones: [
    {
      id: 'ms',
      projectId: 'p',
      title: 'First',
      taskIds: ['t'],
      progress: 100,
      completedTasks: 1,
      totalTasks: 1,
      status: 'completed',
      createdAt: 2,
      dueDate: 99,
    },
  ],
  notes: [
    {
      id: 'n',
      projectId: 'p',
      title: 'Plan',
      content: 'private',
      createdAt: 1,
      updatedAt: 1,
      tags: ['tag'],
    },
  ],
  changelog: [{ id: 'c', projectId: 'p', date: 1, relatedTaskIds: ['t'], visibility: 'private' }],
  snapshots: [
    { id: 's', projectId: 'p', timestamp: 1, gitBranch: 'main', activeFile: 'src/index.ts' },
  ],
};

describe('project JSON transfer', () => {
  it('restores the 1.3.0 array with nested tasks even without tag definitions', async () => {
    const { rows } = await readImportRows([{ ...data.projects[0], tasks: data.tasks }], []);
    const restored = mergeImport(empty(), rows);
    expect(restored.projects).toEqual(data.projects);
    expect(restored.tasks).toEqual(data.tasks);
    expect(restored.tags[0]).toMatchObject({ id: 'tag', name: 'tag' });
  });
  it('keeps standard JSON free of notes and snapshots and round-trips a full archive', async () => {
    const regular = JSON.stringify(exportProjects(data));
    expect(regular).not.toContain('private');
    expect(regular).not.toContain('src/index.ts');
    const { rows } = await readImportRows(
      JSON.parse(JSON.stringify(exportProjects(data, true))),
      []
    );
    expect(mergeImport(empty(), rows)).toEqual(data);
  });
  it('keeps independent remotes, resolves colliding IDs and rewrites dependent records', async () => {
    const other = { ...data.projects[0], remote: { type: 'ssh' as const, host: 'beta' } };
    const current = { ...data, projects: [other], tags: [{ ...data.tags[0], name: 'Other' }] };
    const { rows } = await readImportRows(
      [...exportProjects(data, true), ...exportProjects(data, true), other],
      current.projects
    );
    expect(rows).toHaveLength(1);
    const result = mergeImport(current, rows);
    expect(result.projects).toHaveLength(2);
    const projectId = result.projects[1].id;
    const tid = result.tasks[1].id;
    expect(projectId).not.toBe('p');
    expect(tid).not.toBe('t');
    expect(result.tasks[1].projectId).toBe(projectId);
    expect(result.notes[1].projectId).toBe(projectId);
    expect(result.snapshots[1].projectId).toBe(projectId);
    expect(result.milestones[1].taskIds).toEqual([tid]);
    expect(result.changelog[1].relatedTaskIds).toEqual([tid]);
    expect(result.projects[1].tags).toEqual([result.tags[1].id]);
    expect(result.tasks[1].tags).toEqual(result.projects[1].tags);
    expect(result.tags[1].id).not.toBe('tag');
    expect(current.projects).toEqual([other]);
    expect(mergeImport(result, rows)).toEqual(result);
  });
  it('rejects foreign or malformed tasks and imports only tags from selected third-party rows', async () => {
    const { rows, invalid } = await readImportRows(
      [
        { ...data.projects[0], tasks: [{ ...data.tasks[0], projectId: 'other' }] },
        { ...data.projects[0], tasks: [{ ...data.tasks[0], status: 'broken' }] },
        { name: 'One', rootPath: '/tmp/one', tags: ['Team'] },
        { name: 'Two', rootPath: '/tmp/two', tags: ['Private'] },
      ],
      []
    );
    expect(invalid).toBe(2);
    const result = mergeImport(empty(), [rows[0]]);
    expect(result.projects.map((p) => p.name)).toEqual(['One']);
    expect(result.tags.map((t) => t.name)).toEqual(['Team']);
  });
  it('lets the user select a JSON file even when a source is detected and writes nothing on cancel', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'pmx-import-'));
    try {
      const file = join(dir, 'projects.json');
      await fs.writeFile(
        file,
        JSON.stringify([{ name: 'App', rootPath: '/example', tags: ['New tag'] }])
      );
      const storage = { getProjects: () => [], getData: empty, saveData: vi.fn(), addTag: vi.fn() };
      const pm = new ProjectManager({} as vscode.ExtensionContext, storage as unknown as Storage);
      Object.assign(pm, { getIDEPaths: () => [{ name: 'Editor', paths: [dir] }] });
      const first = vi.fn().mockResolvedValueOnce({ path: '' }).mockResolvedValueOnce(undefined);
      vi.mocked(vscode.window.showQuickPick).mockImplementation(first);
      vi.mocked(vscode.window.showOpenDialog).mockResolvedValueOnce([vscode.Uri.file(file)]);
      await pm.importFromProjectManager();
      expect(first).toHaveBeenCalledTimes(2);
      expect(first.mock.calls[0][0]).toHaveLength(2);
      expect(first.mock.calls[1][0][0].row.name).toBe('App');
      expect(storage.saveData).not.toHaveBeenCalled();
      expect(storage.addTag).not.toHaveBeenCalled();
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
      vi.mocked(vscode.window.showQuickPick).mockReset();
    }
  });
});
