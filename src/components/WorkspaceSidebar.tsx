import {
	Check,
	Database,
	Download,
	FileJson,
	FolderKanban,
	FolderOpen,
	Layers,
	LogOut,
	Pencil,
	Plus,
	Trash2,
	X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { SaveStatus, StorageMode } from '../hooks/useWorkspaceFile'
import type { EmbeddedIcon, Workspace } from '../types/workspace'
import { EntityIcon } from './EntityIcon'
import { GitHubLink } from './GitHubLink'
import { InlineText } from './InlineText'

interface WorkspaceSidebarProps {
	workspace: Workspace
	activeProjectId: string | null
	fileName: string | null
	storageMode?: StorageMode | null
	hasFileHandle: boolean
	saveStatus: SaveStatus
	isSupported: boolean
	onSelectProject: (projectId: string) => void
	onRenameWorkspace: (name: string) => void
	onSetWorkspaceIcon?: (icon: EmbeddedIcon | null) => void
	onAddProject: (name: string) => void
	onRenameProject: (projectId: string, name: string) => void
	onSetProjectIcon?: (projectId: string, icon: EmbeddedIcon | null) => void
	onDeleteProject: (projectId: string) => void
	onOpenWorkspace: () => void
	onExportWorkspace: () => void
	onSaveToIndexedDb?: () => void
	onSaveToDiskFile?: () => void
	onCloseWorkspace: () => void
	onIconError?: (message: string) => void
	onCloseMobile?: () => void
}

function getStatusMeta(
	status: SaveStatus,
	hasFileHandle: boolean,
	storageMode?: StorageMode | null,
): { dot: string; label: string } {
	const isPersisted = storageMode === 'indexeddb' || (storageMode ?? (hasFileHandle ? 'file' : 'memory')) === 'file'
	if (!isPersisted) {
		return status === 'saved'
			? { dot: 'bg-emerald-400', label: 'Exported' }
			: { dot: 'bg-amber-400', label: 'In-memory' }
	}

	switch (status) {
		case 'saved':
			return { dot: 'bg-emerald-400', label: 'Saved' }
		case 'saving':
			return { dot: 'bg-amber-400 animate-pulse', label: 'Saving…' }
		case 'pending':
			return { dot: 'bg-amber-400', label: 'Pending…' }
		case 'error':
			return { dot: 'bg-red-400', label: 'Save failed' }
		case 'idle':
			return { dot: 'bg-zinc-500', label: 'Ready' }
	}
}

export function WorkspaceSidebar({
	workspace,
	activeProjectId,
	fileName,
	storageMode,
	hasFileHandle,
	saveStatus,
	isSupported,
	onSelectProject,
	onRenameWorkspace,
	onSetWorkspaceIcon,
	onAddProject,
	onRenameProject,
	onSetProjectIcon,
	onDeleteProject,
	onOpenWorkspace,
	onExportWorkspace,
	onSaveToIndexedDb,
	onSaveToDiskFile,
	onCloseWorkspace,
	onIconError,
	onCloseMobile,
}: WorkspaceSidebarProps) {
	const [addingProject, setAddingProject] = useState(false)
	const [newProjectName, setNewProjectName] = useState('')
	const [renamingProjectId, setRenamingProjectId] = useState<string | null>(null)
	const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

	const resolvedMode: StorageMode = storageMode ?? (hasFileHandle ? 'file' : 'memory')
	const statusMeta = getStatusMeta(saveStatus, hasFileHandle, resolvedMode)

	const handleCreateProject = (event: FormEvent) => {
		event.preventDefault()
		const trimmed = newProjectName.trim()
		if (!trimmed) {
			return
		}
		onAddProject(trimmed)
		setNewProjectName('')
		setAddingProject(false)
	}

	return (
		<aside className="flex h-full w-64 shrink-0 flex-col border-r border-zinc-800/80 bg-zinc-950 text-zinc-100">
			<div className="border-b border-zinc-800/80 px-3.5 py-3.5">
				<div className="flex items-center gap-2.5">
					<EntityIcon
						icon={workspace.icon}
						fallback={<Layers className="h-4 w-4" />}
						label="workspace"
						size="md"
						editable={Boolean(onSetWorkspaceIcon)}
						onChangeIcon={onSetWorkspaceIcon}
						onError={onIconError}
					/>
					<div className="min-w-0 flex-1">
						<InlineText
							value={workspace.name}
							onCommit={onRenameWorkspace}
							ariaLabel="Workspace name"
							className="block w-full text-sm font-semibold tracking-tight text-zinc-100"
							inputClassName="text-sm font-semibold"
						/>
					</div>
					{onCloseMobile && (
						<button
							type="button"
							onClick={onCloseMobile}
							aria-label="Close sidebar"
							className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 md:hidden"
						>
							<X className="h-4 w-4" />
						</button>
					)}
				</div>

				<div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-zinc-500">
					{resolvedMode === 'indexeddb' ? (
						<span className="inline-flex min-w-0 items-center gap-1 truncate text-zinc-400">
							<Database className="h-3 w-3 shrink-0 text-indigo-400" />
							<span className="truncate">Browser (IndexedDB)</span>
						</span>
					) : (
						<span className="truncate font-mono" title={fileName ?? undefined}>
							{fileName ?? 'workspace.forge.json'}
						</span>
					)}
					<span className="inline-flex shrink-0 items-center gap-1.5 text-zinc-400">
						<span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
						{statusMeta.label}
					</span>
				</div>
			</div>

			<div className="flex-1 overflow-y-auto px-2.5 py-3">
				<div className="mb-1.5 flex items-center justify-between px-1.5">
					<span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
						Projects
					</span>
					<button
						type="button"
						onClick={() => setAddingProject((prev) => !prev)}
						aria-label="New project"
						className="cursor-pointer rounded p-1 text-zinc-400 transition hover:bg-zinc-800/80 hover:text-zinc-100"
						title="New project"
					>
						<Plus className="h-3.5 w-3.5" />
					</button>
				</div>

				{addingProject && (
					<form onSubmit={handleCreateProject} className="mb-2 px-1">
						<input
							type="text"
							autoFocus
							value={newProjectName}
							onChange={(event) => setNewProjectName(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === 'Escape') {
									setAddingProject(false)
									setNewProjectName('')
								}
							}}
							placeholder="Project name…"
							className="w-full rounded-md border border-indigo-500/50 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
						/>
					</form>
				)}

				{workspace.projects.length === 0 ? (
					<p className="px-2 py-4 text-xs text-zinc-600">No projects yet</p>
				) : (
					<ul className="space-y-0.5">
						{workspace.projects.map((project) => {
							const isActive = project.id === activeProjectId
							const isRenaming = renamingProjectId === project.id
							const isConfirmingDelete = confirmDeleteId === project.id
							const ticketCount = project.columns.reduce((sum, col) => sum + col.tickets.length, 0)

							return (
								<li
									key={project.id}
									className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition ${
										isActive
											? 'bg-zinc-800/80 text-zinc-100'
											: 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
									}`}
								>
									<EntityIcon
										icon={project.icon}
										fallback={
											<FolderKanban
												className={`h-3.5 w-3.5 ${
													isActive ? 'text-indigo-400' : 'text-zinc-500'
												}`}
											/>
										}
										label={`project ${project.name}`}
										size="sm"
										editable={Boolean(onSetProjectIcon)}
										onChangeIcon={
											onSetProjectIcon
												? (icon) => onSetProjectIcon(project.id, icon)
												: undefined
										}
										onError={onIconError}
									/>

									{isRenaming ? (
										<div className="min-w-0 flex-1">
											<InlineText
												value={project.name}
												editing
												onEditingChange={(next) => {
													if (!next) {
														setRenamingProjectId(null)
													}
												}}
												onCommit={(nextName) => onRenameProject(project.id, nextName)}
												ariaLabel="Project name"
												inputClassName="text-xs"
											/>
										</div>
									) : (
										<button
											type="button"
											onClick={() => {
												onSelectProject(project.id)
												onCloseMobile?.()
											}}
											className="min-w-0 flex-1 cursor-pointer truncate text-left text-xs font-medium"
										>
											{project.name}
										</button>
									)}

									{isConfirmingDelete ? (
										<div className="flex items-center gap-0.5">
											<button
												type="button"
												aria-label={`Confirm delete ${project.name}`}
												onClick={() => {
													setConfirmDeleteId(null)
													onDeleteProject(project.id)
												}}
												className="cursor-pointer rounded p-1 text-red-400 hover:bg-red-500/20"
												title="Confirm delete"
											>
												<Check className="h-3 w-3" />
											</button>
											<button
												type="button"
												aria-label="Cancel delete"
												onClick={() => setConfirmDeleteId(null)}
												className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-800"
												title="Cancel"
											>
												<X className="h-3 w-3" />
											</button>
										</div>
									) : (
										!isRenaming && (
											<div className="flex items-center gap-1">
												<span className="text-[11px] text-zinc-600 group-hover:hidden">
													{ticketCount}
												</span>
												<div className="hidden items-center gap-0.5 group-hover:flex">
													<button
														type="button"
														aria-label={`Rename ${project.name}`}
														onClick={() => setRenamingProjectId(project.id)}
														className="cursor-pointer rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
														title="Rename project"
													>
														<Pencil className="h-3 w-3" />
													</button>
													<button
														type="button"
														aria-label={`Delete ${project.name}`}
														onClick={() => setConfirmDeleteId(project.id)}
														className="cursor-pointer rounded p-1 text-zinc-500 hover:bg-red-500/15 hover:text-red-400"
														title="Delete project"
													>
														<Trash2 className="h-3 w-3" />
													</button>
												</div>
											</div>
										)
									)}
								</li>
							)
						})}
					</ul>
				)}
			</div>

			<div className="space-y-1 border-t border-zinc-800/80 p-2.5">
				{resolvedMode !== 'indexeddb' && onSaveToIndexedDb && (
					<button
						type="button"
						onClick={onSaveToIndexedDb}
						className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
					>
						<Database className="h-3.5 w-3.5" />
						Save to IndexedDB
					</button>
				)}
				{resolvedMode === 'indexeddb' && isSupported && onSaveToDiskFile && (
					<button
						type="button"
						onClick={onSaveToDiskFile}
						className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
					>
						<FileJson className="h-3.5 w-3.5" />
						Save as .forge.json
					</button>
				)}
				<button
					type="button"
					onClick={onOpenWorkspace}
					className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
				>
					<FolderOpen className="h-3.5 w-3.5" />
					{isSupported ? 'Open .forge.json file' : 'Import .forge.json file'}
				</button>
				<button
					type="button"
					onClick={onExportWorkspace}
					className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
				>
					<Download className="h-3.5 w-3.5" />
					Export .forge.json
				</button>
				<button
					type="button"
					onClick={onCloseWorkspace}
					className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-200"
				>
					<LogOut className="h-3.5 w-3.5" />
					Close workspace
				</button>
				<div className="flex items-center justify-between px-2.5 pt-1 text-[11px] text-zinc-500">
					<span>Open source on GitHub</span>
					<GitHubLink />
				</div>
			</div>
		</aside>
	)
}
