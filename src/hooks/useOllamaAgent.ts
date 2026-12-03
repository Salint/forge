import { useCallback, useEffect, useRef, useState } from 'react'
import {
	DESTRUCTIVE_TOOL_NAMES,
	AGENT_TOOLS,
	buildAgentSystemPrompt,
	describePendingToolAction,
	executeAgentTool,
} from '../lib/agent-tools'
import {
	fetchOllamaModels,
	fetchOllamaThinkingOption,
	isOllamaConnectionError,
	loadAgentSettings,
	normalizeOllamaUrl,
	saveAgentSettings,
	streamOllamaChat,
	type OllamaChatMessage,
	type OllamaThinkingOption,
	type OllamaToolCall,
} from '../lib/ollama'
import type { Workspace } from '../types/workspace'

export const MAX_AGENT_STEPS = 10

export interface AgentToolCallRecord {
	id: string
	name: string
	args: Record<string, unknown>
	status: 'pending' | 'running' | 'completed' | 'denied' | 'error'
	result?: Record<string, unknown>
	summary?: string
}

export interface AgentChatMessage {
	id: string
	role: 'user' | 'assistant'
	content: string
	thinking?: string
	toolCalls?: AgentToolCallRecord[]
	error?: string
}

export interface PendingToolApproval {
	id: string
	toolName: string
	args: Record<string, unknown>
	description: string
}

interface UseOllamaAgentOptions {
	workspace: Workspace | null
	activeProjectId: string | null
	updateWorkspace: (updater: (current: Workspace) => Workspace) => void
	onSelectProject: (projectId: string | null) => void
}

interface PendingContinuation {
	history: OllamaChatMessage[]
	assistantMessageId: string
	toolCalls: OllamaToolCall[]
	toolCallIds: string[]
	currentIndex: number
	step: number
	model: string
	baseUrl: string
}

function summarizeToolResult(result: Record<string, unknown>): string | undefined {
	if (typeof result.error === 'string' && result.error.length > 0) {
		return result.error
	}
	if (typeof result.status === 'string' && typeof result.ticketId === 'string') {
		return `${result.status}: ${result.ticketId}`
	}
	if (typeof result.status === 'string' && typeof result.projectId === 'string') {
		return `${result.status}: ${result.projectId}`
	}
	if (typeof result.status === 'string' && typeof result.columnId === 'string') {
		return `${result.status}: ${result.columnId}`
	}
	if (typeof result.totalTickets === 'number') {
		return `${result.totalTickets} ticket(s)`
	}
	if (typeof result.count === 'number') {
		return `${result.count} result(s)`
	}
	return typeof result.status === 'string' ? result.status : undefined
}

export function useOllamaAgent({
	workspace,
	activeProjectId,
	updateWorkspace,
	onSelectProject,
}: UseOllamaAgentOptions) {
	const [baseUrl, setBaseUrlState] = useState(() => loadAgentSettings().baseUrl)
	const [model, setModelState] = useState(() => loadAgentSettings().model)
	const [availableModels, setAvailableModels] = useState<string[]>([])
	const [isLoadingModels, setIsLoadingModels] = useState(false)
	const [modelsError, setModelsError] = useState<string | null>(null)
	const [isCorsError, setIsCorsError] = useState(false)

	const [messages, setMessages] = useState<AgentChatMessage[]>([])
	const [isRunning, setIsRunning] = useState(false)
	const [pendingApproval, setPendingApproval] = useState<PendingToolApproval | null>(null)
	const [error, setError] = useState<string | null>(null)

	const latestWorkspaceRef = useRef<Workspace | null>(workspace)
	const activeProjectIdRef = useRef<string | null>(activeProjectId)
	const updateWorkspaceRef = useRef(updateWorkspace)
	const onSelectProjectRef = useRef(onSelectProject)
	const conversationRef = useRef<OllamaChatMessage[]>([])
	const abortControllerRef = useRef<AbortController | null>(null)
	const pendingContinuationRef = useRef<PendingContinuation | null>(null)
	const isMountedRef = useRef(true)

	useEffect(() => {
		latestWorkspaceRef.current = workspace
	}, [workspace])

	useEffect(() => {
		activeProjectIdRef.current = activeProjectId
	}, [activeProjectId])

	useEffect(() => {
		updateWorkspaceRef.current = updateWorkspace
	}, [updateWorkspace])

	useEffect(() => {
		onSelectProjectRef.current = onSelectProject
	}, [onSelectProject])

	useEffect(() => {
		isMountedRef.current = true
		return () => {
			isMountedRef.current = false
			abortControllerRef.current?.abort()
		}
	}, [])

	const setBaseUrl = useCallback((nextUrl: string) => {
		setBaseUrlState(nextUrl)
		setModelState((currentModel) => {
			saveAgentSettings({ baseUrl: nextUrl, model: currentModel })
			return currentModel
		})
	}, [])

	const setModel = useCallback((nextModel: string) => {
		setModelState(nextModel)
		setBaseUrlState((currentBaseUrl) => {
			saveAgentSettings({ baseUrl: currentBaseUrl, model: nextModel })
			return currentBaseUrl
		})
	}, [])

	const refreshModels = useCallback(async (overrideUrl?: string) => {
		const targetUrl = normalizeOllamaUrl(overrideUrl ?? baseUrl)
		setIsLoadingModels(true)
		setModelsError(null)
		setIsCorsError(false)
		try {
			const models = await fetchOllamaModels(targetUrl)
			if (!isMountedRef.current) return
			setAvailableModels(models)
			if (models.length > 0) {
				setModelState((current) => {
					if (current.trim().length > 0) return current
					const next = models[0]
					saveAgentSettings({ baseUrl: targetUrl, model: next })
					return next
				})
			}
		} catch (err) {
			if (!isMountedRef.current) return
			const message = err instanceof Error ? err.message : 'Failed to load Ollama models.'
			setModelsError(message)
			setIsCorsError(isOllamaConnectionError(message))
		} finally {
			if (isMountedRef.current) {
				setIsLoadingModels(false)
			}
		}
	}, [baseUrl])

	useEffect(() => {
		let cancelled = false
		const targetUrl = normalizeOllamaUrl(loadAgentSettings().baseUrl)
		void fetchOllamaModels(targetUrl)
			.then((models) => {
				if (cancelled || !isMountedRef.current) return
				setAvailableModels(models)
				setModelsError(null)
				setIsCorsError(false)
				if (models.length > 0) {
					setModelState((current) => {
						if (current.trim().length > 0) return current
						const next = models[0]
						saveAgentSettings({ baseUrl: targetUrl, model: next })
						return next
					})
				}
			})
			.catch((err) => {
				if (cancelled || !isMountedRef.current) return
				const message = err instanceof Error ? err.message : 'Failed to load Ollama models.'
				setModelsError(message)
				setIsCorsError(isOllamaConnectionError(message))
			})
		return () => {
			cancelled = true
		}
	}, [])

	const updateAssistantMessage = useCallback(
		(messageId: string, updater: (msg: AgentChatMessage) => AgentChatMessage) => {
			setMessages((prev) => prev.map((msg) => (msg.id === messageId ? updater(msg) : msg)))
		},
		[],
	)

	const stop = useCallback(() => {
		abortControllerRef.current?.abort()
		abortControllerRef.current = null
		pendingContinuationRef.current = null
		setPendingApproval(null)
		setIsRunning(false)
	}, [])

	const clearChat = useCallback(() => {
		abortControllerRef.current?.abort()
		abortControllerRef.current = null
		pendingContinuationRef.current = null
		conversationRef.current = []
		setMessages([])
		setPendingApproval(null)
		setError(null)
		setIsRunning(false)
	}, [])

	const runSingleTool = useCallback(
		(
			assistantMessageId: string,
			toolCallId: string,
			toolCall: OllamaToolCall,
			denied: boolean,
		): OllamaChatMessage => {
			const toolName = toolCall.function.name
			const args = toolCall.function.arguments ?? {}

			if (denied) {
				const deniedResult = { error: 'User denied this destructive action.' }
				updateAssistantMessage(assistantMessageId, (msg) => ({
					...msg,
					toolCalls: msg.toolCalls?.map((tc) =>
						tc.id === toolCallId
							? {
									...tc,
									status: 'denied',
									result: deniedResult,
									summary: 'Denied by user',
								}
							: tc,
					),
				}))
				return {
					role: 'tool',
					tool_name: toolName,
					content: JSON.stringify(deniedResult),
				}
			}

			const currentWorkspace = latestWorkspaceRef.current
			if (!currentWorkspace) {
				const noWsResult = { error: 'No workspace is currently open.' }
				updateAssistantMessage(assistantMessageId, (msg) => ({
					...msg,
					toolCalls: msg.toolCalls?.map((tc) =>
						tc.id === toolCallId
							? {
									...tc,
									status: 'error',
									result: noWsResult,
									summary: noWsResult.error,
								}
							: tc,
					),
				}))
				return {
					role: 'tool',
					tool_name: toolName,
					content: JSON.stringify(noWsResult),
				}
			}

			const execution = executeAgentTool(
				currentWorkspace,
				activeProjectIdRef.current,
				toolName,
				args,
			)

			if (execution.nextWorkspace !== currentWorkspace) {
				latestWorkspaceRef.current = execution.nextWorkspace
				updateWorkspaceRef.current(() => execution.nextWorkspace)
			}
			if (execution.nextActiveProjectId !== undefined) {
				activeProjectIdRef.current = execution.nextActiveProjectId
				onSelectProjectRef.current(execution.nextActiveProjectId)
			}

			const hasError = typeof execution.result.error === 'string'
			updateAssistantMessage(assistantMessageId, (msg) => ({
				...msg,
				toolCalls: msg.toolCalls?.map((tc) =>
					tc.id === toolCallId
						? {
								...tc,
								status: hasError ? 'error' : 'completed',
								result: execution.result,
								summary: summarizeToolResult(execution.result),
							}
						: tc,
				),
			}))

			return {
				role: 'tool',
				tool_name: toolName,
				content: JSON.stringify(execution.result),
			}
		},
		[updateAssistantMessage],
	)

	const runAgentLoop = useCallback(
		async (
			history: OllamaChatMessage[],
			startStep: number,
			targetModel: string,
			targetBaseUrl: string,
			signal: AbortSignal,
		): Promise<void> => {
			let step = startStep
			let thinkOption: OllamaThinkingOption | undefined = await fetchOllamaThinkingOption(
				targetBaseUrl,
				targetModel,
				signal,
			)

			while (step < MAX_AGENT_STEPS) {
				if (signal.aborted) return

				const currentWorkspace = latestWorkspaceRef.current
				if (!currentWorkspace) {
					setError('No workspace is open.')
					setIsRunning(false)
					return
				}

				const systemPrompt = buildAgentSystemPrompt(
					currentWorkspace,
					activeProjectIdRef.current,
				)
				const assistantMessageId = crypto.randomUUID()
				setMessages((prev) => [
					...prev,
					{
						id: assistantMessageId,
						role: 'assistant',
						content: '',
					},
				])

				const streamTurn = (option: OllamaThinkingOption | undefined) =>
					streamOllamaChat({
						baseUrl: targetBaseUrl,
						model: targetModel,
						messages: [{ role: 'system', content: systemPrompt }, ...history],
						tools: AGENT_TOOLS,
						think: option,
						signal,
						onToken: (accumulatedContent, accumulatedThinking) => {
							if (!isMountedRef.current || signal.aborted) return
							updateAssistantMessage(assistantMessageId, (msg) => ({
								...msg,
								content: accumulatedContent,
								thinking: accumulatedThinking || undefined,
							}))
						},
					})

				let assistantResponse: OllamaChatMessage
				try {
					assistantResponse = await streamTurn(thinkOption)
				} catch (err) {
					if (
						thinkOption !== undefined &&
						err instanceof Error &&
						/does not support thinking/i.test(err.message)
					) {
						thinkOption = undefined
						assistantResponse = await streamTurn(undefined)
					} else {
						throw err
					}
				}

				if (signal.aborted || !isMountedRef.current) return

				updateAssistantMessage(assistantMessageId, (msg) => ({
					...msg,
					content: assistantResponse.content,
					thinking: assistantResponse.thinking,
				}))

				const assistantTurn: OllamaChatMessage = {
					role: 'assistant',
					content: assistantResponse.content,
					tool_calls: assistantResponse.tool_calls,
				}
				history.push(assistantTurn)
				conversationRef.current = [...history]

				const toolCalls = assistantResponse.tool_calls ?? []
				if (toolCalls.length === 0) {
					setIsRunning(false)
					return
				}

				const toolCallIds = toolCalls.map(() => crypto.randomUUID())
				const initialRecords: AgentToolCallRecord[] = toolCalls.map((tc, index) => ({
					id: toolCallIds[index],
					name: tc.function.name,
					args: tc.function.arguments ?? {},
					status: DESTRUCTIVE_TOOL_NAMES.has(tc.function.name) ? 'pending' : 'running',
				}))

				updateAssistantMessage(assistantMessageId, (msg) => ({
					...msg,
					toolCalls: initialRecords,
				}))

				for (let index = 0; index < toolCalls.length; index++) {
					if (signal.aborted || !isMountedRef.current) return
					const tc = toolCalls[index]
					const toolCallId = toolCallIds[index]

					if (DESTRUCTIVE_TOOL_NAMES.has(tc.function.name)) {
						const currentWs = latestWorkspaceRef.current
						const description = currentWs
							? describePendingToolAction(
									currentWs,
									activeProjectIdRef.current,
									tc.function.name,
									tc.function.arguments ?? {},
								)
							: `Confirm ${tc.function.name}`

						pendingContinuationRef.current = {
							history,
							assistantMessageId,
							toolCalls,
							toolCallIds,
							currentIndex: index,
							step,
							model: targetModel,
							baseUrl: targetBaseUrl,
						}
						setPendingApproval({
							id: toolCallId,
							toolName: tc.function.name,
							args: tc.function.arguments ?? {},
							description,
						})
						setIsRunning(false)
						return
					}

					const toolMessage = runSingleTool(assistantMessageId, toolCallId, tc, false)
					history.push(toolMessage)
					conversationRef.current = [...history]
				}

				step += 1
			}

			if (isMountedRef.current) {
				setError(
					`Stopped after reaching the maximum of ${MAX_AGENT_STEPS} consecutive tool steps.`,
				)
				setIsRunning(false)
			}
		},
		[runSingleTool, updateAssistantMessage],
	)

	const resolvePendingTool = useCallback(
		async (approved: boolean) => {
			const continuation = pendingContinuationRef.current
			if (!continuation) return

			pendingContinuationRef.current = null
			setPendingApproval(null)
			setError(null)
			setIsCorsError(false)

			const controller = new AbortController()
			abortControllerRef.current = controller
			setIsRunning(true)

			try {
				const {
					history,
					assistantMessageId,
					toolCalls,
					toolCallIds,
					currentIndex,
					step,
					model: targetModel,
					baseUrl: targetBaseUrl,
				} = continuation

				const resolvedCall = toolCalls[currentIndex]
				const resolvedCallId = toolCallIds[currentIndex]
				const resolvedMessage = runSingleTool(
					assistantMessageId,
					resolvedCallId,
					resolvedCall,
					!approved,
				)
				history.push(resolvedMessage)
				conversationRef.current = [...history]

				for (let index = currentIndex + 1; index < toolCalls.length; index++) {
					if (controller.signal.aborted || !isMountedRef.current) return
					const tc = toolCalls[index]
					const toolCallId = toolCallIds[index]

					if (DESTRUCTIVE_TOOL_NAMES.has(tc.function.name)) {
						const currentWs = latestWorkspaceRef.current
						const description = currentWs
							? describePendingToolAction(
									currentWs,
									activeProjectIdRef.current,
									tc.function.name,
									tc.function.arguments ?? {},
								)
							: `Confirm ${tc.function.name}`

						pendingContinuationRef.current = {
							history,
							assistantMessageId,
							toolCalls,
							toolCallIds,
							currentIndex: index,
							step,
							model: targetModel,
							baseUrl: targetBaseUrl,
						}
						setPendingApproval({
							id: toolCallId,
							toolName: tc.function.name,
							args: tc.function.arguments ?? {},
							description,
						})
						setIsRunning(false)
						return
					}

					const toolMessage = runSingleTool(assistantMessageId, toolCallId, tc, false)
					history.push(toolMessage)
					conversationRef.current = [...history]
				}

				await runAgentLoop(
					history,
					step + 1,
					targetModel,
					targetBaseUrl,
					controller.signal,
				)
			} catch (err) {
				if (err instanceof Error && err.name === 'AbortError') {
					return
				}
				if (!isMountedRef.current) return
				const message = err instanceof Error ? err.message : 'Ollama request failed.'
				setError(message)
				setIsCorsError(isOllamaConnectionError(message))
				setIsRunning(false)
			} finally {
				if (abortControllerRef.current === controller) {
					abortControllerRef.current = null
				}
			}
		},
		[runAgentLoop, runSingleTool],
	)

	const approvePendingTool = useCallback(() => {
		return resolvePendingTool(true)
	}, [resolvePendingTool])

	const denyPendingTool = useCallback(() => {
		return resolvePendingTool(false)
	}, [resolvePendingTool])

	const sendMessage = useCallback(
		async (rawText: string) => {
			const trimmed = rawText.trim()
			if (!trimmed || isRunning || pendingContinuationRef.current) return

			if (!latestWorkspaceRef.current) {
				setError('Open or create a workspace before using the AI agent.')
				return
			}

			const targetModel = model.trim()
			if (!targetModel) {
				setError('Specify an Ollama model name (e.g. llama3.2 or qwen2.5:7b).')
				return
			}

			const targetBaseUrl = normalizeOllamaUrl(baseUrl)
			saveAgentSettings({ baseUrl: targetBaseUrl, model: targetModel })

			setError(null)
			setIsCorsError(false)

			const userChatMessage: AgentChatMessage = {
				id: crypto.randomUUID(),
				role: 'user',
				content: trimmed,
			}
			setMessages((prev) => [...prev, userChatMessage])

			const history: OllamaChatMessage[] = [
				...conversationRef.current,
				{ role: 'user', content: trimmed },
			]
			conversationRef.current = history

			const controller = new AbortController()
			abortControllerRef.current = controller
			setIsRunning(true)

			try {
				await runAgentLoop(history, 0, targetModel, targetBaseUrl, controller.signal)
			} catch (err) {
				if (err instanceof Error && err.name === 'AbortError') {
					return
				}
				if (!isMountedRef.current) return
				const message = err instanceof Error ? err.message : 'Ollama request failed.'
				setError(message)
				setIsCorsError(isOllamaConnectionError(message))
				setIsRunning(false)
			} finally {
				if (abortControllerRef.current === controller) {
					abortControllerRef.current = null
				}
			}
		},
		[baseUrl, isRunning, model, runAgentLoop],
	)

	return {
		baseUrl,
		setBaseUrl,
		model,
		setModel,
		availableModels,
		isLoadingModels,
		modelsError,
		isCorsError,
		refreshModels,
		messages,
		isRunning,
		pendingApproval,
		error,
		sendMessage,
		stop,
		clearChat,
		approvePendingTool,
		denyPendingTool,
	}
}
