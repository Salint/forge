# Forge

A local-first, keyboard-driven personal project tracker.

Live at **[forge.salint.dev](https://forge.salint.dev)** · Source on **[GitHub](https://github.com/Salint/forge)**

Workspaces are stored directly on disk as `.forge.json` files using the browser File System Access API—no backend or account required, with only the last opened file handle remembered locally so it can reopen on return. Each workspace holds multiple projects with customizable Kanban columns and tickets with importance levels, due dates, labels, estimates, subtasks, progress notes, and Markdown descriptions.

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
