# Project Manager X

<p align="center">
  <img src="resources/icon.png" alt="Project Manager X Logo" width="180"/>
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.project-manager-x">
    <img src="https://img.shields.io/badge/VS%20Code-Marketplace-blue?logo=visual-studio-code" alt="VS Code Marketplace" height="24"/>
  </a>
  <a href="https://open-vsx.org/extension/maiwulanjiangmaiming/project-manager-x">
    <img src="https://img.shields.io/open-vsx/v/maiwulanjiangmaiming/project-manager-x?label=Open%20VSX&style=flat&color=2C2255&logo=open-vsx" alt="Open VSX Version" height="24"/>
  </a>
</p>

A powerful VS Code extension for managing projects with tags, tasks, milestones, and lifecycle tracking. Import from multiple IDEs including VS Code, Trae, Cursor, and Windsurf.

## Features

- **Project Management**: Save, organize, and quickly switch between projects
- **Tags System**: Color-coded tags with drag-and-drop assignment
- **Task Management**: Create tasks with categories, priorities, and status tracking
- **Milestones**: Track project milestones with progress indicators
- **Lifecycle Tracking**: Infer active, maintenance or archived from last use, or choose a lifecycle manually
- **Global Task View**: View and manage tasks across all projects
- **Context Snapshots**: Save and restore project context
- **Changelog**: Track project changes with versioned entries
- **Notes**: Plain text notes with draft retention on save errors
- **Multi-IDE Import**: Import from VS Code, Trae, Trae CN, Cursor, Windsurf
- **Cross-IDE Sync**: Shared `metadata.json` keeps tasks, tags, and settings synchronized across VS Code, Cursor, Trae, and Windsurf
- **Remote IDE Support**: Detects and manages remote projects over SSH, WSL, Dev Container, and Codespaces (`extensionKind: ["ui"]` runs locally)
- **Internationalization (i18n)**: Full English/Chinese localization that follows the VS Code display language
- **Custom Sorting**: Drag to reorder projects in custom mode
- **Batch Operations**: Select and delete multiple projects at once
- **Keyboard Navigation**: Full keyboard support with arrow keys and shortcuts
- **Theme Adaptation**: Automatically adapts to VS Code dark/light/high contrast themes
- **Progress Notifications**: Visual feedback for long-running operations
- **Undo Support**: Restore project deletion through the Undo notification
- **Quick Switch Enhancement**: Shows Git branch, pending tasks, and last opened time
- **Security Hardening**: Nonce-based script CSP (inline styles permitted for React), path validation, input sanitization, URL allowlist
- **Atomic File Writes**: Stage file replacements and roll back on a paired write failure
- **Auto Backup**: gzip-compressed backups with retention pruning
- **Code Quality**: ESLint + Prettier + Husky pre-commit hooks
- **Test Coverage**: Unit, UI, on-disk and multi-process tests

## Installation

### From VS Code Marketplace

Search for **"Project Manager X"** in the Extensions view (`Cmd+Shift+X`)

### From VSIX File

1. Download the `.vsix` file from [Releases](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/releases)
2. Open VS Code → Extensions (`Cmd+Shift+X`)
3. Click "..." menu → **"Install from VSIX"**
4. Select the downloaded file

### Trae / Cursor / Windsurf compatibility

The extension requires a VS Code-compatible API version **1.85.0 or later**. This refers to the editor's underlying VS Code version, which can differ from its product version. Releases that declared `^1.125.0` were rejected by older editor kernels even though the extension did not require those APIs.

In Trae, use Extensions → **... → Install from VSIX** and select the new package. See [Trae's installation guide](https://docs.trae.cn/ide_manage-extensions). Reload the editor window after upgrading if prompted.

### AI project handoff

Click **Copy AI context** in a project detail view, or run **Project Manager X: Copy AI Project Context** from the command palette. Paste the result into your coding assistant. The context includes the selected project's metadata, open tasks, milestones and the latest recorded branch. It does not read source files or call a model API. Review project descriptions and task text before sharing.

See the [engineering review and roadmap](docs/ENGINEERING_REVIEW.zh-CN.md) for findings, remaining architectural risks and planned MCP integration.

## Quick Start

1. Open a workspace in VS Code
2. Click **"Save Current Project"** in the Project Manager X sidebar
3. Add tags to organize your projects
4. Create tasks and milestones to track progress

## Usage

### Managing Projects

- **Save Project**: Click the save button to add the current workspace
- **Open Project**: Click on a project to open it
- **Reorder**: Drag projects to reorder (switches to Custom sort mode)
- **Batch Delete**: Click "Manage" → select projects → "Delete Selected"

### Tags

- **Create Tag**: Click "+" in the tags section
- **Edit Tag**: Hover over a tag and click the pencil icon
- **Assign Tag**: Drag a project onto a tag
- **Remove Tag**: Drag a project onto an already-assigned tag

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

### Import from Other IDEs

1. Click "Import from Project Manager"
2. Select the IDE (VS Code, Trae, Cursor, etc.)
3. Choose which projects to import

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

| Key          | Action                  |
| ------------ | ----------------------- |
| `↑` / `↓`    | Navigate projects       |
| `Enter`      | Open selected project   |
| `Ctrl+Enter` | Open in new window      |
| `Delete`     | Delete selected project |
| `/`          | Focus search            |
| `Escape`     | Clear search / go back  |

## Feedback & Reviews

If you find Project Manager X Pro helpful, please consider leaving a review on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.project-manager-x) or [Open VSX](https://open-vsx.org/extension/maiwulanjiangmaiming/project-manager-x). Your feedback helps improve the extension and reach more developers. Found a bug or have a feature idea? [Open an issue](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/issues) — every suggestion matters!

## Contributing

Contributions welcome! Please read our [contributing guidelines](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/main/CONTRIBUTING.md).

## License

GPL-3.0 License

## Contact

For feature requests or bug reports:

- [GitHub Issues](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/issues)
- Email: mawlan.momin@gmail.com

---

**Enjoy managing your projects!**
