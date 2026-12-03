# Forge

A local-first, keyboard-driven personal project tracker.

Live at **[forge.salint.dev](https://forge.salint.dev)** · Source on **[GitHub](https://github.com/Salint/forge)**

Workspaces can be stored directly on disk as `.forge.json` files using the browser File System Access API—no backend or account required, with only the last opened file handle remembered locally so it can reopen on return—or saved locally inside browser storage (IndexedDB) for automatic persistence in any browser. Each workspace holds multiple projects with customizable Kanban columns and tickets with importance levels, due dates, labels, estimates, subtasks, progress notes, and Markdown descriptions.

## Client-Side AI Agent (Ollama)

Forge includes a built-in AI assistant (`Agent` button or `Cmd/Ctrl+J`) that runs entirely in the browser using your local [Ollama](https://ollama.com) instance with tool calling across projects, columns, and tickets (destructive deletes prompt for confirmation).

Because requests go straight from the browser (`forge.salint.dev` or `localhost`) to Ollama, start Ollama with CORS origins allowed if needed:

```bash
OLLAMA_ORIGINS="*" ollama serve
```

Specify any installed or custom Ollama model name in the panel, or adjust the endpoint URL (defaults to `http://localhost:11434`).

## Development

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Type-check and build for production
- `npm run lint` — Run ESLint
- `npm test` — Run unit and component tests with Vitest
- `npm run test:watch` — Run Vitest in watch mode
- `npm run test:coverage` — Run Vitest with V8 coverage report
- `npm run test:e2e` — Run Playwright end-to-end tests in Chromium
