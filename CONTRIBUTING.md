# Contributing to Project Manager X

Thanks for your interest in improving Project Manager X! This guide covers the basics of getting set up and submitting changes.

## Development Setup

1. **Clone & install**

   ```bash
   git clone https://github.com/MaiwulanjiangMaiming/Project-Manager-X.git
   cd Project-Manager-X
   npm install
   ```

2. **Build**

   ```bash
   npm run build        # type-check + bundle (extension + webview)
   npm run build:dev    # skip type-check, for fast iteration
   npm run watch        # rebuild on change
   ```

3. **Test & lint**

   ```bash
   npm test             # run vitest
   npm run lint         # eslint
   npm run format       # prettier
   ```

4. **Package a VSIX**

   ```bash
   npx vsce package     # produces project-manager-x-<version>.vsix
   ```

5. **Debug in VS Code** — open the project, press `F5` to launch an Extension Development Host.

## Architecture Notes

- **Extension side** (`src/extension.ts`, `src/core/`, `src/commands/`) runs in Node and talks to the webview via a typed RPC layer (`src/webview/rpc/`).
- **Webview** (`src/webview/`) is a React app bundled with esbuild. State is managed with Zustand.
- **i18n** — all user-facing strings go through `src/core/i18n.ts` (`t('key', ...args)`) on the extension side and the `useT()` hook in the webview. Never hardcode user-visible text; add a key to both `en` and `zh` maps.
- **Storage** — `projects.json` (project list) and `metadata.json` (tasks, tags, settings, …) live under `~/.project-manager-pro/` by default. Writes are atomic (temp file + rename).

## Submitting Changes

1. Fork the repo and create a feature branch from `main`.
2. Write tests for new behavior — aim to keep the suite green (`npm test`).
3. Ensure `npm run lint` and `npm run typecheck` pass.
4. Update `CHANGELOG.md` under an `### Changed` / `### Added` / `### Fixed` heading.
5. Open a Pull Request describing **what** changed and **why**.

## Code Style

- TypeScript everywhere; `strict` mode is on.
- Comments and identifiers in English; user-facing UI strings localized via i18n.
- Follow SOLID principles; keep functions focused and testable.
- All source files must include the author header:
  ```
  // ========================================================================
  // File: <name>
  // Project: Project Manager X
  // Author: Maiwulanjiang Maiming
  // Email: mawlan.momin@gmail.com
  // Created: <YYYY-MM-DD>
  // Description: <English>
  // ========================================================================
  ```

## Reporting Issues

Found a bug? [Open an issue](https://github.com/MaiwulanjiangMaiming/Project-Manager-X/issues) with:

- VS Code version and OS
- Steps to reproduce
- Expected vs. actual behavior
- Relevant logs from the Output panel (`Project Manager X` channel)

## License

By contributing, you agree that your contributions are licensed under [MIT + NO CLAUDE (MITNC-1.0)](LICENSE).
