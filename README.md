<h1 align="center">
  <img src="https://raw.githubusercontent.com/MaiwulanjiangMaiming/Project-Manager-X/main/resources/icon.png" alt="Project Manager X Pro Logo" width="104" />
  <br />
  Project Manager X Pro
</h1>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.project-manager-x"><img src="https://img.shields.io/badge/VS%20Code-Marketplace-007ACC" alt="VS Code Marketplace" height="20" /></a>
  <a href="https://open-vsx.org/extension/maiwulanjiangmaiming/project-manager-x"><img src="https://img.shields.io/open-vsx/v/maiwulanjiangmaiming/project-manager-x?label=Open%20VSX&amp;color=5B4397" alt="Open VSX version" height="20" /></a>
  <a href="https://github.com/MaiwulanjiangMaiming/Project-Manager-X"><img src="https://img.shields.io/badge/GitHub-Project--Manager--X-181717?logo=github" alt="GitHub repository" height="20" /></a>
  <a href="https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/main/LICENSE"><img src="https://img.shields.io/badge/License-MITNC--1.0-red.svg" alt="License: MITNC-1.0" height="20" /></a>
</p>

<p align="center"><a href="https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/main/docs/README.zh-CN.md">中文指南</a></p>

**Switch VS Code workspaces and pick up where you left off.** Keep local folders and remote projects together, track tasks across repositories and remember which files were open, where your cursor was and what to do next.

![Two Project Manager X sidebar views showing a tagged project library and the tasks for NiftiSpy](docs/images/project-manager-tasks.png)

## Save your first project

1. Install **Project Manager X Pro** in VS Code 1.85 or later. Open a project folder and select **Project Manager X** in the Activity Bar.
2. Press **Ctrl+Alt+S** to save the project. In the sidebar, click **+ Tag** and drag a project onto the new tag to group it.
3. Press **Ctrl+Alt+P** to open **Quick Switch Project**. Type part of a project name and press **Enter** to open it.

On macOS, use **⌘+Option+S** to save and **⌘+Option+P** to switch. During debugging, use **Save Project** and **Quick Switch Project** from the Command Palette.

| To do this                | Use                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------ |
| Search the project list   | Press **/** in the sidebar, then type. Press **Esc** to clear the search.                        |
| Open in a new window      | Use **↑** or **↓** in the list, then press **Ctrl+Enter** or **⌘+Enter**.                        |
| See project details       | In detailed view, hover over a card and click **View Details**. In compact view, click the card. |
| Reorder projects          | Drag a card to a new position. The list switches to **Custom** sorting.                          |
| Find work across projects | Open **Global Tasks** to review tasks and update due dates.                                      |

## Track a release

Open **View Details → Tasks → + New Task**. Set a priority and a due date. In **Milestones**, create a milestone and select the tasks that belong to it. Progress updates as you complete them.

Use **Notes** for decisions and **Changelog** for release entries. The overview shows task progress and your latest snapshot.

## Resume work after a switch

Before leaving a saved project, run **Project Manager X: Save Context Snapshot** from the Command Palette. Add a short next step, such as “Verify the overlay at frame 12.”

![Latest Context showing a next step, the active file and the recorded branch](docs/images/project-manager-snapshot.png)

Reopen the project and run **Project Manager X: Restore Latest Context Snapshot**. It reopens available text files and restores the active cursor. Existing tabs stay open. Save edits separately. The recorded branch is for reference only.

**Copy AI context** puts a summary of the project, open tasks, milestones and latest recorded branch on your clipboard. Review it before sharing. The command reads project metadata without reading source files or contacting an AI service.

## Bring your projects with you

- **Remote workspaces.** Save SSH, WSL, Dev Container and Codespaces projects alongside local folders. Reopening one requires the corresponding connection and permissions.
- **Import from Project Manager.** Choose a detected editor or JSON file, review the list and import the projects you want.
- **Export Projects.** The default JSON includes projects, tags and tasks. The full archive also includes private notes, changelogs, milestones and snapshots.
- **Restore from Backup.** Choose a saved pair of project and metadata files. The extension backs up the current state before restoring.

[Settings and storage](docs/guide.md) · [Release notes](CHANGELOG.md) · [Report an issue](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/issues)

## More extensions by Maiwulanjiang Maiming

| Extension                                                      | When to use it                                                                   | Install                                                                                                                                                                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [MatrixSpy](https://github.com/MaiwulanjiangMaiming/MatrixSpy) | Compare MATLAB `.mat` results across experiments and export the arrays you need. | [VS Code](https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.matrixspy) · [Open VSX](https://open-vsx.org/extension/maiwulanjiangmaiming/matrixspy) |
| [NiftiSpy](https://github.com/MaiwulanjiangMaiming/NiftiSpy)   | Inspect NIfTI and NumPy volumes in a local or Remote-SSH workspace.              | [VS Code](https://marketplace.visualstudio.com/items?itemName=MaiwulanjiangMaiming.niftispy) · [Open VSX](https://open-vsx.org/extension/maiwulanjiangmaiming/niftispy)   |

## License

Original work in this project is available under [MIT + NO CLAUDE (MITNC-1.0)](https://github.com/the-shop/mitnc/blob/v1.0/LICENSE). This license grants no rights to Anthropic, its affiliates or other excluded parties defined in Section 2. Independent users may choose their own tools for their own purposes.

[Earlier releases](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/blob/358ce46d6f9318253977843a4e160c02623dab80/LICENSE) retain their original terms. Third-party components keep their own licenses.

[Full license](LICENSE) · [Contributing](CONTRIBUTING.md)
