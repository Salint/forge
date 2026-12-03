import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { makeColumn, makeProject, makeTicket, makeWorkspace } from '../factories'
import { WorkspaceSidebar } from '../../src/components/WorkspaceSidebar'

describe('WorkspaceSidebar', () => {
	it('displays workspace metadata, projects, and handles project CRUD + file actions', async () => {
		const user = userEvent.setup()
		const projA = makeProject({
			id: 'p-a',
			name: 'Alpha',
			columns: [makeColumn({ tickets: [makeTicket(), makeTicket({ id: 't-2' })] })],
		})
		const projB = makeProject({ id: 'p-b', name: 'Beta', columns: [] })
		const ws = makeWorkspace({ name: 'Personal', projects: [projA, projB] })

		const onSelectProject = vi.fn()
		const onRenameWorkspace = vi.fn()
		const onAddProject = vi.fn()
		const onRenameProject = vi.fn()
		const onDeleteProject = vi.fn()
		const onOpenWorkspace = vi.fn()
		const onExportWorkspace = vi.fn()
		const onCloseWorkspace = vi.fn()

		render(
			<WorkspaceSidebar
				workspace={ws}
				activeProjectId="p-a"
				fileName="personal.forge.json"
				hasFileHandle
				saveStatus="saved"
				isSupported
				onSelectProject={onSelectProject}
				onRenameWorkspace={onRenameWorkspace}
				onAddProject={onAddProject}
				onRenameProject={onRenameProject}
				onDeleteProject={onDeleteProject}
				onOpenWorkspace={onOpenWorkspace}
				onExportWorkspace={onExportWorkspace}
				onCloseWorkspace={onCloseWorkspace}
			/>,
		)

		expect(screen.getByText('personal.forge.json')).toBeInTheDocument()
		expect(screen.getByText('Saved')).toBeInTheDocument()
		expect(screen.getByText('2')).toBeInTheDocument()

		// Select second project
		await user.click(screen.getByRole('button', { name: 'Beta' }))
		expect(onSelectProject).toHaveBeenCalledWith('p-b')

		// Create new project
		await user.click(screen.getByRole('button', { name: 'New project' }))
		await user.type(screen.getByPlaceholderText('Project name…'), 'Gamma{Enter}')
		expect(onAddProject).toHaveBeenCalledWith('Gamma')

		// Rename project
		await user.click(screen.getByRole('button', { name: 'Rename Alpha' }))
		const projInput = screen.getByRole('textbox', { name: 'Project name' })
		await user.clear(projInput)
		await user.type(projInput, 'Alpha Two{Enter}')
		expect(onRenameProject).toHaveBeenCalledWith('p-a', 'Alpha Two')

		// 2-step delete project
		await user.click(screen.getByRole('button', { name: 'Delete Beta' }))
		await user.click(screen.getByRole('button', { name: 'Confirm delete Beta' }))
		expect(onDeleteProject).toHaveBeenCalledWith('p-b')

		// Rename workspace
		await user.click(screen.getByRole('button', { name: 'Workspace name: Personal' }))
		const wsInput = screen.getByRole('textbox', { name: 'Workspace name' })
		await user.clear(wsInput)
		await user.type(wsInput, 'Studio{Enter}')
		expect(onRenameWorkspace).toHaveBeenCalledWith('Studio')

		// Footer buttons
		await user.click(screen.getByRole('button', { name: /Open \.forge\.json file/i }))
		await user.click(screen.getByRole('button', { name: /Export \.forge\.json/i }))
		await user.click(screen.getByRole('button', { name: /Close workspace/i }))
		expect(onOpenWorkspace).toHaveBeenCalled()
		expect(onExportWorkspace).toHaveBeenCalled()
		expect(onCloseWorkspace).toHaveBeenCalled()

		const githubLink = screen.getByRole('link', { name: 'View Forge on GitHub' })
		expect(githubLink).toHaveAttribute('href', 'https://github.com/Salint/forge')
		expect(githubLink).toHaveAttribute('target', '_blank')
	})

	it('renders save status variants and IndexedDB storage mode actions', async () => {
		const user = userEvent.setup()
		const ws = makeWorkspace({ projects: [] })
		const onSaveToDiskFile = vi.fn()
		const onSaveToIndexedDb = vi.fn()
		const baseProps = {
			workspace: ws,
			activeProjectId: null,
			fileName: null,
			hasFileHandle: true,
			isSupported: true,
			onSelectProject: vi.fn(),
			onRenameWorkspace: vi.fn(),
			onAddProject: vi.fn(),
			onRenameProject: vi.fn(),
			onDeleteProject: vi.fn(),
			onOpenWorkspace: vi.fn(),
			onExportWorkspace: vi.fn(),
			onSaveToIndexedDb,
			onSaveToDiskFile,
			onCloseWorkspace: vi.fn(),
		}

		const { rerender } = render(<WorkspaceSidebar {...baseProps} saveStatus="saving" />)
		expect(screen.getByText('Saving…')).toBeInTheDocument()
		await user.click(screen.getByRole('button', { name: /Save to IndexedDB/i }))
		expect(onSaveToIndexedDb).toHaveBeenCalled()

		rerender(<WorkspaceSidebar {...baseProps} saveStatus="error" />)
		expect(screen.getByText('Save failed')).toBeInTheDocument()

		rerender(<WorkspaceSidebar {...baseProps} hasFileHandle={false} saveStatus="pending" />)
		expect(screen.getByText('In-memory')).toBeInTheDocument()

		rerender(
			<WorkspaceSidebar
				{...baseProps}
				storageMode="indexeddb"
				hasFileHandle={false}
				saveStatus="saved"
			/>,
		)
		expect(screen.getByText('Browser (IndexedDB)')).toBeInTheDocument()
		expect(screen.getByText('Saved')).toBeInTheDocument()
		await user.click(screen.getByRole('button', { name: /Save as \.forge\.json/i }))
		expect(onSaveToDiskFile).toHaveBeenCalled()
	})
})
