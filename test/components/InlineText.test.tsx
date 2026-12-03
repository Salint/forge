import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { InlineText } from '../../src/components/InlineText'

describe('InlineText', () => {
	it('enters edit mode on click and commits trimmed text on Enter', async () => {
		const user = userEvent.setup()
		const onCommit = vi.fn()

		render(<InlineText value="Initial" onCommit={onCommit} ariaLabel="Project name" />)

		await user.click(screen.getByRole('button', { name: 'Project name: Initial' }))
		const input = screen.getByRole('textbox', { name: 'Project name' })
		await user.clear(input)
		await user.type(input, '  Updated  {Enter}')

		expect(onCommit).toHaveBeenCalledWith('Updated')
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
	})

	it('cancels on Escape and skips commit when empty or unchanged', async () => {
		const user = userEvent.setup()
		const onCommit = vi.fn()

		render(<InlineText value="Original" onCommit={onCommit} ariaLabel="Title" />)

		await user.click(screen.getByRole('button', { name: 'Title: Original' }))
		const input = screen.getByRole('textbox', { name: 'Title' })
		await user.clear(input)
		await user.type(input, 'Temporary{Escape}')

		expect(onCommit).not.toHaveBeenCalled()
		expect(screen.getByRole('button', { name: 'Title: Original' })).toBeInTheDocument()

		// Blur with whitespace does not commit
		await user.click(screen.getByRole('button', { name: 'Title: Original' }))
		const input2 = screen.getByRole('textbox', { name: 'Title' })
		await user.clear(input2)
		await user.type(input2, '   ')
		await user.tab()
		expect(onCommit).not.toHaveBeenCalled()
	})

	it('supports controlled editing prop and multiline mode', async () => {
		const user = userEvent.setup()
		const onCommit = vi.fn()
		const onEditingChange = vi.fn()

		const { rerender } = render(
			<InlineText
				value="Long title"
				multiline
				editing={false}
				onEditingChange={onEditingChange}
				onCommit={onCommit}
				ariaLabel="Ticket title"
			/>,
		)

		const button = screen.getByRole('button', { name: 'Ticket title: Long title' })
		expect(button.className).toContain('whitespace-normal')
		await user.click(button)
		expect(onEditingChange).toHaveBeenCalledWith(true)

		rerender(
			<InlineText
				value="Long title"
				multiline
				editing
				onEditingChange={onEditingChange}
				onCommit={onCommit}
				ariaLabel="Ticket title"
			/>,
		)
		const input = screen.getByRole('textbox', { name: 'Ticket title' })
		await user.clear(input)
		await user.type(input, 'Edited{Enter}')
		expect(onCommit).toHaveBeenCalledWith('Edited')
		expect(onEditingChange).toHaveBeenCalledWith(false)
	})
})
