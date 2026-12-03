import {
  Bold,
  Code,
  Columns2,
  Eye,
  FileCode,
  Heading2,
  Heading3,
  Italic,
  Link,
  List,
  ListChecks,
  ListOrdered,
  Pencil,
  Quote,
  Strikethrough,
  Table,
  X,
} from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { toggleMarkdownTaskAtLine } from '../lib/markdown'
import type { TicketPatch } from '../lib/workspace'
import type { Column, Ticket } from '../types/workspace'
import { MarkdownContent } from './MarkdownContent'
import { TicketDetailsSidebar } from './TicketDetailsSidebar'
import { TicketNotes } from './TicketNotes'
import { TicketSubtasks } from './TicketSubtasks'

type EditorMode = 'write' | 'preview' | 'split'

interface TicketDetailsModalProps {
  projectName: string
  projectLabels: string[]
  ticket: Ticket
  columnId: string
  columns: Column[]
  onClose: () => void
  onUpdateTicket: (patch: TicketPatch) => void
  onMoveToColumn: (targetColumnId: string) => void
  onDeleteTicket: () => void
}

function continueMarkdownListOnEnter(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): { nextValue: string; nextCursor: number } | null {
  if (selectionStart !== selectionEnd) {
    return null
  }

  const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
  const currentLine = value.slice(lineStart, selectionStart)

  const taskMatch = /^(\s*[-*+]\s+\[)[ xX](\]\s+)(.*)$/.exec(currentLine)
  if (taskMatch) {
    if (!taskMatch[3]) {
      const nextValue = value.slice(0, lineStart) + value.slice(selectionStart)
      return { nextValue, nextCursor: lineStart }
    }
    const insertion = `\n${taskMatch[1]} ${taskMatch[2]}`
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd)
    return { nextValue, nextCursor: selectionStart + insertion.length }
  }

  const orderedMatch = /^(\s*)(\d+)([.)]\s+)(.*)$/.exec(currentLine)
  if (orderedMatch) {
    if (!orderedMatch[4]) {
      const nextValue = value.slice(0, lineStart) + value.slice(selectionStart)
      return { nextValue, nextCursor: lineStart }
    }
    const nextNum = Number(orderedMatch[2]) + 1
    const insertion = `\n${orderedMatch[1]}${nextNum}${orderedMatch[3]}`
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd)
    return { nextValue, nextCursor: selectionStart + insertion.length }
  }

  const bulletMatch = /^(\s*[-*+]\s+)(.*)$/.exec(currentLine)
  if (bulletMatch) {
    if (!bulletMatch[2]) {
      const nextValue = value.slice(0, lineStart) + value.slice(selectionStart)
      return { nextValue, nextCursor: lineStart }
    }
    const insertion = `\n${bulletMatch[1]}`
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd)
    return { nextValue, nextCursor: selectionStart + insertion.length }
  }

  return null
}

type ToolbarAction =
  | { kind: 'line'; prefix: string }
  | { kind: 'wrap'; prefix: string; suffix: string; placeholder: string }
  | { kind: 'block'; snippet: string }

interface ToolbarItem {
  id: string
  label: string
  icon: ReactNode
  action: ToolbarAction
  dividerAfter?: boolean
}

const TOOLBAR_ITEMS: ToolbarItem[] = [
  {
    id: 'h2',
    label: 'Heading 2',
    icon: <Heading2 className="h-3.5 w-3.5" />,
    action: { kind: 'line', prefix: '## ' },
  },
  {
    id: 'h3',
    label: 'Heading 3',
    icon: <Heading3 className="h-3.5 w-3.5" />,
    action: { kind: 'line', prefix: '### ' },
    dividerAfter: true,
  },
  {
    id: 'bold',
    label: 'Bold',
    icon: <Bold className="h-3.5 w-3.5" />,
    action: { kind: 'wrap', prefix: '**', suffix: '**', placeholder: 'bold' },
  },
  {
    id: 'italic',
    label: 'Italic',
    icon: <Italic className="h-3.5 w-3.5" />,
    action: { kind: 'wrap', prefix: '*', suffix: '*', placeholder: 'italic' },
  },
  {
    id: 'strike',
    label: 'Strikethrough',
    icon: <Strikethrough className="h-3.5 w-3.5" />,
    action: { kind: 'wrap', prefix: '~~', suffix: '~~', placeholder: 'strikethrough' },
    dividerAfter: true,
  },
  {
    id: 'ul',
    label: 'Bullet list',
    icon: <List className="h-3.5 w-3.5" />,
    action: { kind: 'line', prefix: '- ' },
  },
  {
    id: 'ol',
    label: 'Numbered list',
    icon: <ListOrdered className="h-3.5 w-3.5" />,
    action: { kind: 'line', prefix: '1. ' },
  },
  {
    id: 'task',
    label: 'Checklist',
    icon: <ListChecks className="h-3.5 w-3.5" />,
    action: { kind: 'line', prefix: '- [ ] ' },
    dividerAfter: true,
  },
  {
    id: 'code',
    label: 'Inline code',
    icon: <Code className="h-3.5 w-3.5" />,
    action: { kind: 'wrap', prefix: '`', suffix: '`', placeholder: 'code' },
  },
  {
    id: 'codeblock',
    label: 'Code block',
    icon: <FileCode className="h-3.5 w-3.5" />,
    action: { kind: 'block', snippet: '```\n\n```' },
  },
  {
    id: 'quote',
    label: 'Blockquote',
    icon: <Quote className="h-3.5 w-3.5" />,
    action: { kind: 'line', prefix: '> ' },
  },
  {
    id: 'link',
    label: 'Markdown link',
    icon: <Link className="h-3.5 w-3.5" />,
    action: { kind: 'wrap', prefix: '[', suffix: '](https://)', placeholder: 'link text' },
  },
  {
    id: 'table',
    label: 'Table',
    icon: <Table className="h-3.5 w-3.5" />,
    action: {
      kind: 'block',
      snippet: '| Column 1 | Column 2 |\n| --- | --- |\n| Value | Value |',
    },
  },
]

export function TicketDetailsModal({
  projectName,
  projectLabels,
  ticket,
  columnId,
  columns,
  onClose,
  onUpdateTicket,
  onMoveToColumn,
  onDeleteTicket,
}: TicketDetailsModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const titleId = useId()

  const [titleDraft, setTitleDraft] = useState(ticket.title)
  const [editorMode, setEditorMode] = useState<EditorMode>(() =>
    ticket.description.trim() ? 'preview' : 'write',
  )

  const currentColumnTitle = columns.find((col) => col.id === columnId)?.title ?? 'Column'

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) {
      return
    }

    if (!dialog.open) {
      dialog.showModal()
    }

    if ('closedBy' in HTMLDialogElement.prototype) {
      return
    }

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect()
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
    }

    let pressedOutside = false
    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event)
    }
    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close()
      }
    }

    dialog.addEventListener('pointerdown', handlePointerDown)
    dialog.addEventListener('pointerup', handlePointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown)
      dialog.removeEventListener('pointerup', handlePointerUp)
    }
  }, [])

  const commitTitle = () => {
    const trimmed = titleDraft.trim()
    if (!trimmed) {
      setTitleDraft(ticket.title)
      return
    }
    if (trimmed !== ticket.title) {
      onUpdateTicket({ title: trimmed })
    }
  }

  const applyInlineWrap = (prefix: string, suffix: string, placeholder: string) => {
    const textarea = textareaRef.current
    const value = ticket.description
    if (!textarea) {
      onUpdateTicket({ description: `${value}${prefix}${placeholder}${suffix}` })
      return
    }

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = value.slice(start, end) || placeholder
    const nextValue = value.slice(0, start) + prefix + selected + suffix + value.slice(end)
    onUpdateTicket({ description: nextValue })

    window.requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length)
    })
  }

  const applyLinePrefix = (prefix: string) => {
    const textarea = textareaRef.current
    const value = ticket.description
    if (!textarea) {
      const separator = value && !value.endsWith('\n') ? '\n' : ''
      onUpdateTicket({ description: `${value}${separator}${prefix}` })
      return
    }

    const start = textarea.selectionStart
    const lineStart = value.lastIndexOf('\n', start - 1) + 1
    const nextValue = value.slice(0, lineStart) + prefix + value.slice(lineStart)
    onUpdateTicket({ description: nextValue })

    window.requestAnimationFrame(() => {
      textarea.focus()
      const nextCursor = start + prefix.length
      textarea.setSelectionRange(nextCursor, nextCursor)
    })
  }

  const insertBlockSnippet = (snippet: string) => {
    const textarea = textareaRef.current
    const value = ticket.description
    if (!textarea) {
      const separator = value && !value.endsWith('\n') ? '\n\n' : ''
      onUpdateTicket({ description: `${value}${separator}${snippet}` })
      return
    }

    const start = textarea.selectionStart
    const needsLeadingNewline = start > 0 && value[start - 1] !== '\n'
    const inserted = `${needsLeadingNewline ? '\n\n' : ''}${snippet}`
    const nextValue = value.slice(0, start) + inserted + value.slice(textarea.selectionEnd)
    onUpdateTicket({ description: nextValue })

    window.requestAnimationFrame(() => {
      textarea.focus()
      const cursor = start + inserted.length
      textarea.setSelectionRange(cursor, cursor)
    })
  }

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) {
      return
    }

    const textarea = event.currentTarget
    const result = continueMarkdownListOnEnter(
      ticket.description,
      textarea.selectionStart,
      textarea.selectionEnd,
    )
    if (!result) {
      return
    }

    event.preventDefault()
    onUpdateTicket({ description: result.nextValue })
    window.requestAnimationFrame(() => {
      textarea.setSelectionRange(result.nextCursor, result.nextCursor)
    })
  }

  const runToolbarAction = (action: ToolbarAction) => {
    switch (action.kind) {
      case 'line':
        applyLinePrefix(action.prefix)
        break
      case 'wrap':
        applyInlineWrap(action.prefix, action.suffix, action.placeholder)
        break
      case 'block':
        insertBlockSnippet(action.snippet)
        break
    }
  }

  const wordCount = ticket.description.trim()
    ? ticket.description.trim().split(/\s+/).length
    : 0

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={() => {
        commitTitle()
        onClose()
      }}
      className="m-auto max-h-[90vh] w-[min(64rem,calc(100vw-2rem))] rounded-2xl border border-zinc-800 bg-zinc-900 p-0 text-zinc-100 shadow-2xl open:flex open:flex-col"
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800/80 px-5 py-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-zinc-400">
          <span className="truncate font-medium text-zinc-300">{projectName}</span>
          <span className="text-zinc-600">/</span>
          <span className="truncate rounded bg-zinc-800/80 px-2 py-0.5 text-zinc-200">
            {currentColumnTitle}
          </span>
        </div>

        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close ticket details"
          title="Close (Esc)"
          className="cursor-pointer rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_17.5rem]">
        <div className="space-y-6 p-6 md:overflow-y-auto">
          <div>
            <h1 id={titleId} className="sr-only">
              {ticket.title}
            </h1>
            <input
              type="text"
              aria-label="Ticket title"
              value={titleDraft}
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={commitTitle}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  commitTitle()
                  event.currentTarget.blur()
                }
              }}
              className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-xl font-semibold tracking-tight text-zinc-50 transition hover:border-zinc-800 focus:border-indigo-500/60 focus:bg-zinc-950 focus:outline-none"
            />
          </div>

          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-zinc-400">Description</span>
                {wordCount > 0 && (
                  <span className="text-[11px] text-zinc-600 tabular-nums">
                    {wordCount} {wordCount === 1 ? 'word' : 'words'}
                  </span>
                )}
              </div>

              <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setEditorMode('write')}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition ${
                    editorMode === 'write'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  Write
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition ${
                    editorMode === 'preview'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('split')}
                  className={`hidden cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition sm:inline-flex ${
                    editorMode === 'split'
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Columns2 className="h-3 w-3" />
                  Split
                </button>
              </div>
            </div>

            <div className={editorMode === 'split' ? 'grid gap-3 sm:grid-cols-2' : 'block'}>
              {editorMode !== 'preview' && (
                <div className="flex flex-col">
                  <div className="flex flex-wrap items-center gap-0.5 rounded-t-xl border border-b-0 border-zinc-800 bg-zinc-950/80 px-2 py-1.5">
                    {TOOLBAR_ITEMS.map((item) => (
                      <div key={item.id} className="inline-flex items-center">
                        <button
                          type="button"
                          onClick={() => runToolbarAction(item.action)}
                          title={item.label}
                          aria-label={item.label}
                          className="cursor-pointer rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                        >
                          {item.icon}
                        </button>
                        {item.dividerAfter && <span className="mx-1 h-4 w-px bg-zinc-800" />}
                      </div>
                    ))}
                  </div>

                  <textarea
                    ref={textareaRef}
                    autoFocus={!ticket.description.trim()}
                    value={ticket.description}
                    onChange={(event) => onUpdateTicket({ description: event.target.value })}
                    onKeyDown={handleTextareaKeyDown}
                    rows={9}
                    placeholder={
                      'Write specs, acceptance criteria, or notes in Markdown…\n\n- Bullet lists & numbered steps\n- [ ] Checklists\n```ts\n// code blocks\n```'
                    }
                    className="min-h-52 w-full flex-1 resize-y rounded-b-xl border border-zinc-800 bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/60 focus:outline-none"
                  />
                </div>
              )}

              {editorMode !== 'write' && (
                <div className="min-h-52 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                  {ticket.description.trim() ? (
                    <MarkdownContent
                      source={ticket.description}
                      onToggleTaskLine={(lineNumber) =>
                        onUpdateTicket({
                          description: toggleMarkdownTaskAtLine(ticket.description, lineNumber),
                        })
                      }
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditorMode('write')}
                      className="cursor-pointer text-xs text-zinc-500 transition hover:text-zinc-300"
                    >
                      No description yet. Click to write Markdown…
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          <div className="border-t border-zinc-800/70 pt-5">
            <TicketSubtasks
              subtasks={ticket.subtasks}
              onChange={(subtasks) => onUpdateTicket({ subtasks })}
            />
          </div>

          <div className="border-t border-zinc-800/70 pt-5">
            <TicketNotes
              notes={ticket.notes}
              onChange={(notes) => onUpdateTicket({ notes })}
            />
          </div>
        </div>

        <TicketDetailsSidebar
          ticket={ticket}
          columnId={columnId}
          columns={columns}
          projectLabels={projectLabels}
          onUpdateTicket={onUpdateTicket}
          onMoveToColumn={onMoveToColumn}
          onDeleteTicket={onDeleteTicket}
        />
      </div>
    </dialog>
  )
}
