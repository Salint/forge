import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Layers } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { EntityIcon } from '../../src/components/EntityIcon'
import * as iconLib from '../../src/lib/icon'

describe('EntityIcon', () => {
	it('renders fallback icon and uploads compressed icon on file select', async () => {
		const encoded = { mimeType: 'image/webp' as const, data: 'AQID' }
		const processSpy = vi.spyOn(iconLib, 'processIconFile').mockResolvedValue(encoded)
		const onChangeIcon = vi.fn()

		render(
			<EntityIcon
				icon={null}
				fallback={<Layers data-testid="fallback-icon" />}
				label="workspace"
				editable
				onChangeIcon={onChangeIcon}
			/>,
		)

		expect(screen.getByTestId('fallback-icon')).toBeInTheDocument()

		const fileInput = screen.getByLabelText('workspace icon file')
		const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', { type: 'image/png' })
		fireEvent.change(fileInput, { target: { files: [file] } })

		await waitFor(() => {
			expect(processSpy).toHaveBeenCalledWith(file)
			expect(onChangeIcon).toHaveBeenCalledWith(encoded)
		})
	})

	it('renders embedded icon image, removes it, and forwards processing errors', async () => {
		const user = userEvent.setup()
		vi.spyOn(iconLib, 'processIconFile').mockRejectedValue(new Error('Invalid icon'))
		const onChangeIcon = vi.fn()
		const onError = vi.fn()

		render(
			<EntityIcon
				icon={{ mimeType: 'image/webp', data: 'AQID' }}
				fallback={<Layers />}
				label="project Core"
				editable
				onChangeIcon={onChangeIcon}
				onError={onError}
			/>,
		)

		const img = screen.getByRole('img', { name: 'project Core icon' })
		expect(img).toHaveAttribute('src', 'data:image/webp;base64,AQID')

		const fileInput = screen.getByLabelText('project Core icon file')
		fireEvent.change(fileInput, {
			target: { files: [new File(['bad'], 'bad.txt', { type: 'text/plain' })] },
		})

		await waitFor(() => {
			expect(onError).toHaveBeenCalledWith('Invalid icon')
		})

		await user.click(screen.getByRole('button', { name: 'Remove project Core icon' }))
		expect(onChangeIcon).toHaveBeenCalledWith(null)
	})
})
