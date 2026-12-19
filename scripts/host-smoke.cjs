/** Run with Node and the desktop VS Code binary. Only a temporary profile and data are used. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data));

exports.run = async () => {
  const vscode = require('vscode');
  const root = __dirname;
  const library = path.join(root, 'pmx-data');
  const workspace = path.join(root, 'sample');
  const extension = vscode.extensions.getExtension('MaiwulanjiangMaiming.project-manager-x');
  const command = (name, ...args) =>
    vscode.commands.executeCommand('projectManagerPro.' + name, ...args);
  try {
    assert.equal(
      vscode.workspace.getConfiguration('projectManagerPro').get('projectsLocation'),
      library
    );
    assert.equal(vscode.workspace.workspaceFolders?.[0]?.uri.fsPath, workspace);
    assert.ok(extension);
    await extension.activate();
    await command('saveProject');
    const projects = read(path.join(library, 'projects.json'));
    assert.equal(projects.length, 1);
    assert.equal(projects[0].path, workspace);
    const due = Date.now() + 7 * 86400000;
    await command('createTask', projects[0].id, 'First', 'feature', 'high', due);
    const metadata = path.join(library, 'metadata.json');
    const stored = read(metadata);
    assert.equal(stored.tasks[0].dueDate, due);
    // Insert an external task outside the active workspace. The batch command
    // can update it only if the watcher picked up the changed file.
    stored.tasks.push({ ...stored.tasks[0], id: 'external', title: 'Second' });
    const file = 'example.txt';
    fs.writeFileSync(path.join(workspace, file), 'first line\nsecond line\n');
    stored.snapshots.push({
      id: 's',
      projectId: projects[0].id,
      timestamp: Date.now(),
      openFiles: [file],
      activeFile: file,
      cursorPosition: { file, line: 1, column: 2 },
    });
    const phase = (step) => save(path.join(root, 'phase.json'), step);
    phase('external writer');
    const writer = spawnSync(
      process.env.PMX_TEST_NODE,
      [
        '-e',
        "const fs=require('node:fs'); const file=process.argv[1]; fs.writeFileSync(file+'.tmp',fs.readFileSync(0)); fs.renameSync(file+'.tmp',file)",
        metadata,
      ],
      { input: JSON.stringify(stored) }
    );
    assert.equal(writer.status, 0);
    phase('watcher');
    await new Promise((resolve) => setTimeout(resolve, 3000));
    phase('restoring editor');
    vscode.workspace.onDidOpenTextDocument((doc) => {
      if (doc.uri.fsPath === path.join(workspace, file)) phase('opened text document');
    });
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor?.document.uri.fsPath === path.join(workspace, file)) phase('focused editor');
    });
    await command('restoreContextSnapshot');
    phase('verifying cursor');
    assert.equal(vscode.window.activeTextEditor?.document.uri.fsPath, path.join(workspace, file));
    assert.equal(vscode.window.activeTextEditor.selection.active.line, 1);
    assert.equal(vscode.window.activeTextEditor.selection.active.character, 2);
    await command('batchUpdateTaskStatus', ['external'], 'done');
    assert.equal(read(metadata).tasks.find((t) => t.id === 'external')?.status, 'done');
    await command('focus');
    await command('deleteTask', stored.tasks[0].id);
    await command('refreshProjects');
    assert.deepEqual(
      read(metadata).tasks.map((t) => t.id),
      ['external']
    );
    const backups = fs.readdirSync(library).filter((n) => n.startsWith('projects.backup-'));
    assert.ok(
      backups.length > 0 &&
        backups.every((n) => fs.existsSync(path.join(library, n.replace('projects.', 'metadata.'))))
    );
    save(path.join(root, 'result.json'), {
      version: extension.packageJSON.version,
      host: vscode.version,
      restoredFile: file,
      pairedBackups: backups.length,
    });
  } catch (e) {
    save(path.join(root, 'result.json'), { error: String(e), stack: e.stack });
    throw e;
  }
};

if (require.main === module) {
  const exe = process.argv[2] || process.env.VSCODE_EXECUTABLE;
  if (!exe) throw new Error('Pass the path to the VS Code desktop binary.');
  const root = fs.mkdtempSync(path.join(os.homedir(), '.pmx-host-'));
  const dir = (...parts) => path.join(root, ...parts);
  const extensionPath = path.resolve(process.argv[3] || path.join(__dirname, '..'));
  try {
    for (const folder of ['sample', 'profile/User', 'pmx-data', 'extensions'])
      fs.mkdirSync(dir(folder), { recursive: true });
    fs.copyFileSync(__filename, dir('test.cjs'));
    save(dir('profile/User/settings.json'), {
      'projectManagerPro.projectsLocation': dir('pmx-data'),
      'projectManagerPro.autoDetect': false,
      'projectManagerPro.enableReminders': false,
      'telemetry.telemetryLevel': 'off',
      'update.mode': 'none',
      'extensions.autoUpdate': false,
      'workbench.startupEditor': 'none',
      'window.restoreWindows': 'none',
      'chat.disableAIFeatures': true,
    });
    // Isolate editor state via its profile and library paths. Redirecting HOME
    // on macOS can trigger native keychain dialogs in the desktop host.
    const env = { ...process.env, PMX_TEST_NODE: process.execPath };
    for (const k of ['ELECTRON_RUN_AS_NODE', 'VSCODE_IPC_HOOK_CLI', 'VSCODE_PORTABLE'])
      delete env[k];
    const run = spawnSync(
      exe,
      [
        '--user-data-dir=' + dir('profile'),
        '--extensions-dir=' + dir('extensions'),
        '--extensionDevelopmentPath=' + extensionPath,
        '--extensionTestsPath=' + dir('test.cjs'),
        '--disable-extensions',
        '--disable-gpu',
        ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : []),
        '--disable-workspace-trust',
        '--skip-welcome',
        '--skip-release-notes',
        '--new-window',
        dir('sample'),
      ],
      { env, encoding: 'utf8', timeout: 35000, killSignal: 'SIGKILL' }
    );
    const result = fs.existsSync(dir('result.json')) ? read(dir('result.json')) : undefined;
    if (run.error || run.status !== 0 || !result || result.error) {
      if (fs.existsSync(dir('phase.json'))) console.error(read(dir('phase.json')));
      console.error(run.stdout?.slice(-1800), run.stderr?.slice(-1800));
      throw new Error(
        result?.stack || run.error || 'Extension host did not complete, exit ' + run.status
      );
    }
    assert.equal(result.version, read(path.join(extensionPath, 'package.json')).version);
    console.log('VS Code host smoke passed', result);
  } finally {
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
