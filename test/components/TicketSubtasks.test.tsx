import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TicketSubtasks } from '../../src/components/TicketSubtasks'

describe('TicketSubtasks', () => {
	it('adds, toggles, renames, and deletes subtasks with progress summary', async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		const subtasks = [
			{ id: 's1', title: 'Write spec', completed: true },
			{ id: 's2', title: 'Build UI', completed: false },
		]

		render(<TicketSubtasks subtasks={subtasks} onChange={onChange} />)

		expect(screen.getByText('1 of 2 completed (50%)')).toBeInTheDocument()

		// Toggle second subtask
		await user.click(screen.getByRole('button', { name: 'Complete "Build UI"' }))
		expect(onChange).toHaveBeenLastCalledWith([
			{ id: 's1', title: 'Write spec', completed: true },
			{ id: 's2', title: 'Build UI', completed: true },
		])

		// Rename first subtask
		await user.click(screen.getByRole('button', { name: 'Subtask title: Write spec' }))
		const renameInput = screen.getByRole('textbox', { name: 'Subtask title' })
		await user.clear(renameInput)
		await user.type(renameInput, 'Draft spec{Enter}')
		expect(onChange).toHaveBeenLastCalledWith([
			{ id: 's1', title: 'Draft spec', completed: true },
			{ id: 's2', title: 'Build UI', completed: false },
		])

		// Delete subtask
		await user.click(screen.getByRole('button', { name: 'Delete subtask Build UI' }))
		expect(onChange).toHaveBeenLastCalledWith([
			{ id: 's1', title: 'Write spec', completed: true },
		])

		// Add subtask
		await user.type(screen.getByPlaceholderText('Add a subtask…'), 'Add tests{Enter}')
		const lastCall = onChange.mock.calls.at(-1)?.[0]
		expect(lastCall).toHaveLength(3)
		expect(lastCall[2].title).toBe('Add tests')
		expect(lastCall[2].completed).toBe(false)
	})
})
