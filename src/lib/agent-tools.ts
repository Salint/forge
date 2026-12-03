import {
	TICKET_IMPORTANCE_LEVELS,
	type Column,
	type Project,
	type Ticket,
	type TicketImportance,
	type Workspace,
} from '../types/workspace'
import type { OllamaToolDefinition } from './ollama'
import {
	addColumn,
	addProject,
	addTicket,
	createProject,
	createSubtask,
	createTicket,
	createTicketNote,
	deleteColumn,
	deleteProject,
	deleteTicket,
	moveTicket,
	renameColumn,
	reorderColumn,
	updateTicket,
} from './workspace'

export const DESTRUCTIVE_TOOL_NAMES = new Set([
	'delete_ticket',
	'delete_column',
	'delete_project',
])

export const AGENT_TOOLS: OllamaToolDefinition[] = [
	{
		type: 'function',
		function: {
			name: 'get_workspace_overview',
			description:
				'Get the current workspace name, active project ID, and all projects with their columns and ticket counts.',
			parameters: {
				type: 'object',
				properties: {},
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'list_tickets',
			description:
				'List tickets in a project, optionally filtered by column, importance, label, or search query.',
			parameters: {
				type: 'object',
				properties: {
					projectId: { type: 'string', description: 'Optional project ID (defaults to active project).' },
					column: { type: 'string', description: 'Optional column ID or title filter.' },
					importance: {
						type: 'string',
						enum: [...TICKET_IMPORTANCE_LEVELS],
						description: 'Optional importance filter.',
					},
					label: { type: 'string', description: 'Optional label filter.' },
					query: { type: 'string', description: 'Optional text search against title or description.' },
				},
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'get_ticket_details',
			description:
				'Retrieve complete details for a single ticket including description, subtasks, links, notes, labels, dueDate, and estimate.',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['ticketId'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'create_project',
			description: 'Create a new project in the workspace (seeded with Todo, In Progress, Done columns) and switch to it.',
			parameters: {
				type: 'object',
				properties: {
					name: { type: 'string', description: 'Name of the new project.' },
				},
				required: ['name'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'switch_project',
			description: 'Switch the active Kanban board to another project by ID or name.',
			parameters: {
				type: 'object',
				properties: {
					project: { type: 'string', description: 'Project ID or exact name.' },
				},
				required: ['project'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'create_column',
			description: 'Add a new Kanban column to a project.',
			parameters: {
				type: 'object',
				properties: {
					title: { type: 'string', description: 'Title of the new column.' },
					projectId: { type: 'string', description: 'Optional project ID (defaults to active project).' },
				},
				required: ['title'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'rename_column',
			description: 'Rename an existing Kanban column.',
			parameters: {
				type: 'object',
				properties: {
					column: { type: 'string', description: 'Column ID or current title.' },
					title: { type: 'string', description: 'New column title.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['column', 'title'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'reorder_column',
			description: 'Move a column to a 0-based position in the project board.',
			parameters: {
				type: 'object',
				properties: {
					column: { type: 'string', description: 'Column ID or title.' },
					targetIndex: { type: 'number', description: '0-based destination index.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['column', 'targetIndex'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'create_ticket',
			description:
				'Create a new ticket in a column (defaults to the first column if omitted) with optional details.',
			parameters: {
				type: 'object',
				properties: {
					title: { type: 'string', description: 'Ticket title.' },
					column: { type: 'string', description: 'Column ID or title (defaults to first column).' },
					projectId: { type: 'string', description: 'Optional project ID (defaults to active project).' },
					description: { type: 'string', description: 'Optional Markdown description.' },
					importance: {
						type: 'string',
						enum: [...TICKET_IMPORTANCE_LEVELS],
						description: 'Optional importance level.',
					},
					labels: {
						type: 'array',
						items: { type: 'string' },
						description: 'Optional labels.',
					},
					dueDate: {
						type: 'string',
						description: 'Optional YYYY-MM-DD due date.',
					},
					estimate: {
						type: 'number',
						description: 'Optional non-negative numeric estimate.',
					},
				},
				required: ['title'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'update_ticket',
			description: 'Update a ticket’s title, Markdown description, importance, labels, dueDate, or estimate.',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
					title: { type: 'string', description: 'Updated title.' },
					description: { type: 'string', description: 'Updated Markdown description.' },
					importance: {
						type: 'string',
						enum: [...TICKET_IMPORTANCE_LEVELS],
						description: 'Updated importance.',
					},
					labels: {
						type: 'array',
						items: { type: 'string' },
						description: 'Full replacement array of labels.',
					},
					dueDate: {
						type: ['string', 'null'],
						description: 'YYYY-MM-DD due date or null to clear.',
					},
					estimate: {
						type: ['number', 'null'],
						description: 'Non-negative estimate or null to clear.',
					},
				},
				required: ['ticketId'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'move_ticket',
			description: 'Move a ticket to another column or position within the project.',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID.' },
					targetColumn: { type: 'string', description: 'Destination column ID or title.' },
					targetIndex: { type: 'number', description: 'Optional 0-based position in target column.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['ticketId', 'targetColumn'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'add_subtask',
			description: 'Add a subtask item to a ticket.',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID.' },
					title: { type: 'string', description: 'Subtask title.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['ticketId', 'title'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'toggle_subtask',
			description: 'Toggle or set a subtask’s completed status on a ticket.',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID.' },
					subtaskId: { type: 'string', description: 'The subtask ID.' },
					completed: { type: 'boolean', description: 'Optional explicit completed value.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['ticketId', 'subtaskId'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'add_ticket_note',
			description: 'Append a timestamped Markdown progress note to a ticket.',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID.' },
					body: { type: 'string', description: 'Markdown note text.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['ticketId', 'body'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'delete_ticket',
			description: 'Permanently delete a ticket from a project (requires user confirmation).',
			parameters: {
				type: 'object',
				properties: {
					ticketId: { type: 'string', description: 'The ticket ID to delete.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['ticketId'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'delete_column',
			description: 'Permanently delete a Kanban column and its tickets (requires user confirmation).',
			parameters: {
				type: 'object',
				properties: {
					column: { type: 'string', description: 'Column ID or title to delete.' },
					projectId: { type: 'string', description: 'Optional project ID.' },
				},
				required: ['column'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'delete_project',
			description: 'Permanently delete a project and all its columns and tickets (requires user confirmation).',
			parameters: {
				type: 'object',
				properties: {
					project: { type: 'string', description: 'Project ID or name to delete.' },
				},
				required: ['project'],
			},
		},
	},
]

function asString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function resolveProject(
	workspace: Workspace,
	projectIdOrName: string | undefined,
	activeProjectId: string | null,
): Project | null {
	const activeFallback =
		(activeProjectId
			? workspace.projects.find((p) => p.id === activeProjectId)
			: undefined) ??
		workspace.projects[0] ??
		null

	if (projectIdOrName) {
		const byId = workspace.projects.find((p) => p.id === projectIdOrName)
		if (byId) {
			return byId
		}
		const lower = projectIdOrName.toLowerCase()
		const byName = workspace.projects.find((p) => p.name.toLowerCase() === lower)
		if (byName) {
			return byName
		}
		if (
			lower === 'active' ||
			lower === 'current' ||
			lower === 'default' ||
			lower === workspace.name.toLowerCase()
		) {
			return activeFallback
		}
		return null
	}

	return activeFallback
}

function resolveProjectOrError(
	workspace: Workspace,
	projectIdOrName: string | undefined,
	activeProjectId: string | null,
): { project: Project; error?: undefined } | { project?: undefined; error: string } {
	if (workspace.projects.length === 0) {
		return {
			error: 'No projects exist in this workspace yet. Call create_project first before adding columns or tickets.',
		}
	}

	const project = resolveProject(workspace, projectIdOrName, activeProjectId)
	if (project) {
		return { project }
	}

	const active = resolveProject(workspace, undefined, activeProjectId)
	const available = workspace.projects.map((p) => `"${p.name}" (id=${p.id})`).join(', ')
	return {
		error: `Project "${projectIdOrName ?? ''}" not found. Available projects: ${available}.${
			active ? ` Active project is "${active.name}" — omit projectId to target it.` : ''
		}`,
	}
}

function resolveColumn(project: Project, columnIdOrTitle: string | undefined): Column | null {
	if (!columnIdOrTitle) {
		return project.columns[0] ?? null
	}
	const byId = project.columns.find((c) => c.id === columnIdOrTitle)
	if (byId) {
		return byId
	}
	const lower = columnIdOrTitle.toLowerCase()
	return project.columns.find((c) => c.title.toLowerCase() === lower) ?? null
}

function findTicketInProject(
	project: Project,
	ticketId: string,
): { column: Column; ticket: Ticket } | null {
	for (const column of project.columns) {
		const ticket = column.tickets.find((t) => t.id === ticketId)
		if (ticket) {
			return { column, ticket }
		}
	}
	return null
}

function isValidImportance(value: unknown): value is TicketImportance {
	return typeof value === 'string' && (TICKET_IMPORTANCE_LEVELS as readonly string[]).includes(value)
}

export function describePendingToolAction(
	workspace: Workspace,
	activeProjectId: string | null,
	toolName: string,
	args: Record<string, unknown>,
): string {
	switch (toolName) {
		case 'delete_ticket': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId) ?? ''
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			return found
				? `Delete ticket "${found.ticket.title}" from "${found.column.title}"`
				: `Delete ticket (${ticketId || 'unknown'})`
		}
		case 'delete_column': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const colRef = asString(args.column)
			const col = project && colRef ? resolveColumn(project, colRef) : null
			return col
				? `Delete column "${col.title}" (${col.tickets.length} ticket(s))`
				: `Delete column "${colRef ?? 'unknown'}"`
		}
		case 'delete_project': {
			const projRef = asString(args.project)
			const proj = projRef ? resolveProject(workspace, projRef, activeProjectId) : null
			return proj
				? `Delete project "${proj.name}"`
				: `Delete project "${projRef ?? 'unknown'}"`
		}
		default:
			return `Execute ${toolName}`
	}
}

export interface ExecuteAgentToolResult {
	nextWorkspace: Workspace
	nextActiveProjectId?: string | null
	result: Record<string, unknown>
}

export function executeAgentTool(
	workspace: Workspace,
	activeProjectId: string | null,
	toolName: string,
	args: Record<string, unknown>,
): ExecuteAgentToolResult {
	switch (toolName) {
		case 'get_workspace_overview': {
			return {
				nextWorkspace: workspace,
				result: {
					workspaceName: workspace.name,
					activeProjectId,
					projects: workspace.projects.map((p) => ({
						id: p.id,
						name: p.name,
						columns: p.columns.map((c) => ({
							id: c.id,
							title: c.title,
							ticketCount: c.tickets.length,
						})),
					})),
				},
			}
		}

		case 'list_tickets': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			if (!project) {
				return { nextWorkspace: workspace, result: { error: 'No project found.' } }
			}
			const colFilter = asString(args.column)
			const targetCol = colFilter ? resolveColumn(project, colFilter) : null
			if (colFilter && !targetCol) {
				return {
					nextWorkspace: workspace,
					result: { error: `Column "${colFilter}" not found in project "${project.name}".` },
				}
			}

			const importanceFilter = asString(args.importance)
			const labelFilter = asString(args.label)?.toLowerCase()
			const queryFilter = asString(args.query)?.toLowerCase()

			const columnsToScan = targetCol ? [targetCol] : project.columns
			const tickets = []
			for (const column of columnsToScan) {
				for (const ticket of column.tickets) {
					if (importanceFilter && ticket.importance !== importanceFilter) {
						continue
					}
					if (
						labelFilter &&
						!ticket.labels.some((l) => l.toLowerCase() === labelFilter)
					) {
						continue
					}
					if (
						queryFilter &&
						!ticket.title.toLowerCase().includes(queryFilter) &&
						!ticket.description.toLowerCase().includes(queryFilter)
					) {
						continue
					}
					tickets.push({
						id: ticket.id,
						title: ticket.title,
						columnId: column.id,
						columnTitle: column.title,
						importance: ticket.importance,
						labels: ticket.labels,
						dueDate: ticket.dueDate,
						estimate: ticket.estimate,
						subtaskCount: ticket.subtasks.length,
					})
				}
			}

			return {
				nextWorkspace: workspace,
				result: { projectId: project.id, projectName: project.name, tickets },
			}
		}

		case 'get_ticket_details': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			if (!project || !ticketId) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Project or ticketId is missing.' },
				}
			}
			const found = findTicketInProject(project, ticketId)
			if (!found) {
				return {
					nextWorkspace: workspace,
					result: { error: `Ticket "${ticketId}" not found.` },
				}
			}
			return {
				nextWorkspace: workspace,
				result: {
					projectId: project.id,
					columnId: found.column.id,
					columnTitle: found.column.title,
					ticket: found.ticket,
				},
			}
		}

		case 'create_project': {
			const name = asString(args.name)
			if (!name) {
				return { nextWorkspace: workspace, result: { error: 'Project name is required.' } }
			}
			const project = createProject(name)
			return {
				nextWorkspace: addProject(workspace, project),
				nextActiveProjectId: project.id,
				result: {
					created: true,
					project: {
						id: project.id,
						name: project.name,
						columns: project.columns.map((c) => ({ id: c.id, title: c.title })),
					},
				},
			}
		}

		case 'switch_project': {
			const ref = asString(args.project)
			const project = ref ? resolveProject(workspace, ref, activeProjectId) : null
			if (!project) {
				return {
					nextWorkspace: workspace,
					result: { error: `Project "${ref ?? ''}" not found.` },
				}
			}
			return {
				nextWorkspace: workspace,
				nextActiveProjectId: project.id,
				result: { switched: true, projectId: project.id, projectName: project.name },
			}
		}

		case 'create_column': {
			const resolved = resolveProjectOrError(workspace, asString(args.projectId), activeProjectId)
			if (!resolved.project) {
				return { nextWorkspace: workspace, result: { error: resolved.error } }
			}
			const project = resolved.project
			const title = asString(args.title)
			if (!title) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Column title is required.' },
				}
			}
			const nextWorkspace = addColumn(workspace, project.id, title)
			const updatedProj = nextWorkspace.projects.find((p) => p.id === project.id)
			const createdCol = updatedProj?.columns.at(-1)
			return {
				nextWorkspace,
				result: {
					created: true,
					columnId: createdCol?.id,
					title: createdCol?.title ?? title,
				},
			}
		}

		case 'rename_column': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const colRef = asString(args.column)
			const title = asString(args.title)
			const col = project && colRef ? resolveColumn(project, colRef) : null
			if (!project || !col || !title) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Valid project, column, and new title are required.' },
				}
			}
			return {
				nextWorkspace: renameColumn(workspace, project.id, col.id, title),
				result: { renamed: true, columnId: col.id, title },
			}
		}

		case 'reorder_column': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const colRef = asString(args.column)
			const col = project && colRef ? resolveColumn(project, colRef) : null
			const targetIndex = typeof args.targetIndex === 'number' ? args.targetIndex : Number.NaN
			if (!project || !col || !Number.isFinite(targetIndex)) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Valid project, column, and numeric targetIndex are required.' },
				}
			}
			return {
				nextWorkspace: reorderColumn(workspace, project.id, col.id, Math.round(targetIndex)),
				result: { reordered: true, columnId: col.id, targetIndex: Math.round(targetIndex) },
			}
		}

		case 'create_ticket': {
			const title = asString(args.title)
			if (!title) {
				return {
					nextWorkspace: workspace,
					result: { error: 'A non-empty ticket "title" argument is required.' },
				}
			}
			const resolved = resolveProjectOrError(workspace, asString(args.projectId), activeProjectId)
			if (!resolved.project) {
				return {
					nextWorkspace: workspace,
					result: { error: resolved.error },
				}
			}
			const project = resolved.project
			const column = resolveColumn(project, asString(args.column))
			if (!column) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Target column not found.' },
				}
			}

			const created = createTicket(title)
			let nextWorkspace = addTicket(workspace, project.id, column.id, created.title)
			const updatedProj = nextWorkspace.projects.find((p) => p.id === project.id)
			const updatedCol = updatedProj?.columns.find((c) => c.id === column.id)
			const insertedTicket = updatedCol?.tickets.at(-1)

			if (insertedTicket) {
				const labels = Array.isArray(args.labels)
					? args.labels.filter((l): l is string => typeof l === 'string' && l.trim().length > 0).map((l) => l.trim())
					: undefined
				const dueDate =
					typeof args.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.dueDate)
						? args.dueDate
						: undefined
				const estimate =
					typeof args.estimate === 'number' && Number.isFinite(args.estimate) && args.estimate >= 0
						? args.estimate
						: undefined

				nextWorkspace = updateTicket(nextWorkspace, project.id, column.id, insertedTicket.id, {
					description: typeof args.description === 'string' ? args.description : undefined,
					importance: isValidImportance(args.importance) ? args.importance : undefined,
					labels,
					dueDate,
					estimate,
				})
			}

			return {
				nextWorkspace,
				result: {
					created: true,
					ticketId: insertedTicket?.id,
					title,
					columnId: column.id,
					columnTitle: column.title,
				},
			}
		}

		case 'update_ticket': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			if (!project || !found) {
				return {
					nextWorkspace: workspace,
					result: { error: `Ticket "${ticketId ?? ''}" not found.` },
				}
			}

			const dueDate =
				args.dueDate === null
					? null
					: typeof args.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.dueDate)
						? args.dueDate
						: undefined
			const estimate =
				args.estimate === null
					? null
					: typeof args.estimate === 'number' && Number.isFinite(args.estimate) && args.estimate >= 0
						? args.estimate
						: undefined
			const labels = Array.isArray(args.labels)
				? args.labels.filter((l): l is string => typeof l === 'string' && l.trim().length > 0).map((l) => l.trim())
				: undefined

			const nextWorkspace = updateTicket(
				workspace,
				project.id,
				found.column.id,
				found.ticket.id,
				{
					title: asString(args.title),
					description: typeof args.description === 'string' ? args.description : undefined,
					importance: isValidImportance(args.importance) ? args.importance : undefined,
					labels,
					dueDate,
					estimate,
				},
			)

			return {
				nextWorkspace,
				result: { updated: true, ticketId: found.ticket.id },
			}
		}

		case 'move_ticket': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			const targetColRef = asString(args.targetColumn)
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			const targetCol = project && targetColRef ? resolveColumn(project, targetColRef) : null
			if (!project || !found || !targetCol) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Valid project, ticketId, and targetColumn are required.' },
				}
			}

			const targetIndex =
				typeof args.targetIndex === 'number' && Number.isFinite(args.targetIndex)
					? Math.round(args.targetIndex)
					: targetCol.tickets.length

			return {
				nextWorkspace: moveTicket(
					workspace,
					project.id,
					found.column.id,
					found.ticket.id,
					targetCol.id,
					targetIndex,
				),
				result: {
					moved: true,
					ticketId: found.ticket.id,
					fromColumn: found.column.title,
					toColumn: targetCol.title,
				},
			}
		}

		case 'add_subtask': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			const title = asString(args.title)
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			if (!project || !found || !title) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Valid ticketId and subtask title are required.' },
				}
			}
			const subtask = createSubtask(title)
			const nextWorkspace = updateTicket(workspace, project.id, found.column.id, found.ticket.id, {
				subtasks: [...found.ticket.subtasks, subtask],
			})
			return {
				nextWorkspace,
				result: { added: true, ticketId: found.ticket.id, subtask },
			}
		}

		case 'toggle_subtask': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			const subtaskId = asString(args.subtaskId)
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			if (!project || !found || !subtaskId) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Valid ticketId and subtaskId are required.' },
				}
			}
			const targetSubtask = found.ticket.subtasks.find((s) => s.id === subtaskId)
			if (!targetSubtask) {
				return {
					nextWorkspace: workspace,
					result: { error: `Subtask "${subtaskId}" not found.` },
				}
			}
			const completed =
				typeof args.completed === 'boolean' ? args.completed : !targetSubtask.completed
			const nextWorkspace = updateTicket(workspace, project.id, found.column.id, found.ticket.id, {
				subtasks: found.ticket.subtasks.map((s) =>
					s.id === subtaskId ? { ...s, completed } : s,
				),
			})
			return {
				nextWorkspace,
				result: { updated: true, subtaskId, completed },
			}
		}

		case 'add_ticket_note': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			const body = asString(args.body)
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			if (!project || !found || !body) {
				return {
					nextWorkspace: workspace,
					result: { error: 'Valid ticketId and note body are required.' },
				}
			}
			const note = createTicketNote(body)
			const nextWorkspace = updateTicket(workspace, project.id, found.column.id, found.ticket.id, {
				notes: [...found.ticket.notes, note],
			})
			return {
				nextWorkspace,
				result: { added: true, ticketId: found.ticket.id, noteId: note.id },
			}
		}

		case 'delete_ticket': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const ticketId = asString(args.ticketId)
			const found = project && ticketId ? findTicketInProject(project, ticketId) : null
			if (!project || !found) {
				return {
					nextWorkspace: workspace,
					result: { error: `Ticket "${ticketId ?? ''}" not found.` },
				}
			}
			return {
				nextWorkspace: deleteTicket(workspace, project.id, found.column.id, found.ticket.id),
				result: { deleted: true, ticketId: found.ticket.id, title: found.ticket.title },
			}
		}

		case 'delete_column': {
			const project = resolveProject(workspace, asString(args.projectId), activeProjectId)
			const colRef = asString(args.column)
			const col = project && colRef ? resolveColumn(project, colRef) : null
			if (!project || !col) {
				return {
					nextWorkspace: workspace,
					result: { error: `Column "${colRef ?? ''}" not found.` },
				}
			}
			return {
				nextWorkspace: deleteColumn(workspace, project.id, col.id),
				result: { deleted: true, columnId: col.id, title: col.title },
			}
		}

		case 'delete_project': {
			const projRef = asString(args.project)
			const project = projRef ? resolveProject(workspace, projRef, activeProjectId) : null
			if (!project) {
				return {
					nextWorkspace: workspace,
					result: { error: `Project "${projRef ?? ''}" not found.` },
				}
			}
			const nextWorkspace = deleteProject(workspace, project.id)
			const nextActive =
				activeProjectId === project.id ? (nextWorkspace.projects[0]?.id ?? null) : activeProjectId
			return {
				nextWorkspace,
				nextActiveProjectId: nextActive,
				result: { deleted: true, projectId: project.id, name: project.name },
			}
		}

		default:
			return {
				nextWorkspace: workspace,
				result: { error: `Unknown tool "${toolName}".` },
			}
	}
}

export function buildAgentSystemPrompt(
	workspace: Workspace,
	activeProjectId: string | null,
): string {
	const activeProject = resolveProject(workspace, undefined, activeProjectId)
	const projectList =
		workspace.projects.length > 0
			? workspace.projects
					.map((p) => {
						const cols = p.columns.map((c) => `${c.title} (${c.tickets.length})`).join(', ')
						return `- ${p.name} [id=${p.id}]${p.id === activeProject?.id ? ' (active)' : ''}: ${cols}`
					})
					.join('\n')
			: '- (no projects yet)'

	return [
		'You are Forge Assistant, a concise local AI project manager embedded inside Forge.',
		'Use the provided tools to inspect and update the user’s workspace, projects, Kanban columns, and tickets.',
		'When asked about tickets or board state, call get_workspace_overview or list_tickets first rather than guessing.',
		'Omit projectId when targeting the active project (never pass the workspace name as projectId).',
		'If the workspace has no projects yet, call create_project first before calling create_ticket or create_column.',
		'Confirm what you changed clearly and concisely after executing tools.',
		'',
		`Current workspace: "${workspace.name}" (workspace name, NOT a project ID)`,
		activeProject
			? `Active project: "${activeProject.name}" [id=${activeProject.id}]`
			: 'Active project: none (no projects created yet)',
		'Projects:',
		projectList,
	].join('\n')
}
