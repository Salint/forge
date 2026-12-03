import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useWorkspaceFile, type SaveStatus } from './hooks/useWorkspaceFile'
import { createProject, createTicket, serializeWorkspace } from './lib/workspace'

function getSaveStatusLabel(status: SaveStatus, hasFileHandle: boolean): string {
  if (!hasFileHandle) {
    return status === 'saved' ? 'Exported' : 'In-memory (export to save)'
  }

  switch (status) {
    case 'idle':
      return 'Ready'
    case 'pending':
      return 'Unsaved changes…'
    case 'saving':
      return 'Saving…'
    case 'saved':
      return 'Saved to disk'
    case 'error':
      return 'Save failed'
  }
}

export function App() {
  const {
    workspace,
    fileName,
    hasFileHandle,
    saveStatus,
    error,
    isSupported,
    createNewWorkspace,
    openWorkspace,
    importWorkspaceFile,
    exportWorkspaceFile,
    updateWorkspace,
    closeWorkspace,
  } = useWorkspaceFile()

  const [newWorkspaceName, setNewWorkspaceName] = useState('')
  const [workspaceNameDraft, setWorkspaceNameDraft] = useState<string | null>(null)
  const [newProjectName, setNewProjectName] = useState('')
  const [ticketDrafts, setTicketDrafts] = useState<Record<string, string>>({})
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const commitWorkspaceName = () => {
    if (workspaceNameDraft === null || !workspace) {
      return
    }
    const trimmed = workspaceNameDraft.trim()
    setWorkspaceNameDraft(null)
    if (trimmed && trimmed !== workspace.name) {
      updateWorkspace((prev) => ({ ...prev, name: trimmed }))
    }
  }

  const handleCreateWorkspace = async (event: FormEvent) => {
    event.preventDefault()
    if (!newWorkspaceName.trim()) {
      return
    }
    await createNewWorkspace(newWorkspaceName)
    setNewWorkspaceName('')
  }

  const handleFallbackFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) {
      return
    }
    await importWorkspaceFile(file)
  }

  const handleAddProject = (event: FormEvent) => {
    event.preventDefault()
    if (!newProjectName.trim()) {
      return
    }
    const project = createProject(newProjectName)
    updateWorkspace((prev) => ({
      ...prev,
      projects: [...prev.projects, project],
    }))
    setNewProjectName('')
  }

  const handleAddTicket = (projectId: string, columnId: string) => {
    const draftKey = `${projectId}:${columnId}`
    const title = (ticketDrafts[draftKey] ?? '').trim()
    if (!title) {
      return
    }

    const ticket = createTicket(title)
    updateWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((project) =>
        project.id !== projectId
          ? project
          : {
              ...project,
              columns: project.columns.map((column) =>
                column.id !== columnId
                  ? column
                  : { ...column, tickets: [...column.tickets, ticket] },
              ),
            },
      ),
    }))
    setTicketDrafts((prev) => ({ ...prev, [draftKey]: '' }))
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleFallbackFileChange}
      />

      {!isSupported && (
        <div className="border-b border-amber-500/30 bg-amber-950/40 px-4 py-2 text-xs text-amber-200">
          Direct disk auto-save requires a Chromium browser (Chrome, Edge, Arc, Brave). You can
          still import and export <code className="font-mono">.forge.json</code> files manually.
        </div>
      )}

      {error && (
        <div className="border-b border-red-500/30 bg-red-950/40 px-4 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      {!workspace ? (
        <main className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-md flex-col justify-center px-6 py-12">
          <h1 className="text-2xl font-semibold tracking-tight">Forge</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Local-first workspaces stored as <code className="font-mono text-zinc-300">.forge.json</code>{' '}
            files on your computer.
          </p>

          <div className="mt-8 space-y-6">
            <button
              type="button"
              onClick={() => (isSupported ? void openWorkspace() : fileInputRef.current?.click())}
              className="w-full cursor-pointer rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:border-zinc-700 hover:bg-zinc-800"
            >
              {isSupported ? 'Open .forge.json Workspace' : 'Import .forge.json Workspace'}
            </button>

            <form
              onSubmit={(event) => void handleCreateWorkspace(event)}
              className="space-y-3 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4"
            >
              <label htmlFor="workspace-name" className="block text-xs font-medium text-zinc-400">
                Create a new workspace
              </label>
              <div className="flex gap-2">
                <input
                  id="workspace-name"
                  type="text"
                  value={newWorkspaceName}
                  onChange={(event) => setNewWorkspaceName(event.target.value)}
                  placeholder="Personal, Work, Side Projects…"
                  className="min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!newWorkspaceName.trim()}
                  className="cursor-pointer rounded-md bg-zinc-100 px-3.5 py-2 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </main>
      ) : (
        <div className="mx-auto max-w-4xl px-6 py-8">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-3">
              <input
                type="text"
                aria-label="Workspace name"
                value={workspaceNameDraft ?? workspace.name}
                onFocus={() => setWorkspaceNameDraft(workspace.name)}
                onChange={(event) => setWorkspaceNameDraft(event.target.value)}
                onBlur={commitWorkspaceName}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.currentTarget.blur()
                  } else if (event.key === 'Escape') {
                    setWorkspaceNameDraft(null)
                    event.currentTarget.blur()
                  }
                }}
                className="rounded-md border border-transparent bg-transparent px-2 py-1 text-lg font-semibold tracking-tight hover:border-zinc-800 focus:border-zinc-700 focus:bg-zinc-900 focus:outline-none"
              />
              {fileName && (
                <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-xs text-zinc-400">
                  {fileName}
                </span>
              )}
              <span className="text-xs text-zinc-500">
                {getSaveStatusLabel(saveStatus, hasFileHandle)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={exportWorkspaceFile}
                className="cursor-pointer rounded-md border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-zinc-900"
              >
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setWorkspaceNameDraft(null)
                  void closeWorkspace()
                }}
                className="cursor-pointer rounded-md border border-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
              >
                Close
              </button>
            </div>
          </header>

          <section className="mt-6 space-y-6">
            <form onSubmit={handleAddProject} className="flex gap-2">
              <input
                type="text"
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                placeholder="New project name…"
                className="min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newProjectName.trim()}
                className="cursor-pointer rounded-md bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Add Project
              </button>
            </form>

            {workspace.projects.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
                No projects yet. Add one above to seed Kanban columns in{' '}
                <code className="font-mono text-zinc-400">{fileName}</code>.
              </p>
            ) : (
              <div className="space-y-4">
                {workspace.projects.map((project) => (
                  <div
                    key={project.id}
                    className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4"
                  >
                    <h2 className="text-sm font-semibold text-zinc-100">{project.name}</h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {project.columns.map((column) => {
                        const draftKey = `${project.id}:${column.id}`
                        return (
                          <div
                            key={column.id}
                            className="rounded-md border border-zinc-800/80 bg-zinc-950/60 p-3"
                          >
                            <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
                              <span>{column.title}</span>
                              <span>{column.tickets.length}</span>
                            </div>
                            <ul className="mt-2 space-y-1.5">
                              {column.tickets.map((ticket) => (
                                <li
                                  key={ticket.id}
                                  className="rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                                >
                                  {ticket.title}
                                </li>
                              ))}
                            </ul>
                            <form
                              onSubmit={(event) => {
                                event.preventDefault()
                                handleAddTicket(project.id, column.id)
                              }}
                              className="mt-2 flex gap-1.5"
                            >
                              <input
                                type="text"
                                value={ticketDrafts[draftKey] ?? ''}
                                onChange={(event) =>
                                  setTicketDrafts((prev) => ({
                                    ...prev,
                                    [draftKey]: event.target.value,
                                  }))
                                }
                                placeholder="Add ticket…"
                                className="min-w-0 flex-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none"
                              />
                              <button
                                type="submit"
                                className="cursor-pointer rounded border border-zinc-800 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                              >
                                +
                              </button>
                            </form>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <details className="rounded-lg border border-zinc-800/80 bg-zinc-900/30 p-3">
              <summary className="cursor-pointer text-xs font-medium text-zinc-400">
                Inspect serialized .forge.json
              </summary>
              <pre className="mt-3 overflow-x-auto font-mono text-xs text-zinc-300">
                {serializeWorkspace(workspace)}
              </pre>
            </details>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
