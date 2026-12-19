import { z } from 'zod';

// The same record formats are used by portable JSON and paired backups.
const id = z.string().trim().min(1);
const time = z.number().finite();
const strings = z.array(z.string());
const record = z.object({ id, projectId: id });
const lifecycle = z.enum(['idea', 'planning', 'active', 'maintenance', 'archived']);
const remote = z
  .object({
    type: z.enum(['ssh', 'docker', 'wsl', 'devcontainer', 'codespaces']),
    host: id.optional(),
    container: id.optional(),
  })
  .refine((r) => (['docker', 'devcontainer'].includes(r.type) ? !!r.container : !!r.host));

export const ExportProjectSchema = z.object({
  id,
  name: id,
  path: z
    .string()
    .min(1)
    .refine((p) => !p.includes('\0')),
  description: z.string().optional(),
  enabled: z.boolean().default(true),
  tags: z.array(id).default([]),
  lastOpened: time.optional(),
  type: z
    .enum([
      'any',
      'git',
      'svn',
      'mercurial',
      'vscode',
      'node',
      'rust',
      'go',
      'python',
      'java',
      'ssh',
      'docker',
      'wsl',
      'devcontainer',
      'codespaces',
    ])
    .default('any'),
  nature: z
    .enum([
      'research',
      'personal',
      'public-oss',
      'vscode-extension',
      'mobile-app',
      'web-app',
      'library',
      'content',
      'client-work',
      'experiment',
      'template',
      'monorepo',
    ])
    .optional(),
  lifecycle: lifecycle.default('active'),
  lifecycleOverride: lifecycle.optional(),
  remote: remote.optional(),
  health: z
    .object({
      lastActiveAt: time,
      status: z.enum(['active', 'idle', 'stalled', 'archived']),
      openTasks: z.number(),
      completionRate: z.number(),
      recentCommits: z.number(),
    })
    .optional(),
});

export const TagSchema = z.object({
  id,
  name: id,
  color: z.string().min(1),
  order: z.number(),
});

export const TaskSchema = record.extend({
  title: id,
  description: z.string().optional(),
  category: z.enum(['bug', 'feature', 'refactor', 'docs', 'research', 'chore', 'experiment']),
  priority: z.enum(['critical', 'high', 'medium', 'low']),
  status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done', 'blocked', 'cancelled']),
  createdAt: time,
  updatedAt: time,
  dueDate: time.optional(),
  estimatedMinutes: z.number().optional(),
  actualMinutes: z.number().optional(),
  tags: z.array(id).default([]),
  subtasks: z.array(z.object({ id, title: z.string(), completed: z.boolean() })).optional(),
  relatedFiles: strings.optional(),
  linkedBranch: z.string().optional(),
});

export const MilestoneSchema = record.extend({
  title: id,
  description: z.string().optional(),
  dueDate: time.optional(),
  taskIds: z.array(id),
  completedTasks: z.number(),
  totalTasks: z.number(),
  progress: z.number(),
  status: z.enum(['upcoming', 'in_progress', 'completed', 'overdue']),
  createdAt: time,
});

export const ChangelogSchema = record.extend({
  version: z.string().optional(),
  date: time,
  added: strings.optional(),
  changed: strings.optional(),
  fixed: strings.optional(),
  removed: strings.optional(),
  notes: z.string().optional(),
  relatedTaskIds: z.array(id).optional(),
  visibility: z.enum(['private', 'public']),
});

export const NoteSchema = record.extend({
  title: id,
  content: z.string(),
  createdAt: time,
  updatedAt: time,
  tags: z.array(id).default([]),
});

export const SnapshotSchema = record.extend({
  timestamp: time,
  activeFile: z.string().optional(),
  openFiles: strings.optional(),
  cursorPosition: z.object({ file: z.string(), line: z.number(), column: z.number() }).optional(),
  lastThought: z.string().optional(),
  nextStep: z.string().optional(),
  gitBranch: z.string().optional(),
  gitStatus: z.string().optional(),
});
