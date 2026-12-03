export const DEFAULT_OLLAMA_URL = 'http://localhost:11434'
export const DEFAULT_OLLAMA_MODEL = ''

const AGENT_SETTINGS_KEY = 'forge:ollamaAgentSettings'

export interface OllamaToolCall {
	function: {
		index?: number
		name: string
		arguments: Record<string, unknown>
	}
}

export interface OllamaChatMessage {
	role: 'system' | 'user' | 'assistant' | 'tool'
	content: string
	thinking?: string
	tool_calls?: OllamaToolCall[]
	tool_name?: string
}

export interface OllamaToolDefinition {
	type: 'function'
	function: {
		name: string
		description: string
		parameters: {
			type: 'object'
			properties: Record<string, unknown>
			required?: string[]
		}
	}
}

export interface AgentSettings {
	baseUrl: string
	model: string
}

export type OllamaThinkingOption = boolean | 'low' | 'medium' | 'high' | 'max'

const THINKING_LEVEL_OPTIONS = ['low', 'medium', 'high', 'max'] as const
const modelThinkingCache = new Map<string, OllamaThinkingOption | null>()

export function clearOllamaCapabilitiesCache(): void {
	modelThinkingCache.clear()
}

function resolveThinkingOptionFromShowPayload(payload: {
	capabilities?: unknown
	thinking?: unknown
}): OllamaThinkingOption | null {
	const capabilities = Array.isArray(payload.capabilities)
		? payload.capabilities.filter((item): item is string => typeof item === 'string')
		: []

	const thinkingMeta = payload.thinking
	if (typeof thinkingMeta === 'object' && thinkingMeta !== null) {
		const record = thinkingMeta as { values?: unknown }
		if (Array.isArray(record.values)) {
			if (record.values.includes(true)) {
				return true
			}
			const stringLevels = record.values.filter(
				(value): value is (typeof THINKING_LEVEL_OPTIONS)[number] =>
					typeof value === 'string' &&
					(THINKING_LEVEL_OPTIONS as readonly string[]).includes(value),
			)
			if (stringLevels.includes('medium')) {
				return 'medium'
			}
			if (stringLevels.length > 0) {
				return stringLevels[0]
			}
		}
	}

	if (thinkingMeta === true || capabilities.includes('thinking')) {
		return true
	}

	return null
}

export async function fetchOllamaThinkingOption(
	baseUrl: string,
	model: string,
	signal?: AbortSignal,
): Promise<OllamaThinkingOption | undefined> {
	const trimmedModel = model.trim()
	if (!trimmedModel) {
		return undefined
	}

	const normalized = normalizeOllamaUrl(baseUrl)
	const cacheKey = `${normalized}::${trimmedModel}`
	if (modelThinkingCache.has(cacheKey)) {
		const cached = modelThinkingCache.get(cacheKey)
		return cached === null ? undefined : cached
	}

	let response: Response
	try {
		response = await fetch(`${normalized}/api/show`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ model: trimmedModel }),
			signal,
		})
	} catch (err) {
		if (err instanceof DOMException && err.name === 'AbortError') {
			throw err
		}
		return undefined
	}

	if (!response.ok) {
		return undefined
	}

	try {
		const payload = (await response.json()) as {
			capabilities?: unknown
			thinking?: unknown
		}
		const resolved = resolveThinkingOptionFromShowPayload(payload)
		modelThinkingCache.set(cacheKey, resolved)
		return resolved === null ? undefined : resolved
	} catch {
		return undefined
	}
}

export function normalizeOllamaUrl(rawUrl: string): string {
	const trimmed = rawUrl.trim()
	if (!trimmed) {
		return DEFAULT_OLLAMA_URL
	}

	let parsed: URL
	try {
		parsed = new URL(trimmed)
	} catch {
		throw new Error('Ollama URL must be a valid http:// or https:// URL.')
	}

	if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
		throw new Error('Ollama URL must use http:// or https://.')
	}

	return trimmed.replace(/\/+$/, '')
}

export function isOllamaConnectionError(message: string): boolean {
	return /OLLAMA_ORIGINS|Could not connect to Ollama|Failed to fetch|NetworkError/i.test(message)
}

function wrapFetchError(err: unknown, baseUrl: string): Error {
	if (err instanceof DOMException && err.name === 'AbortError') {
		return err
	}
	if (err instanceof TypeError) {
		return new Error(
			`Could not connect to Ollama at ${baseUrl}. Ensure Ollama is running and allows this origin via OLLAMA_ORIGINS.`,
		)
	}
	return err instanceof Error ? err : new Error('Failed to communicate with Ollama.')
}

export async function fetchOllamaModels(
	baseUrl: string,
	signal?: AbortSignal,
): Promise<string[]> {
	const normalized = normalizeOllamaUrl(baseUrl)
	let response: Response
	try {
		response = await fetch(`${normalized}/api/tags`, { signal })
	} catch (err) {
		throw wrapFetchError(err, normalized)
	}

	if (!response.ok) {
		throw new Error(`Ollama returned HTTP ${response.status} from /api/tags.`)
	}

	const payload = (await response.json()) as {
		models?: Array<{ name?: unknown }>
	}
	const names = new Set<string>()
	for (const item of payload.models ?? []) {
		if (typeof item.name === 'string' && item.name.trim()) {
			names.add(item.name.trim())
		}
	}
	return Array.from(names).sort((a, b) => a.localeCompare(b))
}

function parseToolArguments(raw: unknown): Record<string, unknown> {
	if (typeof raw === 'string') {
		try {
			const parsed: unknown = JSON.parse(raw)
			if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
				return parsed as Record<string, unknown>
			}
		} catch {
			return {}
		}
		return {}
	}
	if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
		return raw as Record<string, unknown>
	}
	return {}
}

export interface StreamOllamaChatOptions {
	baseUrl: string
	model: string
	messages: OllamaChatMessage[]
	tools?: OllamaToolDefinition[]
	think?: OllamaThinkingOption
	signal?: AbortSignal
	onToken?: (accumulatedContent: string, accumulatedThinking: string) => void
}

function splitThinkingFromContent(
	rawContent: string,
	nativeThinking: string,
): { content: string; thinking: string } {
	const inlineParts: string[] = []
	let remaining = rawContent.replace(/<think>([\s\S]*?)<\/think>/g, (_match, inner: string) => {
		if (inner.trim()) {
			inlineParts.push(inner.trim())
		}
		return ''
	})

	const openTagIndex = remaining.indexOf('<think>')
	if (openTagIndex !== -1) {
		const partialThink = remaining.slice(openTagIndex + '<think>'.length)
		if (partialThink.trim()) {
			inlineParts.push(partialThink.trimStart())
		}
		remaining = remaining.slice(0, openTagIndex)
	}

	const parts = [nativeThinking.trimStart(), ...inlineParts].filter((part) => part.length > 0)
	return {
		content: remaining.replace(/^\n+/, ''),
		thinking: parts.join('\n\n'),
	}
}

export async function streamOllamaChat({
	baseUrl,
	model,
	messages,
	tools,
	think,
	signal,
	onToken,
}: StreamOllamaChatOptions): Promise<OllamaChatMessage> {
	const normalized = normalizeOllamaUrl(baseUrl)
	const trimmedModel = model.trim()
	if (!trimmedModel) {
		throw new Error('Specify an Ollama model name before sending a message.')
	}

	let response: Response
	try {
		response = await fetch(`${normalized}/api/chat`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model: trimmedModel,
				messages,
				tools: tools && tools.length > 0 ? tools : undefined,
				think,
				stream: true,
			}),
			signal,
		})
	} catch (err) {
		throw wrapFetchError(err, normalized)
	}

	if (!response.ok) {
		let detail = ''
		try {
			const errJson = (await response.json()) as { error?: unknown }
			if (typeof errJson.error === 'string') {
				detail = `: ${errJson.error}`
			}
		} catch {
			// Ignore non-JSON error body.
		}
		throw new Error(`Ollama /api/chat failed (HTTP ${response.status})${detail}`)
	}

	let rawContent = ''
	let rawThinking = ''
	const toolCalls: OllamaToolCall[] = []

	const processLine = (line: string) => {
		const trimmed = line.trim()
		if (!trimmed) {
			return
		}
		const chunk = JSON.parse(trimmed) as {
			error?: unknown
			thinking?: unknown
			message?: {
				content?: unknown
				thinking?: unknown
				tool_calls?: Array<{
					function?: {
						index?: number
						name?: unknown
						arguments?: unknown
					}
				}>
			}
		}

		if (typeof chunk.error === 'string' && chunk.error) {
			throw new Error(chunk.error)
		}

		let updated = false
		const thinkingDelta =
			typeof chunk.message?.thinking === 'string'
				? chunk.message.thinking
				: typeof chunk.thinking === 'string'
					? chunk.thinking
					: ''
		if (thinkingDelta.length > 0) {
			rawThinking += thinkingDelta
			updated = true
		}

		if (typeof chunk.message?.content === 'string' && chunk.message.content.length > 0) {
			rawContent += chunk.message.content
			updated = true
		}

		if (updated) {
			const parsed = splitThinkingFromContent(rawContent, rawThinking)
			onToken?.(parsed.content, parsed.thinking)
		}

		if (Array.isArray(chunk.message?.tool_calls)) {
			for (const call of chunk.message.tool_calls) {
				if (typeof call.function?.name === 'string' && call.function.name.trim()) {
					const name = call.function.name.trim()
					const parsedArgs = parseToolArguments(call.function.arguments)
					const callIndex = call.function.index
					const existing =
						typeof callIndex === 'number'
							? toolCalls.find(
									(item) =>
										item.function.index === callIndex &&
										item.function.name === name &&
										Object.keys(item.function.arguments).length === 0,
								)
							: undefined

					if (existing && Object.keys(parsedArgs).length > 0) {
						existing.function.arguments = parsedArgs
					} else {
						toolCalls.push({
							function: {
								index: callIndex,
								name,
								arguments: parsedArgs,
							},
						})
					}
				}
			}
		}
	}

	if (response.body) {
		const reader = response.body.getReader()
		const decoder = new TextDecoder()
		let buffer = ''

		try {
			while (true) {
				const { done, value } = await reader.read()
				if (done) {
					break
				}
				buffer += decoder.decode(value, { stream: true })
				const lines = buffer.split('\n')
				buffer = lines.pop() ?? ''
				for (const line of lines) {
					processLine(line)
				}
			}
			buffer += decoder.decode()
			if (buffer.trim()) {
				processLine(buffer)
			}
		} finally {
			reader.releaseLock()
		}
	} else {
		const fullText = await response.text()
		for (const line of fullText.split('\n')) {
			processLine(line)
		}
	}

	const parsedFinal = splitThinkingFromContent(rawContent, rawThinking)
	return {
		role: 'assistant',
		content: parsedFinal.content,
		thinking: parsedFinal.thinking || undefined,
		tool_calls: toolCalls.length > 0 ? toolCalls : undefined,
	}
}

export function loadAgentSettings(): AgentSettings {
	try {
		if (typeof localStorage === 'undefined') {
			return { baseUrl: DEFAULT_OLLAMA_URL, model: DEFAULT_OLLAMA_MODEL }
		}
		const raw = localStorage.getItem(AGENT_SETTINGS_KEY)
		if (!raw) {
			return { baseUrl: DEFAULT_OLLAMA_URL, model: DEFAULT_OLLAMA_MODEL }
		}
		const parsed = JSON.parse(raw) as Partial<AgentSettings>
		const baseUrl =
			typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
				? parsed.baseUrl.trim()
				: DEFAULT_OLLAMA_URL
		const model = typeof parsed.model === 'string' ? parsed.model.trim() : DEFAULT_OLLAMA_MODEL
		return { baseUrl, model }
	} catch {
		return { baseUrl: DEFAULT_OLLAMA_URL, model: DEFAULT_OLLAMA_MODEL }
	}
}

export function saveAgentSettings(settings: AgentSettings): void {
	try {
		if (typeof localStorage === 'undefined') {
			return
		}
		localStorage.setItem(
			AGENT_SETTINGS_KEY,
			JSON.stringify({
				baseUrl: settings.baseUrl.trim() || DEFAULT_OLLAMA_URL,
				model: settings.model.trim(),
			}),
		)
	} catch {
		// Ignore storage restrictions.
	}
}
