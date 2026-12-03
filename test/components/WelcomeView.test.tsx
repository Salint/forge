import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { WelcomeView } from '../../src/components/WelcomeView'
import { makeWorkspace } from '../factories'

describe('WelcomeView', () => {
	it('renders Chromium open label and creates a workspace in file or IndexedDB mode', async () => {
		const user = userEvent.setup()
		const onOpenWorkspace = vi.fn()
		const onCreateWorkspace = vi.fn(async () => undefined)

		render(
			<WelcomeView
				isSupported
				pendingFileName={null}
				onResumeLastWorkspace={vi.fn()}
				onDismissLastWorkspace={vi.fn()}
				onOpenWorkspace={onOpenWorkspace}
				onCreateWorkspace={onCreateWorkspace}
			/>,
		)

		const githubLink = screen.getByRole('link', { name: 'View Forge on GitHub' })
		expect(githubLink).toHaveAttribute('href', 'https://github.com/Salint/forge')
		expect(githubLink).toHaveAttribute('target', '_blank')
		expect(githubLink).toHaveAttribute('rel', 'noreferrer noopener')

		await user.click(screen.getByRole('button', { name: /Open \.forge\.json Workspace/i }))
		expect(onOpenWorkspace).toHaveBeenCalledTimes(1)

		const createBtn = screen.getByRole('button', { name: /Create/i })
		expect(createBtn).toBeDisabled()

		await user.type(screen.getByLabelText(/New workspace name/i), 'My Workspace')
		expect(createBtn).toBeEnabled()
		await user.click(createBtn)
		expect(onCreateWorkspace).toHaveBeenCalledWith('My Workspace', 'file')

		// Switch storage target to Browser (IndexedDB)
		await user.click(screen.getByRole('button', { name: /Browser \(IndexedDB\)/i }))
		await user.type(screen.getByLabelText(/New workspace name/i), 'Browser WS')
		await user.click(createBtn)
		expect(onCreateWorkspace).toHaveBeenCalledWith('Browser WS', 'indexeddb')
	})

	it('shows fallback import label, pending file card, and IndexedDB workspaces list', async () => {
		const user = userEvent.setup()
		const onResume = vi.fn()
		const onDismiss = vi.fn()
		const onOpenIdb = vi.fn()
		const onDeleteIdb = vi.fn()
		const idbWs = makeWorkspace({ id: 'ws-idb', name: 'Local Browser WS' })

		render(
			<WelcomeView
				isSupported={false}
				pendingFileName="work.forge.json"
				indexedDbWorkspaces={[idbWs]}
				onOpenIndexedDbWorkspace={onOpenIdb}
				onDeleteIndexedDbWorkspace={onDeleteIdb}
				onResumeLastWorkspace={onResume}
				onDismissLastWorkspace={onDismiss}
				onOpenWorkspace={vi.fn()}
				onCreateWorkspace={vi.fn(async () => undefined)}
			/>,
		)

		expect(screen.getByRole('button', { name: /Import \.forge\.json Workspace/i })).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: /^Local Browser WS/i }))
		expect(onOpenIdb).toHaveBeenCalledWith('ws-idb')

		await user.click(screen.getByRole('button', { name: 'Delete browser workspace Local Browser WS' }))
		await user.click(
			screen.getByRole('button', { name: 'Confirm delete browser workspace Local Browser WS' }),
		)
		expect(onDeleteIdb).toHaveBeenCalledWith('ws-idb')

		await user.click(screen.getByRole('button', { name: /Reopen work\.forge\.json/i }))
		expect(onResume).toHaveBeenCalledTimes(1)

		await user.click(screen.getByRole('button', { name: 'Forget work.forge.json' }))
		expect(onDismiss).toHaveBeenCalledTimes(1)
	})
})
