import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeColumn, makeProject, makeTicket } from '../factories'
import { KanbanBoard } from '../../src/components/KanbanBoard'

function createDataTransfer() {
	const store: Record<string, string> = {}
	return {
		effectAllowed: 'all',
		dropEffect: 'move',
		setData: (type: string, val: string) => {
			store[type] = val
		},
		getData: (type: string) => store[type] ?? '',
	}
}

describe('KanbanBoard', () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true })
		vi.setSystemTime(new Date(2026, 11, 3, 12, 0, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	it('renders empty state and creates first project', async () => {
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
		const onCreateProject = vi.fn()

		render(
			<KanbanBoard
				project={null}
				hasAnyProjects={false}
				onOpenMobileSidebar={vi.fn()}
				onCreateProject={onCreateProject}
				onRenameProject={vi.fn()}
				onAddColumn={vi.fn()}
				onRenameColumn={vi.fn()}
				onDeleteColumn={vi.fn()}
				onReorderColumn={vi.fn()}
				onAddTicket={vi.fn()}
				onUpdateTicket={vi.fn()}
				onDeleteTicket={vi.fn()}
				onMoveTicket={vi.fn()}
			/>,
		)

		expect(screen.getByText('Create your first project')).toBeInTheDocument()
		await user.type(screen.getByPlaceholderText('Project name…'), 'Roadmap{Enter}')
		expect(onCreateProject).toHaveBeenCalledWith('Roadmap')
	})

	it('supports column CRUD, ticket metadata badges, modal opening, drag-and-drop, and Alt+Arrow reordering', async () => {
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
		const richTicket = makeTicket({
			id: 't1',
			title: 'Ship auth',
			description: 'Markdown spec',
			importance: 'high',
			labels: ['auth', 'backend', 'security', 'extra'],
			dueDate: '2026-12-01',
			estimate: 3,
			subtasks: [
				{ id: 's1', title: 'Tokens', completed: true },
				{ id: 's2', title: 'Tests', completed: false },
			],
			links: [{ id: 'l1', label: 'PR', url: 'https://github.com/salint/forge' }],
			notes: [{ id: 'n1', body: 'Progress', createdAt: '2026-12-01T12:00:00.000Z' }],
		})
		const simpleTicket = makeTicket({ id: 't2', title: 'Polish UI' })

		const project = makeProject({
			id: 'p1',
			name: 'Core',
			columns: [
				makeColumn({ id: 'c1', title: 'Todo', tickets: [richTicket, simpleTicket] }),
				makeColumn({ id: 'c2', title: 'Done', tickets: [] }),
			],
		})

		const onAddColumn = vi.fn()
		const onRenameColumn = vi.fn()
		const onDeleteColumn = vi.fn()
		const onReorderColumn = vi.fn()
		const onAddTicket = vi.fn()
		const onUpdateTicket = vi.fn()
		const onDeleteTicket = vi.fn()
		const onMoveTicket = vi.fn()

		render(
			<KanbanBoard
				project={project}
				hasAnyProjects
				onOpenMobileSidebar={vi.fn()}
				onCreateProject={vi.fn()}
				onRenameProject={vi.fn()}
				onAddColumn={onAddColumn}
				onRenameColumn={onRenameColumn}
				onDeleteColumn={onDeleteColumn}
				onReorderColumn={onReorderColumn}
				onAddTicket={onAddTicket}
				onUpdateTicket={onUpdateTicket}
				onDeleteTicket={onDeleteTicket}
				onMoveTicket={onMoveTicket}
			/>,
		)

		// Rich ticket metadata badges
		expect(screen.getByText('High')).toBeInTheDocument()
		expect(screen.getByText('auth')).toBeInTheDocument()
		expect(screen.getByText('+1')).toBeInTheDocument()
		expect(screen.getByText('3pt')).toBeInTheDocument()
		expect(screen.getByText('1/2')).toBeInTheDocument()

		// Add column
		await user.click(screen.getByRole('button', { name: 'Add column' }))
		await user.type(screen.getByPlaceholderText('Column title…'), 'Review{Enter}')
		expect(onAddColumn).toHaveBeenCalledWith('p1', 'Review')

		// Delete empty column immediately
		await user.click(screen.getByRole('button', { name: 'Delete column Done' }))
		expect(onDeleteColumn).toHaveBeenCalledWith('p1', 'c2')

		// Non-empty column requires confirmation
		await user.click(screen.getByRole('button', { name: 'Delete column Todo' }))
		expect(onDeleteColumn).not.toHaveBeenCalledWith('p1', 'c1')
		await user.click(screen.getByRole('button', { name: 'Confirm delete column Todo' }))
		expect(onDeleteColumn).toHaveBeenCalledWith('p1', 'c1')

		// Add ticket to Done column
		const addTicketButtons = screen.getAllByRole('button', { name: 'Add ticket' })
		await user.click(addTicketButtons[1])
		await user.type(screen.getByPlaceholderText('Ticket title…'), 'Write docs{Enter}')
		expect(onAddTicket).toHaveBeenCalledWith('p1', 'c2', 'Write docs')

		// Alt+ArrowRight moves ticket from Todo -> Done
		const handleBtn = screen.getByRole('button', {
			name: /Reorder ticket Ship auth/i,
		})
		handleBtn.focus()
		await user.keyboard('{Alt>}{ArrowRight}{/Alt}')
		expect(onMoveTicket).toHaveBeenCalledWith('p1', 'c1', 't1', 'c2', 0)

		// Drag-and-drop ticket t2 into Done column
		const card = screen.getByText('Polish UI').closest('article')!
		const doneSection = screen.getByRole('button', { name: 'Column title: Done' }).closest('section')!
		const dt = createDataTransfer()

		fireEvent.dragStart(card, { dataTransfer: dt })
		fireEvent.dragOver(doneSection, { dataTransfer: dt })
		fireEvent.drop(doneSection, { dataTransfer: dt })
		expect(onMoveTicket).toHaveBeenCalledWith('p1', 'c1', 't2', 'c2', 0)

		// Drag-and-drop column Todo after Done
		const colHandle = screen.getByRole('button', { name: 'Reorder column Todo' })
		vi.spyOn(doneSection, 'getBoundingClientRect').mockReturnValue({
			left: 300,
			right: 600,
			top: 0,
			bottom: 400,
			width: 300,
			height: 400,
			x: 300,
			y: 0,
			toJSON: () => ({}),
		})
		const colDt = createDataTransfer()
		fireEvent.dragStart(colHandle, { dataTransfer: colDt })
		fireEvent.dragOver(doneSection, { dataTransfer: colDt, clientX: 550 })
		fireEvent.drop(doneSection, { dataTransfer: colDt })
		expect(onReorderColumn).toHaveBeenCalledWith('p1', 'c1', 1)

		// Click ticket card to open TicketDetailsModal and update importance
		await user.click(screen.getByText('Ship auth'))
		expect(screen.getByRole('button', { name: 'Close ticket details' })).toBeInTheDocument()
		await user.click(screen.getByRole('button', { name: 'Urgent' }))
		expect(onUpdateTicket).toHaveBeenCalledWith('p1', 'c1', 't1', { importance: 'urgent' })
	})

	it('filters tickets by title, label, or importance via quick search and "/" shortcut', async () => {
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
		const project = makeProject({
			id: 'p1',
			name: 'Core',
			columns: [
				makeColumn({
					id: 'c1',
					title: 'Todo',
					tickets: [
						makeTicket({ id: 't1', title: 'Fix billing', labels: ['payments'], importance: 'urgent' }),
						makeTicket({ id: 't2', title: 'Refactor header', labels: ['ui'], importance: 'low' }),
					],
				}),
			],
		})

		render(
			<KanbanBoard
				project={project}
				hasAnyProjects
				onOpenMobileSidebar={vi.fn()}
				onCreateProject={vi.fn()}
				onRenameProject={vi.fn()}
				onAddColumn={vi.fn()}
				onRenameColumn={vi.fn()}
				onDeleteColumn={vi.fn()}
				onReorderColumn={vi.fn()}
				onAddTicket={vi.fn()}
				onUpdateTicket={vi.fn()}
				onDeleteTicket={vi.fn()}
				onMoveTicket={vi.fn()}
			/>,
		)

		await user.keyboard('/')
		const filterInput = screen.getByLabelText('Filter tickets')
		expect(filterInput).toHaveFocus()

		await user.type(filterInput, 'payments')
		expect(screen.getByText('Fix billing')).toBeInTheDocument()
		expect(screen.queryByText('Refactor header')).not.toBeInTheDocument()
		expect(screen.getByText('1/2')).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Clear filter' }))
		expect(screen.getByText('Refactor header')).toBeInTheDocument()
	})

	it('collapses and expands a column while preserving drag-and-drop targets', async () => {
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
		const onMoveTicket = vi.fn()
		const project = makeProject({
			id: 'p1',
			name: 'Core',
			columns: [
				makeColumn({
					id: 'c1',
					title: 'Todo',
					tickets: [makeTicket({ id: 't1', title: 'Task A' })],
				}),
				makeColumn({
					id: 'c2',
					title: 'Done',
					tickets: [makeTicket({ id: 't2', title: 'Completed task' })],
				}),
			],
		})

		render(
			<KanbanBoard
				project={project}
				hasAnyProjects
				onOpenMobileSidebar={vi.fn()}
				onCreateProject={vi.fn()}
				onRenameProject={vi.fn()}
				onAddColumn={vi.fn()}
				onRenameColumn={vi.fn()}
				onDeleteColumn={vi.fn()}
				onReorderColumn={vi.fn()}
				onAddTicket={vi.fn()}
				onUpdateTicket={vi.fn()}
				onDeleteTicket={vi.fn()}
				onMoveTicket={onMoveTicket}
			/>,
		)

		await user.click(screen.getByRole('button', { name: 'Collapse column Done' }))
		expect(screen.queryByText('Completed task')).not.toBeInTheDocument()
		const expandBtn = screen.getByRole('button', { name: 'Expand column Done' })
		expect(expandBtn).toBeInTheDocument()

		// Can still drop a ticket onto the collapsed column
		const card = screen.getByText('Task A').closest('article')!
		const collapsedSection = expandBtn.closest('section')!
		const dt = createDataTransfer()
		fireEvent.dragStart(card, { dataTransfer: dt })
		fireEvent.dragOver(collapsedSection, { dataTransfer: dt })
		fireEvent.drop(collapsedSection, { dataTransfer: dt })
		expect(onMoveTicket).toHaveBeenCalledWith('p1', 'c1', 't1', 'c2', 1)

		await user.click(expandBtn)
		expect(screen.getByText('Completed task')).toBeInTheDocument()
	})
})
