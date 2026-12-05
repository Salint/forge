import { Layers, X } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { AgentPanel } from './components/AgentPanel'
import { KanbanBoard } from './components/KanbanBoard'
import { WelcomeView } from './components/WelcomeView'
import { WorkspaceSidebar } from './components/WorkspaceSidebar'
import { useOllamaAgent } from './hooks/useOllamaAgent'
import { useWorkspaceFile } from './hooks/useWorkspaceFile'
import {
	addColumn,
	addProject,
	addTicket,
	createProject,
	deleteColumn,
	deleteProject,
	deleteTicket,
	duplicateTicket,
	moveTicket,
	renameColumn,
	renameProject,
	renameWorkspace,
	reorderColumn,
	setProjectIcon,
	setWorkspaceIcon,
	updateTicket,
} from './lib/workspace'

export function App() {
	const {
		workspace,
		fileName,
		storageMode,
		hasFileHandle,
		saveStatus,
		error,
		isSupported,
		isRestoring,
		indexedDbWorkspaces,
		pendingHandleFileName,
		createNewWorkspace,
		openWorkspace,
		openIndexedDbWorkspace,
		deleteIndexedDbWorkspaceById,
		saveCurrentToIndexedDb,
		saveCurrentToDiskFile,
		resumeLastWorkspace,
		dismissLastWorkspace,
		dismissError,
		reportError,
		importWorkspaceFile,
		exportWorkspaceFile,
		updateWorkspace,
		closeWorkspace,
	} = useWorkspaceFile()

	const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null)
	const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
	const [isAgentOpen, setIsAgentOpen] = useState(false)
	const fileInputRef = useRef<HTMLInputElement | null>(null)

	const activeProject =
		workspace?.projects.find((project) => project.id === selectedProjectId) ??
		workspace?.projects[0] ??
		null

	const agent = useOllamaAgent({
		workspace,
		activeProjectId: activeProject?.id ?? null,
		updateWorkspace,
		onSelectProject: setSelectedProjectId,
	})

	useEffect(() => {
		if (!workspace) return
		const handleKeyDown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'j') {
				event.preventDefault()
				setIsAgentOpen((prev) => !prev)
			}
		}
		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [workspace])

	const handleOpenWorkspaceTrigger = () => {
		if (isSupported) {
			void openWorkspace()
		} else {
			fileInputRef.current?.click()
		}
	}

	const handleFallbackFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]
		event.target.value = ''
		if (!file) {
			return
		}
		await importWorkspaceFile(file)
	}

	const handleAddProject = (name: string) => {
		const project = createProject(name)
		updateWorkspace((prev) => addProject(prev, project))
		setSelectedProjectId(project.id)
	}

	const handleDeleteProject = (projectId: string) => {
		updateWorkspace((prev) => deleteProject(prev, projectId))
		if (selectedProjectId === projectId) {
			setSelectedProjectId(null)
		}
	}

	const handleCloseWorkspace = async () => {
		setMobileSidebarOpen(false)
		setIsAgentOpen(false)
		setSelectedProjectId(null)
		agent.clearChat()
		await closeWorkspace()
	}

	return (
		<div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
			<input
				ref={fileInputRef}
				type="file"
				accept=".json,application/json"
				className="hidden"
				onChange={handleFallbackFileChange}
			/>

			{!isSupported && (
				<div className="shrink-0 border-b border-amber-500/30 bg-amber-950/40 px-4 py-2 text-xs text-amber-200">
					Direct disk auto-save requires a Chromium browser (Chrome, Edge, Arc, Brave). Use
					Browser (IndexedDB) for automatic local saving, or import and export{' '}
					<code className="font-mono">.forge.json</code> files manually.
				</div>
			)}

			{error && (
				<div className="flex shrink-0 items-center justify-between gap-3 border-b border-red-500/30 bg-red-950/40 px-4 py-2 text-xs text-red-200">
					<span>{error}</span>
					<button
						type="button"
						onClick={dismissError}
						aria-label="Dismiss error"
						className="cursor-pointer rounded p-0.5 text-red-300 transition hover:bg-red-500/20 hover:text-red-100"
					>
						<X className="h-3.5 w-3.5" />
					</button>
				</div>
			)}

			{isRestoring ? (
				<main className="flex flex-1 items-center justify-center bg-zinc-950 text-zinc-400">
					<div className="flex items-center gap-2.5 text-sm">
						<Layers className="h-4 w-4 animate-pulse text-indigo-400" />
						<span>Loading last workspace…</span>
					</div>
				</main>
			) : !workspace ? (
				<WelcomeView
					isSupported={isSupported}
					pendingFileName={pendingHandleFileName}
					indexedDbWorkspaces={indexedDbWorkspaces}
					onOpenIndexedDbWorkspace={(id) => void openIndexedDbWorkspace(id)}
					onDeleteIndexedDbWorkspace={(id) => void deleteIndexedDbWorkspaceById(id)}
					onResumeLastWorkspace={() => void resumeLastWorkspace()}
					onDismissLastWorkspace={dismissLastWorkspace}
					onOpenWorkspace={handleOpenWorkspaceTrigger}
					onCreateWorkspace={createNewWorkspace}
				/>
			) : (
				<div className="relative flex min-h-0 flex-1 overflow-hidden">
					{(() => {
						const sidebarProps = {
							workspace,
							activeProjectId: activeProject?.id ?? null,
							fileName,
							storageMode,
							hasFileHandle,
							saveStatus,
							isSupported,
							onSelectProject: setSelectedProjectId,
							onRenameWorkspace: (name: string) =>
								updateWorkspace((prev) => renameWorkspace(prev, name)),
							onSetWorkspaceIcon: (icon: Parameters<typeof setWorkspaceIcon>[1]) =>
								updateWorkspace((prev) => setWorkspaceIcon(prev, icon)),
							onAddProject: handleAddProject,
							onRenameProject: (projectId: string, name: string) =>
								updateWorkspace((prev) => renameProject(prev, projectId, name)),
							onSetProjectIcon: (
								projectId: string,
								icon: Parameters<typeof setProjectIcon>[2],
							) => updateWorkspace((prev) => setProjectIcon(prev, projectId, icon)),
							onDeleteProject: handleDeleteProject,
							onOpenWorkspace: handleOpenWorkspaceTrigger,
							onExportWorkspace: exportWorkspaceFile,
							onSaveToIndexedDb: () => void saveCurrentToIndexedDb(),
							onSaveToDiskFile: () => void saveCurrentToDiskFile(),
							onCloseWorkspace: () => void handleCloseWorkspace(),
							onIconError: reportError,
						}

						return (
							<>
								<div className="hidden md:flex">
									<WorkspaceSidebar {...sidebarProps} />
								</div>

								{mobileSidebarOpen && (
									<div className="fixed inset-0 z-40 flex md:hidden">
										<div
											aria-hidden="true"
											onClick={() => setMobileSidebarOpen(false)}
											className="fixed inset-0 bg-black/60 backdrop-blur-xs"
										/>
										<div className="relative z-50 flex h-full">
											<WorkspaceSidebar
												{...sidebarProps}
												onCloseMobile={() => setMobileSidebarOpen(false)}
											/>
										</div>
									</div>
								)}
							</>
						)
					})()}

					<KanbanBoard
						key={activeProject?.id ?? 'none'}
						project={activeProject}
						hasAnyProjects={workspace.projects.length > 0}
						onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
						onCreateProject={handleAddProject}
						onRenameProject={(projectId, name) =>
							updateWorkspace((prev) => renameProject(prev, projectId, name))
						}
						onSetProjectIcon={(projectId, icon) =>
							updateWorkspace((prev) => setProjectIcon(prev, projectId, icon))
						}
						onIconError={reportError}
						onAddColumn={(projectId, title) =>
							updateWorkspace((prev) => addColumn(prev, projectId, title))
						}
						onRenameColumn={(projectId, columnId, title) =>
							updateWorkspace((prev) => renameColumn(prev, projectId, columnId, title))
						}
						onDeleteColumn={(projectId, columnId) =>
							updateWorkspace((prev) => deleteColumn(prev, projectId, columnId))
						}
						onReorderColumn={(projectId, columnId, targetIndex) =>
							updateWorkspace((prev) => reorderColumn(prev, projectId, columnId, targetIndex))
						}
						onAddTicket={(projectId, columnId, title) =>
							updateWorkspace((prev) => addTicket(prev, projectId, columnId, title))
						}
						onUpdateTicket={(projectId, columnId, ticketId, patch) =>
							updateWorkspace((prev) => updateTicket(prev, projectId, columnId, ticketId, patch))
						}
						onDeleteTicket={(projectId, columnId, ticketId) =>
							updateWorkspace((prev) => deleteTicket(prev, projectId, columnId, ticketId))
						}
						onDuplicateTicket={(projectId, columnId, ticketId) =>
							updateWorkspace((prev) => duplicateTicket(prev, projectId, columnId, ticketId))
						}
						onMoveTicket={(projectId, sourceColumnId, ticketId, targetColumnId, targetIndex) =>
							updateWorkspace((prev) =>
								moveTicket(prev, projectId, sourceColumnId, ticketId, targetColumnId, targetIndex),
							)
						}
						isAgentOpen={isAgentOpen}
						onToggleAgent={() => setIsAgentOpen((prev) => !prev)}
					/>

					{isAgentOpen && (
						<AgentPanel
							baseUrl={agent.baseUrl}
							onChangeBaseUrl={agent.setBaseUrl}
							model={agent.model}
							onChangeModel={agent.setModel}
							availableModels={agent.availableModels}
							isLoadingModels={agent.isLoadingModels}
							modelsError={agent.modelsError}
							isCorsError={agent.isCorsError}
							onRefreshModels={() => void agent.refreshModels()}
							messages={agent.messages}
							isRunning={agent.isRunning}
							pendingApproval={agent.pendingApproval}
							error={agent.error}
							onSendMessage={(message) => void agent.sendMessage(message)}
							onStop={agent.stop}
							onClearChat={agent.clearChat}
							onApprovePendingTool={() => void agent.approvePendingTool()}
							onDenyPendingTool={() => void agent.denyPendingTool()}
							onClose={() => setIsAgentOpen(false)}
						/>
					)}
				</div>
			)}
		</div>
	)
}

export default App
