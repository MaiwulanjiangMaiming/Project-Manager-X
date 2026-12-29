# Project Manager X Pro reference

[Quick start](../README.md) · [中文指南](README.zh-CN.md) · [Release notes](../CHANGELOG.md) · [Contributing](../CONTRIBUTING.md)

## Compatible editors

Use an editor with VS Code API 1.85 or later. For local installation, download a VSIX from [Releases](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/releases), then choose **Extensions → … → Install from VSIX…**. The underlying VS Code API version can differ from your editor’s product version.

The extension runs on the local UI host. Local paths and SSH, WSL, Dev Container and Codespaces locations are tracked separately. Reopening a remote location still requires its connection provider and access to that host.

## Projects and tags

Save a workspace with **Save Project**. Click **+ Tag** to create a label, then drag a project onto the label to add or remove it. Drag a project to reorder it in Custom sort. Use **Manage** for batch actions. In the detailed list, hover over a card and choose **View Details**. In compact view, click the card for details.

### Tasks

- **Create Task**: Open a project → Tasks tab → "New Task"
- **Categories**: bug, feature, refactor, docs, research, chore, experiment
- **Priorities**: critical, high, medium, low
- **Status**: backlog, todo, in_progress, review, done, blocked, cancelled

**Dates and milestones.** Set or clear a task deadline in the project or global task view. A date-only deadline expires at the end of that day in the local time zone. In **Milestones**, create or edit a milestone and check the tasks to track. Progress counts completed tasks out of all linked tasks. Milestone status remains editable.

### Save and resume work

Open a saved folder and run **Project Manager X: Save Context Snapshot** from the command palette. Enter an optional next step, or press Enter to omit it. Run **Project Manager X: Restore Latest Context Snapshot** in the same project to reopen available text files and restore the active cursor. Existing tabs stay open. The recorded branch is informational. Snapshots contain relative paths and positions and do not save unsaved text or switch Git branches.

### Import and export

Use **Export Projects** to save projects, referenced tags and tasks as JSON. Select the full JSON archive option to include private notes, changelogs, milestones and snapshots. Review archives before sharing. Local editor preferences stay on your machine.

Use **Import from Project Manager** and choose a JSON file or a detected editor. You can import older 1.3.0 exports. When older files contain tag IDs only, the importer uses existing labels when available and otherwise displays the IDs. Review the selection before confirming. Projects already in the library are skipped by location, including remote type and host.

### Sharing and recovery

Update all editors that use the same local data directory to 1.3.1 or later. The extension merges independent changes across cooperating windows. If two windows change the same field differently, refresh and review the saved value before retrying.

**Restore from Backup** lists paired project and metadata backups. The extension keeps up to ten pairs and verifies both files before restoring. It also saves the current state before replacement.

### AI project handoff

Click **Copy AI context** in a project detail view, or run **Project Manager X: Copy AI Project Context** from the command palette. Paste the result into your coding assistant. The context includes the selected project's metadata, open tasks, milestones and the latest recorded branch. It does not read source files or call a model API. Review project descriptions and task text before sharing.

See the [engineering review and roadmap](ENGINEERING_REVIEW.zh-CN.md) for findings, remaining architectural risks and planned MCP integration.

## Configuration

| Setting                                     | Default | Description                                                                                                         |
| ------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------- |
| `projectManagerPro.projectsLocation`        | `""`    | Custom location for `projects.json`. Leave empty to use `~/.project-manager-pro/`. Supports `~` for home directory. |
| `projectManagerPro.autoDetect`              | `true`  | Scan for projects on the first enabled startup                                                                      |
| `projectManagerPro.showGitStatus`           | `true`  | Read Git branches for Quick Switch and new snapshots                                                                |
| `projectManagerPro.compactView`             | `false` | Start with compact project cards                                                                                    |
| `projectManagerPro.enableReminders`         | `true`  | Enable task due date reminders                                                                                      |
| `projectManagerPro.reminderAdvanceHours`    | `24`    | Hours before due date to show reminder (1–168)                                                                      |
| `projectManagerPro.reminderIntervalMinutes` | `60`    | Minutes between reminder polling checks (5–1440)                                                                    |

```json
{
  "projectManagerPro.autoDetect": true,
  "projectManagerPro.showGitStatus": true,
  "projectManagerPro.compactView": false,
  "projectManagerPro.enableReminders": true,
  "projectManagerPro.reminderAdvanceHours": 24
}
```

## Development and packaging

Use Node.js 24 and `npm ci`, then run `npm run typecheck`, `npm run lint`, and `npm test`. `npm run package` automatically builds fresh extension, JavaScript and CSS bundles before creating the VSIX. The extension API types are pinned to the supported minimum version to catch accidental use of newer APIs. CI runs validation and uploads the VSIX artifact without publishing it.

### Desktop smoke test

After building, run `node scripts/host-smoke.cjs "/path/to/VS Code desktop executable"`. A second optional argument points to an unpacked VSIX extension directory. The test uses a temporary profile, library and workspace, and checks activation, project saving, external updates, task deadlines, backup pairs, and cursor restoration.

## Architecture

```
Project-Manager-X/
├── src/
│   ├── __tests__/            # Unit, UI and integration tests
│   ├── __mocks__/            # VS Code API mocks
│   ├── extension.ts          # Main entry & webview provider
│   ├── core/                 # Core modules
│   │   ├── storage.ts        # Data persistence (atomic writes)
│   │   ├── projectManager.ts # Business logic
│   │   ├── container.ts      # Dependency injection
│   │   ├── messageHandlers.ts# Webview RPC handlers
│   │   ├── i18n.ts           # Internationalization (en/zh)
│   │   ├── migrations.ts     # Data migrations
│   │   ├── backup.ts         # Auto backup (gzip)
│   │   ├── smartWatcher.ts   # File watching (debounced)
│   │   ├── statusBar.ts      # Status bar integration
│   │   └── reminderSystem.ts # Task reminders
│   ├── commands/             # Command handlers
│   ├── types/                # Type definitions
│   ├── utils/               # Shared utilities
│   └── webview/              # React frontend
│       ├── store/            # Zustand state
│       ├── rpc/              # Type-safe RPC
│       ├── hooks/            # React hooks (useT, useKeyboardNav)
│       ├── components/       # UI components
│       └── styles/           # CSS
├── build.js                  # esbuild bundler
└── package.json
```

## Keyboard Shortcuts

| Key                    | Action                  |
| ---------------------- | ----------------------- |
| `↑` / `↓`              | Navigate projects       |
| `Enter`                | Open selected project   |
| `Ctrl+Enter / ⌘+Enter` | Open in new window      |
| `Delete`               | Delete selected project |
| `/`                    | Focus search            |
| `Escape`               | Clear search / go back  |
