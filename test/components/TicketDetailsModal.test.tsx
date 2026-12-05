import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { makeColumn, makeTicket } from '../factories'
import type { Ticket } from '../../src/types/workspace'
import { TicketDetailsModal } from '../../src/components/TicketDetailsModal'

function ControlledModalHarness({
	initialTicket,
	onClose = vi.fn(),
}: {
	initialTicket: Ticket
	onClose?: () => void
}) {
	const [ticket, setTicket] = useState(initialTicket)
	const columns = [
		makeColumn({ id: 'c1', title: 'Todo' }),
		makeColumn({ id: 'c2', title: 'In Progress' }),
	]

	return (
		<TicketDetailsModal
			projectName="Forge"
			projectLabels={['ui', 'docs']}
			ticket={ticket}
			columnId="c1"
			columns={columns}
			onClose={onClose}
			onUpdateTicket={(patch) => setTicket((prev) => ({ ...prev, ...patch }))}
			onMoveToColumn={vi.fn()}
			onDeleteTicket={vi.fn()}
		/>
	)
}

describe('TicketDetailsModal', () => {
	it('opens native dialog, edits title, switches Write/Preview/Split, and toggles checklist', async () => {
		const user = userEvent.setup()
		const onClose = vi.fn()
		const initial = makeTicket({
			title: 'Markdown task',
			description: '- [ ] First\n- [x] Second',
		})

		render(<ControlledModalHarness initialTicket={initial} onClose={onClose} />)

		expect(screen.getByText('Forge')).toBeInTheDocument()
		expect(screen.getByText('Todo', { selector: 'span' })).toBeInTheDocument()

		// Defaults to Preview when description exists
		const checkboxes = screen.getAllByRole('checkbox')
		expect(checkboxes[0]).not.toBeChecked()
		await user.click(checkboxes[0])
		expect(screen.getAllByRole('checkbox')[0]).toBeChecked()

		// Edit title and commit via Enter
		const titleInput = screen.getByRole('textbox', { name: 'Ticket title' })
		await user.clear(titleInput)
		await user.type(titleInput, 'Updated Markdown task{Enter}')
		expect(screen.getByRole('heading', { name: 'Updated Markdown task' })).toBeInTheDocument()

		// Switch to Write mode and use toolbar + smart Enter list continuation
		await user.click(screen.getByRole('button', { name: 'Write' }))
		const textarea = screen.getByPlaceholderText(/Write specs/i)
		expect(textarea).toHaveValue('- [x] First\n- [x] Second')

		await user.clear(textarea)
		await user.click(screen.getByRole('button', { name: 'Checklist' }))
		expect(textarea).toHaveValue('- [ ] ')

		await user.type(textarea, 'Step 1{Enter}Step 2{Enter}{Enter}')
		expect(textarea).toHaveValue('- [ ] Step 1\n- [ ] Step 2\n')

		await user.click(screen.getByRole('button', { name: 'Table' }))
		expect((textarea as HTMLTextAreaElement).value).toContain('| Column 1 | Column 2 |')

		// Exercise additional toolbar formatting actions
		await user.click(screen.getByRole('button', { name: 'Heading 2' }))
		expect((textarea as HTMLTextAreaElement).value).toContain('## ')
		await user.click(screen.getByRole('button', { name: 'Heading 3' }))
		await user.click(screen.getByRole('button', { name: 'Bold' }))
		expect((textarea as HTMLTextAreaElement).value).toContain('**bold**')
		await user.click(screen.getByRole('button', { name: 'Italic' }))
		await user.click(screen.getByRole('button', { name: 'Strikethrough' }))
		await user.click(screen.getByRole('button', { name: 'Bullet list' }))
		await user.click(screen.getByRole('button', { name: 'Numbered list' }))
		await user.click(screen.getByRole('button', { name: 'Inline code' }))
		await user.click(screen.getByRole('button', { name: 'Code block' }))
		await user.click(screen.getByRole('button', { name: 'Blockquote' }))
		await user.click(screen.getByRole('button', { name: 'Markdown link' }))
		expect((textarea as HTMLTextAreaElement).value).toContain('```')
		expect((textarea as HTMLTextAreaElement).value).toContain('[link text](https://)')

		// Switch to Split mode (both editor and rendered table visible)
		await user.click(screen.getByRole('button', { name: 'Split' }))
		expect(screen.getByRole('table')).toBeInTheDocument()
		expect(screen.getByPlaceholderText(/Write specs/i)).toBeInTheDocument()

		// Close button closes dialog
		await user.click(screen.getByRole('button', { name: 'Close ticket details' }))
		expect(onClose).toHaveBeenCalledTimes(1)
	})

	it('applies Cmd/Ctrl+B, I, and K Markdown formatting shortcuts in Write mode', async () => {
		const user = userEvent.setup()
		const initial = makeTicket({ title: 'Shortcuts task', description: '' })

		render(<ControlledModalHarness initialTicket={initial} />)
		const textarea = screen.getByPlaceholderText(/Write specs/i) as HTMLTextAreaElement
		await user.type(textarea, 'word')

		textarea.setSelectionRange(0, 4)
		fireEvent.keyDown(textarea, { key: 'b', ctrlKey: true })
		expect(textarea.value).toBe('**word**')

		textarea.setSelectionRange(2, 6)
		fireEvent.keyDown(textarea, { key: 'i', ctrlKey: true })
		expect(textarea.value).toBe('***word***')

		textarea.setSelectionRange(10, 10)
		fireEvent.keyDown(textarea, { key: 'k', ctrlKey: true })
		expect(textarea.value).toBe('***word***[link text](https://)')
	})
})
