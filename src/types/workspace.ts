export const WORKSPACE_SCHEMA_VERSION = 1 as const

export const DEFAULT_COLUMN_TITLES = ['Todo', 'In Progress', 'Done'] as const

export interface Ticket {
  id: string
  title: string
  createdAt: string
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
