import {
	Check,
	Database,
	FileJson,
	FolderOpen,
	History,
	Layers,
	Plus,
	Trash2,
	X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { CreateWorkspaceTarget } from '../hooks/useWorkspaceFile'
import type { Workspace } from '../types/workspace'
import { EntityIcon } from './EntityIcon'
import { GitHubLink } from './GitHubLink'

interface WelcomeViewProps {
	isSupported: boolean
	pendingFileName: string | null
	indexedDbWorkspaces?: Workspace[]
	onOpenIndexedDbWorkspace?: (id: string) => void
	onDeleteIndexedDbWorkspace?: (id: string) => void
	onResumeLastWorkspace: () => void
	onDismissLastWorkspace: () => void
	onOpenWorkspace: () => void
	onCreateWorkspace: (name: string, target?: CreateWorkspaceTarget) => Promise<void>
}

export function WelcomeView({
	isSupported,
	pendingFileName,
	indexedDbWorkspaces = [],
	onOpenIndexedDbWorkspace,
	onDeleteIndexedDbWorkspace,
	onResumeLastWorkspace,
	onDismissLastWorkspace,
	onOpenWorkspace,
	onCreateWorkspace,
}: WelcomeViewProps) {
	const [workspaceName, setWorkspaceName] = useState('')
	const [storageTarget, setStorageTarget] = useState<CreateWorkspaceTarget>('file')
	const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

	const handleSubmit = async (event: FormEvent) => {
		event.preventDefault()
		if (!workspaceName.trim()) {
			return
		}
		await onCreateWorkspace(workspaceName, storageTarget)
		setWorkspaceName('')
	}

	return (
		<main className="relative flex flex-1 items-center justify-center overflow-y-auto bg-zinc-950 px-6 py-12 text-zinc-100">
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(99,102,241,0.12),transparent_55%)]"
			/>

			<div className="relative w-full max-w-lg rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-8 shadow-2xl backdrop-blur-sm">
				<div className="flex items-center justify-between gap-3">
					<div className="flex items-center gap-3">
						<div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
							<Layers className="h-5 w-5" />
						</div>
						<div>
							<h1 className="text-xl font-semibold tracking-tight text-zinc-50">Forge</h1>
							<p className="text-xs text-zinc-400">Local-first project workspaces</p>
						</div>
					</div>
					<GitHubLink />
				</div>

				<p className="mt-5 text-sm leading-relaxed text-zinc-400">
					Store workspaces directly as{' '}
					<code className="rounded bg-zinc-800/80 px-1.5 py-0.5 font-mono text-xs text-zinc-200">
						.forge.json
					</code>{' '}
					files on your computer or save them locally in browser storage (IndexedDB).
				</p>

				<div className="mt-6 space-y-5">
					{pendingFileName && (
						<div className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 p-3.5">
							<div className="flex items-start justify-between gap-2">
								<div className="min-w-0">
									<p className="text-[11px] font-medium tracking-wider text-indigo-300 uppercase">
										Last opened .forge.json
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

					{indexedDbWorkspaces.length > 0 && onOpenIndexedDbWorkspace && (
						<div className="space-y-2">
							<div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-400 uppercase">
								<Database className="h-3 w-3 text-indigo-400" />
								<span>Browser Workspaces (IndexedDB)</span>
							</div>
							<ul className="max-h-44 space-y-1.5 overflow-y-auto">
								{indexedDbWorkspaces.map((item) => {
									const isConfirming = confirmDeleteId === item.id
									return (
										<li
											key={item.id}
											className="group flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 transition hover:border-zinc-700"
										>
											<EntityIcon
												icon={item.icon}
												fallback={<Layers className="h-3.5 w-3.5" />}
												label={item.name}
												size="sm"
											/>
											<button
												type="button"
												onClick={() => onOpenIndexedDbWorkspace(item.id)}
												className="min-w-0 flex-1 cursor-pointer text-left"
											>
												<p className="truncate text-sm font-medium text-zinc-100">
													{item.name}
												</p>
												<p className="text-[11px] text-zinc-500">
													{item.projects.length}{' '}
													{item.projects.length === 1 ? 'project' : 'projects'}
												</p>
											</button>

											{onDeleteIndexedDbWorkspace &&
												(isConfirming ? (
													<div className="flex items-center gap-1">
														<button
															type="button"
															aria-label={`Confirm delete browser workspace ${item.name}`}
															onClick={() => {
																setConfirmDeleteId(null)
																onDeleteIndexedDbWorkspace(item.id)
															}}
															className="cursor-pointer rounded p-1 text-red-400 hover:bg-red-500/20"
														>
															<Check className="h-3.5 w-3.5" />
														</button>
														<button
															type="button"
															aria-label="Cancel delete browser workspace"
															onClick={() => setConfirmDeleteId(null)}
															className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-800"
														>
															<X className="h-3.5 w-3.5" />
														</button>
													</div>
												) : (
													<button
														type="button"
														aria-label={`Delete browser workspace ${item.name}`}
														onClick={() => setConfirmDeleteId(item.id)}
														className="cursor-pointer rounded p-1 text-zinc-600 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-400 focus-visible:opacity-100"
													>
														<Trash2 className="h-3.5 w-3.5" />
													</button>
												))}
										</li>
									)
								})}
							</ul>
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
							Or create new
						</span>
						<div className="flex-grow border-t border-zinc-800" />
					</div>

					<form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
						<div className="space-y-1.5">
							<span className="block text-xs font-medium text-zinc-400">
								Storage location
							</span>
							<div className="grid grid-cols-2 gap-2">
								<button
									type="button"
									aria-pressed={storageTarget === 'file'}
									onClick={() => setStorageTarget('file')}
									className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
										storageTarget === 'file'
											? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
											: 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
									}`}
								>
									<FileJson className="h-3.5 w-3.5" />
									.forge.json File
								</button>
								<button
									type="button"
									aria-pressed={storageTarget === 'indexeddb'}
									onClick={() => setStorageTarget('indexeddb')}
									className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
										storageTarget === 'indexeddb'
											? 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200'
											: 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
									}`}
								>
									<Database className="h-3.5 w-3.5" />
									Browser (IndexedDB)
								</button>
							</div>
						</div>

						<div>
							<label
								htmlFor="new-workspace-name"
								className="mb-1.5 block text-xs font-medium text-zinc-400"
							>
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
						</div>
					</form>
				</div>
			</div>
		</main>
	)
}
