import { describe, expect, it } from 'vitest'
import {
	AGENT_TOOLS,
	DESTRUCTIVE_TOOL_NAMES,
	buildAgentSystemPrompt,
	describePendingToolAction,
	executeAgentTool,
} from '../../src/lib/agent-tools'
import { makeColumn, makeProject, makeTicket, makeWorkspace } from '../factories'

describe('agent-tools', () => {
	function createSampleWorkspace() {
		const t1 = makeTicket({
			id: 't-1',
			title: 'Fix login bug',
			description: 'Session expires early',
			importance: 'high',
			labels: ['bug', 'auth'],
		})
		const t2 = makeTicket({
			id: 't-2',
			title: 'Write docs',
			importance: 'low',
			labels: ['docs'],
		})
		const todo = makeColumn({ id: 'col-todo', title: 'Todo', tickets: [t1] })
		const inProgress = makeColumn({ id: 'col-prog', title: 'In Progress', tickets: [t2] })
		const done = makeColumn({ id: 'col-done', title: 'Done', tickets: [] })
		const proj1 = makeProject({ id: 'proj-1', name: 'Core App', columns: [todo, inProgress, done] })
		const proj2 = makeProject({
			id: 'proj-2',
			name: 'Marketing',
			columns: [makeColumn({ id: 'col-m-todo', title: 'Todo', tickets: [] })],
		})
		return makeWorkspace({ id: 'ws-1', name: 'Acme', projects: [proj1, proj2] })
	}

	it('exposes complete tool definitions and destructive gate set', () => {
		const names = AGENT_TOOLS.map((tool) => tool.function.name)
		expect(names).toContain('get_workspace_overview')
		expect(names).toContain('create_ticket')
		expect(names).toContain('delete_ticket')
		expect(DESTRUCTIVE_TOOL_NAMES).toEqual(
			new Set(['delete_ticket', 'delete_column', 'delete_project']),
		)
	})

	it('reads workspace overview, filters tickets, and gets ticket details', () => {
		const ws = createSampleWorkspace()

		const overview = executeAgentTool(ws, 'proj-1', 'get_workspace_overview', {})
		expect(overview.result).toMatchObject({
			workspaceName: 'Acme',
			activeProjectId: 'proj-1',
		})
		expect((overview.result.projects as Array<unknown>)).toHaveLength(2)

		const filtered = executeAgentTool(ws, 'proj-1', 'list_tickets', {
			importance: 'high',
			label: 'BUG',
			query: 'login',
		})
		expect(filtered.result.tickets).toHaveLength(1)
		expect((filtered.result.tickets as Array<{ id: string }>)[0].id).toBe('t-1')

		const details = executeAgentTool(ws, 'proj-1', 'get_ticket_details', { ticketId: 't-1' })
		expect(details.result).toMatchObject({
			projectId: 'proj-1',
			columnId: 'col-todo',
		})
		expect((details.result.ticket as { title: string }).title).toBe('Fix login bug')
	})

	it('creates, switches, updates, moves, and enriches projects, columns, and tickets', () => {
		let ws = createSampleWorkspace()
		let activeId: string | null = 'proj-1'

		const createdTicket = executeAgentTool(ws, activeId, 'create_ticket', {
			title: 'Ship OAuth',
			column: 'Todo',
			importance: 'urgent',
			labels: ['security'],
			dueDate: '2026-12-31',
			estimate: 5,
			description: 'Implement PKCE flow',
		})
		ws = createdTicket.nextWorkspace
		const newTicketId = createdTicket.result.ticketId as string
		expect(createdTicket.result.created).toBe(true)

		const moved = executeAgentTool(ws, activeId, 'move_ticket', {
			ticketId: newTicketId,
			targetColumn: 'Done',
		})
		ws = moved.nextWorkspace
		expect(moved.result).toMatchObject({ moved: true, toColumn: 'Done' })

		const updated = executeAgentTool(ws, activeId, 'update_ticket', {
			ticketId: newTicketId,
			title: 'Ship OAuth v2',
			importance: 'medium',
		})
		ws = updated.nextWorkspace
		const doneCol = ws.projects[0].columns.find((c) => c.title === 'Done')
		expect(doneCol?.tickets[0].title).toBe('Ship OAuth v2')
		expect(doneCol?.tickets[0].importance).toBe('medium')

		const sub = executeAgentTool(ws, activeId, 'add_subtask', {
			ticketId: newTicketId,
			title: 'Add unit tests',
		})
		ws = sub.nextWorkspace
		const subtaskId = (sub.result.subtask as { id: string }).id

		const toggled = executeAgentTool(ws, activeId, 'toggle_subtask', {
			ticketId: newTicketId,
			subtaskId,
			completed: true,
		})
		ws = toggled.nextWorkspace
		expect(toggled.result).toMatchObject({ updated: true, completed: true })

		const noted = executeAgentTool(ws, activeId, 'add_ticket_note', {
			ticketId: newTicketId,
			body: 'Verified in staging',
		})
		ws = noted.nextWorkspace
		expect(noted.result.added).toBe(true)

		const colAdded = executeAgentTool(ws, activeId, 'create_column', { title: 'Review' })
		ws = colAdded.nextWorkspace
		expect(ws.projects[0].columns.map((c) => c.title)).toContain('Review')

		const colRenamed = executeAgentTool(ws, activeId, 'rename_column', {
			column: 'Review',
			title: 'QA Review',
		})
		ws = colRenamed.nextWorkspace
		expect(ws.projects[0].columns.map((c) => c.title)).toContain('QA Review')

		const colReordered = executeAgentTool(ws, activeId, 'reorder_column', {
			column: 'QA Review',
			targetIndex: 0,
		})
		ws = colReordered.nextWorkspace
		expect(ws.projects[0].columns[0].title).toBe('QA Review')

		const switched = executeAgentTool(ws, activeId, 'switch_project', { project: 'Marketing' })
		activeId = switched.nextActiveProjectId ?? activeId
		expect(activeId).toBe('proj-2')

		const projCreated = executeAgentTool(ws, activeId, 'create_project', { name: 'Mobile' })
		expect(projCreated.nextWorkspace.projects).toHaveLength(3)
		expect(projCreated.nextActiveProjectId).toBeDefined()
	})

	it('executes destructive deletes and formats human-readable confirmation prompts', () => {
		const ws = createSampleWorkspace()

		expect(
			describePendingToolAction(ws, 'proj-1', 'delete_ticket', { ticketId: 't-1' }),
		).toBe('Delete ticket "Fix login bug" from "Todo"')
		expect(
			describePendingToolAction(ws, 'proj-1', 'delete_column', { column: 'Todo' }),
		).toContain('Delete column "Todo"')
		expect(
			describePendingToolAction(ws, 'proj-1', 'delete_project', { project: 'Marketing' }),
		).toBe('Delete project "Marketing"')

		const afterDeleteTicket = executeAgentTool(ws, 'proj-1', 'delete_ticket', { ticketId: 't-1' })
		expect(afterDeleteTicket.nextWorkspace.projects[0].columns[0].tickets).toHaveLength(0)

		const afterDeleteColumn = executeAgentTool(ws, 'proj-1', 'delete_column', { column: 'Done' })
		expect(afterDeleteColumn.nextWorkspace.projects[0].columns).toHaveLength(2)

		const afterDeleteProject = executeAgentTool(ws, 'proj-1', 'delete_project', {
			project: 'Core App',
		})
		expect(afterDeleteProject.nextWorkspace.projects).toHaveLength(1)
		expect(afterDeleteProject.nextActiveProjectId).toBe('proj-2')

		const unknown = executeAgentTool(ws, 'proj-1', 'nonexistent_tool', {})
		expect(unknown.result.error).toMatch(/Unknown tool/i)
	})

	it('builds a system prompt summarizing the active workspace and projects', () => {
		const ws = createSampleWorkspace()
		const prompt = buildAgentSystemPrompt(ws, 'proj-1')
		expect(prompt).toContain('Current workspace: "Acme"')
		expect(prompt).toContain('Active project: "Core App" [id=proj-1]')
		expect(prompt).toContain('Core App [id=proj-1] (active)')
		expect(prompt).toContain('Marketing [id=proj-2]')
	})

	it('resolves workspace-name or "active" projectId aliases and returns clear errors when projects are missing', () => {
		const ws = createSampleWorkspace()

		const viaWorkspaceName = executeAgentTool(ws, 'proj-1', 'create_ticket', {
			projectId: 'Acme',
			title: 'Fallback from workspace name',
		})
		expect(viaWorkspaceName.result.created).toBe(true)

		const viaActiveAlias = executeAgentTool(ws, 'proj-1', 'create_ticket', {
			projectId: 'active',
			title: 'Fallback from active alias',
		})
		expect(viaActiveAlias.result.created).toBe(true)

		const emptyWs = makeWorkspace({ id: 'ws-empty', name: 'TwoAxis', projects: [] })
		const missingProjError = executeAgentTool(emptyWs, null, 'create_ticket', {
			title: 'Launch task',
		})
		expect(missingProjError.result.error).toMatch(/Call create_project first/i)

		const unknownProjError = executeAgentTool(ws, 'proj-1', 'create_ticket', {
			projectId: 'Nope',
			title: 'Launch task',
		})
		expect(unknownProjError.result.error).toMatch(/Available projects:.*Core App/i)
	})
})
