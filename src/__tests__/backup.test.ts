import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'fs';
import { BackupManager } from '../core/backup';

vi.mock('fs', () => {
  const existsSync = vi.fn();
  const access = vi.fn();
  const readFile = vi.fn().mockResolvedValue('');
  const writeFile = vi.fn().mockResolvedValue(undefined);
  const readdir = vi.fn().mockResolvedValue([]);
  const unlink = vi.fn().mockResolvedValue(undefined);
  const copyFile = vi.fn().mockResolvedValue(undefined);
  return {
    existsSync,
    promises: {
      access,
      readFile,
      writeFile,
      readdir,
      unlink,
      copyFile,
    },
    default: { existsSync, promises: { access, readFile, writeFile, readdir, unlink, copyFile } },
  };
});

vi.mock('zlib', () => {
  const gzip = vi.fn((data, callback) => {
    callback(null, Buffer.from('compressed'));
  });
  const gunzip = vi.fn((data, callback) => {
    callback(null, Buffer.from('{"projects":[]}'));
  });
  return {
    gzip,
    gunzip,
    default: { gzip, gunzip },
  };
});

describe('BackupManager', () => {
  const dataPath = '/data/projects.json';
  // Select the string[] overload, as used by listBackups.
  const readNames = vi.mocked<(dir: string) => Promise<string[]>>(fs.promises.readdir);

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('should create compressed backup file with .gz suffix', async () => {
    const manager = new BackupManager(dataPath);
    const originalData = '{"projects":[]}';
    const compressedData = Buffer.from('compressed');

    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue(originalData);
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    readNames.mockResolvedValue([]);

    const backupPath = await manager.backup();

    expect(backupPath).not.toBeNull();
    expect(backupPath).toMatch(/\.backup-.*\.json\.gz$/);
    expect(fs.promises.readFile).toHaveBeenCalledWith(dataPath, 'utf-8');
    expect(fs.promises.writeFile).toHaveBeenCalledWith(backupPath, compressedData);
  });

  it('should return null when backing up non-existent file', async () => {
    const manager = new BackupManager(dataPath);
    vi.mocked(fs.promises.access).mockRejectedValue(new Error('not found'));

    const result = await manager.backup();

    expect(result).toBeNull();
    expect(fs.promises.readFile).not.toHaveBeenCalled();
  });

  it('should return sorted backup list in reverse chronological order', async () => {
    const manager = new BackupManager(dataPath);
    const files = [
      'projects.backup-2024-01-01T00-00-00-000Z.json.gz',
      'projects.backup-2024-01-02T00-00-00-000Z.json.gz',
      'projects.backup-2024-01-03T00-00-00-000Z.json.gz',
    ];

    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    readNames.mockResolvedValue(files);

    const backups = await manager.listBackups();

    expect(backups).toHaveLength(3);
    expect(backups[0]).toContain('2024-01-03');
    expect(backups[1]).toContain('2024-01-02');
    expect(backups[2]).toContain('2024-01-01');
  });

  it('should delete oldest backups and keep only 10 most recent', async () => {
    const manager = new BackupManager(dataPath);
    let currentFiles: string[] = [];
    for (let i = 1; i <= 12; i++) {
      const day = i.toString().padStart(2, '0');
      currentFiles.push(`projects.backup-2024-01-${day}T00-00-00-000Z.json.gz`);
    }

    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue('{}');
    vi.mocked(fs.promises.writeFile).mockImplementation(async (filePath) => {
      const fileName = String(filePath).split('/').pop() || String(filePath);
      currentFiles.push(fileName);
    });
    readNames.mockImplementation(async () => [...currentFiles]);
    vi.mocked(fs.promises.unlink).mockImplementation(async (filePath) => {
      currentFiles = currentFiles.filter((f) => !String(filePath).includes(f));
    });

    await manager.backup();

    expect(fs.promises.unlink).toHaveBeenCalledTimes(3);
    const deletedPaths = vi.mocked(fs.promises.unlink).mock.calls.map(([file]) => String(file));
    expect(deletedPaths.some((p: string) => p.includes('2024-01-01'))).toBe(true);
    expect(deletedPaths.some((p: string) => p.includes('2024-01-02'))).toBe(true);
    expect(deletedPaths.some((p: string) => p.includes('2024-01-03'))).toBe(true);
  });

  it('should restore from gzip backup by decompressing', async () => {
    const manager = new BackupManager(dataPath);
    const compressedData = Buffer.from('compressed');
    const originalData = Buffer.from('{"projects":[]}');

    vi.mocked(fs.promises.readFile).mockResolvedValue(compressedData);
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);

    const success = await manager.restore('/data/projects.backup-2024-01-01T00-00-00-000Z.json.gz');

    expect(success).toBe(true);
    expect(fs.promises.readFile).toHaveBeenCalledWith(
      '/data/projects.backup-2024-01-01T00-00-00-000Z.json.gz'
    );
    expect(fs.promises.writeFile).toHaveBeenCalledWith(dataPath, originalData);
  });

  it('should restore from old uncompressed backup using copyFile', async () => {
    const manager = new BackupManager(dataPath);
    vi.mocked(fs.promises.copyFile).mockResolvedValue(undefined);

    const success = await manager.restore('/data/projects.backup-2024-01-01T00-00-00-000Z.json');

    expect(success).toBe(true);
    expect(fs.promises.copyFile).toHaveBeenCalledWith(
      '/data/projects.backup-2024-01-01T00-00-00-000Z.json',
      dataPath
    );
  });

  it('should keep only the 10 most recent backups after multiple backups', async () => {
    const manager = new BackupManager(dataPath);
    let currentFiles: string[] = [];

    vi.mocked(fs.promises.access).mockResolvedValue(undefined);
    vi.mocked(fs.promises.readFile).mockResolvedValue('{}');
    vi.mocked(fs.promises.writeFile).mockResolvedValue(undefined);
    vi.mocked(fs.promises.unlink).mockImplementation(async (filePath) => {
      currentFiles = currentFiles.filter((f) => !String(filePath).includes(f));
    });

    readNames.mockImplementation(async () => [...currentFiles]);

    for (let i = 1; i <= 15; i++) {
      const day = i.toString().padStart(2, '0');
      const newFile = `projects.backup-2024-01-${day}T00-00-00-000Z.json.gz`;
      currentFiles.push(newFile);
      await manager.backup();
    }

    const finalBackups = await manager.listBackups();
    expect(finalBackups).toHaveLength(10);
    expect(finalBackups[0]).toContain('2024-01-15');
    expect(finalBackups[9]).toContain('2024-01-06');
  });
});
