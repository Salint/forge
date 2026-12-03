export type DueDateState = 'overdue' | 'today' | 'upcoming'

export function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getOffsetDateValue(daysFromToday: number): string {
  const date = new Date()
  date.setDate(date.getDate() + daysFromToday)
  return toLocalDateInputValue(date)
}

export function getDueDateState(dueDate: string): DueDateState {
  const today = toLocalDateInputValue(new Date())
  if (dueDate < today) {
    return 'overdue'
  }
  if (dueDate === today) {
    return 'today'
  }
  return 'upcoming'
}

export function formatDueDateLabel(dueDate: string): string {
  const [year, month, day] = dueDate.split('-').map(Number)
  if (!year || !month || !day) {
    return dueDate
  }
  const date = new Date(year, month - 1, day)
  const state = getDueDateState(dueDate)
  const formatted = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })

  if (state === 'today') {
    return `Today (${formatted})`
  }
  return formatted
}

export function formatDateTimeLabel(isoTimestamp: string): string {
  return new Date(isoTimestamp).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
