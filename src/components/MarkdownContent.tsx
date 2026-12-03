import { createContext, useContext } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const TaskLineContext = createContext<number | undefined>(undefined)

interface TaskCheckboxProps {
	checked?: boolean
	onToggleTaskLine?: (lineNumber: number) => void
}

function TaskCheckbox({ checked, onToggleTaskLine }: TaskCheckboxProps) {
	const lineNumber = useContext(TaskLineContext)
	const canToggle = Boolean(onToggleTaskLine && lineNumber)

	return (
		<input
			type="checkbox"
			checked={Boolean(checked)}
			disabled={!canToggle}
			onChange={() => {
				if (onToggleTaskLine && lineNumber) {
					onToggleTaskLine(lineNumber)
				}
			}}
			className="h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-zinc-700 bg-zinc-900 accent-indigo-500 disabled:cursor-default"
		/>
	)
}

interface MarkdownContentProps {
	source: string
	onToggleTaskLine?: (lineNumber: number) => void
	className?: string
}

export function MarkdownContent({
	source,
	onToggleTaskLine,
	className = '',
}: MarkdownContentProps) {
	const components: Components = {
		h1: ({ children }) => (
			<h1 className="mt-4 mb-2 text-lg font-semibold tracking-tight text-zinc-100 first:mt-0">
				{children}
			</h1>
		),
		h2: ({ children }) => (
			<h2 className="mt-4 mb-2 text-base font-semibold tracking-tight text-zinc-100 first:mt-0">
				{children}
			</h2>
		),
		h3: ({ children }) => (
			<h3 className="mt-3 mb-1.5 text-sm font-semibold text-zinc-200 first:mt-0">{children}</h3>
		),
		p: ({ children }) => (
			<p className="my-2 text-sm leading-relaxed text-zinc-300 first:mt-0 last:mb-0">{children}</p>
		),
		ul: ({ children, className: ulClass }) => {
			const isTaskList = ulClass?.includes('contains-task-list')
			return (
				<ul
					className={`my-2 space-y-1 text-sm text-zinc-300 first:mt-0 last:mb-0 ${
						isTaskList ? 'list-none pl-0' : 'list-disc pl-5'
					}`}
				>
					{children}
				</ul>
			)
		},
		ol: ({ children }) => (
			<ol className="my-2 list-decimal space-y-1 pl-5 text-sm text-zinc-300 first:mt-0 last:mb-0">
				{children}
			</ol>
		),
		li: ({ children, className: liClass, node }) => {
			const isTaskItem = liClass?.includes('task-list-item')
			const lineNumber = isTaskItem ? node?.position?.start?.line : undefined
			const content = (
				<li
					className={
						isTaskItem
							? 'flex items-start gap-2 leading-relaxed [&>input]:mt-1'
							: 'leading-relaxed'
					}
				>
					{children}
				</li>
			)

			return isTaskItem ? (
				<TaskLineContext.Provider value={lineNumber}>{content}</TaskLineContext.Provider>
			) : (
				content
			)
		},
		input: ({ type, checked }) => {
			if (type !== 'checkbox') {
				return <input type={type} checked={checked} readOnly />
			}

			return <TaskCheckbox checked={checked} onToggleTaskLine={onToggleTaskLine} />
		},
		blockquote: ({ children }) => (
			<blockquote className="my-2.5 border-l-2 border-zinc-700 pl-3 text-sm text-zinc-400 italic">
				{children}
			</blockquote>
		),
		code: ({ children, className: codeClass }) => {
			const isBlock = Boolean(codeClass?.includes('language-'))
			if (isBlock) {
				return <code className="font-mono text-xs text-zinc-200">{children}</code>
			}
			return (
				<code className="rounded bg-zinc-800/90 px-1.5 py-0.5 font-mono text-xs text-indigo-300">
					{children}
				</code>
			)
		},
		pre: ({ children }) => (
			<pre className="my-2.5 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-200">
				{children}
			</pre>
		),
		a: ({ href, children }) => (
			<a
				href={href}
				target="_blank"
				rel="noreferrer noopener"
				className="text-indigo-400 underline decoration-indigo-500/40 underline-offset-2 transition hover:text-indigo-300"
			>
				{children}
			</a>
		),
		hr: () => <hr className="my-3 border-zinc-800" />,
		table: ({ children }) => (
			<div className="my-2.5 overflow-x-auto rounded-lg border border-zinc-800">
				<table className="w-full border-collapse text-left text-xs">{children}</table>
			</div>
		),
		thead: ({ children }) => <thead className="bg-zinc-900/80 text-zinc-300">{children}</thead>,
		th: ({ children }) => (
			<th className="border-b border-zinc-800 px-3 py-1.5 font-semibold">{children}</th>
		),
		td: ({ children }) => (
			<td className="border-b border-zinc-800/60 px-3 py-1.5 text-zinc-300">{children}</td>
		),
	}

	return (
		<div className={className}>
			<Markdown remarkPlugins={[remarkGfm]} components={components}>
				{source}
			</Markdown>
		</div>
	)
}
