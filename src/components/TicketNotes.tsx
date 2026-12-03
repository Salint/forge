import { MessageSquare, Send, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { formatDateTimeLabel } from '../lib/dates'
import { createTicketNote } from '../lib/workspace'
import type { TicketNote } from '../types/workspace'
import { MarkdownContent } from './MarkdownContent'

interface TicketNotesProps {
  notes: TicketNote[]
  onChange: (notes: TicketNote[]) => void
}

export function TicketNotes({ notes, onChange }: TicketNotesProps) {
  const [draft, setDraft] = useState('')

  const submitNote = () => {
    const trimmed = draft.trim()
    if (!trimmed) {
      return
    }
    onChange([...notes, createTicketNote(trimmed)])
    setDraft('')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    submitNote()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault()
      submitNote()
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
        <MessageSquare className="h-3.5 w-3.5" />
        <span>Activity & Notes</span>
        {notes.length > 0 && (
          <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400 tabular-nums">
            {notes.length}
          </span>
        )}
      </div>

      {notes.length > 0 && (
        <ul className="space-y-2">
          {notes.map((note) => (
            <li
              key={note.id}
              className="group/note rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-3"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">
                  {formatDateTimeLabel(note.createdAt)}
                </span>
                <button
                  type="button"
                  onClick={() => onChange(notes.filter((item) => item.id !== note.id))}
                  aria-label="Delete note"
                  className="cursor-pointer rounded p-1 text-zinc-600 opacity-0 transition group-hover/note:opacity-100 hover:bg-red-500/15 hover:text-red-400 focus-visible:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
              <MarkdownContent source={note.body} />
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={2}
          placeholder="Add a progress note or update (supports Markdown, Cmd/Ctrl + Enter to post)…"
          className="w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3 w-3" />
            Add note
          </button>
        </div>
      </form>
    </section>
  )
}
