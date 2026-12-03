# Forge

A local-first, keyboard-driven personal project tracker.

Workspaces are stored directly on disk as `.forge.json` files using the browser File System Access API—no backend or account required, with only the last opened file handle remembered locally so it can reopen on return. Each workspace holds multiple projects with customizable Kanban columns and tickets with importance levels and Markdown descriptions.

## Development

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Type-check and build for production
- `npm run lint` — Run ESLint
