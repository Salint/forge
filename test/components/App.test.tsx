import 'fake-indexeddb/auto'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/App'
import * as iconLib from '../../src/lib/icon'
import { deleteIndexedDbWorkspace, listIndexedDbWorkspaces } from '../../src/lib/indexeddb-store'
import { clearLastWorkspaceHandle, saveLastWorkspaceHandle } from '../../src/lib/recent-handle'
import { clearLastWorkspaceSource } from '../../src/lib/storage-source'
import { serializeWorkspace } from '../../src/lib/workspace'
import { makeColumn, makeMockFileHandle, makeProject, makeTicket, makeWorkspace } from '../factories'

vi.mock('../../src/lib/recent-handle', () => {
	let stored: FileSystemFileHandle | null = null
	return {
		saveLastWorkspaceHandle: vi.fn(async (handle: FileSystemFileHandle) => {
			stored = handle
		}),
		loadLastWorkspaceHandle: vi.fn(async () => stored),
		clearLastWorkspaceHandle: vi.fn(async () => {
			stored = null
		}),
	}
})

function setPickerApis(openFn?: unknown, saveFn?: unknown) {
	Object.defineProperty(window, 'showOpenFilePicker', {
		value: openFn,
		configurable: true,
		writable: true,
	})
	Object.defineProperty(window, 'showSaveFilePicker', {
		value: saveFn,
		configurable: true,
		writable: true,
	})
}

describe('App integration', () => {
	beforeEach(async () => {
		clearLastWorkspaceSource()
		await clearLastWorkspaceHandle()
		for (const ws of await listIndexedDbWorkspaces()) {
			await deleteIndexedDbWorkspace(ws.id)
		}
		setPickerApis(undefined, undefined)
	})

	afterEach(async () => {
		vi.restoreAllMocks()
		setPickerApis(undefined, undefined)
		clearLastWorkspaceSource()
		await clearLastWorkspaceHandle()
		for (const ws of await listIndexedDbWorkspaces()) {
			await deleteIndexedDbWorkspace(ws.id)
		}
	})

	it('supports full fallback workflow: create workspace, project, ticket, edit details, export, and close', async () => {
		const user = userEvent.setup()
		const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

		render(<App />)

		expect(
			screen.getByText(/Direct disk auto-save requires a Chromium browser/i),
		).toBeInTheDocument()

		await user.type(screen.getByLabelText(/New workspace name/i), 'Solo Studio')
		await user.click(screen.getByRole('button', { name: /Create/i }))

		expect(screen.getByText('Create your first project')).toBeInTheDocument()
		await user.type(screen.getByPlaceholderText('Project name…'), 'Launch{Enter}')

		expect(screen.getByRole('button', { name: 'Column title: Todo' })).toBeInTheDocument()

		const addTicketBtn = screen.getAllByRole('button', { name: 'Add ticket' })[0]
		await user.click(addTicketBtn)
		await user.type(screen.getByPlaceholderText('Ticket title…'), 'Draft announcement{Enter}')

		await user.click(screen.getByText('Draft announcement'))
		await user.click(screen.getByRole('button', { name: 'High' }))
		await user.selectOptions(screen.getByLabelText('Status'), screen.getAllByRole('option')[1])
		await user.click(screen.getByRole('button', { name: 'Close ticket details' }))

		expect(screen.getByText('High')).toBeInTheDocument()

		// Add second project, rename it, switch back, and delete it
		await user.click(screen.getByRole('button', { name: 'New project' }))
		await user.type(screen.getByPlaceholderText('Project name…'), 'Second{Enter}')
		await user.click(screen.getByRole('button', { name: 'Rename Second' }))
		const renameProjInput = screen.getByRole('textbox', { name: 'Project name' })
		await user.clear(renameProjInput)
		await user.type(renameProjInput, 'Second Renamed{Enter}')
		await user.click(screen.getByRole('button', { name: 'Delete Second Renamed' }))
		await user.click(screen.getByRole('button', { name: 'Confirm delete Second Renamed' }))

		// Add & delete column in remaining Launch project
		await user.click(screen.getByRole('button', { name: 'Add column' }))
		await user.type(screen.getByPlaceholderText('Column title…'), 'QA{Enter}')
		await user.click(screen.getByRole('button', { name: 'Delete column QA' }))

		// Upload workspace and project icons
		vi.spyOn(iconLib, 'processIconFile').mockResolvedValue({
			mimeType: 'image/webp',
			data: 'AQID',
		})
		fireEvent.change(screen.getByLabelText('workspace icon file'), {
			target: { files: [new File([new Uint8Array([1, 2])], 'ws.png', { type: 'image/png' })] },
		})
		await waitFor(() => {
			expect(screen.getByRole('img', { name: 'workspace icon' })).toBeInTheDocument()
		})

		fireEvent.change(screen.getAllByLabelText('project Launch icon file')[0], {
			target: { files: [new File([new Uint8Array([3, 4])], 'proj.png', { type: 'image/png' })] },
		})
		await waitFor(() => {
			expect(screen.getAllByRole('img', { name: 'project Launch icon' })).toHaveLength(2)
		})

		await user.click(screen.getByRole('button', { name: /Export \.forge\.json/i }))
		expect(clickSpy).toHaveBeenCalled()

		await user.click(screen.getByRole('button', { name: /Close workspace/i }))
		expect(screen.getByRole('button', { name: /Import \.forge\.json Workspace/i })).toBeInTheDocument()
	})

	it('auto-loads saved Chromium workspace and surfaces dismissible missing-file error', async () => {
		const user = userEvent.setup()
		const ws = makeWorkspace({
			name: 'Auto Loaded',
			projects: [
				makeProject({
					name: 'Platform',
					columns: [makeColumn({ title: 'Todo', tickets: [makeTicket({ title: 'Verify CI' })] })],
				}),
			],
		})

		const validHandle = makeMockFileHandle({
			name: 'auto.forge.json',
			initialContent: serializeWorkspace(ws),
			permission: 'granted',
		})
		await saveLastWorkspaceHandle(validHandle)
		setPickerApis(vi.fn(), vi.fn())

		const { unmount } = render(<App />)

		await waitFor(() => {
			expect(screen.getByText('Verify CI')).toBeInTheDocument()
		})
		expect(screen.getByText('auto.forge.json')).toBeInTheDocument()
		unmount()

		// Now simulate deleted file on disk
		const missingHandle = makeMockFileHandle({
			name: 'gone.forge.json',
			permission: 'granted',
			getFileError: new DOMException('missing', 'NotFoundError'),
		})
		await saveLastWorkspaceHandle(missingHandle)

		render(<App />)

		await waitFor(() => {
			expect(screen.getByText(/gone\.forge\.json.*no longer exists/i)).toBeInTheDocument()
		})

		await user.click(screen.getByRole('button', { name: 'Dismiss error' }))
		expect(screen.queryByText(/no longer exists/i)).not.toBeInTheDocument()
	})

	it('toggles Ollama AI agent via button and Ctrl+J and executes workspace tools', async () => {
		const user = userEvent.setup()
		setPickerApis(undefined, undefined)
		localStorage.clear()

		const originalFetch = globalThis.fetch
		let chatTurn = 0
		globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
			const url = typeof input === 'string' ? input : input.toString()
			if (url.endsWith('/api/tags')) {
				return new Response(JSON.stringify({ models: [{ name: 'llama3.2' }] }), {
					status: 200,
				})
			}
			if (url.endsWith('/api/chat')) {
				chatTurn += 1
				if (chatTurn === 1) {
					return new Response(
						`${JSON.stringify({
							message: {
								role: 'assistant',
								content: '',
								tool_calls: [
									{
										function: {
											name: 'create_ticket',
											arguments: {
												title: 'Agent Created Ticket',
												column: 'Todo',
												importance: 'high',
											},
										},
									},
								],
							},
						})}\n`,
						{ status: 200 },
					)
				}
				return new Response(
					`${JSON.stringify({
						message: {
							role: 'assistant',
							content: 'Added **Agent Created Ticket** to Todo.',
						},
					})}\n`,
					{ status: 200 },
				)
			}
			return new Response('not found', { status: 404 })
		}) as typeof fetch

		try {
			render(<App />)

			await waitFor(() => {
				expect(screen.getByLabelText(/New workspace name/i)).toBeInTheDocument()
			})

			await user.type(screen.getByLabelText(/New workspace name/i), 'AI Workspace')
			await user.click(screen.getByRole('button', { name: 'Create' }))

			await user.type(screen.getByPlaceholderText('Project name…'), 'App Core')
			await user.click(screen.getByRole('button', { name: 'Create' }))

			await user.click(screen.getByRole('button', { name: 'Agent' }))
			expect(screen.getByRole('complementary', { name: 'AI Agent' })).toBeInTheDocument()

			const modelInput = screen.getByLabelText('Ollama model name')
			await user.clear(modelInput)
			await user.type(modelInput, 'custom-qwen:14b')

			await user.type(
				screen.getByLabelText('Message to AI agent'),
				'Create a high-priority ticket in Todo',
			)
			await user.click(screen.getByRole('button', { name: 'Send message' }))

			await waitFor(() => {
				expect(screen.getAllByText('Agent Created Ticket').length).toBeGreaterThanOrEqual(1)
			})
			expect(
				screen.getByText(
					(_, node) =>
						node?.tagName === 'P' &&
						node.textContent === 'Added Agent Created Ticket to Todo.',
				),
			).toBeInTheDocument()

			// Toggle closed via Ctrl+J
			fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
			expect(
				screen.queryByRole('complementary', { name: 'AI Agent' }),
			).not.toBeInTheDocument()
		} finally {
			globalThis.fetch = originalFetch
		}
	})
})
