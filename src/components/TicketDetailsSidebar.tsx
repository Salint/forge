import {
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Gauge,
  Link2,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import {
  formatDateTimeLabel,
  getDueDateState,
  getOffsetDateValue,
} from '../lib/dates'
import { IMPORTANCE_META } from '../lib/importance'
import { getLabelBadgeClass } from '../lib/labels'
import { createTicketLink, type TicketPatch } from '../lib/workspace'
import {
  TICKET_IMPORTANCE_LEVELS,
  type Column,
  type Ticket,
} from '../types/workspace'

const ESTIMATE_PRESETS = [1, 2, 3, 5, 8, 13] as const

interface TicketDetailsSidebarProps {
  ticket: Ticket
  columnId: string
  columns: Column[]
  projectLabels: string[]
  onUpdateTicket: (patch: TicketPatch) => void
  onMoveToColumn: (targetColumnId: string) => void
  onDeleteTicket: () => void
}

export function TicketDetailsSidebar({
  ticket,
  columnId,
  columns,
  projectLabels,
  onUpdateTicket,
  onMoveToColumn,
  onDeleteTicket,
}: TicketDetailsSidebarProps) {
  const [labelDraft, setLabelDraft] = useState('')
  const [addingLink, setAddingLink] = useState(false)
  const [linkUrlDraft, setLinkUrlDraft] = useState('')
  const [linkLabelDraft, setLinkLabelDraft] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [copiedId, setCopiedId] = useState(false)

  const dueState = ticket.dueDate ? getDueDateState(ticket.dueDate) : null
  const suggestedLabels = projectLabels.filter(
    (label) => !ticket.labels.some((existing) => existing.toLowerCase() === label.toLowerCase()),
  )

  const addLabel = (rawLabel: string) => {
    const trimmed = rawLabel.trim()
    if (!trimmed) {
      return
    }
    const exists = ticket.labels.some((item) => item.toLowerCase() === trimmed.toLowerCase())
    if (!exists) {
      onUpdateTicket({ labels: [...ticket.labels, trimmed] })
    }
    setLabelDraft('')
  }

  const handleAddLabelSubmit = (event: FormEvent) => {
    event.preventDefault()
    addLabel(labelDraft)
  }

  const handleAddLinkSubmit = (event: FormEvent) => {
    event.preventDefault()
    setLinkError(null)
    try {
      const nextLink = createTicketLink(linkUrlDraft, linkLabelDraft)
      onUpdateTicket({ links: [...ticket.links, nextLink] })
      setLinkUrlDraft('')
      setLinkLabelDraft('')
      setAddingLink(false)
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Invalid URL.')
    }
  }

  const handleCopyId = () => {
    void navigator.clipboard?.writeText(ticket.id)
    setCopiedId(true)
    window.setTimeout(() => setCopiedId(false), 1500)
  }

  return (
    <aside className="flex flex-col gap-5 border-t border-zinc-800/80 bg-zinc-950/45 p-5 md:border-t-0 md:border-l">
      <div className="space-y-1.5">
        <label
          htmlFor="ticket-detail-column"
          className="block text-[11px] font-medium tracking-wider text-zinc-500 uppercase"
        >
          Status
        </label>
        <select
          id="ticket-detail-column"
          value={columnId}
          onChange={(event) => onMoveToColumn(event.target.value)}
          className="w-full cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 focus:border-indigo-500/60 focus:outline-none"
        >
          {columns.map((column) => (
            <option key={column.id} value={column.id}>
              {column.title}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <span className="block text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Importance
        </span>
        <div className="flex flex-wrap gap-1.5">
          {TICKET_IMPORTANCE_LEVELS.map((level) => {
            const meta = IMPORTANCE_META[level]
            const isActive = ticket.importance === level
            return (
              <button
                key={level}
                type="button"
                onClick={() => onUpdateTicket({ importance: level })}
                aria-pressed={isActive}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                  isActive
                    ? meta.activeButtonClass
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                {meta.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label
            htmlFor="ticket-due-date"
            className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase"
          >
            <Calendar className="h-3 w-3" />
            Due Date
          </label>
          {dueState === 'overdue' && (
            <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-300">
              Overdue
            </span>
          )}
          {dueState === 'today' && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
              Due today
            </span>
          )}
        </div>

        <input
          id="ticket-due-date"
          type="date"
          value={ticket.dueDate ?? ''}
          onChange={(event) =>
            onUpdateTicket({ dueDate: event.target.value ? event.target.value : null })
          }
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 focus:border-indigo-500/60 focus:outline-none"
        />

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateTicket({ dueDate: getOffsetDateValue(0) })}
            className="cursor-pointer rounded border border-zinc-800 bg-zinc-900/70 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => onUpdateTicket({ dueDate: getOffsetDateValue(1) })}
            className="cursor-pointer rounded border border-zinc-800 bg-zinc-900/70 px-2 py-0.5 text-[11px] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
          >
            Tomorrow
          </button>
          {ticket.dueDate && (
            <button
              type="button"
              onClick={() => onUpdateTicket({ dueDate: null })}
              className="cursor-pointer rounded border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-500 hover:text-zinc-200"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          <Gauge className="h-3 w-3" />
          Estimate
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateTicket({ estimate: null })}
            aria-pressed={ticket.estimate === null}
            className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition ${
              ticket.estimate === null
                ? 'border-zinc-600 bg-zinc-800 text-zinc-100'
                : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
            }`}
          >
            None
          </button>
          {ESTIMATE_PRESETS.map((points) => {
            const isActive = ticket.estimate === points
            return (
              <button
                key={points}
                type="button"
                onClick={() => onUpdateTicket({ estimate: points })}
                aria-pressed={isActive}
                className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium tabular-nums transition ${
                  isActive
                    ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                    : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {points}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          <Tag className="h-3 w-3" />
          Labels
        </span>

        {ticket.labels.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {ticket.labels.map((label) => (
              <span
                key={label}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${getLabelBadgeClass(label)}`}
              >
                {label}
                <button
                  type="button"
                  aria-label={`Remove label ${label}`}
                  onClick={() =>
                    onUpdateTicket({
                      labels: ticket.labels.filter((item) => item !== label),
                    })
                  }
                  className="cursor-pointer rounded-full opacity-70 hover:opacity-100"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <form onSubmit={handleAddLabelSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={labelDraft}
            onChange={(event) => setLabelDraft(event.target.value)}
            placeholder="Add label…"
            className="min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!labelDraft.trim()}
            aria-label="Add label"
            className="cursor-pointer rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>

        {suggestedLabels.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {suggestedLabels.slice(0, 6).map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => addLabel(label)}
                className="cursor-pointer rounded-full border border-dashed border-zinc-800 px-2 py-0.5 text-[10px] text-zinc-500 transition hover:border-zinc-700 hover:text-zinc-300"
              >
                + {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            <Link2 className="h-3 w-3" />
            Links
          </span>
          <button
            type="button"
            onClick={() => {
              setAddingLink((prev) => !prev)
              setLinkError(null)
            }}
            aria-label="Add link"
            className="cursor-pointer rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {ticket.links.length > 0 && (
          <ul className="space-y-1">
            {ticket.links.map((link) => (
              <li
                key={link.id}
                className="group/link flex items-center gap-1.5 rounded-md border border-zinc-800/80 bg-zinc-950/70 px-2 py-1 text-xs"
              >
                <a
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-indigo-300 hover:text-indigo-200"
                >
                  <ExternalLink className="h-3 w-3 shrink-0" />
                  <span className="truncate">{link.label}</span>
                </a>
                <button
                  type="button"
                  aria-label={`Remove link ${link.label}`}
                  onClick={() =>
                    onUpdateTicket({
                      links: ticket.links.filter((item) => item.id !== link.id),
                    })
                  }
                  className="cursor-pointer rounded p-0.5 text-zinc-600 opacity-0 group-hover/link:opacity-100 hover:text-red-400 focus-visible:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {addingLink && (
          <form onSubmit={handleAddLinkSubmit} className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-950 p-2">
            <input
              type="url"
              autoFocus
              value={linkUrlDraft}
              onChange={(event) => setLinkUrlDraft(event.target.value)}
              placeholder="https://github.com/..."
              className="w-full rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
            />
            <input
              type="text"
              value={linkLabelDraft}
              onChange={(event) => setLinkLabelDraft(event.target.value)}
              placeholder="Label (optional)"
              className="w-full rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
            />
            {linkError && <p className="text-[11px] text-red-400">{linkError}</p>}
            <div className="flex justify-end gap-1">
              <button
                type="button"
                onClick={() => {
                  setAddingLink(false)
                  setLinkError(null)
                }}
                className="cursor-pointer rounded px-2 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!linkUrlDraft.trim()}
                className="cursor-pointer rounded bg-indigo-500 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-indigo-400 disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="mt-auto space-y-2 border-t border-zinc-800/80 pt-4 text-[11px] text-zinc-500">
        <div className="flex items-center justify-between gap-2">
          <span>ID</span>
          <button
            type="button"
            onClick={handleCopyId}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-zinc-200"
            title="Copy full ticket ID"
          >
            {copiedId ? <Check className="h-2.5 w-2.5 text-emerald-400" /> : <Copy className="h-2.5 w-2.5" />}
            {ticket.id.slice(0, 8)}
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Created</span>
          <span className="text-zinc-400">{formatDateTimeLabel(ticket.createdAt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Updated</span>
          <span className="text-zinc-400">{formatDateTimeLabel(ticket.updatedAt)}</span>
        </div>

        <div className="pt-2">
          {confirmDelete ? (
            <div className="flex items-center justify-between rounded-lg border border-red-500/30 bg-red-950/30 px-2.5 py-1.5 text-xs">
              <span className="text-red-300">Delete ticket?</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onDeleteTicket}
                  aria-label="Confirm delete ticket"
                  className="cursor-pointer rounded bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-200 hover:bg-red-500/30"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  aria-label="Cancel delete ticket"
                  className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 transition hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete ticket
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
