import { FolderOpen, History, Layers, Plus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

interface WelcomeViewProps {
  isSupported: boolean
  pendingFileName: string | null
  onResumeLastWorkspace: () => void
  onDismissLastWorkspace: () => void
  onOpenWorkspace: () => void
  onCreateWorkspace: (name: string) => Promise<void>
}

export function WelcomeView({
  isSupported,
  pendingFileName,
  onResumeLastWorkspace,
  onDismissLastWorkspace,
  onOpenWorkspace,
  onCreateWorkspace,
}: WelcomeViewProps) {
  const [workspaceName, setWorkspaceName] = useState('')

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!workspaceName.trim()) {
      return
    }
    await onCreateWorkspace(workspaceName)
    setWorkspaceName('')
  }

  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-zinc-950 px-6 py-12 text-zinc-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(99,102,241,0.12),transparent_55%)]"
      />

      <div className="relative w-full max-w-lg rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-8 shadow-2xl backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-50">Forge</h1>
            <p className="text-xs text-zinc-400">Local-first project workspaces</p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-zinc-400">
          Open an existing <code className="rounded bg-zinc-800/80 px-1.5 py-0.5 font-mono text-xs text-zinc-200">.forge.json</code>{' '}
          workspace from your computer, or create a new one with automatic disk saving.
        </p>

        <div className="mt-6 space-y-5">
          {pendingFileName && (
            <div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium tracking-wider text-indigo-300 uppercase">
                    Last opened workspace
                  </p>
                  <p className="mt-0.5 truncate font-mono text-xs text-zinc-200">
                    {pendingFileName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onDismissLastWorkspace}
                  aria-label={`Forget ${pendingFileName}`}
                  title="Forget recent workspace"
                  className="cursor-pointer rounded p-1 text-zinc-400 transition hover:bg-zinc-800/70 hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={onResumeLastWorkspace}
                className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400"
              >
                <History className="h-4 w-4" />
                Reopen {pendingFileName}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenWorkspace}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-zinc-700/80 bg-zinc-800/70 px-4 py-2.5 text-sm font-medium text-zinc-100 transition hover:border-zinc-600 hover:bg-zinc-800"
          >
            <FolderOpen className="h-4 w-4 text-zinc-300" />
            {isSupported ? 'Open .forge.json Workspace' : 'Import .forge.json Workspace'}
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-zinc-800" />
            <span className="mx-3 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
              Or start fresh
            </span>
            <div className="flex-grow border-t border-zinc-800" />
          </div>

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
            <label htmlFor="new-workspace-name" className="block text-xs font-medium text-zinc-400">
              New workspace name
            </label>
            <div className="flex gap-2">
              <input
                id="new-workspace-name"
                type="text"
                value={workspaceName}
                onChange={(event) => setWorkspaceName(event.target.value)}
                placeholder="Personal, Client Work, Side Projects…"
                className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950/90 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!workspaceName.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Create
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  )
}
