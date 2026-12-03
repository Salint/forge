import { Upload, X } from 'lucide-react'
import { useRef, type ChangeEvent, type ReactNode } from 'react'
import { iconToDataUrl, processIconFile } from '../lib/icon'
import type { EmbeddedIcon } from '../types/workspace'

interface EntityIconProps {
	icon: EmbeddedIcon | null
	fallback: ReactNode
	label: string
	size?: 'sm' | 'md'
	editable?: boolean
	onChangeIcon?: (icon: EmbeddedIcon | null) => void
	onError?: (message: string) => void
}

export function EntityIcon({
	icon,
	fallback,
	label,
	size = 'md',
	editable = false,
	onChangeIcon,
	onError,
}: EntityIconProps) {
	const inputRef = useRef<HTMLInputElement | null>(null)

	const boxSize = size === 'sm' ? 'h-6 w-6 rounded-md' : 'h-9 w-9 rounded-lg'

	const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0]
		event.target.value = ''
		if (!file || !onChangeIcon) {
			return
		}
		try {
			const encoded = await processIconFile(file)
			onChangeIcon(encoded)
		} catch (err) {
			onError?.(err instanceof Error ? err.message : 'Failed to process icon image.')
		}
	}

	const imageOrFallback = icon ? (
		<img
			src={iconToDataUrl(icon)}
			alt={`${label} icon`}
			className="h-full w-full object-cover"
		/>
	) : (
		fallback
	)

	if (!editable || !onChangeIcon) {
		return (
			<div
				className={`flex shrink-0 items-center justify-center overflow-hidden border border-indigo-500/30 bg-indigo-500/10 text-indigo-400 ${boxSize}`}
			>
				{imageOrFallback}
			</div>
		)
	}

	return (
		<div className="group/icon relative shrink-0">
			<input
				ref={inputRef}
				type="file"
				accept="image/*"
				className="hidden"
				aria-label={`${label} icon file`}
				onChange={(event) => void handleFileChange(event)}
			/>
			<button
				type="button"
				onClick={(event) => {
					event.stopPropagation()
					inputRef.current?.click()
				}}
				aria-label={`Change ${label} icon`}
				title={icon ? `Change ${label} icon` : `Upload ${label} icon`}
				className={`relative flex cursor-pointer items-center justify-center overflow-hidden border transition ${boxSize} ${
					icon
						? 'border-zinc-700/80 bg-zinc-900 hover:border-indigo-400/70'
						: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-400 hover:border-indigo-400/60 hover:bg-indigo-500/20'
				}`}
			>
				{imageOrFallback}
				<span
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 flex items-center justify-center bg-zinc-950/65 text-zinc-100 opacity-0 transition group-hover/icon:opacity-100"
				>
					<Upload className={size === 'sm' ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
				</span>
			</button>

			{icon && (
				<button
					type="button"
					onClick={(event) => {
						event.stopPropagation()
						onChangeIcon(null)
					}}
					aria-label={`Remove ${label} icon`}
					title={`Remove ${label} icon`}
					className="absolute -top-1 -right-1 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 text-zinc-300 opacity-0 shadow transition group-hover/icon:opacity-100 hover:border-red-500/60 hover:bg-red-950 hover:text-red-300 focus-visible:opacity-100"
				>
					<X className="h-2.5 w-2.5" />
				</button>
			)}
		</div>
	)
}
