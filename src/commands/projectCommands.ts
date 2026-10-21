import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Container } from '../core/container';
import { Project } from '../types';
import { formatLastOpened } from '../utils/dateUtils';
import { t } from '../core/i18n';

export function registerProjectCommands(
  ctx: vscode.ExtensionContext,
  container: Container
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand('projectManagerPro.saveProject', async () => {
      await container.projectManager.saveCurrentProject();
      container.onRefreshNeeded?.();
    }),

    vscode.commands.registerCommand('projectManagerPro.refreshProjects', async () => {
      await container.projectManager.refreshProjects();
      container.onRefreshNeeded?.();
    }),

    vscode.commands.registerCommand(
      'projectManagerPro.deleteProject',
      async (projectId?: string) => {
        if (projectId) {
          await container.projectManager.deleteProject(projectId);
        }
      }
    ),

    vscode.commands.registerCommand(
      'projectManagerPro.updateProject',
      async (project?: Project) => {
        if (project) {
          await container.projectManager.updateProject(project);
        }
      }
    ),

    vscode.commands.registerCommand('projectManagerPro.quickSwitch', async () => {
      const projects = container.projectManager.getProjects();
      if (projects.length === 0) {
        vscode.window.showInformationMessage(t('project.noProjectsSaved'));
        return;
      }

      const tasks = container.projectManager.getTasks();

      // 获取每个项目的 Git 分支（如果可能）
      const gitBranchCache = new Map<string, string | undefined>();
      const getGitBranch = async (projectPath: string): Promise<string | undefined> => {
        const cached = gitBranchCache.get(projectPath);
        if (cached !== undefined) return cached;

        try {
          const gitDir = path.join(projectPath, '.git');
          const stat = await fs.promises.stat(gitDir).catch(() => null);
          if (!stat) {
            gitBranchCache.set(projectPath, undefined);
            return undefined;
          }
          const headFile = path.join(gitDir, 'HEAD');
          const head = (await fs.promises.readFile(headFile, 'utf-8')).trim();
          let result: string | undefined;
          if (head.startsWith('ref: refs/heads/')) {
            result = head.replace('ref: refs/heads/', '');
          } else {
            result = head.slice(0, 8); // detached HEAD, show commit hash
          }
          gitBranchCache.set(projectPath, result);
          return result;
        } catch {
          gitBranchCache.set(projectPath, undefined);
          return undefined;
        }
      };

      // 按最后打开时间排序（最近的在前）
      const sortedProjects = [...projects].sort((a, b) => {
        const aTime = a.lastOpened || 0;
        const bTime = b.lastOpened || 0;
        return bTime - aTime;
      });

      const isRemoteProject = (p: Project) =>
        !!p.remote || ['ssh', 'docker', 'wsl', 'devcontainer', 'codespaces'].includes(p.type);

      const items = await Promise.all(
        sortedProjects.map(async (p) => {
          const pendingTasks = tasks.filter(
            (t) => t.projectId === p.id && t.status !== 'done' && t.status !== 'cancelled'
          ).length;
          const remote = isRemoteProject(p);
          const branch = remote ? undefined : await getGitBranch(p.path);
          const lastOpened = formatLastOpened(p.lastOpened);

          // 构建 description: 远程标识 + Git 分支 + 待办任务数
          const descParts: string[] = [];
          if (remote) {
            const remoteType = p.remote?.type || p.type;
            const remoteHost = p.remote?.host || p.remote?.container || '';
            descParts.push(`$(remote) ${remoteType}${remoteHost ? `:${remoteHost}` : ''}`);
          }
          if (branch) descParts.push(`$(git-branch) ${branch}`);
          if (pendingTasks > 0)
            descParts.push(`$(check) ${t('quickswitch.pending', pendingTasks)}`);
          const description = descParts.join('  ') || p.type;

          // detail: 路径 + 最后打开时间
          const detailParts: string[] = [p.path];
          if (lastOpened) detailParts.push(t('quickswitch.lastOpened', lastOpened));

          return {
            label: `${remote ? '$(remote)' : '$(folder)'} ${p.name}`,
            description,
            detail: detailParts.join('  \u2022  '),
            project: p,
          };
        })
      );

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: t('command.quickSwitchPlaceholder'),
        matchOnDescription: true,
        matchOnDetail: true,
      });

      if (selected) {
        await container.projectManager.openProject(selected.project.id, false);
      }
    }),

    vscode.commands.registerCommand('projectManagerPro.exportProjects', async () => {
      const projects = container.projectManager.getProjects();
      if (projects.length === 0) {
        vscode.window.showInformationMessage(t('project.noProjectsExport'));
        return;
      }

      const tasks = container.projectManager.getTasks();
      const format = await vscode.window.showQuickPick(
        [
          { label: 'Markdown', description: '.md', value: 'md' as const },
          { label: 'JSON', description: '.json', value: 'json' as const },
          { label: 'CSV', description: '.csv', value: 'csv' as const },
        ],
        { placeHolder: t('command.exportFormat') }
      );

      if (!format) return;

      let content: string;
      let defaultName: string;
      let filters: Record<string, string[]>;

      switch (format.value) {
        case 'json': {
          const exportData = projects.map((p) => ({
            ...p,
            tasks: tasks.filter((t) => t.projectId === p.id),
          }));
          content = JSON.stringify(exportData, null, 2);
          defaultName = 'projects-export.json';
          filters = { JSON: ['json'] };
          break;
        }
        case 'csv': {
          const escapeCsv = (value: string): string => {
            // Escape double quotes by doubling them, and wrap the field in quotes
            // if it contains a quote, comma, or newline.
            const escaped = value.replace(/"/g, '""');
            if (escaped.includes(',') || escaped.includes('"') || escaped.includes('\n')) {
              return `"${escaped}"`;
            }
            return escaped;
          };

          const header = 'Project Name,Path,Type,Tags,Task Title,Task Status,Task Priority';
          const rows: string[] = [header];
          for (const project of projects) {
            const projectTasks = tasks.filter((t) => t.projectId === project.id);
            const baseColumns = [
              escapeCsv(project.name),
              escapeCsv(project.path),
              escapeCsv(project.type),
              escapeCsv(project.tags.join('; ')),
            ];
            if (projectTasks.length === 0) {
              rows.push([...baseColumns, '', '', ''].join(','));
            } else {
              for (const task of projectTasks) {
                rows.push(
                  [
                    ...baseColumns,
                    escapeCsv(task.title),
                    escapeCsv(task.status),
                    escapeCsv(task.priority),
                  ].join(',')
                );
              }
            }
          }
          content = rows.join('\n');
          defaultName = 'projects-export.csv';
          filters = { CSV: ['csv'] };
          break;
        }
        default: {
          let markdown = '# Project Manager X - Export\n\n';
          for (const project of projects) {
            markdown += `## ${project.name}\n`;
            markdown += `- **Path**: ${project.path}\n`;
            markdown += `- **Type**: ${project.type}\n`;
            markdown += `- **Lifecycle**: ${project.lifecycle}\n`;
            if (project.tags.length > 0) {
              markdown += `- **Tags**: ${project.tags.join(', ')}\n`;
            }
            const projectTasks = tasks.filter((t) => t.projectId === project.id);
            if (projectTasks.length > 0) {
              markdown += '\n### Tasks\n';
              for (const task of projectTasks) {
                const status =
                  task.status === 'done' ? '✅' : task.status === 'in_progress' ? '🔄' : '⬜';
                markdown += `- ${status} ${task.title} (${task.priority})\n`;
              }
            }
            markdown += '\n';
          }
          content = markdown;
          defaultName = 'projects-export.md';
          filters = { Markdown: ['md'] };
          break;
        }
      }

      const uri = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.file(defaultName),
        filters,
      });

      if (uri) {
        await fs.promises.writeFile(uri.fsPath, content, 'utf-8');
        vscode.window.showInformationMessage(t('project.exportedTo', uri.fsPath));
      }
    }),
  ];
}
