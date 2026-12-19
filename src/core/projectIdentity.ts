import * as path from 'path';
import * as vscode from 'vscode';
import type { Project } from '../types';
import { t } from './i18n';

type Remote = NonNullable<Project['remote']>;
type Location = Pick<Project, 'path' | 'remote'> & Partial<Pick<Project, 'type'>>;

const authorities: Record<Remote['type'], string> = {
  ssh: 'ssh-remote',
  wsl: 'wsl',
  docker: 'attached-container',
  devcontainer: 'dev-container',
  codespaces: 'codespaces',
};

export function isRemoteProject(project: Location): boolean {
  return !!project.remote || Object.prototype.hasOwnProperty.call(authorities, project.type ?? '');
}

export function remoteFromUri(uri: vscode.Uri): Project['remote'] {
  if (uri.scheme !== 'vscode-remote') return undefined;
  const separator = uri.authority.indexOf('+');
  if (separator < 1 || separator === uri.authority.length - 1) return undefined;
  // VS Code exposes decoded URI components. Keep any additional '+' in the target.
  const kind = uri.authority.slice(0, separator);
  const target = uri.authority.slice(separator + 1);
  const type = (Object.keys(authorities) as Remote['type'][]).find((k) => authorities[k] === kind);
  if (!type) return undefined;
  return type === 'docker' || type === 'devcontainer'
    ? { type, container: target }
    : { type, host: target };
}

function targetOf(remote: Remote): string | undefined {
  return remote.type === 'docker' || remote.type === 'devcontainer'
    ? remote.container
    : remote.host;
}

/** Remote paths always use URI separators, even on a Windows UI host. */
export function projectKey(project: Location): string {
  if (isRemoteProject(project)) {
    const remote = project.remote;
    return JSON.stringify([
      'vscode-remote',
      remote?.type ?? project.type,
      remote && targetOf(remote),
      path.posix.resolve('/', project.path),
    ]);
  }
  const localPath = path.resolve(project.path);
  return JSON.stringify([
    'file',
    process.platform === 'win32' ? localPath.toLowerCase() : localPath,
  ]);
}

export function workspaceKey(uri: vscode.Uri): string {
  if (!uri.scheme || uri.scheme === 'file') return projectKey({ path: uri.fsPath });
  const remote = remoteFromUri(uri);
  if (remote) return projectKey({ path: uri.path, remote });
  // An unsupported virtual workspace must never match a local project.
  return JSON.stringify(['unsupported', uri.scheme, uri.authority, uri.path]);
}

export function projectUri(project: Location): vscode.Uri {
  if (!isRemoteProject(project)) return vscode.Uri.file(project.path);
  const remote = project.remote;
  const target = remote && targetOf(remote);
  if (!remote || !target || !authorities[remote.type]) {
    throw new Error(t('project.unsupportedUri', project.path));
  }
  const authority = `${authorities[remote.type]}+${encodeURIComponent(target)}`;
  const encodedPath = project.path.split('/').map(encodeURIComponent).join('/');
  return vscode.Uri.parse(
    `vscode-remote://${authority}${encodedPath.startsWith('/') ? '' : '/'}${encodedPath}`
  );
}

/** Prefer the saved workspace file in the status bar, then the first matching root. */
export function currentProjects(projects: Project[]): Project[] {
  const uris = (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri);
  if (vscode.workspace.workspaceFile) uris.unshift(vscode.workspace.workspaceFile);
  const byKey = new Map(projects.map((project) => [projectKey(project), project]));
  const matches: Project[] = [];
  for (const key of new Set(uris.map(workspaceKey))) {
    const project = byKey.get(key);
    if (project) matches.push(project);
  }
  return matches;
}
