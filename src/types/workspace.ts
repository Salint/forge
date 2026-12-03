export const WORKSPACE_SCHEMA_VERSION = 1 as const

export const DEFAULT_COLUMN_TITLES = ['Todo', 'In Progress', 'Done'] as const

export const TICKET_IMPORTANCE_LEVELS = ['none', 'low', 'medium', 'high', 'urgent'] as const

export type TicketImportance = (typeof TICKET_IMPORTANCE_LEVELS)[number]

export interface Subtask {
  id: string
  title: string
  completed: boolean
}

export interface TicketLink {
  id: string
  label: string
  url: string
}

export interface TicketNote {
  id: string
  body: string
  createdAt: string
}

export interface Ticket {
  id: string
  title: string
  description: string
  importance: TicketImportance
  labels: string[]
  dueDate: string | null
  estimate: number | null
  subtasks: Subtask[]
  links: TicketLink[]
  notes: TicketNote[]
  createdAt: string
  updatedAt: string
}

export interface Column {
  id: string
  title: string
  tickets: Ticket[]
}

export interface Project {
  id: string
  name: string
  createdAt: string
  columns: Column[]
}

export interface Workspace {
  schemaVersion: typeof WORKSPACE_SCHEMA_VERSION
  id: string
  name: string
  createdAt: string
  updatedAt: string
  projects: Project[]
}
