import { describe, expect, it } from 'vitest'
import {
	addColumn,
	addProject,
	addTicket,
	createColumn,
	createProject,
	createSubtask,
	createTicket,
	createTicketLink,
	createTicketNote,
	createWorkspace,
	deleteColumn,
	deleteProject,
	deleteTicket,
	duplicateTicket,
	getProjectLabels,
	isSafeHttpUrl,
	moveTicket,
	parseWorkspaceJson,
	renameColumn,
	renameProject,
	renameTicket,
	renameWorkspace,
	reorderColumn,
	serializeWorkspace,
	setProjectIcon,
	setWorkspaceIcon,
	touchWorkspace,
	updateTicket,
} from '../../src/lib/workspace'
import { makeColumn, makeProject, makeTicket, makeWorkspace } from '../factories'
import { DEFAULT_COLUMN_TITLES, WORKSPACE_SCHEMA_VERSION } from '../../src/types/workspace'

describe('workspace factories and URL validation', () => {
	it('validates http and https URLs only', () => {
		expect(isSafeHttpUrl('https://github.com/org/repo')).toBe(true)
		expect(isSafeHttpUrl('http://localhost:3000/test')).toBe(true)
		expect(isSafeHttpUrl('  https://example.com  ')).toBe(true)
		expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false)
		expect(isSafeHttpUrl('data:text/html,test')).toBe(false)
		expect(isSafeHttpUrl('ftp://example.com')).toBe(false)
		expect(isSafeHttpUrl('not-a-url')).toBe(false)
	})

	it('creates entities with trimmed values and defaults', () => {
		const ticket = createTicket('  Build board  ')
		expect(ticket.id).toBeTruthy()
		expect(ticket.title).toBe('Build board')
		expect(ticket.description).toBe('')
		expect(ticket.importance).toBe('none')
		expect(ticket.labels).toEqual([])
		expect(ticket.dueDate).toBeNull()
		expect(ticket.estimate).toBeNull()
		expect(ticket.subtasks).toEqual([])
		expect(ticket.links).toEqual([])
		expect(ticket.notes).toEqual([])
		expect(ticket.createdAt).toBe(ticket.updatedAt)

		const column = createColumn('  Review  ')
		expect(column.title).toBe('Review')
		expect(column.tickets).toEqual([])

		const project = createProject('  Forge  ')
		expect(project.name).toBe('Forge')
		expect(project.columns.map((c) => c.title)).toEqual([...DEFAULT_COLUMN_TITLES])

		const workspace = createWorkspace('  Personal  ')
		expect(workspace.schemaVersion).toBe(WORKSPACE_SCHEMA_VERSION)
		expect(workspace.name).toBe('Personal')
		expect(workspace.projects).toEqual([])

		const subtask = createSubtask('  Write tests  ')
		expect(subtask.title).toBe('Write tests')
		expect(subtask.completed).toBe(false)

		const link = createTicketLink('https://www.github.com/salint/forge')
		expect(link.label).toBe('github.com')
		expect(link.url).toBe('https://www.github.com/salint/forge')

		const labeledLink = createTicketLink('https://example.com/docs', '  Docs  ')
		expect(labeledLink.label).toBe('Docs')

		const note = createTicketNote('  Shipped PR  ')
		expect(note.body).toBe('Shipped PR')
		expect(note.createdAt).toBeTruthy()
	})

	it('rejects empty or invalid factory inputs', () => {
		expect(() => createTicket('   ')).toThrow()
		expect(() => createColumn('')).toThrow()
		expect(() => createProject('  ')).toThrow()
		expect(() => createWorkspace('')).toThrow()
		expect(() => createSubtask('  ')).toThrow()
		expect(() => createTicketNote('  ')).toThrow()
		expect(() => createTicketLink('javascript:alert(1)')).toThrow()
	})

	it('touches workspace updatedAt timestamp', () => {
		const ws = makeWorkspace({ updatedAt: '2020-01-01T00:00:00.000Z' })
		const touched = touchWorkspace(ws)
		expect(touched.updatedAt).not.toBe(ws.updatedAt)
		expect(touched.id).toBe(ws.id)
	})
})

describe('serializeWorkspace & parseWorkspaceJson', () => {
	it('serializes with tab indentation and round-trips rich workspaces', () => {
		const ticket = makeTicket({
			id: 't-rich',
			title: 'Rich ticket',
			description: '## Notes\n- [x] Done',
			importance: 'high',
			labels: ['ui', 'bug'],
			dueDate: '2026-12-10',
			estimate: 5,
			subtasks: [{ id: 's-1', title: 'Subtask A', completed: true }],
			links: [{ id: 'l-1', label: 'Repo', url: 'https://github.com/salint/forge' }],
			notes: [{ id: 'n-1', body: 'Initial note', createdAt: '2026-12-01T12:00:00.000Z' }],
		})
		const ws = makeWorkspace({
			projects: [makeProject({ columns: [makeColumn({ tickets: [ticket] })] })],
		})

		const raw = serializeWorkspace(ws)
		expect(raw).toContain('\n\t"schemaVersion": 1,')
		expect(raw.endsWith('\n')).toBe(true)

		expect(parseWorkspaceJson(raw)).toEqual(ws)
	})

	it('parses legacy v1 tickets without optional fields', () => {
		const legacyJson = JSON.stringify({
			schemaVersion: 1,
			id: 'ws-legacy',
			name: 'Legacy',
			createdAt: '2026-01-01T00:00:00.000Z',
			updatedAt: '2026-01-01T00:00:00.000Z',
			projects: [
				{
					id: 'p-1',
					name: 'Old Project',
					createdAt: '2026-01-01T00:00:00.000Z',
					columns: [
						{
							id: 'c-1',
							title: 'Todo',
							tickets: [
								{
									id: 't-1',
									title: 'Title only',
									createdAt: '2026-01-01T00:00:00.000Z',
								},
							],
						},
					],
				},
			],
		})

		const parsed = parseWorkspaceJson(legacyJson)
		const ticket = parsed.projects[0].columns[0].tickets[0]
		expect(ticket).toEqual({
			id: 't-1',
			title: 'Title only',
			description: '',
			importance: 'none',
			labels: [],
			dueDate: null,
			estimate: null,
			subtasks: [],
			links: [],
			notes: [],
			createdAt: '2026-01-01T00:00:00.000Z',
			updatedAt: '2026-01-01T00:00:00.000Z',
		})
	})

	it('rejects malformed or invalid workspace JSON payloads', () => {
		expect(() => parseWorkspaceJson('{not json')).toThrow(/could not parse JSON/i)
		expect(() => parseWorkspaceJson('[]')).toThrow(/root value must be an object/i)
		expect(() => parseWorkspaceJson(JSON.stringify({ schemaVersion: 2 }))).toThrow(
			/Unsupported workspace schemaVersion/i,
		)

		const base = makeWorkspace()
		expect(() => parseWorkspaceJson(JSON.stringify({ ...base, projects: {} }))).toThrow(
			/"projects" must be an array/i,
		)
		expect(() =>
			parseWorkspaceJson(JSON.stringify({ ...base, projects: ['bad'] })),
		).toThrow(/projects\[0\] must be an object/i)
		expect(() =>
			parseWorkspaceJson(
				JSON.stringify({ ...base, projects: [{ ...makeProject(), columns: 'bad' }] }),
			),
		).toThrow(/columns must be an array/i)

		const withTicket = (ticketOverride: Record<string, unknown>) =>
			JSON.stringify(
				makeWorkspace({
					projects: [
						makeProject({
							columns: [makeColumn({ tickets: [ticketOverride as never] })],
						}),
					],
				}),
			)

		expect(() =>
			parseWorkspaceJson(withTicket({ ...makeTicket(), importance: 'critical' })),
		).toThrow(/importance/i)
		expect(() =>
			parseWorkspaceJson(withTicket({ ...makeTicket(), description: 123 })),
		).toThrow(/description must be a string/i)
		expect(() =>
			parseWorkspaceJson(withTicket({ ...makeTicket(), labels: 'bug' })),
		).toThrow(/labels must be an array/i)
		expect(() =>
			parseWorkspaceJson(withTicket({ ...makeTicket(), dueDate: '12/03/2026' })),
		).toThrow(/dueDate/i)
		expect(() =>
			parseWorkspaceJson(withTicket({ ...makeTicket(), estimate: -1 })),
		).toThrow(/estimate/i)
		expect(() =>
			parseWorkspaceJson(
				withTicket({
					...makeTicket(),
					subtasks: [{ id: 's1', title: 'S', completed: 'yes' }],
				}),
			),
		).toThrow(/completed must be a boolean/i)
		expect(() =>
			parseWorkspaceJson(
				withTicket({
					...makeTicket(),
					links: [{ id: 'l1', label: 'X', url: 'javascript:alert(1)' }],
				}),
			),
		).toThrow(/http:\/\/ or https:\/\//i)
		expect(() =>
			parseWorkspaceJson(
				withTicket({
					...makeTicket(),
					notes: [{ id: 'n1', body: '', createdAt: '2026-12-01T00:00:00.000Z' }],
				}),
			),
		).toThrow(/body/i)
	})
})

describe('workspace mutations', () => {
	it('renames workspace and avoids no-op changes', () => {
		const ws = makeWorkspace({ name: 'Work' })
		expect(renameWorkspace(ws, '   ')).toBe(ws)
		expect(renameWorkspace(ws, ' Work ')).toBe(ws)
		expect(renameWorkspace(ws, '  Personal ').name).toBe('Personal')
	})

	it('adds, renames, and deletes projects', () => {
		const ws = makeWorkspace({ projects: [] })
		const proj = createProject('Alpha')
		const withProj = addProject(ws, proj)
		expect(withProj.projects).toHaveLength(1)

		expect(renameProject(withProj, proj.id, '   ')).toBe(withProj)
		const renamed = renameProject(withProj, proj.id, '  Beta  ')
		expect(renamed.projects[0].name).toBe('Beta')
		expect(renameProject(renamed, proj.id, 'Beta')).toBe(renamed)

		const removed = deleteProject(renamed, proj.id)
		expect(removed.projects).toEqual([])
	})

	it('adds, renames, deletes, and reorders columns', () => {
		const ws = makeWorkspace()
		const projId = ws.projects[0].id

		expect(addColumn(ws, projId, '   ')).toBe(ws)
		const withCol = addColumn(ws, projId, '  QA  ')
		expect(withCol.projects[0].columns.map((c) => c.title)).toEqual([
			'Todo',
			'In Progress',
			'Done',
			'QA',
		])

		const qaId = withCol.projects[0].columns[3].id
		expect(renameColumn(withCol, projId, qaId, '  ')).toBe(withCol)
		const renamed = renameColumn(withCol, projId, qaId, 'Review')
		expect(renamed.projects[0].columns[3].title).toBe('Review')

		const reordered = reorderColumn(renamed, projId, qaId, 1)
		expect(reordered.projects[0].columns.map((c) => c.title)).toEqual([
			'Todo',
			'Review',
			'In Progress',
			'Done',
		])
		expect(reorderColumn(reordered, projId, qaId, 1)).toBe(reordered)
		expect(reorderColumn(reordered, projId, 'missing-col', 0)).toBe(reordered)

		const deleted = deleteColumn(reordered, projId, qaId)
		expect(deleted.projects[0].columns.map((c) => c.title)).toEqual([
			'Todo',
			'In Progress',
			'Done',
		])
	})

	it('adds, updates, renames, deletes, and moves tickets', () => {
		const t1 = makeTicket({ id: 't1', title: 'One', labels: ['zeta', 'alpha'] })
		const t2 = makeTicket({ id: 't2', title: 'Two', labels: ['alpha', 'beta'] })
		const t3 = makeTicket({ id: 't3', title: 'Three' })
		const proj = makeProject({
			id: 'p1',
			columns: [
				makeColumn({ id: 'c1', title: 'Todo', tickets: [t1, t2, t3] }),
				makeColumn({ id: 'c2', title: 'Done', tickets: [] }),
			],
		})
		const ws = makeWorkspace({ projects: [proj] })

		expect(getProjectLabels(proj)).toEqual(['alpha', 'beta', 'zeta'])

		expect(addTicket(ws, 'p1', 'c1', '   ')).toBe(ws)
		const added = addTicket(ws, 'p1', 'c1', '  Four  ')
		expect(added.projects[0].columns[0].tickets).toHaveLength(4)

		expect(updateTicket(ws, 'p1', 'c1', 't1', { title: '   ' })).toBe(ws)
		expect(updateTicket(ws, 'p1', 'c1', 't1', { title: 'One' })).toBe(ws)
		const updated = updateTicket(ws, 'p1', 'c1', 't1', {
			importance: 'urgent',
			dueDate: '2026-12-20',
			estimate: 3,
		})
		expect(updated.projects[0].columns[0].tickets[0].importance).toBe('urgent')
		expect(updated.projects[0].columns[0].tickets[0].dueDate).toBe('2026-12-20')
		expect(updated.projects[0].columns[0].tickets[0].estimate).toBe(3)

		const renamed = renameTicket(updated, 'p1', 'c1', 't1', 'Updated One')
		expect(renamed.projects[0].columns[0].tickets[0].title).toBe('Updated One')

		// Same-column downward move adjusts index cleanly
		const movedDown = moveTicket(ws, 'p1', 'c1', 't1', 'c1', 3)
		expect(movedDown.projects[0].columns[0].tickets.map((t) => t.id)).toEqual(['t2', 't3', 't1'])

		// Same-column upward move
		const movedUp = moveTicket(movedDown, 'p1', 'c1', 't1', 'c1', 0)
		expect(movedUp.projects[0].columns[0].tickets.map((t) => t.id)).toEqual(['t1', 't2', 't3'])

		// Same-column no-op
		expect(moveTicket(ws, 'p1', 'c1', 't1', 'c1', 0)).toBe(ws)
		expect(moveTicket(ws, 'p1', 'c1', 'missing', 'c2', 0)).toBe(ws)

		// Cross-column move bumps ticket updatedAt
		const movedAcross = moveTicket(ws, 'p1', 'c1', 't2', 'c2', 0)
		expect(movedAcross.projects[0].columns[0].tickets.map((t) => t.id)).toEqual(['t1', 't3'])
		expect(movedAcross.projects[0].columns[1].tickets.map((t) => t.id)).toEqual(['t2'])
		expect(movedAcross.projects[0].columns[1].tickets[0].updatedAt).not.toBe(t2.updatedAt)

		const deleted = deleteTicket(movedAcross, 'p1', 'c1', 't1')
		expect(deleted.projects[0].columns[0].tickets.map((t) => t.id)).toEqual(['t3'])
	})

	it('sets, round-trips, and validates embedded binary icons on workspaces and projects', () => {
		const icon = { mimeType: 'image/webp' as const, data: 'UklGRg==' }
		const ws = makeWorkspace()
		const projId = ws.projects[0].id

		const withWsIcon = setWorkspaceIcon(ws, icon)
		expect(withWsIcon.icon).toEqual(icon)
		expect(setWorkspaceIcon(withWsIcon, { ...icon })).toBe(withWsIcon)

		const withProjIcon = setProjectIcon(withWsIcon, projId, {
			mimeType: 'image/png',
			data: 'iVBORw0KGgo=',
		})
		expect(withProjIcon.projects[0].icon).toEqual({
			mimeType: 'image/png',
			data: 'iVBORw0KGgo=',
		})
		expect(
			setProjectIcon(withProjIcon, projId, { mimeType: 'image/png', data: 'iVBORw0KGgo=' }),
		).toBe(withProjIcon)

		const roundTripped = parseWorkspaceJson(serializeWorkspace(withProjIcon))
		expect(roundTripped).toEqual(withProjIcon)

		// Clears back to null
		expect(setWorkspaceIcon(roundTripped, null).icon).toBeNull()
		expect(setProjectIcon(roundTripped, projId, null).projects[0].icon).toBeNull()

		// Rejects invalid mimeType and invalid base64
		expect(() =>
			parseWorkspaceJson(
				JSON.stringify({ ...ws, icon: { mimeType: 'image/jpeg', data: 'AQID' } }),
			),
		).toThrow(/mimeType/i)
		expect(() =>
			parseWorkspaceJson(
				JSON.stringify({ ...ws, icon: { mimeType: 'image/webp', data: 'not valid base64!' } }),
			),
		).toThrow(/base64/i)
	})

	it('duplicates a ticket immediately after the original with fresh IDs', () => {
		const source = makeTicket({
			id: 'orig-ticket',
			title: 'Launch checklist',
			description: 'Verify build',
			importance: 'high',
			labels: ['release'],
			dueDate: '2026-12-20',
			estimate: 3,
			subtasks: [{ id: 'sub-1', title: 'QA', completed: false }],
			links: [{ id: 'lnk-1', label: 'PR', url: 'https://github.com/Salint/forge' }],
			notes: [{ id: 'note-1', body: 'Ready', createdAt: '2026-12-01T00:00:00.000Z' }],
		})
		const trailing = makeTicket({ id: 'trailing-ticket', title: 'Next' })
		const ws = makeWorkspace({
			projects: [
				makeProject({
					id: 'p1',
					columns: [makeColumn({ id: 'c1', tickets: [source, trailing] })],
				}),
			],
		})

		const next = duplicateTicket(ws, 'p1', 'c1', 'orig-ticket')
		const tickets = next.projects[0].columns[0].tickets
		expect(tickets).toHaveLength(3)
		expect(tickets[0].id).toBe('orig-ticket')
		expect(tickets[1].title).toBe('Launch checklist (copy)')
		expect(tickets[1].id).not.toBe('orig-ticket')
		expect(tickets[1].subtasks[0].id).not.toBe('sub-1')
		expect(tickets[1].links[0].id).not.toBe('lnk-1')
		expect(tickets[1].notes[0].id).not.toBe('note-1')
		expect(tickets[1].importance).toBe('high')
		expect(tickets[1].labels).toEqual(['release'])
		expect(tickets[2].id).toBe('trailing-ticket')

		// Missing ticket is a referential no-op
		expect(duplicateTicket(ws, 'p1', 'c1', 'missing')).toBe(ws)
	})
})
