# Repository Guidelines

## Project Structure & Module Organization
- Core plugin code lives in `src/` (e.g., `main.ts` for the Obsidian entry, feature modules in `src/media/` for saving/embedding logic).
- Shared utilities (path handling, filename normalization, notices) belong in `src/lib/`.
- UI components, including Settings tab panels, reside in `src/ui/`.
- Tests should mirror source layout under `tests/` (e.g., `tests/media/`, `tests/ui/`).
- Static assets (icons, sample media for demos) go in `assets/`.

## Build, Test, and Development Commands
- `npm install` — install dependencies.
- `npm run dev` — start a fast build/watch for iterating on the plugin.
- `npm run build` — produce a production bundle for packaging the plugin.
- `npm test` — run the test suite; keep green before pushing.
- `npm run lint` (if configured) — check formatting and linting; fix before commits.

## Coding Style & Naming Conventions
- Use TypeScript with 2-space indentation; prefer `const` and explicit return types for public functions.
- File naming: `kebab-case` for files (`media-handler.ts`), `PascalCase` for classes/components, `camelCase` for functions/variables.
- Keep side effects minimal in modules; isolate Obsidian API calls in plugin-facing layers (e.g., a `MediaService` wrapper).
- Follow lint/prettier rules if present; otherwise, align with standard TS/ES2020 conventions.

## Testing Guidelines
- Mirror source structure when adding tests; name files `*.spec.ts`.
- Favor unit tests for filename conflict handling, folder creation, and embedding string generation; add integration tests around Settings flows when UI scaffolding exists.
- Aim to cover error paths (unsupported type, failed save) alongside happy paths.

## Commit & Pull Request Guidelines
- Commit messages: short imperative summary (e.g., `Add media subfolder setting`, `Fix duplicate filename suffixing`).
- PRs should include: purpose/summary, linked issue or PRD section, testing notes (`npm test`, `npm run build`), and screenshots/GIFs for UI changes (Settings, notices, previews).
- Keep PRs scoped: one feature or fix per PR; include migration notes if altering config defaults or folder behavior.

## Security & Configuration Tips
- Do not assume folder existence; create configured target folders defensively and handle permission errors with user notices.
- Avoid executing arbitrary file paths; validate extensions against the supported list before processing.
- Ensure large file handling streams or chunked writes where possible to keep UI responsive; surface clear failures to the user.
