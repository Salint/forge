import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
	DEFAULT_OLLAMA_MODEL,
	DEFAULT_OLLAMA_URL,
	clearOllamaCapabilitiesCache,
	fetchOllamaModels,
	fetchOllamaThinkingOption,
	isOllamaConnectionError,
	loadAgentSettings,
	normalizeOllamaUrl,
	saveAgentSettings,
	streamOllamaChat,
} from '../../src/lib/ollama'

function makeNdjsonStream(chunks: string[]): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder()
	return new ReadableStream<Uint8Array>({
		start(controller) {
			for (const chunk of chunks) {
				controller.enqueue(encoder.encode(chunk))
			}
			controller.close()
		},
	})
}

describe('ollama client', () => {
	const originalFetch = globalThis.fetch

	beforeEach(() => {
		localStorage.clear()
		clearOllamaCapabilitiesCache()
	})

	afterEach(() => {
		globalThis.fetch = originalFetch
		vi.restoreAllMocks()
	})

	it('normalizes Ollama base URLs and rejects invalid protocols', () => {
		expect(normalizeOllamaUrl('')).toBe(DEFAULT_OLLAMA_URL)
		expect(normalizeOllamaUrl('  http://localhost:11434///  ')).toBe('http://localhost:11434')
		expect(normalizeOllamaUrl('https://ollama.internal/api')).toBe('https://ollama.internal/api')
		expect(() => normalizeOllamaUrl('not-a-url')).toThrow(/valid http/i)
		expect(() => normalizeOllamaUrl('ftp://localhost:11434')).toThrow(/http:\/\/ or https:\/\//i)
	})

	it('identifies CORS and network connection errors', () => {
		expect(isOllamaConnectionError('Could not connect to Ollama at http://localhost:11434.')).toBe(
			true,
		)
		expect(isOllamaConnectionError('Ensure OLLAMA_ORIGINS allows this site')).toBe(true)
		expect(isOllamaConnectionError('HTTP 404 model not found')).toBe(false)
	})

	it('fetches, deduplicates, and sorts installed Ollama models from /api/tags', async () => {
		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					models: [
						{ name: 'qwen2.5:7b' },
						{ name: 'llama3.2:latest' },
						{ name: 'qwen2.5:7b' },
						{ name: '' },
					],
				}),
				{ status: 200 },
			),
		)

		const models = await fetchOllamaModels('http://localhost:11434/')
		expect(globalThis.fetch).toHaveBeenCalledWith('http://localhost:11434/api/tags', {
			signal: undefined,
		})
		expect(models).toEqual(['llama3.2:latest', 'qwen2.5:7b'])
	})

	it('surfaces helpful CORS guidance when fetch rejects with TypeError', async () => {
		globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
		await expect(fetchOllamaModels('http://localhost:11434')).rejects.toThrow(/OLLAMA_ORIGINS/)
	})

	it('throws on non-OK /api/tags responses', async () => {
		globalThis.fetch = vi.fn().mockResolvedValue(new Response('bad', { status: 503 }))
		await expect(fetchOllamaModels('http://localhost:11434')).rejects.toThrow(/HTTP 503/)
	})

	it('streams NDJSON chat chunks split across boundaries and parses tool calls', async () => {
		const stream = makeNdjsonStream([
			'{"message":{"role":"assistant","content":"Hel',
			'lo "}}\n{"message":{"role":"assistant","content":"world"}}\n',
			'{"message":{"role":"assistant","content":"","tool_calls":[{"function":{"index":0,"name":"create_ticket","arguments":{"title":"Fix bug","importance":"high"}}},{"function":{"index":1,"name":"list_tickets","arguments":"{\\"column\\":\\"Todo\\"}"}}]}}\n',
		])

		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(stream, {
				status: 200,
				headers: { 'Content-Type': 'application/x-ndjson' },
			}),
		)

		const tokens: string[] = []
		const result = await streamOllamaChat({
			baseUrl: 'http://localhost:11434',
			model: 'qwen2.5:7b',
			messages: [{ role: 'user', content: 'Hi' }],
			onToken: (content) => tokens.push(content),
		})

		expect(tokens).toEqual(['Hello ', 'Hello world'])
		expect(result.role).toBe('assistant')
		expect(result.content).toBe('Hello world')
		expect(result.tool_calls).toEqual([
			{
				function: {
					index: 0,
					name: 'create_ticket',
					arguments: { title: 'Fix bug', importance: 'high' },
				},
			},
			{
				function: {
					index: 1,
					name: 'list_tickets',
					arguments: { column: 'Todo' },
				},
			},
		])
	})

	it('rejects blank models, HTTP error payloads, and NDJSON error chunks', async () => {
		await expect(
			streamOllamaChat({
				baseUrl: 'http://localhost:11434',
				model: '   ',
				messages: [{ role: 'user', content: 'Hi' }],
			}),
		).rejects.toThrow(/model name/i)

		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ error: 'model "foo" not found' }), { status: 404 }),
		)
		await expect(
			streamOllamaChat({
				baseUrl: 'http://localhost:11434',
				model: 'foo',
				messages: [{ role: 'user', content: 'Hi' }],
			}),
		).rejects.toThrow(/model "foo" not found/)

		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response('{"error":"runner died"}\n', { status: 200 }),
		)
		await expect(
			streamOllamaChat({
				baseUrl: 'http://localhost:11434',
				model: 'llama3.2',
				messages: [{ role: 'user', content: 'Hi' }],
			}),
		).rejects.toThrow(/runner died/)
	})

	it('loads and saves Ollama settings in localStorage', () => {
		expect(loadAgentSettings()).toEqual({
			baseUrl: DEFAULT_OLLAMA_URL,
			model: DEFAULT_OLLAMA_MODEL,
		})

		saveAgentSettings({
			baseUrl: 'http://127.0.0.1:11435',
			model: 'mistral:latest',
		})

		expect(loadAgentSettings()).toEqual({
			baseUrl: 'http://127.0.0.1:11435',
			model: 'mistral:latest',
		})
	})

	it('captures native message.thinking and inline <think> tags separately from final content', async () => {
		const stream = makeNdjsonStream([
			'{"message":{"role":"assistant","content":"","thinking":"Step 1: inspect "}}\n',
			'{"message":{"role":"assistant","content":"","thinking":"tickets."}}\n',
			'{"message":{"role":"assistant","content":"<think>Also check done.</think>Final answer."}}\n',
		])

		globalThis.fetch = vi.fn().mockResolvedValue(new Response(stream, { status: 200 }))

		const updates: Array<{ content: string; thinking: string }> = []
		const result = await streamOllamaChat({
			baseUrl: 'http://localhost:11434',
			model: 'qwen3:8b',
			messages: [{ role: 'user', content: 'Hi' }],
			onToken: (content, thinking) => updates.push({ content, thinking }),
		})

		expect(updates).toEqual([
			{ content: '', thinking: 'Step 1: inspect ' },
			{ content: '', thinking: 'Step 1: inspect tickets.' },
			{ content: 'Final answer.', thinking: 'Step 1: inspect tickets.\n\nAlso check done.' },
		])
		expect(result.content).toBe('Final answer.')
		expect(result.thinking).toBe('Step 1: inspect tickets.\n\nAlso check done.')
	})

	it('detects thinking capability via /api/show, caches results, and degrades gracefully', async () => {
		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ capabilities: ['completion', 'thinking'] }), {
				status: 200,
			}),
		)

		expect(await fetchOllamaThinkingOption('http://localhost:11434', 'qwen3:8b')).toBe(true)
		expect(await fetchOllamaThinkingOption('http://localhost:11434/', 'qwen3:8b')).toBe(true)
		expect(globalThis.fetch).toHaveBeenCalledTimes(1)

		clearOllamaCapabilitiesCache()
		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					capabilities: ['completion', 'thinking'],
					thinking: { values: ['low', 'medium', 'high'] },
				}),
				{ status: 200 },
			),
		)
		expect(await fetchOllamaThinkingOption('http://localhost:11434', 'gpt-oss:20b')).toBe(
			'medium',
		)

		clearOllamaCapabilitiesCache()
		globalThis.fetch = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ capabilities: ['completion', 'tools'] }), { status: 200 }),
		)
		expect(
			await fetchOllamaThinkingOption('http://localhost:11434', 'llama3.2'),
		).toBeUndefined()

		globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
		expect(
			await fetchOllamaThinkingOption('http://localhost:11434', 'offline-model'),
		).toBeUndefined()
	})
})
