import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MarkdownContent } from '../../src/components/MarkdownContent'

describe('MarkdownContent', () => {
	it('renders GFM elements including headings, lists, links, tables, and code', () => {
		const md = [
			'## Spec',
			'',
			'- Bullet one',
			'1. Ordered one',
			'',
			'> Note quote',
			'',
			'`inline`',
			'',
			'[Forge](https://github.com/salint/forge)',
			'',
			'| Key | Val |',
			'| --- | --- |',
			'| A | B |',
		].join('\n')

		render(<MarkdownContent source={md} />)

		expect(screen.getByRole('heading', { level: 2, name: 'Spec' })).toBeInTheDocument()
		expect(screen.getByText('Bullet one')).toBeInTheDocument()
		expect(screen.getByText('Ordered one')).toBeInTheDocument()
		expect(screen.getByText('Note quote')).toBeInTheDocument()
		expect(screen.getByText('inline')).toBeInTheDocument()

		const link = screen.getByRole('link', { name: 'Forge' })
		expect(link).toHaveAttribute('target', '_blank')
		expect(link).toHaveAttribute('rel', 'noreferrer noopener')

		expect(screen.getByRole('table')).toBeInTheDocument()
	})

	it('toggles task list checkboxes via onToggleTaskLine', async () => {
		const user = userEvent.setup()
		const onToggleTaskLine = vi.fn()
		const md = ['- [ ] Unchecked', '- [x] Checked'].join('\n')

		render(<MarkdownContent source={md} onToggleTaskLine={onToggleTaskLine} />)

		const checkboxes = screen.getAllByRole('checkbox')
		expect(checkboxes).toHaveLength(2)
		expect(checkboxes[0]).not.toBeChecked()
		expect(checkboxes[1]).toBeChecked()

		await user.click(checkboxes[0])
		expect(onToggleTaskLine).toHaveBeenCalledWith(1)
	})
})
