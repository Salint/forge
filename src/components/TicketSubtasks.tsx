import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { createSubtask } from '../lib/workspace'
import type { Subtask } from '../types/workspace'
import { InlineText } from './InlineText'

interface TicketSubtasksProps {
  subtasks: Subtask[]
  onChange: (subtasks: Subtask[]) => void
}

export function TicketSubtasks({ subtasks, onChange }: TicketSubtasksProps) {
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement | null>(null)

  const completedCount = subtasks.filter((item) => item.completed).length
  const progressPercent = subtasks.length > 0 ? Math.round((completedCount / subtasks.length) * 100) : 0

  const handleAdd = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed) {
      return
    }
    onChange([...subtasks, createSubtask(trimmed)])
    setDraft('')
    inputRef.current?.focus()
  }

  const handleToggle = (subtaskId: string) => {
    onChange(
      subtasks.map((item) =>
        item.id === subtaskId ? { ...item, completed: !item.completed } : item,
      ),
    )
  }

  const handleRename = (subtaskId: string, title: string) => {
    onChange(subtasks.map((item) => (item.id === subtaskId ? { ...item, title } : item)))
  }

  const handleDelete = (subtaskId: string) => {
    onChange(subtasks.filter((item) => item.id !== subtaskId))
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-400">Subtasks</span>
        {subtasks.length > 0 && (
          <span className="text-[11px] text-zinc-500 tabular-nums">
            {completedCount} of {subtasks.length} completed ({progressPercent}%)
          </span>
        )}
      </div>

      {subtasks.length > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full rounded-full bg-indigo-500 transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}

      {subtasks.length > 0 && (
        <ul className="space-y-1.5">
          {subtasks.map((subtask) => (
            <li
              key={subtask.id}
              className="group/subtask flex items-center gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5 transition hover:border-zinc-700/80"
            >
              <button
                type="button"
                onClick={() => handleToggle(subtask.id)}
                aria-label={subtask.completed ? `Mark "${subtask.title}" incomplete` : `Complete "${subtask.title}"`}
                className="shrink-0 cursor-pointer text-zinc-400 transition hover:text-indigo-400"
              >
                {subtask.completed ? (
                  <CheckSquare className="h-4 w-4 text-indigo-400" />
                ) : (
                  <Square className="h-4 w-4" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <InlineText
                  value={subtask.title}
                  onCommit={(nextTitle) => handleRename(subtask.id, nextTitle)}
                  ariaLabel="Subtask title"
                  className={`block w-full text-xs ${
                    subtask.completed ? 'text-zinc-500 line-through' : 'text-zinc-200'
                  }`}
                  inputClassName="text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => handleDelete(subtask.id)}
                aria-label={`Delete subtask ${subtask.title}`}
                className="shrink-0 cursor-pointer rounded p-1 text-zinc-600 opacity-0 transition group-hover/subtask:opacity-100 hover:bg-red-500/15 hover:text-red-400 focus-visible:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a subtask…"
          className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </button>
      </form>
    </section>
  )
}
