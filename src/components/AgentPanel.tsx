import {
	AlertTriangle,
	Bot,
	Brain,
	Check,
	ChevronDown,
	ChevronRight,
	RefreshCw,
	Send,
	Settings2,
	Square,
	Trash2,
	Wrench,
	X,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type {
	AgentChatMessage,
	AgentToolCallRecord,
	PendingToolApproval,
} from '../hooks/useOllamaAgent'
import { MarkdownContent } from './MarkdownContent'

interface AgentPanelProps {
	baseUrl: string
	onChangeBaseUrl: (url: string) => void
	model: string
	onChangeModel: (model: string) => void
	availableModels: string[]
	isLoadingModels: boolean
	modelsError: string | null
	isCorsError: boolean
	onRefreshModels: () => void
	messages: AgentChatMessage[]
	isRunning: boolean
	pendingApproval: PendingToolApproval | null
	error: string | null
	onSendMessage: (message: string) => void
	onStop: () => void
	onClearChat: () => void
	onApprovePendingTool: () => void
	onDenyPendingTool: () => void
	onClose: () => void
}

const STARTER_PROMPTS = [
	'Summarize the current workspace and open tickets.',
	'Add a high-priority bugfix ticket to Todo.',
	'Create a small 3-task launch checklist in the active project.',
]

const STATUS_BADGES: Record<
	AgentToolCallRecord['status'],
	{ label: string; className: string }
> = {
	pending: {
		label: 'Approval needed',
		className: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
	},
	running: {
		label: 'Running',
		className: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300',
	},
	completed: {
		label: 'Done',
		className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
	},
	denied: {
		label: 'Denied',
		className: 'border-zinc-700 bg-zinc-800/80 text-zinc-400',
	},
	error: {
		label: 'Error',
		className: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
	},
}

function ThinkingSection({
	thinking,
	isLiveThinking,
}: {
	thinking: string
	isLiveThinking: boolean
}) {
	const [expandedOverride, setExpandedOverride] = useState<boolean | null>(null)
	const containerRef = useRef<HTMLDivElement | null>(null)
	const isOpen = expandedOverride ?? isLiveThinking

	useEffect(() => {
		if (isLiveThinking && isOpen && containerRef.current) {
			containerRef.current.scrollTop = containerRef.current.scrollHeight
		}
	}, [thinking, isLiveThinking, isOpen])

	return (
		<div className="rounded-lg border border-zinc-800/80 bg-zinc-950/60">
			<button
				type="button"
				onClick={() => setExpandedOverride(!isOpen)}
				aria-expanded={isOpen}
				className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-medium text-zinc-400 transition hover:text-zinc-200"
			>
				<span className="flex items-center gap-1.5">
					<Brain className={`h-3 w-3 ${isLiveThinking ? 'animate-pulse text-indigo-400' : 'text-zinc-500'}`} />
					<span>{isLiveThinking ? 'Thinking…' : 'Thought process'}</span>
				</span>
				{isOpen ? (
					<ChevronDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
				) : (
					<ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
				)}
			</button>

			{isOpen && (
				<div
					ref={containerRef}
					className="max-h-52 overflow-y-auto border-t border-zinc-800/70 px-2.5 py-2 text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-400"
				>
					{thinking}
				</div>
			)}
		</div>
	)
}

export function AgentPanel({
	baseUrl,
	onChangeBaseUrl,
	model,
	onChangeModel,
	availableModels,
	isLoadingModels,
	modelsError,
	isCorsError,
	onRefreshModels,
	messages,
	isRunning,
	pendingApproval,
	error,
	onSendMessage,
	onStop,
	onClearChat,
	onApprovePendingTool,
	onDenyPendingTool,
	onClose,
}: AgentPanelProps) {
	const [draft, setDraft] = useState('')
	const [showSettings, setShowSettings] = useState(false)
	const feedRef = useRef<HTMLDivElement | null>(null)

	useEffect(() => {
		if (feedRef.current) {
			feedRef.current.scrollTop = feedRef.current.scrollHeight
		}
	}, [messages])

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault()
		const trimmed = draft.trim()
		if (!trimmed || isRunning || pendingApproval) return
		setDraft('')
		onSendMessage(trimmed)
	}

	const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.key === 'Enter' && !event.shiftKey) {
			event.preventDefault()
			const trimmed = draft.trim()
			if (!trimmed || isRunning || pendingApproval) return
			setDraft('')
			onSendMessage(trimmed)
		}
	}

	const selectedPreset = availableModels.includes(model) ? model : ''
	const activeError = error ?? modelsError

	return (
		<>
			<div
				aria-hidden="true"
				onClick={onClose}
				className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs lg:hidden"
			/>

			<aside
				aria-label="AI Agent"
				className="fixed inset-y-0 right-0 z-40 flex w-full max-w-sm flex-col border-l border-zinc-800/80 bg-zinc-950 shadow-2xl shadow-black/50 lg:static lg:z-auto lg:w-96 lg:max-w-none lg:shrink-0 lg:shadow-none"
			>
				<header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-zinc-800/80 px-4">
					<div className="flex min-w-0 items-center gap-2">
						<div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
							<Bot className="h-4 w-4" />
						</div>
						<div className="min-w-0">
							<div className="flex items-center gap-1.5">
								<h2 className="truncate text-sm font-semibold text-zinc-100">
									AI Agent
								</h2>
								<span className="rounded-full border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
									Local
								</span>
							</div>
						</div>
					</div>

					<div className="flex items-center gap-1">
						<button
							type="button"
							onClick={onClearChat}
							disabled={messages.length === 0 && !error}
							title="Clear conversation"
							aria-label="Clear conversation"
							className="cursor-pointer rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
						>
							<Trash2 className="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							onClick={() => setShowSettings((prev) => !prev)}
							title="Ollama connection settings"
							aria-label="Ollama connection settings"
							aria-expanded={showSettings}
							className={`cursor-pointer rounded-md p-1.5 transition ${
								showSettings
									? 'bg-zinc-800 text-zinc-100'
									: 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
							}`}
						>
							<Settings2 className="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							onClick={onClose}
							title="Close AI Agent (Cmd/Ctrl+J)"
							aria-label="Close AI Agent"
							className="cursor-pointer rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
						>
							<X className="h-4 w-4" />
						</button>
					</div>
				</header>

				<div className="space-y-2 border-b border-zinc-800/80 bg-zinc-900/35 px-3.5 py-2.5">
					<div className="flex items-center gap-1.5">
						{availableModels.length > 0 && (
							<select
								aria-label="Installed Ollama models"
								value={selectedPreset}
								onChange={(event) => {
									if (event.target.value) {
										onChangeModel(event.target.value)
									}
								}}
								className="w-36 shrink-0 cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 focus:border-indigo-500/60 focus:outline-none"
							>
								<option value="">Custom…</option>
								{availableModels.map((modelName) => (
									<option key={modelName} value={modelName}>
										{modelName}
									</option>
								))}
							</select>
						)}

						<input
							type="text"
							value={model}
							onChange={(event) => onChangeModel(event.target.value)}
							aria-label="Ollama model name"
							placeholder="Model (e.g. llama3.2, qwen2.5:7b)"
							className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
						/>

						<button
							type="button"
							onClick={onRefreshModels}
							disabled={isLoadingModels}
							title="Refresh Ollama models"
							aria-label="Refresh Ollama models"
							className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100 disabled:cursor-wait disabled:opacity-50"
						>
							<RefreshCw
								className={`h-3.5 w-3.5 ${isLoadingModels ? 'animate-spin' : ''}`}
							/>
						</button>
					</div>

					{(showSettings || modelsError) && (
						<div className="space-y-1.5 pt-0.5">
							<label className="block">
								<span className="mb-1 block text-[11px] font-medium text-zinc-400">
									Ollama Endpoint
								</span>
								<input
									type="url"
									value={baseUrl}
									onChange={(event) => onChangeBaseUrl(event.target.value)}
									aria-label="Ollama endpoint URL"
									placeholder="http://localhost:11434"
									className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
								/>
							</label>
						</div>
					)}

					{activeError && (
						<div
							role="alert"
							className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200"
						>
							<p className="font-medium">{activeError}</p>
							{isCorsError && (
								<p className="mt-1 text-rose-200/80">
									Ensure Ollama is running with browser CORS enabled, e.g.{' '}
									<code className="rounded bg-black/40 px-1 py-0.5 text-[10px]">
										OLLAMA_ORIGINS=&quot;*&quot; ollama serve
									</code>
								</p>
							)}
						</div>
					)}
				</div>

				<div
					ref={feedRef}
					className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3"
				>
					{messages.length === 0 ? (
						<div className="flex h-full flex-col justify-center gap-4 py-4">
							<div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5">
								<p className="text-xs font-medium text-zinc-200">
									Client-side Ollama workspace agent
								</p>
								<p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
									Runs directly in your browser against your local Ollama instance.
									Reads and updates projects, columns, and tickets; destructive
									deletes require confirmation.
								</p>
							</div>

							<div className="space-y-1.5">
								<p className="text-[11px] font-medium text-zinc-500">
									Try asking
								</p>
								{STARTER_PROMPTS.map((prompt) => (
									<button
										key={prompt}
										type="button"
										disabled={isRunning || Boolean(pendingApproval)}
										onClick={() => onSendMessage(prompt)}
										className="block w-full cursor-pointer rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3 py-2 text-left text-xs text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50"
									>
										{prompt}
									</button>
								))}
							</div>
						</div>
					) : (
						messages.map((message, index) => {
							const isLastAssistant =
								message.role === 'assistant' && index === messages.length - 1
							return (
								<div
									key={message.id}
									className={`flex flex-col gap-1.5 ${
										message.role === 'user' ? 'items-end' : 'items-start'
									}`}
								>
									{message.role === 'user' ? (
										<div className="max-w-[88%] rounded-xl border border-indigo-500/30 bg-indigo-500/15 px-3 py-2 text-xs whitespace-pre-wrap text-zinc-100">
											{message.content}
										</div>
									) : (
										<div className="w-full space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-3 py-2.5">
											{message.thinking && (
												<ThinkingSection
													thinking={message.thinking}
													isLiveThinking={
														isRunning && isLastAssistant && !message.content
													}
												/>
											)}

											{message.toolCalls && message.toolCalls.length > 0 && (
												<div className="space-y-1">
													{message.toolCalls.map((toolCall) => {
														const badge = STATUS_BADGES[toolCall.status]
														return (
															<div
																key={toolCall.id}
																className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/90 bg-zinc-950/70 px-2 py-1 text-[11px]"
															>
																<div className="flex min-w-0 items-center gap-1.5 text-zinc-300">
																	<Wrench className="h-3 w-3 shrink-0 text-zinc-500" />
																	<span className="truncate font-mono text-[11px]">
																		{toolCall.name}
																	</span>
																	{toolCall.summary && (
																		<span className="truncate text-zinc-500">
																			· {toolCall.summary}
																		</span>
																	)}
																</div>
																<span
																	className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
																>
																	{badge.label}
																</span>
															</div>
														)
													})}
												</div>
											)}

											{message.content ? (
												<MarkdownContent
													source={message.content}
													className="text-xs leading-relaxed text-zinc-200"
												/>
											) : isRunning && isLastAssistant && !message.thinking ? (
												<p className="text-xs text-zinc-400">
													Thinking…
												</p>
											) : null}
										</div>
									)}
								</div>
							)
						})
					)}
				</div>

				{pendingApproval && (
					<div className="mx-3.5 mb-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
						<div className="flex items-start gap-2">
							<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
							<div className="min-w-0 flex-1">
								<p className="text-xs font-semibold text-amber-200">
									Confirm destructive action
								</p>
								<p className="mt-0.5 text-xs text-amber-100/85">
									{pendingApproval.description}
								</p>
								<div className="mt-2.5 flex items-center gap-2">
									<button
										type="button"
										onClick={onApprovePendingTool}
										className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-rose-500 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-rose-400"
									>
										<Check className="h-3 w-3" />
										Approve
									</button>
									<button
										type="button"
										onClick={onDenyPendingTool}
										className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800"
									>
										<X className="h-3 w-3" />
										Deny
									</button>
								</div>
							</div>
						</div>
					</div>
				)}

				<form
					onSubmit={handleSubmit}
					className="border-t border-zinc-800/80 bg-zinc-950 p-3"
				>
					<div className="flex items-end gap-2">
						<textarea
							rows={2}
							value={draft}
							onChange={(event) => setDraft(event.target.value)}
							onKeyDown={handleComposerKeyDown}
							disabled={Boolean(pendingApproval)}
							aria-label="Message to AI agent"
							placeholder={
								pendingApproval
									? 'Approve or deny the pending action above…'
									: 'Ask Ollama to inspect or update your board…'
							}
							className="min-h-10 max-h-32 flex-1 resize-y rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
						/>
						{isRunning ? (
							<button
								type="button"
								onClick={onStop}
								title="Stop generation"
								aria-label="Stop generation"
								className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 text-rose-200 transition hover:bg-rose-500/25"
							>
								<Square className="h-3.5 w-3.5 fill-current" />
							</button>
						) : (
							<button
								type="submit"
								disabled={!draft.trim() || !model.trim() || Boolean(pendingApproval)}
								title="Send message"
								aria-label="Send message"
								className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-indigo-500 text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
							>
								<Send className="h-3.5 w-3.5" />
							</button>
						)}
					</div>
				</form>
			</aside>
		</>
	)
}
