import {
	DEFAULT_COLUMN_TITLES,
	ICON_MIME_TYPES,
	TICKET_IMPORTANCE_LEVELS,
	WORKSPACE_SCHEMA_VERSION,
	type Column,
	type EmbeddedIcon,
	type IconMimeType,
	type Project,
	type Subtask,
	type Ticket,
	type TicketImportance,
	type TicketLink,
	type TicketNote,
	type Workspace,
} from '../types/workspace'

function nowIso(): string {
	return new Date().toISOString()
}

export function isSafeHttpUrl(rawUrl: string): boolean {
	try {
		const parsed = new URL(rawUrl.trim())
		return parsed.protocol === 'http:' || parsed.protocol === 'https:'
	} catch {
		return false
	}
}

export function createSubtask(title: string): Subtask {
	const trimmed = title.trim()
	if (!trimmed) {
		throw new Error('Subtask title cannot be empty.')
	}
	return {
		id: crypto.randomUUID(),
		title: trimmed,
		completed: false,
	}
}

export function createTicketLink(url: string, label?: string): TicketLink {
	const trimmedUrl = url.trim()
	if (!isSafeHttpUrl(trimmedUrl)) {
		throw new Error('Link must be a valid http:// or https:// URL.')
	}
	const trimmedLabel = label?.trim() ?? ''
	let fallbackLabel = trimmedUrl
	if (!trimmedLabel) {
		try {
			const parsed = new URL(trimmedUrl)
			fallbackLabel = parsed.hostname.replace(/^www\./, '')
		} catch {
			fallbackLabel = trimmedUrl
		}
	}
	return {
		id: crypto.randomUUID(),
		label: trimmedLabel || fallbackLabel,
		url: trimmedUrl,
	}
}

export function createTicketNote(body: string): TicketNote {
	const trimmed = body.trim()
	if (!trimmed) {
		throw new Error('Note cannot be empty.')
	}
	return {
		id: crypto.randomUUID(),
		body: trimmed,
		createdAt: nowIso(),
	}
}

export function createTicket(title: string): Ticket {
	const trimmed = title.trim()
	if (!trimmed) {
		throw new Error('Ticket title cannot be empty.')
	}

	const timestamp = nowIso()
	return {
		id: crypto.randomUUID(),
		title: trimmed,
		description: '',
		importance: 'none',
		labels: [],
		dueDate: null,
		estimate: null,
		subtasks: [],
		links: [],
		notes: [],
		createdAt: timestamp,
		updatedAt: timestamp,
	}
}

export function createColumn(title: string): Column {
	const trimmed = title.trim()
	if (!trimmed) {
		throw new Error('Column title cannot be empty.')
	}

	return {
		id: crypto.randomUUID(),
		title: trimmed,
		tickets: [],
	}
}

export function createProject(name: string): Project {
	const trimmed = name.trim()
	if (!trimmed) {
		throw new Error('Project name cannot be empty.')
	}

	return {
		id: crypto.randomUUID(),
		name: trimmed,
		icon: null,
		createdAt: nowIso(),
		columns: DEFAULT_COLUMN_TITLES.map((title) => createColumn(title)),
	}
}

export function createWorkspace(name: string): Workspace {
	const trimmed = name.trim()
	if (!trimmed) {
		throw new Error('Workspace name cannot be empty.')
	}

	const timestamp = nowIso()
	return {
		schemaVersion: WORKSPACE_SCHEMA_VERSION,
		id: crypto.randomUUID(),
		name: trimmed,
		icon: null,
		createdAt: timestamp,
		updatedAt: timestamp,
		projects: [],
	}
}

export function touchWorkspace(workspace: Workspace): Workspace {
	return {
		...workspace,
		updatedAt: nowIso(),
	}
}

export function serializeWorkspace(workspace: Workspace): string {
	return `${JSON.stringify(workspace, null, '\t')}\n`
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertNonEmptyString(value: unknown, label: string): string {
	if (typeof value !== 'string' || !value.trim()) {
		throw new Error(`Invalid workspace file: "${label}" must be a non-empty string.`)
	}
	return value
}

function parseTicketImportance(value: unknown, path: string): TicketImportance {
	if (value === undefined) {
		return 'none'
	}
	if (
		typeof value === 'string' &&
		(TICKET_IMPORTANCE_LEVELS as readonly string[]).includes(value)
	) {
		return value as TicketImportance
	}
	throw new Error(
		`Invalid workspace file: ${path}.importance must be one of ${TICKET_IMPORTANCE_LEVELS.join(', ')}.`,
	)
}

function parseTicketDescription(value: unknown, path: string): string {
	if (value === undefined) {
		return ''
	}
	if (typeof value !== 'string') {
		throw new Error(`Invalid workspace file: ${path}.description must be a string.`)
	}
	return value
}

function parseTicketLabels(value: unknown, path: string): string[] {
	if (value === undefined) {
		return []
	}
	if (!Array.isArray(value)) {
		throw new Error(`Invalid workspace file: ${path}.labels must be an array.`)
	}
	return value.map((item, index) => assertNonEmptyString(item, `${path}.labels[${index}]`))
}

function parseTicketDueDate(value: unknown, path: string): string | null {
	if (value === undefined || value === null) {
		return null
	}
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		throw new Error(`Invalid workspace file: ${path}.dueDate must be a YYYY-MM-DD string or null.`)
	}
	return value
}

function parseTicketEstimate(value: unknown, path: string): number | null {
	if (value === undefined || value === null) {
		return null
	}
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
		throw new Error(`Invalid workspace file: ${path}.estimate must be a non-negative number or null.`)
	}
	return value
}

function parseSubtasks(value: unknown, path: string): Subtask[] {
	if (value === undefined) {
		return []
	}
	if (!Array.isArray(value)) {
		throw new Error(`Invalid workspace file: ${path}.subtasks must be an array.`)
	}
	return value.map((raw, index) => {
		const itemPath = `${path}.subtasks[${index}]`
		if (!isRecord(raw)) {
			throw new Error(`Invalid workspace file: ${itemPath} must be an object.`)
		}
		if (typeof raw.completed !== 'boolean') {
			throw new Error(`Invalid workspace file: ${itemPath}.completed must be a boolean.`)
		}
		return {
			id: assertNonEmptyString(raw.id, `${itemPath}.id`),
			title: assertNonEmptyString(raw.title, `${itemPath}.title`),
			completed: raw.completed,
		}
	})
}

function parseTicketLinks(value: unknown, path: string): TicketLink[] {
	if (value === undefined) {
		return []
	}
	if (!Array.isArray(value)) {
		throw new Error(`Invalid workspace file: ${path}.links must be an array.`)
	}
	return value.map((raw, index) => {
		const itemPath = `${path}.links[${index}]`
		if (!isRecord(raw)) {
			throw new Error(`Invalid workspace file: ${itemPath} must be an object.`)
		}
		const url = assertNonEmptyString(raw.url, `${itemPath}.url`)
		if (!isSafeHttpUrl(url)) {
			throw new Error(`Invalid workspace file: ${itemPath}.url must be http:// or https://.`)
		}
		return {
			id: assertNonEmptyString(raw.id, `${itemPath}.id`),
			label: assertNonEmptyString(raw.label, `${itemPath}.label`),
			url,
		}
	})
}

function parseTicketNotes(value: unknown, path: string): TicketNote[] {
	if (value === undefined) {
		return []
	}
	if (!Array.isArray(value)) {
		throw new Error(`Invalid workspace file: ${path}.notes must be an array.`)
	}
	return value.map((raw, index) => {
		const itemPath = `${path}.notes[${index}]`
		if (!isRecord(raw)) {
			throw new Error(`Invalid workspace file: ${itemPath} must be an object.`)
		}
		return {
			id: assertNonEmptyString(raw.id, `${itemPath}.id`),
			body: assertNonEmptyString(raw.body, `${itemPath}.body`),
			createdAt: assertNonEmptyString(raw.createdAt, `${itemPath}.createdAt`),
		}
	})
}

function parseTicket(raw: unknown, path: string): Ticket {
	if (!isRecord(raw)) {
		throw new Error(`Invalid workspace file: ${path} must be an object.`)
	}

	const createdAt = assertNonEmptyString(raw.createdAt, `${path}.createdAt`)
	const updatedAt =
		raw.updatedAt === undefined ? createdAt : assertNonEmptyString(raw.updatedAt, `${path}.updatedAt`)

	return {
		id: assertNonEmptyString(raw.id, `${path}.id`),
		title: assertNonEmptyString(raw.title, `${path}.title`),
		description: parseTicketDescription(raw.description, path),
		importance: parseTicketImportance(raw.importance, path),
		labels: parseTicketLabels(raw.labels, path),
		dueDate: parseTicketDueDate(raw.dueDate, path),
		estimate: parseTicketEstimate(raw.estimate, path),
		subtasks: parseSubtasks(raw.subtasks, path),
		links: parseTicketLinks(raw.links, path),
		notes: parseTicketNotes(raw.notes, path),
		createdAt,
		updatedAt,
	}
}

function parseColumn(raw: unknown, path: string): Column {
	if (!isRecord(raw)) {
		throw new Error(`Invalid workspace file: ${path} must be an object.`)
	}

	if (!Array.isArray(raw.tickets)) {
		throw new Error(`Invalid workspace file: ${path}.tickets must be an array.`)
	}

	return {
		id: assertNonEmptyString(raw.id, `${path}.id`),
		title: assertNonEmptyString(raw.title, `${path}.title`),
		tickets: raw.tickets.map((ticket, index) => parseTicket(ticket, `${path}.tickets[${index}]`)),
	}
}

const BASE64_DATA_RE = /^[A-Za-z0-9+/]+={0,2}$/
const MAX_EMBEDDED_ICON_BASE64_LENGTH = 512_000

function parseEmbeddedIcon(value: unknown, path: string): EmbeddedIcon | null {
	if (value === undefined || value === null) {
		return null
	}
	if (!isRecord(value)) {
		throw new Error(`Invalid workspace file: ${path}.icon must be an object or null.`)
	}
	if (
		typeof value.mimeType !== 'string' ||
		!(ICON_MIME_TYPES as readonly string[]).includes(value.mimeType)
	) {
		throw new Error(
			`Invalid workspace file: ${path}.icon.mimeType must be one of ${ICON_MIME_TYPES.join(', ')}.`,
		)
	}
	if (
		typeof value.data !== 'string' ||
		value.data.length === 0 ||
		value.data.length > MAX_EMBEDDED_ICON_BASE64_LENGTH ||
		!BASE64_DATA_RE.test(value.data)
	) {
		throw new Error(`Invalid workspace file: ${path}.icon.data must be valid base64 image data.`)
	}
	return {
		mimeType: value.mimeType as IconMimeType,
		data: value.data,
	}
}

function parseProject(raw: unknown, path: string): Project {
	if (!isRecord(raw)) {
		throw new Error(`Invalid workspace file: ${path} must be an object.`)
	}

	if (!Array.isArray(raw.columns)) {
		throw new Error(`Invalid workspace file: ${path}.columns must be an array.`)
	}

	return {
		id: assertNonEmptyString(raw.id, `${path}.id`),
		name: assertNonEmptyString(raw.name, `${path}.name`),
		icon: parseEmbeddedIcon(raw.icon, path),
		createdAt: assertNonEmptyString(raw.createdAt, `${path}.createdAt`),
		columns: raw.columns.map((column, index) => parseColumn(column, `${path}.columns[${index}]`)),
	}
}

export function parseWorkspaceJson(rawText: string): Workspace {
	let parsed: unknown
	try {
		parsed = JSON.parse(rawText)
	} catch {
		throw new Error('Invalid workspace file: could not parse JSON.')
	}

	if (!isRecord(parsed)) {
		throw new Error('Invalid workspace file: root value must be an object.')
	}

	if (parsed.schemaVersion !== WORKSPACE_SCHEMA_VERSION) {
		throw new Error(
			`Unsupported workspace schemaVersion: expected ${WORKSPACE_SCHEMA_VERSION}, got ${String(parsed.schemaVersion)}.`,
		)
	}

	if (!Array.isArray(parsed.projects)) {
		throw new Error('Invalid workspace file: "projects" must be an array.')
	}

	return {
		schemaVersion: WORKSPACE_SCHEMA_VERSION,
		id: assertNonEmptyString(parsed.id, 'id'),
		name: assertNonEmptyString(parsed.name, 'name'),
		icon: parseEmbeddedIcon(parsed.icon, 'workspace'),
		createdAt: assertNonEmptyString(parsed.createdAt, 'createdAt'),
		updatedAt: assertNonEmptyString(parsed.updatedAt, 'updatedAt'),
		projects: parsed.projects.map((project, index) => parseProject(project, `projects[${index}]`)),
	}
}

function updateItemById<T extends { id: string }>(
	items: T[],
	id: string,
	updater: (item: T) => T,
): T[] {
	const index = items.findIndex((item) => item.id === id)
	if (index === -1) {
		return items
	}
	const current = items[index]
	const next = updater(current)
	if (next === current) {
		return items
	}
	const copy = [...items]
	copy[index] = next
	return copy
}

function mapProject(
	workspace: Workspace,
	projectId: string,
	updater: (project: Project) => Project,
): Workspace {
	const nextProjects = updateItemById(workspace.projects, projectId, updater)
	if (nextProjects === workspace.projects) {
		return workspace
	}
	return { ...workspace, projects: nextProjects }
}

function mapColumn(
	project: Project,
	columnId: string,
	updater: (column: Column) => Column,
): Project {
	const nextColumns = updateItemById(project.columns, columnId, updater)
	if (nextColumns === project.columns) {
		return project
	}
	return { ...project, columns: nextColumns }
}

function iconsEqual(a: EmbeddedIcon | null, b: EmbeddedIcon | null): boolean {
	if (a === b) {
		return true
	}
	if (!a || !b) {
		return false
	}
	return a.mimeType === b.mimeType && a.data === b.data
}

export function renameWorkspace(workspace: Workspace, name: string): Workspace {
	const trimmed = name.trim()
	if (!trimmed || trimmed === workspace.name) {
		return workspace
	}
	return { ...workspace, name: trimmed }
}

export function setWorkspaceIcon(workspace: Workspace, icon: EmbeddedIcon | null): Workspace {
	if (iconsEqual(workspace.icon, icon)) {
		return workspace
	}
	return { ...workspace, icon }
}

export function addProject(workspace: Workspace, project: Project): Workspace {
	return {
		...workspace,
		projects: [...workspace.projects, project],
	}
}

export function renameProject(workspace: Workspace, projectId: string, name: string): Workspace {
	const trimmed = name.trim()
	if (!trimmed) {
		return workspace
	}
	return mapProject(workspace, projectId, (project) =>
		project.name === trimmed ? project : { ...project, name: trimmed },
	)
}

export function setProjectIcon(
	workspace: Workspace,
	projectId: string,
	icon: EmbeddedIcon | null,
): Workspace {
	return mapProject(workspace, projectId, (project) =>
		iconsEqual(project.icon, icon) ? project : { ...project, icon },
	)
}

export function deleteProject(workspace: Workspace, projectId: string): Workspace {
	return {
		...workspace,
		projects: workspace.projects.filter((project) => project.id !== projectId),
	}
}

export function addColumn(workspace: Workspace, projectId: string, title: string): Workspace {
	const trimmed = title.trim()
	if (!trimmed) {
		return workspace
	}
	return mapProject(workspace, projectId, (project) => ({
		...project,
		columns: [...project.columns, createColumn(trimmed)],
	}))
}

export function renameColumn(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	title: string,
): Workspace {
	const trimmed = title.trim()
	if (!trimmed) {
		return workspace
	}
	return mapProject(workspace, projectId, (project) =>
		mapColumn(project, columnId, (column) =>
			column.title === trimmed ? column : { ...column, title: trimmed },
		),
	)
}

export function deleteColumn(
	workspace: Workspace,
	projectId: string,
	columnId: string,
): Workspace {
	return mapProject(workspace, projectId, (project) => ({
		...project,
		columns: project.columns.filter((column) => column.id !== columnId),
	}))
}

export function reorderColumn(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	targetIndex: number,
): Workspace {
	return mapProject(workspace, projectId, (project) => {
		const sourceIndex = project.columns.findIndex((column) => column.id === columnId)
		if (sourceIndex === -1) {
			return project
		}

		const clampedTarget = Math.max(0, Math.min(targetIndex, project.columns.length - 1))
		if (sourceIndex === clampedTarget) {
			return project
		}

		const nextColumns = [...project.columns]
		const [moved] = nextColumns.splice(sourceIndex, 1)
		nextColumns.splice(clampedTarget, 0, moved)

		return {
			...project,
			columns: nextColumns,
		}
	})
}

export function addTicket(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	title: string,
): Workspace {
	const trimmed = title.trim()
	if (!trimmed) {
		return workspace
	}
	return mapProject(workspace, projectId, (project) =>
		mapColumn(project, columnId, (column) => ({
			...column,
			tickets: [...column.tickets, createTicket(trimmed)],
		})),
	)
}

export type TicketPatch = Partial<
	Pick<
		Ticket,
		| 'title'
		| 'description'
		| 'importance'
		| 'labels'
		| 'dueDate'
		| 'estimate'
		| 'subtasks'
		| 'links'
		| 'notes'
	>
>

export function getProjectLabels(project: Project): string[] {
	const seen = new Set<string>()
	for (const column of project.columns) {
		for (const ticket of column.tickets) {
			for (const label of ticket.labels) {
				seen.add(label)
			}
		}
	}
	return Array.from(seen).sort((a, b) => a.localeCompare(b))
}

export function updateTicket(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	ticketId: string,
	patch: TicketPatch,
): Workspace {
	const nextTitle = patch.title !== undefined ? patch.title.trim() : undefined
	if (patch.title !== undefined && !nextTitle) {
		return workspace
	}

	let didChange = false
	const nextWorkspace = mapProject(workspace, projectId, (project) =>
		mapColumn(project, columnId, (column) => ({
			...column,
			tickets: column.tickets.map((ticket) => {
				if (ticket.id !== ticketId) {
					return ticket
				}

				const resolvedTitle = nextTitle ?? ticket.title
				const resolvedDescription = patch.description ?? ticket.description
				const resolvedImportance = patch.importance ?? ticket.importance
				const resolvedLabels = patch.labels ?? ticket.labels
				const resolvedDueDate = patch.dueDate !== undefined ? patch.dueDate : ticket.dueDate
				const resolvedEstimate = patch.estimate !== undefined ? patch.estimate : ticket.estimate
				const resolvedSubtasks = patch.subtasks ?? ticket.subtasks
				const resolvedLinks = patch.links ?? ticket.links
				const resolvedNotes = patch.notes ?? ticket.notes

				if (
					resolvedTitle === ticket.title &&
					resolvedDescription === ticket.description &&
					resolvedImportance === ticket.importance &&
					resolvedLabels === ticket.labels &&
					resolvedDueDate === ticket.dueDate &&
					resolvedEstimate === ticket.estimate &&
					resolvedSubtasks === ticket.subtasks &&
					resolvedLinks === ticket.links &&
					resolvedNotes === ticket.notes
				) {
					return ticket
				}

				didChange = true
				return {
					...ticket,
					title: resolvedTitle,
					description: resolvedDescription,
					importance: resolvedImportance,
					labels: resolvedLabels,
					dueDate: resolvedDueDate,
					estimate: resolvedEstimate,
					subtasks: resolvedSubtasks,
					links: resolvedLinks,
					notes: resolvedNotes,
					updatedAt: nowIso(),
				}
			}),
		})),
	)

	return didChange ? nextWorkspace : workspace
}

export function renameTicket(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	ticketId: string,
	title: string,
): Workspace {
	return updateTicket(workspace, projectId, columnId, ticketId, { title })
}

export function deleteTicket(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	ticketId: string,
): Workspace {
	return mapProject(workspace, projectId, (project) =>
		mapColumn(project, columnId, (column) => ({
			...column,
			tickets: column.tickets.filter((ticket) => ticket.id !== ticketId),
		})),
	)
}

export function duplicateTicket(
	workspace: Workspace,
	projectId: string,
	columnId: string,
	ticketId: string,
): Workspace {
	return mapProject(workspace, projectId, (project) =>
		mapColumn(project, columnId, (column) => {
			const sourceIndex = column.tickets.findIndex((ticket) => ticket.id === ticketId)
			if (sourceIndex === -1) {
				return column
			}

			const source = column.tickets[sourceIndex]
			const timestamp = nowIso()
			const cloned: Ticket = {
				...source,
				id: crypto.randomUUID(),
				title: `${source.title} (copy)`,
				labels: [...source.labels],
				subtasks: source.subtasks.map((subtask) => ({
					...subtask,
					id: crypto.randomUUID(),
				})),
				links: source.links.map((link) => ({
					...link,
					id: crypto.randomUUID(),
				})),
				notes: source.notes.map((note) => ({
					...note,
					id: crypto.randomUUID(),
				})),
				createdAt: timestamp,
				updatedAt: timestamp,
			}

			const nextTickets = [...column.tickets]
			nextTickets.splice(sourceIndex + 1, 0, cloned)
			return {
				...column,
				tickets: nextTickets,
			}
		}),
	)
}

export function moveTicket(
	workspace: Workspace,
	projectId: string,
	sourceColumnId: string,
	ticketId: string,
	targetColumnId: string,
	targetIndex: number,
): Workspace {
	return mapProject(workspace, projectId, (project) => {
		const sourceColumn = project.columns.find((column) => column.id === sourceColumnId)
		const targetColumn = project.columns.find((column) => column.id === targetColumnId)
		if (!sourceColumn || !targetColumn) {
			return project
		}

		const sourceIndex = sourceColumn.tickets.findIndex((ticket) => ticket.id === ticketId)
		if (sourceIndex === -1) {
			return project
		}

		const ticket = sourceColumn.tickets[sourceIndex]

		if (sourceColumnId === targetColumnId) {
			const adjustedTarget = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex
			const clampedTarget = Math.max(0, Math.min(adjustedTarget, sourceColumn.tickets.length - 1))
			if (clampedTarget === sourceIndex) {
				return project
			}

			const nextTickets = [...sourceColumn.tickets]
			nextTickets.splice(sourceIndex, 1)
			nextTickets.splice(clampedTarget, 0, ticket)

			return mapColumn(project, sourceColumnId, (column) => ({
				...column,
				tickets: nextTickets,
			}))
		}

		const clampedTarget = Math.max(0, Math.min(targetIndex, targetColumn.tickets.length))
		return {
			...project,
			columns: project.columns.map((column) => {
				if (column.id === sourceColumnId) {
					return {
						...column,
						tickets: column.tickets.filter((item) => item.id !== ticketId),
					}
				}
				if (column.id === targetColumnId) {
					const nextTickets = [...column.tickets]
					nextTickets.splice(clampedTarget, 0, { ...ticket, updatedAt: nowIso() })
					return {
						...column,
						tickets: nextTickets,
					}
				}
				return column
			}),
		}
	})
}
