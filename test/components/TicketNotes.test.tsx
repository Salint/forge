import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TicketNotes } from '../../src/components/TicketNotes'

describe('TicketNotes', () => {
	it('renders Markdown notes, adds via button or Ctrl+Enter, and deletes notes', async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		const notes = [
			{ id: 'n1', body: '- First update', createdAt: '2026-12-01T12:00:00.000Z' },
		]

		render(<TicketNotes notes={notes} onChange={onChange} />)

		expect(screen.getByText('1')).toBeInTheDocument()
		expect(screen.getByText('First update')).toBeInTheDocument()

		const textarea = screen.getByPlaceholderText(/Add a progress note/i)
		await user.type(textarea, 'Second update')
		await user.click(screen.getByRole('button', { name: /Add note/i }))

		const addedCall = onChange.mock.calls.at(-1)?.[0]
		expect(addedCall).toHaveLength(2)
		expect(addedCall[1].body).toBe('Second update')

		// Submit via Ctrl+Enter
		await user.type(textarea, 'Quick shortcut{Control>}{Enter}{/Control}')
		const shortcutCall = onChange.mock.calls.at(-1)?.[0]
		expect(shortcutCall[1].body).toBe('Quick shortcut')

		// Delete existing note
		await user.click(screen.getByRole('button', { name: 'Delete note' }))
		expect(onChange).toHaveBeenLastCalledWith([])
	})
})
