import {
	AlignLeft,
	Bot,
	Calendar,
	Check,
	ChevronsLeft,
	ChevronsRight,
	FolderKanban,
	FolderPlus,
	GripVertical,
	Link2,
	ListChecks,
	Menu,
	MessageSquare,
	Plus,
	Search,
	Trash2,
	X,
} from 'lucide-react'
import {
	useEffect,
	useRef,
	useState,
	type DragEvent,
	type FormEvent,
	type KeyboardEvent,
} from 'react'
import { formatDueDateLabel, getDueDateState } from '../lib/dates'
import { IMPORTANCE_META } from '../lib/importance'
import { getLabelBadgeClass } from '../lib/labels'
import { getChecklistProgress } from '../lib/markdown'
import { getProjectLabels, type TicketPatch } from '../lib/workspace'
import type { EmbeddedIcon, Project } from '../types/workspace'
import { EntityIcon } from './EntityIcon'
import { InlineText } from './InlineText'
import { TicketDetailsModal } from './TicketDetailsModal'

interface DraggedTicket {
	ticketId: string
	sourceColumnId: string
	sourceIndex: number
}

interface TicketDropTarget {
	columnId: string
	index: number
}

interface KanbanBoardProps {
	project: Project | null
	hasAnyProjects: boolean
	onOpenMobileSidebar: () => void
	onCreateProject: (name: string) => void
	onRenameProject: (projectId: string, name: string) => void
	onSetProjectIcon?: (projectId: string, icon: EmbeddedIcon | null) => void
	onIconError?: (message: string) => void
	onAddColumn: (projectId: string, title: string) => void
	onRenameColumn: (projectId: string, columnId: string, title: string) => void
	onDeleteColumn: (projectId: string, columnId: string) => void
	onReorderColumn: (projectId: string, columnId: string, targetIndex: number) => void
	onAddTicket: (projectId: string, columnId: string, title: string) => void
	onUpdateTicket: (
		projectId: string,
		columnId: string,
		ticketId: string,
		patch: TicketPatch,
	) => void
	onDeleteTicket: (projectId: string, columnId: string, ticketId: string) => void
	onDuplicateTicket?: (projectId: string, columnId: string, ticketId: string) => void
	onMoveTicket: (
		projectId: string,
		sourceColumnId: string,
		ticketId: string,
		targetColumnId: string,
		targetIndex: number,
	) => void
	isAgentOpen?: boolean
	onToggleAgent?: () => void
}

function DropLine() {
	return (
		<div
			aria-hidden="true"
			className="my-1 h-0.5 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.65)]"
		/>
	)
}

export function KanbanBoard({
	project,
	hasAnyProjects,
	onOpenMobileSidebar,
	onCreateProject,
	onRenameProject,
	onSetProjectIcon,
	onIconError,
	onAddColumn,
	onRenameColumn,
	onDeleteColumn,
	onReorderColumn,
	onAddTicket,
	onUpdateTicket,
	onDeleteTicket,
	onDuplicateTicket,
	onMoveTicket,
	isAgentOpen = false,
	onToggleAgent,
}: KanbanBoardProps) {
	const [firstProjectName, setFirstProjectName] = useState('')
	const [addingColumn, setAddingColumn] = useState(false)
	const [newColumnTitle, setNewColumnTitle] = useState('')
	const [confirmDeleteColumnId, setConfirmDeleteColumnId] = useState<string | null>(null)
	const [addingTicketColumnId, setAddingTicketColumnId] = useState<string | null>(null)
	const [ticketDraft, setTicketDraft] = useState('')
	const [openTicketId, setOpenTicketId] = useState<string | null>(null)
	const [searchQuery, setSearchQuery] = useState('')
	const [collapsedColumnIds, setCollapsedColumnIds] = useState<string[]>([])

	const toggleColumnCollapsed = (columnId: string) => {
		setCollapsedColumnIds((prev) =>
			prev.includes(columnId)
				? prev.filter((id) => id !== columnId)
				: [...prev, columnId],
		)
	}

	const [draggedTicket, setDraggedTicket] = useState<DraggedTicket | null>(null)
	const [dragVisualTicketId, setDragVisualTicketId] = useState<string | null>(null)
	const [ticketDropTarget, setTicketDropTarget] = useState<TicketDropTarget | null>(null)

	const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null)
	const [columnDropRawIndex, setColumnDropRawIndex] = useState<number | null>(null)

	const [liveAnnouncement, setLiveAnnouncement] = useState('')
	const ticketInputRef = useRef<HTMLInputElement | null>(null)
	const searchInputRef = useRef<HTMLInputElement | null>(null)

	useEffect(() => {
		if (!project) return
		const handleGlobalKeyDown = (event: globalThis.KeyboardEvent) => {
			if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || openTicketId) {
				return
			}
			const target = event.target as HTMLElement | null
			if (
				target &&
				(target.tagName === 'INPUT' ||
					target.tagName === 'TEXTAREA' ||
					target.tagName === 'SELECT' ||
					target.isContentEditable)
			) {
				return
			}
			event.preventDefault()
			searchInputRef.current?.focus()
		}
		window.addEventListener('keydown', handleGlobalKeyDown)
		return () => window.removeEventListener('keydown', handleGlobalKeyDown)
	}, [project, openTicketId])

	const clearTicketDrag = () => {
		setDraggedTicket(null)
		setDragVisualTicketId(null)
		setTicketDropTarget(null)
	}

	const clearColumnDrag = () => {
		setDraggedColumnId(null)
		setColumnDropRawIndex(null)
	}

	const handleCreateFirstProject = (event: FormEvent) => {
		event.preventDefault()
		const trimmed = firstProjectName.trim()
		if (!trimmed) {
			return
		}
		onCreateProject(trimmed)
		setFirstProjectName('')
	}

	const handleCreateColumn = (event: FormEvent) => {
		event.preventDefault()
		if (!project) {
			return
		}
		const trimmed = newColumnTitle.trim()
		if (!trimmed) {
			return
		}
		onAddColumn(project.id, trimmed)
		setNewColumnTitle('')
		setAddingColumn(false)
	}

	const handleCreateTicket = (event: FormEvent, columnId: string) => {
		event.preventDefault()
		if (!project) {
			return
		}
		const trimmed = ticketDraft.trim()
		if (!trimmed) {
			return
		}
		onAddTicket(project.id, columnId, trimmed)
		setTicketDraft('')
		ticketInputRef.current?.focus()
	}

	const isNoOpTicketDrop = (columnId: string, insertIndex: number): boolean => {
		if (!draggedTicket) {
			return true
		}
		return (
			draggedTicket.sourceColumnId === columnId &&
			(insertIndex === draggedTicket.sourceIndex || insertIndex === draggedTicket.sourceIndex + 1)
		)
	}

	const handleTicketDragStart = (
		event: DragEvent<HTMLElement>,
		ticketId: string,
		sourceColumnId: string,
		sourceIndex: number,
	) => {
		event.stopPropagation()
		event.dataTransfer.effectAllowed = 'move'
		event.dataTransfer.setData('text/plain', ticketId)
		setDraggedTicket({ ticketId, sourceColumnId, sourceIndex })
		window.requestAnimationFrame(() => {
			setDragVisualTicketId(ticketId)
		})
	}

	const handleTicketCardDragOver = (
		event: DragEvent<HTMLElement>,
		columnId: string,
		ticketIndex: number,
	) => {
		if (!draggedTicket) {
			return
		}
		event.preventDefault()
		event.stopPropagation()
		event.dataTransfer.dropEffect = 'move'

		const rect = event.currentTarget.getBoundingClientRect()
		const insertIndex = event.clientY < rect.top + rect.height / 2 ? ticketIndex : ticketIndex + 1

		if (isNoOpTicketDrop(columnId, insertIndex)) {
			setTicketDropTarget(null)
			return
		}

		setTicketDropTarget((prev) =>
			prev?.columnId === columnId && prev.index === insertIndex
				? prev
				: { columnId, index: insertIndex },
		)
	}

	const handleColumnListDragOver = (
		event: DragEvent<HTMLElement>,
		columnId: string,
		ticketCount: number,
	) => {
		if (!draggedTicket) {
			return
		}
		event.preventDefault()
		event.dataTransfer.dropEffect = 'move'

		if (isNoOpTicketDrop(columnId, ticketCount)) {
			setTicketDropTarget(null)
			return
		}

		setTicketDropTarget((prev) =>
			prev?.columnId === columnId && prev.index === ticketCount
				? prev
				: { columnId, index: ticketCount },
		)
	}

	const handleTicketDrop = (
		event: DragEvent<HTMLElement>,
		fallbackColumnId: string,
		fallbackIndex: number,
	) => {
		if (!draggedTicket || !project) {
			return
		}
		event.preventDefault()
		event.stopPropagation()

		const target = ticketDropTarget ?? { columnId: fallbackColumnId, index: fallbackIndex }
		if (!isNoOpTicketDrop(target.columnId, target.index)) {
			onMoveTicket(
				project.id,
				draggedTicket.sourceColumnId,
				draggedTicket.ticketId,
				target.columnId,
				target.index,
			)
		}

		clearTicketDrag()
	}

	const handleColumnDragStart = (event: DragEvent<HTMLElement>, columnId: string) => {
		event.stopPropagation()
		event.dataTransfer.effectAllowed = 'move'
		event.dataTransfer.setData('text/plain', columnId)
		setDraggedColumnId(columnId)
	}

	const handleColumnDragOver = (event: DragEvent<HTMLElement>, columnIndex: number) => {
		if (!draggedColumnId || !project) {
			return
		}
		event.preventDefault()
		event.dataTransfer.dropEffect = 'move'

		const sourceIndex = project.columns.findIndex((col) => col.id === draggedColumnId)
		if (sourceIndex === -1) {
			return
		}

		const rect = event.currentTarget.getBoundingClientRect()
		const rawIndex = event.clientX < rect.left + rect.width / 2 ? columnIndex : columnIndex + 1

		if (rawIndex === sourceIndex || rawIndex === sourceIndex + 1) {
			setColumnDropRawIndex(null)
			return
		}

		setColumnDropRawIndex(rawIndex)
	}

	const handleColumnDrop = (event: DragEvent<HTMLElement>) => {
		if (!draggedColumnId || !project || columnDropRawIndex === null) {
			clearColumnDrag()
			return
		}
		event.preventDefault()

		const sourceIndex = project.columns.findIndex((col) => col.id === draggedColumnId)
		if (sourceIndex !== -1) {
			const targetIndex =
				sourceIndex < columnDropRawIndex ? columnDropRawIndex - 1 : columnDropRawIndex
			onReorderColumn(project.id, draggedColumnId, targetIndex)
		}

		clearColumnDrag()
	}

	const handleTicketKeyReorder = (
		event: KeyboardEvent<HTMLButtonElement>,
		columnIndex: number,
		ticketIndex: number,
	) => {
		if (!project || !event.altKey) {
			return
		}

		const currentColumn = project.columns[columnIndex]
		const ticket = currentColumn?.tickets[ticketIndex]
		if (!currentColumn || !ticket) {
			return
		}

		if (event.key === 'ArrowUp' && ticketIndex > 0) {
			event.preventDefault()
			onMoveTicket(project.id, currentColumn.id, ticket.id, currentColumn.id, ticketIndex - 1)
			setLiveAnnouncement(`Moved ${ticket.title} up in ${currentColumn.title}`)
		} else if (event.key === 'ArrowDown' && ticketIndex < currentColumn.tickets.length - 1) {
			event.preventDefault()
			onMoveTicket(project.id, currentColumn.id, ticket.id, currentColumn.id, ticketIndex + 2)
			setLiveAnnouncement(`Moved ${ticket.title} down in ${currentColumn.title}`)
		} else if (event.key === 'ArrowLeft' && columnIndex > 0) {
			event.preventDefault()
			const prevColumn = project.columns[columnIndex - 1]
			onMoveTicket(
				project.id,
				currentColumn.id,
				ticket.id,
				prevColumn.id,
				prevColumn.tickets.length,
			)
			setLiveAnnouncement(`Moved ${ticket.title} to ${prevColumn.title}`)
		} else if (event.key === 'ArrowRight' && columnIndex < project.columns.length - 1) {
			event.preventDefault()
			const nextColumn = project.columns[columnIndex + 1]
			onMoveTicket(
				project.id,
				currentColumn.id,
				ticket.id,
				nextColumn.id,
				nextColumn.tickets.length,
			)
			setLiveAnnouncement(`Moved ${ticket.title} to ${nextColumn.title}`)
		}
	}

	if (!project) {
		return (
			<main className="flex flex-1 flex-col bg-zinc-950">
				<header
					className={
						onToggleAgent
							? 'flex h-14 items-center justify-between border-b border-zinc-800/80 px-5'
							: 'flex h-13 items-center border-b border-zinc-800/80 px-4 md:hidden'
					}
				>
					<button
						type="button"
						onClick={onOpenMobileSidebar}
						aria-label="Open sidebar"
						className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 md:hidden"
					>
						<Menu className="h-4 w-4" />
					</button>

					{onToggleAgent && (
						<button
							type="button"
							onClick={onToggleAgent}
							aria-pressed={isAgentOpen}
							title="Toggle AI Agent (Cmd/Ctrl+J)"
							className={`ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
								isAgentOpen
									? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
									: 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100'
							}`}
						>
							<Bot className="h-3.5 w-3.5" />
							Agent
						</button>
					)}
				</header>

				<div className="flex flex-1 items-center justify-center p-6">
					<div className="w-full max-w-sm rounded-2xl border border-zinc-800/90 bg-zinc-900/40 p-6 text-center">
						<div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-400">
							<FolderPlus className="h-5 w-5" />
						</div>
						<h2 className="mt-4 text-base font-semibold text-zinc-100">
							{hasAnyProjects ? 'Select a project' : 'Create your first project'}
						</h2>
						<p className="mt-1 text-xs text-zinc-400">
							Each project comes with Todo, In Progress, and Done Kanban columns.
						</p>

						<form onSubmit={handleCreateFirstProject} className="mt-5 flex gap-2">
							<input
								type="text"
								value={firstProjectName}
								onChange={(event) => setFirstProjectName(event.target.value)}
								placeholder="Project name…"
								className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
							/>
							<button
								type="submit"
								disabled={!firstProjectName.trim()}
								className="cursor-pointer rounded-lg bg-indigo-500 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
							>
								Create
							</button>
						</form>
					</div>
				</div>
			</main>
		)
	}

	const totalTickets = project.columns.reduce((sum, col) => sum + col.tickets.length, 0)
	const normalizedQuery = searchQuery.trim().toLowerCase()
	const isFiltering = normalizedQuery.length > 0
	const ticketMatchesFilter = (ticket: Project['columns'][number]['tickets'][number]) => {
		if (!normalizedQuery) return true
		return (
			ticket.title.toLowerCase().includes(normalizedQuery) ||
			ticket.description.toLowerCase().includes(normalizedQuery) ||
			ticket.labels.some((label) => label.toLowerCase().includes(normalizedQuery)) ||
			(ticket.importance !== 'none' && ticket.importance.toLowerCase().includes(normalizedQuery))
		)
	}
	const matchingTickets = isFiltering
		? project.columns.reduce(
				(sum, col) => sum + col.tickets.filter(ticketMatchesFilter).length,
				0,
			)
		: totalTickets

	let selectedTicketEntry: {
		column: (typeof project.columns)[number]
		ticket: (typeof project.columns)[number]['tickets'][number]
	} | null = null
	if (openTicketId) {
		for (const column of project.columns) {
			const found = column.tickets.find((ticket) => ticket.id === openTicketId)
			if (found) {
				selectedTicketEntry = { column, ticket: found }
				break
			}
		}
	}

	return (
		<main className="flex min-w-0 flex-1 flex-col bg-zinc-950">
			<div className="sr-only" aria-live="polite">
				{liveAnnouncement}
			</div>

			<header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-800/80 px-5">
				<div className="flex min-w-0 items-center gap-2.5">
					<button
						type="button"
						onClick={onOpenMobileSidebar}
						aria-label="Open sidebar"
						className="cursor-pointer rounded-md p-1.5 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100 md:hidden"
					>
						<Menu className="h-4 w-4" />
					</button>

					<EntityIcon
						icon={project.icon}
						fallback={<FolderKanban className="h-4 w-4" />}
						label={`project ${project.name}`}
						size="md"
						editable={Boolean(onSetProjectIcon)}
						onChangeIcon={
							onSetProjectIcon
								? (icon) => onSetProjectIcon(project.id, icon)
								: undefined
						}
						onError={onIconError}
					/>

					<InlineText
						value={project.name}
						onCommit={(nextName) => onRenameProject(project.id, nextName)}
						ariaLabel="Project name"
						className="text-sm font-semibold tracking-tight text-zinc-100"
						inputClassName="text-sm font-semibold"
					/>

					<span className="hidden rounded-full border border-zinc-800 bg-zinc-900/80 px-2 py-0.5 text-[11px] text-zinc-400 sm:inline-flex">
						{project.columns.length} {project.columns.length === 1 ? 'column' : 'columns'} ·{' '}
						{isFiltering
							? `${matchingTickets}/${totalTickets} matching`
							: `${totalTickets} ${totalTickets === 1 ? 'ticket' : 'tickets'}`}
					</span>
				</div>

				<div className="flex items-center gap-2">
					<div className="relative hidden sm:block">
						<Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
						<input
							ref={searchInputRef}
							type="search"
							value={searchQuery}
							onChange={(event) => setSearchQuery(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === 'Escape') {
									setSearchQuery('')
									searchInputRef.current?.blur()
								}
							}}
							aria-label="Filter tickets"
							placeholder="Filter tickets… (/)"
							className="w-44 rounded-md border border-zinc-800 bg-zinc-900/80 py-1 pr-6 pl-8 text-xs text-zinc-100 placeholder:text-zinc-500 focus:w-56 focus:border-indigo-500/60 focus:outline-none"
						/>
						{isFiltering && (
							<button
								type="button"
								onClick={() => setSearchQuery('')}
								aria-label="Clear filter"
								className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded p-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
							>
								<X className="h-3 w-3" />
							</button>
						)}
					</div>
					{addingColumn ? (
						<form onSubmit={handleCreateColumn} className="flex items-center gap-1.5">
							<input
								type="text"
								autoFocus
								value={newColumnTitle}
								onChange={(event) => setNewColumnTitle(event.target.value)}
								onKeyDown={(event) => {
									if (event.key === 'Escape') {
										setAddingColumn(false)
										setNewColumnTitle('')
									}
								}}
								placeholder="Column title…"
								className="w-40 rounded-md border border-indigo-500/60 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
							/>
							<button
								type="submit"
								disabled={!newColumnTitle.trim()}
								className="cursor-pointer rounded-md bg-indigo-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
							>
								Add
							</button>
							<button
								type="button"
								onClick={() => {
									setAddingColumn(false)
									setNewColumnTitle('')
								}}
								aria-label="Cancel adding column"
								className="cursor-pointer rounded-md p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
							>
								<X className="h-3.5 w-3.5" />
							</button>
						</form>
					) : (
						<button
							type="button"
							onClick={() => setAddingColumn(true)}
							className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/80 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
						>
							<Plus className="h-3.5 w-3.5" />
							Add column
						</button>
					)}

					{onToggleAgent && (
						<button
							type="button"
							onClick={onToggleAgent}
							aria-pressed={isAgentOpen}
							title="Toggle AI Agent (Cmd/Ctrl+J)"
							className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
								isAgentOpen
									? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-200'
									: 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100'
							}`}
						>
							<Bot className="h-3.5 w-3.5" />
							Agent
						</button>
					)}
				</div>
			</header>

			<div className="flex-1 overflow-x-auto overflow-y-hidden px-5 py-5">
				<div className="flex h-full items-start gap-4">
					{project.columns.map((column, columnIndex) => {
						const isAddingTicket = addingTicketColumnId === column.id
						const isConfirmingDelete = confirmDeleteColumnId === column.id
						const showColumnLeftDrop = columnDropRawIndex === columnIndex
						const showColumnRightDrop =
							columnDropRawIndex === columnIndex + 1 && columnIndex === project.columns.length - 1
						const isColumnDragging = draggedColumnId === column.id
						const isDropActiveColumn = ticketDropTarget?.columnId === column.id
						const isCollapsed = collapsedColumnIds.includes(column.id)
						const visibleEntries = column.tickets
							.map((ticket, rawIndex) => ({ ticket, rawIndex }))
							.filter(({ ticket }) => ticketMatchesFilter(ticket))

						return (
							<section
								key={column.id}
								onDragOver={(event) => {
									if (draggedColumnId) {
										handleColumnDragOver(event, columnIndex)
									} else if (draggedTicket) {
										handleColumnListDragOver(event, column.id, column.tickets.length)
									}
								}}
								onDrop={(event) => {
									if (draggedColumnId) {
										handleColumnDrop(event)
									} else if (draggedTicket) {
										handleTicketDrop(event, column.id, column.tickets.length)
									}
								}}
								className={`relative flex max-h-full shrink-0 flex-col rounded-xl border transition ${
									isCollapsed ? 'w-12 items-center py-3' : 'w-76'
								} ${
									isDropActiveColumn
										? 'border-indigo-500/40 bg-zinc-900/75'
										: 'border-zinc-800/80 bg-zinc-900/45'
								} ${isColumnDragging ? 'opacity-50' : ''}`}
							>
								{showColumnLeftDrop && (
									<div
										aria-hidden="true"
										className="pointer-events-none absolute top-2 -left-2.5 bottom-2 w-1 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.65)]"
									/>
								)}
								{showColumnRightDrop && (
									<div
										aria-hidden="true"
										className="pointer-events-none absolute top-2 -right-2.5 bottom-2 w-1 rounded-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.65)]"
									/>
								)}

								{isCollapsed ? (
									<div className="flex flex-1 flex-col items-center gap-3 overflow-hidden">
										<button
											type="button"
											onClick={() => toggleColumnCollapsed(column.id)}
											aria-label={`Expand column ${column.title}`}
											aria-expanded={false}
											title={`Expand ${column.title}`}
											className="cursor-pointer rounded p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
										>
											<ChevronsRight className="h-3.5 w-3.5" />
										</button>

										<span className="rounded-full bg-zinc-800/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 tabular-nums">
											{isFiltering
												? `${visibleEntries.length}/${column.tickets.length}`
												: column.tickets.length}
										</span>

										<button
											type="button"
											onClick={() => toggleColumnCollapsed(column.id)}
											title={`Expand ${column.title}`}
											className="flex min-h-0 flex-1 cursor-pointer items-start justify-center pt-1 text-xs font-semibold tracking-wide text-zinc-400 transition hover:text-zinc-200 [writing-mode:vertical-rl] rotate-180"
										>
											<span className="truncate">{column.title}</span>
										</button>
									</div>
								) : (
									<>
										<div className="group/col flex items-center gap-1.5 px-3 pt-3 pb-2">
											<button
												type="button"
												draggable
												onDragStart={(event) => handleColumnDragStart(event, column.id)}
												onDragEnd={clearColumnDrag}
												aria-label={`Reorder column ${column.title}`}
												title="Drag to reorder column"
												className="drag-handle cursor-grab rounded p-0.5 text-zinc-600 transition hover:bg-zinc-800 hover:text-zinc-300 active:cursor-grabbing"
											>
												<GripVertical className="h-3.5 w-3.5" />
											</button>

											<div className="min-w-0 flex-1">
												<InlineText
													value={column.title}
													onCommit={(nextTitle) => onRenameColumn(project.id, column.id, nextTitle)}
													ariaLabel="Column title"
													className="text-xs font-semibold tracking-wide text-zinc-200"
													inputClassName="text-xs font-semibold"
												/>
											</div>

											<span className="rounded-full bg-zinc-800/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-400 tabular-nums">
												{isFiltering
													? `${visibleEntries.length}/${column.tickets.length}`
													: column.tickets.length}
											</span>

											<button
												type="button"
												onClick={() => toggleColumnCollapsed(column.id)}
												aria-label={`Collapse column ${column.title}`}
												aria-expanded={true}
												title="Collapse column"
												className="cursor-pointer rounded p-1 text-zinc-600 opacity-0 transition group-hover/col:opacity-100 hover:bg-zinc-800 hover:text-zinc-300 focus-visible:opacity-100"
											>
												<ChevronsLeft className="h-3.5 w-3.5" />
											</button>

											{isConfirmingDelete ? (
												<div className="flex items-center gap-0.5">
													<button
														type="button"
														aria-label={`Confirm delete column ${column.title}`}
														onClick={() => {
															setConfirmDeleteColumnId(null)
															onDeleteColumn(project.id, column.id)
														}}
														className="cursor-pointer rounded p-1 text-red-400 hover:bg-red-500/20"
														title="Confirm delete column"
													>
														<Check className="h-3.5 w-3.5" />
													</button>
													<button
														type="button"
														aria-label="Cancel delete column"
														onClick={() => setConfirmDeleteColumnId(null)}
														className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-800"
														title="Cancel"
													>
														<X className="h-3.5 w-3.5" />
													</button>
												</div>
											) : (
												<button
													type="button"
													aria-label={`Delete column ${column.title}`}
													onClick={() => {
														if (column.tickets.length === 0) {
															onDeleteColumn(project.id, column.id)
														} else {
															setConfirmDeleteColumnId(column.id)
														}
													}}
													className="cursor-pointer rounded p-1 text-zinc-600 opacity-0 transition group-hover/col:opacity-100 hover:bg-red-500/15 hover:text-red-400 focus-visible:opacity-100"
													title="Delete column"
												>
													<Trash2 className="h-3.5 w-3.5" />
												</button>
											)}
										</div>

								<div
									onDragOver={(event) =>
										handleColumnListDragOver(event, column.id, column.tickets.length)
									}
									onDrop={(event) => handleTicketDrop(event, column.id, column.tickets.length)}
									className="flex-1 space-y-2 overflow-y-auto px-2.5 py-1"
								>
									{column.tickets.length === 0 && !draggedTicket && (
										<div className="rounded-lg border border-dashed border-zinc-800/70 px-3 py-5 text-center text-xs text-zinc-600">
											No tickets
										</div>
									)}

									{column.tickets.length > 0 && visibleEntries.length === 0 && !draggedTicket && (
										<div className="rounded-lg border border-dashed border-zinc-800/70 px-3 py-5 text-center text-xs text-zinc-500">
											No matching tickets
										</div>
									)}

									{column.tickets.length === 0 && draggedTicket && (
										<div
											className={`rounded-lg border border-dashed px-3 py-5 text-center text-xs transition ${
												isDropActiveColumn
													? 'border-indigo-400/70 bg-indigo-500/10 text-indigo-300'
													: 'border-zinc-800 text-zinc-600'
											}`}
										>
											Drop ticket here
										</div>
									)}

									{visibleEntries.map(({ ticket, rawIndex: ticketIndex }, visibleIdx) => {
										const isDraggingThis = dragVisualTicketId === ticket.id
										const showDropBefore =
											ticketDropTarget?.columnId === column.id &&
											ticketDropTarget.index === ticketIndex
										const showDropAfter =
											ticketDropTarget?.columnId === column.id &&
											ticketDropTarget.index === column.tickets.length &&
											visibleIdx === visibleEntries.length - 1
										const checklist = ticket.description
											? getChecklistProgress(ticket.description)
											: null
										const subtaskTotal = ticket.subtasks.length
										const subtaskDone = ticket.subtasks.filter((item) => item.completed).length
										const progressSummary =
											subtaskTotal > 0
												? { done: subtaskDone, total: subtaskTotal }
												: checklist
										const hasDescription = ticket.description.trim().length > 0
										const hasImportance = ticket.importance !== 'none'
										const importanceMeta = IMPORTANCE_META[ticket.importance]
										const dueState = ticket.dueDate ? getDueDateState(ticket.dueDate) : null
										const visibleLabels = ticket.labels.slice(0, 3)
										const extraLabelsCount = ticket.labels.length - visibleLabels.length
										const hasMetadata =
											hasImportance ||
											ticket.labels.length > 0 ||
											ticket.dueDate !== null ||
											ticket.estimate !== null ||
											progressSummary !== null ||
											hasDescription ||
											ticket.links.length > 0 ||
											ticket.notes.length > 0

										return (
											<div key={ticket.id}>
												{showDropBefore && <DropLine />}

												<article
													draggable
													onDragStart={(event) =>
														handleTicketDragStart(event, ticket.id, column.id, ticketIndex)
													}
													onDragOver={(event) =>
														handleTicketCardDragOver(event, column.id, ticketIndex)
													}
													onDrop={(event) => handleTicketDrop(event, column.id, ticketIndex)}
													onDragEnd={clearTicketDrag}
													className={`group/ticket flex cursor-grab items-start gap-1.5 rounded-lg border border-zinc-800/90 bg-zinc-900 px-2.5 py-2.5 shadow-sm transition hover:border-zinc-700 active:cursor-grabbing ${
														isDraggingThis ? 'opacity-35' : ''
													}`}
												>
													<button
														type="button"
														onClick={(event) => event.stopPropagation()}
														onKeyDown={(event) =>
															handleTicketKeyReorder(event, columnIndex, ticketIndex)
														}
														aria-label={`Reorder ticket ${ticket.title}. Use Alt plus arrow keys to move.`}
														title="Drag to move or Alt + Arrow keys"
														className="drag-handle mt-0.5 shrink-0 cursor-grab rounded p-0.5 text-zinc-600 transition hover:bg-zinc-800 hover:text-zinc-300 active:cursor-grabbing"
													>
														<GripVertical className="h-3.5 w-3.5" />
													</button>

													<button
														type="button"
														onClick={() => setOpenTicketId(ticket.id)}
														className="min-w-0 flex-1 cursor-pointer text-left"
													>
														<p className="text-sm leading-snug break-words text-zinc-100">
															{ticket.title}
														</p>

														{hasMetadata && (
															<div className="mt-2 flex flex-wrap items-center gap-1.5">
																{hasImportance && (
																	<span
																		className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${importanceMeta.badgeClass}`}
																	>
																		<span
																			className={`h-1.5 w-1.5 rounded-full ${importanceMeta.dotClass}`}
																		/>
																		{importanceMeta.label}
																	</span>
																)}

																{visibleLabels.map((label) => (
																	<span
																		key={label}
																		className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${getLabelBadgeClass(label)}`}
																	>
																		{label}
																	</span>
																))}
																{extraLabelsCount > 0 && (
																	<span className="text-[10px] text-zinc-500">
																		+{extraLabelsCount}
																	</span>
																)}

																{ticket.dueDate && (
																	<span
																		className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
																			dueState === 'overdue'
																				? 'border-rose-500/35 bg-rose-500/10 text-rose-300'
																				: dueState === 'today'
																					? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
																					: 'border-zinc-800 bg-zinc-950/70 text-zinc-400'
																		}`}
																	>
																		<Calendar className="h-2.5 w-2.5" />
																		{formatDueDateLabel(ticket.dueDate)}
																	</span>
																)}

																{ticket.estimate !== null && (
																	<span className="rounded border border-zinc-800 bg-zinc-950/70 px-1.5 py-0.5 text-[10px] text-zinc-400 tabular-nums">
																		{ticket.estimate}pt
																	</span>
																)}

																{progressSummary && (
																	<span className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-950/70 px-1.5 py-0.5 text-[10px] text-zinc-400 tabular-nums">
																		<ListChecks className="h-2.5 w-2.5" />
																		{progressSummary.done}/{progressSummary.total}
																	</span>
																)}

																{hasDescription && (
																	<span
																		title="Has description"
																		className="inline-flex items-center text-zinc-500"
																	>
																		<AlignLeft className="h-3 w-3" />
																	</span>
																)}

																{ticket.links.length > 0 && (
																	<span
																		title={`${ticket.links.length} link(s)`}
																		className="inline-flex items-center gap-0.5 text-[10px] text-zinc-500 tabular-nums"
																	>
																		<Link2 className="h-2.5 w-2.5" />
																		{ticket.links.length}
																	</span>
																)}

																{ticket.notes.length > 0 && (
																	<span
																		title={`${ticket.notes.length} note(s)`}
																		className="inline-flex items-center gap-0.5 text-[10px] text-zinc-500 tabular-nums"
																	>
																		<MessageSquare className="h-2.5 w-2.5" />
																		{ticket.notes.length}
																	</span>
																)}
															</div>
														)}
													</button>

													<button
														type="button"
														aria-label={`Delete ticket ${ticket.title}`}
														onClick={(event) => {
															event.stopPropagation()
															onDeleteTicket(project.id, column.id, ticket.id)
														}}
														className="mt-0.5 shrink-0 cursor-pointer rounded p-1 text-zinc-600 opacity-0 transition group-hover/ticket:opacity-100 hover:bg-red-500/15 hover:text-red-400 focus-visible:opacity-100"
														title="Delete ticket"
													>
														<Trash2 className="h-3.5 w-3.5" />
													</button>
												</article>

												{showDropAfter && <DropLine />}
											</div>
										)
									})}
								</div>

								<div className="p-2.5 pt-1.5">
									{isAddingTicket ? (
										<form
											onSubmit={(event) => handleCreateTicket(event, column.id)}
											className="space-y-1.5"
										>
											<input
												ref={ticketInputRef}
												type="text"
												autoFocus
												value={ticketDraft}
												onChange={(event) => setTicketDraft(event.target.value)}
												onKeyDown={(event) => {
													if (event.key === 'Escape') {
														setAddingTicketColumnId(null)
														setTicketDraft('')
													}
												}}
												placeholder="Ticket title…"
												className="w-full rounded-lg border border-indigo-500/60 bg-zinc-950 px-2.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
											/>
											<div className="flex items-center justify-end gap-1.5">
												<button
													type="button"
													onClick={() => {
														setAddingTicketColumnId(null)
														setTicketDraft('')
													}}
													className="cursor-pointer rounded-md px-2.5 py-1 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
												>
													Cancel
												</button>
												<button
													type="submit"
													disabled={!ticketDraft.trim()}
													className="cursor-pointer rounded-md bg-indigo-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
												>
													Add ticket
												</button>
											</div>
										</form>
									) : (
										<button
											type="button"
											onClick={() => {
												setAddingTicketColumnId(column.id)
												setTicketDraft('')
											}}
											className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-400 transition hover:bg-zinc-800/70 hover:text-zinc-200"
										>
											<Plus className="h-3.5 w-3.5" />
											Add ticket
										</button>
									)}
								</div>
							</>
						)}
							</section>
						)
					})}

					<button
						type="button"
						onClick={() => setAddingColumn(true)}
						className="flex h-11 w-64 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-800/80 text-xs font-medium text-zinc-500 transition hover:border-zinc-700 hover:bg-zinc-900/40 hover:text-zinc-300"
					>
						<Plus className="h-3.5 w-3.5" />
						New column
					</button>
				</div>
			</div>

			{selectedTicketEntry && (
				<TicketDetailsModal
					key={selectedTicketEntry.ticket.id}
					projectName={project.name}
					projectLabels={getProjectLabels(project)}
					ticket={selectedTicketEntry.ticket}
					columnId={selectedTicketEntry.column.id}
					columns={project.columns}
					onClose={() => setOpenTicketId(null)}
					onUpdateTicket={(patch) =>
						onUpdateTicket(
							project.id,
							selectedTicketEntry.column.id,
							selectedTicketEntry.ticket.id,
							patch,
						)
					}
					onMoveToColumn={(targetColumnId) => {
						if (targetColumnId === selectedTicketEntry.column.id) {
							return
						}
						const targetColumn = project.columns.find((col) => col.id === targetColumnId)
						if (!targetColumn) {
							return
						}
						onMoveTicket(
							project.id,
							selectedTicketEntry.column.id,
							selectedTicketEntry.ticket.id,
							targetColumnId,
							targetColumn.tickets.length,
						)
					}}
					onDuplicateTicket={
						onDuplicateTicket
							? () =>
									onDuplicateTicket(
										project.id,
										selectedTicketEntry.column.id,
										selectedTicketEntry.ticket.id,
									)
							: undefined
					}
					onDeleteTicket={() => {
						onDeleteTicket(
							project.id,
							selectedTicketEntry.column.id,
							selectedTicketEntry.ticket.id,
						)
						setOpenTicketId(null)
					}}
				/>
			)}
		</main>
	)
}
