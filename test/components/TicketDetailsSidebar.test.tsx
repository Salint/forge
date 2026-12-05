import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeColumn, makeTicket } from '../factories'
import { TicketDetailsSidebar } from '../../src/components/TicketDetailsSidebar'

describe('TicketDetailsSidebar', () => {
	beforeEach(() => {
		vi.useFakeTimers({ shouldAdvanceTime: true })
		vi.setSystemTime(new Date(2026, 11, 3, 12, 0, 0))
	})

	afterEach(() => {
		vi.useRealTimers()
		vi.restoreAllMocks()
	})

	it('updates status, importance, due date, estimate, labels, links, copy ID, and delete', async () => {
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
		const writeText = vi.fn(async () => undefined)
		Object.defineProperty(navigator, 'clipboard', {
			value: { writeText },
			configurable: true,
		})

		const ticket = makeTicket({
			id: 'abcdef12-3456-7890-abcd-ef1234567890',
			dueDate: '2026-12-01',
			labels: ['bug'],
			links: [{ id: 'l1', label: 'Docs', url: 'https://example.com' }],
		})
		const columns = [
			makeColumn({ id: 'c1', title: 'Todo' }),
			makeColumn({ id: 'c2', title: 'Done' }),
		]
		const onUpdateTicket = vi.fn()
		const onMoveToColumn = vi.fn()
		const onDuplicateTicket = vi.fn()
		const onDeleteTicket = vi.fn()

		render(
			<TicketDetailsSidebar
				ticket={ticket}
				columnId="c1"
				columns={columns}
				projectLabels={['bug', 'ui', 'backend']}
				onUpdateTicket={onUpdateTicket}
				onMoveToColumn={onMoveToColumn}
				onDuplicateTicket={onDuplicateTicket}
				onDeleteTicket={onDeleteTicket}
			/>,
		)

		expect(screen.getByText('Overdue')).toBeInTheDocument()

		// Status switch
		await user.selectOptions(screen.getByLabelText('Status'), 'c2')
		expect(onMoveToColumn).toHaveBeenCalledWith('c2')

		// Importance
		await user.click(screen.getByRole('button', { name: 'Urgent' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ importance: 'urgent' })

		// Due date presets & clear
		await user.click(screen.getByRole('button', { name: 'Today' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ dueDate: '2026-12-03' })
		await user.click(screen.getByRole('button', { name: 'Tomorrow' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ dueDate: '2026-12-04' })
		await user.click(screen.getByRole('button', { name: 'Clear' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ dueDate: null })

		// Estimate preset
		await user.click(screen.getByRole('button', { name: '5' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ estimate: 5 })

		// Labels: remove, add custom, click suggestion
		await user.click(screen.getByRole('button', { name: 'Remove label bug' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ labels: [] })

		await user.type(screen.getByPlaceholderText('Add label…'), 'perf{Enter}')
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ labels: ['bug', 'perf'] })

		await user.click(screen.getByRole('button', { name: '+ ui' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ labels: ['bug', 'ui'] })

		// Links: validation error + valid link + remove link
		await user.click(screen.getByRole('button', { name: 'Add link' }))
		const urlInput = screen.getByPlaceholderText('https://github.com/...')
		await user.type(urlInput, 'ftp://bad.example')
		fireEvent.submit(urlInput.closest('form')!)
		expect(screen.getByText(/valid http:\/\/ or https:\/\//i)).toBeInTheDocument()

		await user.clear(urlInput)
		await user.type(urlInput, 'https://github.com/salint/forge')
		await user.type(screen.getByPlaceholderText('Label (optional)'), 'GitHub')
		await user.click(screen.getByRole('button', { name: 'Save' }))
		const linksPatch = onUpdateTicket.mock.calls.at(-1)?.[0]
		expect(linksPatch.links).toHaveLength(2)
		expect(linksPatch.links[1]).toMatchObject({
			label: 'GitHub',
			url: 'https://github.com/salint/forge',
		})

		await user.click(screen.getByRole('button', { name: 'Remove link Docs' }))
		expect(onUpdateTicket).toHaveBeenLastCalledWith({ links: [] })

		// Copy ID
		await user.click(screen.getByRole('button', { name: 'abcdef12' }))
		expect(writeText).toHaveBeenCalledWith(ticket.id)

		// Duplicate ticket
		await user.click(screen.getByRole('button', { name: 'Duplicate ticket' }))
		expect(onDuplicateTicket).toHaveBeenCalledTimes(1)
		expect(screen.getByText('Duplicated')).toBeInTheDocument()

		// 2-step delete confirmation
		await user.click(screen.getByRole('button', { name: 'Delete ticket' }))
		await user.click(screen.getByRole('button', { name: 'Confirm delete ticket' }))
		expect(onDeleteTicket).toHaveBeenCalledTimes(1)
	})
})
