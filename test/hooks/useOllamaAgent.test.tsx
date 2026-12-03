import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useOllamaAgent } from '../../src/hooks/useOllamaAgent'
import { clearOllamaCapabilitiesCache } from '../../src/lib/ollama'
import type { Workspace } from '../../src/types/workspace'
import { makeColumn, makeProject, makeTicket, makeWorkspace } from '../factories'

function createTestWorkspace(): Workspace {
	return makeWorkspace({
		id: 'ws-1',
		name: 'Agent Space',
		projects: [
			makeProject({
				id: 'proj-1',
				name: 'Product',
				columns: [
					makeColumn({
						id: 'col-todo',
						title: 'Todo',
						tickets: [makeTicket({ id: 't-1', title: 'Existing ticket' })],
					}),
					makeColumn({ id: 'col-done', title: 'Done', tickets: [] }),
				],
			}),
		],
	})
}

describe('useOllamaAgent', () => {
	const originalFetch = globalThis.fetch

	beforeEach(() => {
		localStorage.clear()
		clearOllamaCapabilitiesCache()
	})

	afterEach(() => {
		globalThis.fetch = originalFetch
		vi.restoreAllMocks()
	})

	it('loads installed models on mount and runs a multi-step tool loop that mutates workspace state', async () => {
		let workspace = createTestWorkspace()
		let activeProjectId: string | null = 'proj-1'
		const updateWorkspace = vi.fn((updater: (curr: Workspace) => Workspace) => {
			workspace = updater(workspace)
		})
		const onSelectProject = vi.fn((id: string | null) => {
			activeProjectId = id
		})

		let chatCallCount = 0
		globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
			const url = typeof input === 'string' ? input : input.toString()
			if (url.endsWith('/api/tags')) {
				return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:7b' }] }), {
					status: 200,
				})
			}
			if (url.endsWith('/api/chat')) {
				chatCallCount += 1
				if (chatCallCount === 1) {
					return new Response(
						`${JSON.stringify({
							message: {
								role: 'assistant',
								content: '',
								tool_calls: [
									{
										function: {
											name: 'create_ticket',
											arguments: { title: 'Generated task', column: 'Todo' },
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
							content: 'Created ticket **Generated task** in Todo.',
						},
					})}\n`,
					{ status: 200 },
				)
			}
			return new Response('not found', { status: 404 })
		}) as typeof fetch

		const { result, rerender } = renderHook(
			({ ws, pid }) =>
				useOllamaAgent({
					workspace: ws,
					activeProjectId: pid,
					updateWorkspace,
					onSelectProject,
				}),
			{ initialProps: { ws: workspace, pid: activeProjectId } },
		)

		await waitFor(() => {
			expect(result.current.availableModels).toEqual(['qwen2.5:7b'])
			expect(result.current.model).toBe('qwen2.5:7b')
		})

		await act(async () => {
			await result.current.sendMessage('Create a task in Todo')
		})
		rerender({ ws: workspace, pid: activeProjectId })

		expect(workspace.projects[0].columns[0].tickets.map((t) => t.title)).toContain(
			'Generated task',
		)
		expect(result.current.messages).toHaveLength(3)
		expect(result.current.messages[1].toolCalls?.[0].status).toBe('completed')
		expect(result.current.messages[2].content).toContain('Created ticket **Generated task**')
	})

	it('gates destructive tool calls with approval and respects Deny and Approve', async () => {
		let workspace = createTestWorkspace()
		const updateWorkspace = vi.fn((updater: (curr: Workspace) => Workspace) => {
			workspace = updater(workspace)
		})

		localStorage.setItem(
			'forge:ollamaAgentSettings',
			JSON.stringify({ baseUrl: 'http://localhost:11434', model: 'llama3.2' }),
		)

		let chatCallCount = 0
		globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
			const url = typeof input === 'string' ? input : input.toString()
			if (url.endsWith('/api/tags')) {
				return new Response(JSON.stringify({ models: [{ name: 'llama3.2' }] }), {
					status: 200,
				})
			}
			if (url.endsWith('/api/chat')) {
				chatCallCount += 1
				if (chatCallCount === 1 || chatCallCount === 3) {
					return new Response(
						`${JSON.stringify({
							message: {
								role: 'assistant',
								content: '',
								tool_calls: [
									{
										function: {
											name: 'delete_ticket',
											arguments: { ticketId: 't-1' },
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
							content: chatCallCount === 2 ? 'Cancelled deletion.' : 'Deleted the ticket.',
						},
					})}\n`,
					{ status: 200 },
				)
			}
			return new Response('not found', { status: 404 })
		}) as typeof fetch

		const { result } = renderHook(() =>
			useOllamaAgent({
				workspace,
				activeProjectId: 'proj-1',
				updateWorkspace,
				onSelectProject: vi.fn(),
			}),
		)

		// Send request that triggers destructive tool
		await act(async () => {
			await result.current.sendMessage('Delete ticket t-1')
		})
		expect(result.current.pendingApproval?.description).toBe(
			'Delete ticket "Existing ticket" from "Todo"',
		)
		expect(workspace.projects[0].columns[0].tickets).toHaveLength(1)

		// Deny deletion -> ticket remains intact
		await act(async () => {
			await result.current.denyPendingTool()
		})
		expect(result.current.pendingApproval).toBeNull()
		expect(workspace.projects[0].columns[0].tickets).toHaveLength(1)
		expect(result.current.messages.at(-1)?.content).toBe('Cancelled deletion.')

		// Ask again and approve -> ticket removed
		await act(async () => {
			await result.current.sendMessage('Delete ticket t-1 now')
		})
		expect(result.current.pendingApproval?.toolName).toBe('delete_ticket')

		await act(async () => {
			await result.current.approvePendingTool()
		})
		expect(result.current.pendingApproval).toBeNull()
		expect(workspace.projects[0].columns[0].tickets).toHaveLength(0)
		expect(result.current.messages.at(-1)?.content).toBe('Deleted the ticket.')
	})

	it('requires a model name and clears chat state', async () => {
		const workspace = createTestWorkspace()
		globalThis.fetch = vi
			.fn()
			.mockResolvedValue(new Response(JSON.stringify({ models: [] }), { status: 200 }))

		const { result } = renderHook(() =>
			useOllamaAgent({
				workspace,
				activeProjectId: 'proj-1',
				updateWorkspace: vi.fn(),
				onSelectProject: vi.fn(),
			}),
		)

		await act(async () => {
			await result.current.sendMessage('Hello')
		})
		expect(result.current.error).toMatch(/Specify an Ollama model name/i)

		act(() => {
			result.current.setModel('phi4')
			result.current.clearChat()
		})
		expect(result.current.model).toBe('phi4')
		expect(result.current.messages).toEqual([])
		expect(result.current.error).toBeNull()
	})

	it('streams multi-chunk assistant tokens without duplicating accumulated prefixes', async () => {
		const workspace = createTestWorkspace()
		localStorage.setItem(
			'forge:ollamaAgentSettings',
			JSON.stringify({ baseUrl: 'http://localhost:11434', model: 'llama3.2' }),
		)

		const encoder = new TextEncoder()
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(encoder.encode('{"message":{"role":"assistant","content":"Hello"}}\n'))
				controller.enqueue(encoder.encode('{"message":{"role":"assistant","content":"!"}}\n'))
				controller.enqueue(encoder.encode('{"message":{"role":"assistant","content":" How"}}\n'))
				controller.enqueue(encoder.encode('{"message":{"role":"assistant","content":" can I help?"}}\n'))
				controller.close()
			},
		})

		globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
			const url = typeof input === 'string' ? input : input.toString()
			if (url.endsWith('/api/tags')) {
				return new Response(JSON.stringify({ models: [{ name: 'llama3.2' }] }), {
					status: 200,
				})
			}
			if (url.endsWith('/api/chat')) {
				return new Response(stream, { status: 200 })
			}
			return new Response('not found', { status: 404 })
		}) as typeof fetch

		const { result } = renderHook(() =>
			useOllamaAgent({
				workspace,
				activeProjectId: 'proj-1',
				updateWorkspace: vi.fn(),
				onSelectProject: vi.fn(),
			}),
		)

		await act(async () => {
			await result.current.sendMessage('hey')
		})

		expect(result.current.messages.at(-1)?.content).toBe('Hello! How can I help?')
	})

	it('requests and streams thinking automatically when /api/show reports thinking capability', async () => {
		const workspace = createTestWorkspace()
		localStorage.setItem(
			'forge:ollamaAgentSettings',
			JSON.stringify({ baseUrl: 'http://localhost:11434', model: 'qwen3:8b' }),
		)

		const capturedChatBodies: Array<{ think?: unknown }> = []
		const encoder = new TextEncoder()
		const stream = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(
					encoder.encode('{"message":{"role":"assistant","content":"","thinking":"Checking "}}\n'),
				)
				controller.enqueue(
					encoder.encode('{"message":{"role":"assistant","content":"","thinking":"board..."}}\n'),
				)
				controller.enqueue(
					encoder.encode('{"message":{"role":"assistant","content":"Done!"}}\n'),
				)
				controller.close()
			},
		})

		globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			const url = typeof input === 'string' ? input : input.toString()
			if (url.endsWith('/api/tags')) {
				return new Response(JSON.stringify({ models: [{ name: 'qwen3:8b' }] }), {
					status: 200,
				})
			}
			if (url.endsWith('/api/show')) {
				return new Response(
					JSON.stringify({ capabilities: ['completion', 'tools', 'thinking'] }),
					{ status: 200 },
				)
			}
			if (url.endsWith('/api/chat')) {
				capturedChatBodies.push(
					JSON.parse(String(init?.body ?? '{}')) as { think?: unknown },
				)
				return new Response(stream, { status: 200 })
			}
			return new Response('not found', { status: 404 })
		}) as typeof fetch

		const { result } = renderHook(() =>
			useOllamaAgent({
				workspace,
				activeProjectId: 'proj-1',
				updateWorkspace: vi.fn(),
				onSelectProject: vi.fn(),
			}),
		)

		await act(async () => {
			await result.current.sendMessage('Inspect workspace')
		})

		expect(capturedChatBodies[0]?.think).toBe(true)
		expect(result.current.messages.at(-1)?.thinking).toBe('Checking board...')
		expect(result.current.messages.at(-1)?.content).toBe('Done!')
	})
})
