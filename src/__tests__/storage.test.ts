import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as vscode from 'vscode';
import { Storage } from '../core/storage';
import {
  Project,
  Task,
  Milestone,
  ChangelogEntry,
  ContextSnapshot,
  Note,
  Tag,
  DATA_VERSION,
  DEFAULT_SETTINGS,
  DEFAULT_TAGS,
} from '../types';

// This suite checks individual storage calls with a mocked filesystem.
// storageFiles.test.ts exercises the real lock, read/merge/write and recovery.
vi.mock('../core/dataLock', () => ({
  withDataLock: (_key: string, action: () => Promise<unknown>) => action(),
}));

vi.mock('fs', () => {
  const existsSync = vi.fn();
  const readFileSync = vi.fn();
  const mkdirSync = vi.fn();
  const writeFile = vi.fn().mockResolvedValue(undefined);
  const rename = vi.fn().mockResolvedValue(undefined);
  const unlink = vi.fn().mockResolvedValue(undefined);
  const mkdir = vi.fn().mockResolvedValue(undefined);
  const access = vi.fn().mockResolvedValue(undefined);
  const readFile = vi.fn().mockResolvedValue('');
  const copyFile = vi.fn().mockResolvedValue(undefined);
  return {
    existsSync,
    readFileSync,
    mkdirSync,
    promises: {
      writeFile,
      rename,
      unlink,
      mkdir,
      access,
      readFile,
      copyFile,
    },
    default: {
      existsSync,
      readFileSync,
      mkdirSync,
      promises: { writeFile, rename, unlink, mkdir, access, readFile, copyFile },
    },
  };
});

import * as fs from 'fs';

function createMockContext(globalStateData: Record<string, unknown> = {}): vscode.ExtensionContext {
  const store = { ...globalStateData };
  return {
    globalState: {
      get: vi.fn(<T>(key: string, defaultValue?: T): T | undefined => {
        return store[key] !== undefined ? (store[key] as T) : defaultValue;
      }),
      update: vi.fn(async (key: string, value: unknown) => {
        store[key] = value;
      }),
      keys: vi.fn(() => Object.keys(store)),
    },
    workspaceState: {
      get: vi.fn(),
      update: vi.fn(),
      keys: vi.fn(),
    },
    subscriptions: [],
    extensionPath: '/mock/extension',
    extensionUri: { fsPath: '/mock/extension', path: '/mock/extension', scheme: 'file' },
    environmentVariableCollection: {},
    extensionMode: 1,
    globalStorageUri: { fsPath: '/mock/global', path: '/mock/global', scheme: 'file' },
    logUri: { fsPath: '/mock/log', path: '/mock/log', scheme: 'file' },
    storageUri: { fsPath: '/mock/storage', path: '/mock/storage', scheme: 'file' },
    asAbsolutePath: vi.fn((p: string) => `/mock/extension/${p}`),
    secrets: {
      get: vi.fn(),
      store: vi.fn(),
      delete: vi.fn(),
    },
  } as unknown as vscode.ExtensionContext;
}

const mockProject = (overrides: Partial<Project> = {}): Project => ({
  id: 'proj-1',
  name: 'Test Project',
  path: '/test/project',
  tags: [],
  enabled: true,
  lastOpened: 0,
  type: 'any',
  lifecycle: 'active',
  ...overrides,
});

const mockTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'task-1',
  projectId: 'proj-1',
  title: 'Test Task',
  category: 'feature',
  priority: 'medium',
  status: 'todo',
  createdAt: 0,
  updatedAt: 0,
  tags: [],
  ...overrides,
});

const mockMilestone = (overrides: Partial<Milestone> = {}): Milestone => ({
  id: 'ms-1',
  projectId: 'proj-1',
  title: 'Test Milestone',
  taskIds: [],
  completedTasks: 0,
  totalTasks: 0,
  progress: 0,
  status: 'upcoming',
  createdAt: 0,
  ...overrides,
});

const mockChangelog = (overrides: Partial<ChangelogEntry> = {}): ChangelogEntry => ({
  id: 'cl-1',
  projectId: 'proj-1',
  date: 0,
  visibility: 'private',
  ...overrides,
});

const mockSnapshot = (overrides: Partial<ContextSnapshot> = {}): ContextSnapshot => ({
  id: 'snap-1',
  projectId: 'proj-1',
  timestamp: 0,
  ...overrides,
});

const mockNote = (overrides: Partial<Note> = {}): Note => ({
  id: 'note-1',
  projectId: 'proj-1',
  title: 'Test Note',
  content: '',
  createdAt: 0,
  updatedAt: 0,
  tags: [],
  ...overrides,
});

const mockTag = (overrides: Partial<Tag> = {}): Tag => ({
  id: 'tag-1',
  name: 'Test Tag',
  color: '#FF6B6B',
  order: 0,
  ...overrides,
});

describe('Storage', () => {
  let storage: Storage;
  let mockContext: vscode.ExtensionContext;

  beforeEach(() => {
    vi.resetAllMocks();
    mockContext = createMockContext();
    vi.mocked(vscode.workspace.getConfiguration).mockReturnValue({
      get: vi.fn().mockReturnValue(''),
      has: vi.fn(),
      inspect: vi.fn(),
      update: vi.fn(),
    });
    vi.mocked(fs.existsSync).mockReturnValue(false);
    vi.mocked(fs.promises.unlink).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockImplementation(async (file) => {
      // Reflect the fixture's sync seed during the locked re-read.
      if (String(file).endsWith('projects.json') && fs.existsSync(String(file))) {
        return fs.readFileSync(String(file), 'utf-8');
      }
      throw Object.assign(new Error('Missing'), { code: 'ENOENT' });
    });
    storage = new Storage(mockContext);
  });

  it('should return empty array when projects file does not exist', () => {
    const projects = storage.getProjects();
    expect(projects).toEqual([]);
    expect(fs.existsSync).toHaveBeenCalled();
  });

  it('should load projects from valid projects.json', () => {
    const projectsJson = [
      {
        id: 'proj-1',
        name: 'Project One',
        path: '/path/one',
        tags: ['tag-1'],
        enabled: true,
        lastOpened: 123,
        type: 'git',
        lifecycle: 'active',
      },
      {
        id: 'proj-2',
        name: 'Project Two',
        path: '/path/two',
        tags: [],
        enabled: false,
        lastOpened: 456,
        type: 'vscode',
        lifecycle: 'planning',
      },
    ];

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(projectsJson));

    const projects = storage.getProjects();
    expect(projects).toHaveLength(2);
    expect(projects[0].id).toBe('proj-1');
    expect(projects[0].name).toBe('Project One');
    expect(projects[1].enabled).toBe(false);
    expect(projects[1].lifecycle).toBe('planning');
  });

  it('should save projects to file', async () => {
    const projects: Project[] = [mockProject({ id: 'p1', name: 'Saved Project' })];

    vi.mocked(fs.existsSync).mockImplementation(() => false);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined);
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);

    await storage.saveProjects(projects);

    expect(fs.promises.writeFile).toHaveBeenCalled();
    const written = JSON.parse(String(vi.mocked(fs.promises.writeFile).mock.calls[0][1]));
    expect(written).toHaveLength(1);
    expect(written[0].id).toBe('p1');
  });

  it('should append project with addProject', async () => {
    const initialProjects: Project[] = [mockProject({ id: 'p1' })];

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(initialProjects));
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined);

    storage = new Storage(mockContext);
    const newProject = mockProject({ id: 'p2', name: 'Second Project' });
    await storage.addProject(newProject);

    const projects = storage.getProjects();
    expect(projects).toHaveLength(2);
    expect(projects[1].id).toBe('p2');
  });

  it('should update project with updateProject', async () => {
    const initialProjects: Project[] = [mockProject({ id: 'p1', name: 'Old Name' })];

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(initialProjects));
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined);

    storage = new Storage(mockContext);
    const updated = mockProject({ id: 'p1', name: 'New Name' });
    await storage.updateProject(updated);

    const projects = storage.getProjects();
    expect(projects[0].name).toBe('New Name');
  });

  it('should delete project and associated data', async () => {
    const projects: Project[] = [mockProject({ id: 'p1' }), mockProject({ id: 'p2' })];
    const tasks: Task[] = [
      mockTask({ id: 't1', projectId: 'p1' }),
      mockTask({ id: 't2', projectId: 'p2' }),
    ];
    const milestones: Milestone[] = [mockMilestone({ id: 'm1', projectId: 'p1' })];
    const changelog: ChangelogEntry[] = [mockChangelog({ id: 'c1', projectId: 'p1' })];
    const snapshots: ContextSnapshot[] = [mockSnapshot({ id: 's1', projectId: 'p1' })];
    const notes: Note[] = [
      mockNote({ id: 'n1', projectId: 'p1' }),
      mockNote({ id: 'n2', projectId: 'p2' }),
    ];

    vi.mocked(fs.existsSync).mockImplementation((file) => !String(file).endsWith('metadata.json'));
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(projects));
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined);

    mockContext = createMockContext({
      projectManagerPro: {
        tasks,
        milestones,
        changelog,
        snapshots,
        notes,
        tags: [...DEFAULT_TAGS],
        settings: { ...DEFAULT_SETTINGS },
        dataVersion: DATA_VERSION,
      },
    });
    storage = new Storage(mockContext);

    await storage.deleteProject('p1');

    expect(storage.getProjects()).toHaveLength(1);
    expect(storage.getProjects()[0].id).toBe('p2');
    expect(storage.getTasks()).toHaveLength(1);
    expect(storage.getTasks()[0].id).toBe('t2');
    expect(storage.getMilestones()).toHaveLength(0);
    expect(storage.getChangelog()).toHaveLength(0);
    expect(storage.getSnapshots()).toHaveLength(0);
    expect(storage.getNotes()).toHaveLength(1);
    expect(storage.getNotes()[0].id).toBe('n2');
  });

  it('should delete tag and remove it from projects', async () => {
    const projects: Project[] = [
      mockProject({ id: 'p1', tags: ['tag-1', 'tag-2'] }),
      mockProject({ id: 'p2', tags: ['tag-2', 'tag-3'] }),
    ];
    const tags: Tag[] = [
      mockTag({ id: 'tag-1' }),
      mockTag({ id: 'tag-2' }),
      mockTag({ id: 'tag-3' }),
    ];

    vi.mocked(fs.existsSync).mockImplementation((file) => !String(file).endsWith('metadata.json'));
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(projects));
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined);

    mockContext = createMockContext({
      projectManagerPro: {
        tasks: [],
        milestones: [],
        changelog: [],
        snapshots: [],
        notes: [],
        tags,
        settings: { ...DEFAULT_SETTINGS },
        dataVersion: DATA_VERSION,
      },
    });
    storage = new Storage(mockContext);

    await storage.deleteTag('tag-2');

    expect(storage.getTags()).toHaveLength(2);
    expect(storage.getTags().some((t) => t.id === 'tag-2')).toBe(false);

    const updatedProjects = storage.getProjects();
    expect(updatedProjects[0].tags).toEqual(['tag-1']);
    expect(updatedProjects[1].tags).toEqual(['tag-3']);
  });

  it('should use cache on second getData call', () => {
    const projectsJson = [mockProject({ id: 'p1' })];

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(projectsJson));

    storage = new Storage(mockContext);

    const data1 = storage.getData();
    const data2 = storage.getData();

    expect(data1).toBe(data2);
    // Two readFileSync calls: one for projects.json, one for metadata.json
    expect(fs.readFileSync).toHaveBeenCalledTimes(2);
  });

  it('should invalidate cache', () => {
    const projectsJson = [mockProject({ id: 'p1' })];

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(projectsJson));

    storage = new Storage(mockContext);

    const data1 = storage.getData();
    storage.invalidateCache();
    const data2 = storage.getData();

    expect(data1).not.toBe(data2);
    // 4 readFileSync calls: 2 on first getData (projects + metadata), 2 on second getData
    expect(fs.readFileSync).toHaveBeenCalledTimes(4);
  });

  it('should return empty array when data validation fails', () => {
    const invalidJson = [
      {
        id: 123,
        name: 456,
        path: true,
      },
    ];

    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(invalidJson));

    storage = new Storage(mockContext);
    const projects = storage.getProjects();

    expect(projects).toEqual([]);
    // i18n key is used instead of hardcoded string
    expect(vscode.window.showErrorMessage).toHaveBeenCalled();
  });

  it('should keep previous projects on partial-write JSON during sync read', () => {
    // Pre-seed the cache with one valid project so the partial-write catch path
    // has something to fall back to.
    const seeded = [mockProject({ id: 'p1', name: 'Seeded' })];
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValueOnce(JSON.stringify(seeded));
    storage = new Storage(mockContext);
    expect(storage.getProjects()).toHaveLength(1);

    // Now simulate another IDE writing the file mid-write: readFileSync returns
    // an unparseable blob. The old code would silently return [] here, which is
    // the bug we are fixing.
    vi.mocked(fs.readFileSync).mockReturnValueOnce('[ { "id": "p2", "name":');
    // No cache invalidation between the two reads; the file watcher is what
    // triggers the re-read, and it does not call invalidateCache in the
    // partial-write path.
    const projects = storage.getProjects();
    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe('p1');
  });

  it('forceReloadProjects should read from disk and retry on partial JSON', async () => {
    const valid = [mockProject({ id: 'p1' }), mockProject({ id: 'p2' })];
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    // First two attempts: invalid JSON (simulating mid-write). Third: valid.
    vi.mocked(fs.promises.readFile)
      .mockReturnValueOnce(Promise.resolve('[ { "id": "p1"'))
      .mockReturnValueOnce(Promise.resolve('[ { "id": "p1"'))
      .mockReturnValueOnce(Promise.resolve(JSON.stringify(valid)));

    storage = new Storage(mockContext);
    const projects = await storage.forceReloadProjects({ attempts: 3, delayMs: 1 });

    expect(projects).toHaveLength(2);
    expect(fs.promises.readFile).toHaveBeenCalledTimes(3);
  });

  it('forceReloadProjects should show error and keep cache after all attempts fail', async () => {
    const seeded = [mockProject({ id: 'p1' })];
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValueOnce(JSON.stringify(seeded));
    storage = new Storage(mockContext);
    storage.getProjects(); // warm cache

    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockReset();
    vi.mocked(fs.promises.readFile).mockResolvedValue('not even close to json');
    vi.mocked(vscode.window.showErrorMessage).mockClear();

    const projects = await storage.forceReloadProjects({ attempts: 2, delayMs: 1 });

    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe('p1');
    expect(vscode.window.showErrorMessage).toHaveBeenCalled();
  });

  it('saveProjects should write atomically via temp file + rename', async () => {
    vi.mocked(fs.existsSync).mockReturnValue(false);
    vi.mocked(fs.mkdirSync).mockImplementation(() => undefined);
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    vi.mocked(fs.promises.rename).mockResolvedValue(undefined);

    await storage.saveProjects([mockProject({ id: 'p1' })]);

    expect(fs.promises.writeFile).toHaveBeenCalledTimes(1);
    // The write must be to a .tmp file, not the final path directly.
    const writeArgs = vi.mocked(fs.promises.writeFile).mock.calls[0];
    expect(writeArgs[0]).toMatch(/\.tmp$/);
    expect(writeArgs[0]).not.toBe(storage.getProjectsFilePath());
    // The temp file must be renamed over the real path.
    expect(fs.promises.rename).toHaveBeenCalledTimes(1);
    const renameArgs = vi.mocked(fs.promises.rename).mock.calls[0];
    expect(renameArgs[0]).toMatch(/\.tmp$/);
    expect(renameArgs[1]).toBe(storage.getProjectsFilePath());
  });
  it('preserves description and project nature through reloads', async () => {
    const projects = [mockProject({ description: 'Remember this', nature: 'library' })];
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(projects));
    expect(storage.getProjects()[0].description).toBe('Remember this');
    expect(storage.getProjects()[0].nature).toBe('library');
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(JSON.stringify(projects));
    await storage.forceReloadProjects();
    expect(storage.getProjects()[0].description).toBe('Remember this');
    expect(storage.getProjects()[0].nature).toBe('library');
  });

  it('keeps the last persisted metadata when saving fails', async () => {
    const before = storage.getTasks();
    vi.mocked(fs.promises.writeFile).mockRejectedValue(new Error('Disk full'));
    await expect(storage.saveTasks([mockTask()])).rejects.toThrow('Disk full');
    expect(storage.getTasks()).toEqual(before);
  });

  it('rejects malformed metadata on watcher reload without replacing cached tasks', async () => {
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    await storage.saveTasks([mockTask()]);
    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue('{"tasks":"invalid"}');
    await storage.forceReloadMetadata({ attempts: 1 });
    expect(storage.getTasks()).toHaveLength(1);
    expect(vscode.window.showErrorMessage).toHaveBeenCalled();
  });
});
