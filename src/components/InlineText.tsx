import { useState } from 'react'

interface InlineTextProps {
  value: string
  onCommit: (nextValue: string) => void
  ariaLabel: string
  className?: string
  inputClassName?: string
  editing?: boolean
  onEditingChange?: (editing: boolean) => void
  multiline?: boolean
}

interface InlineInputProps {
  initialValue: string
  ariaLabel: string
  inputClassName: string
  onCommit: (nextValue: string) => void
  onCancel: () => void
}

function InlineInput({
  initialValue,
  ariaLabel,
  inputClassName,
  onCommit,
  onCancel,
}: InlineInputProps) {
  const [draft, setDraft] = useState(initialValue)

  const submit = () => {
    const trimmed = draft.trim()
    onCommit(trimmed)
  }

  return (
    <input
      type="text"
      autoFocus
      aria-label={ariaLabel}
      value={draft}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={submit}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          submit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          onCancel()
        }
      }}
      className={`w-full rounded border border-indigo-500/60 bg-zinc-950 px-1.5 py-0.5 text-zinc-100 focus:outline-none ${inputClassName}`}
    />
  )
}

export function InlineText({
  value,
  onCommit,
  ariaLabel,
  className = '',
  inputClassName = '',
  editing,
  onEditingChange,
  multiline = false,
}: InlineTextProps) {
  const [internalEditing, setInternalEditing] = useState(false)
  const isEditing = editing ?? internalEditing

  const setEditing = (next: boolean) => {
    if (editing === undefined) {
      setInternalEditing(next)
    }
    onEditingChange?.(next)
  }

  if (isEditing) {
    return (
      <InlineInput
        initialValue={value}
        ariaLabel={ariaLabel}
        inputClassName={inputClassName}
        onCommit={(trimmed) => {
          setEditing(false)
          if (trimmed && trimmed !== value) {
            onCommit(trimmed)
          }
        }}
        onCancel={() => setEditing(false)}
      />
    )
  }

  return (
    <button
      type="button"
      aria-label={`${ariaLabel}: ${value}`}
      onClick={() => setEditing(true)}
      className={`cursor-text rounded px-1 py-0.5 text-left transition hover:bg-zinc-800/60 ${
        multiline ? 'break-words whitespace-normal' : 'truncate'
      } ${className}`}
      title="Click to rename"
    >
      {value}
    </button>
  )
}
