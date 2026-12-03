import {
  DEFAULT_COLUMN_TITLES,
  WORKSPACE_SCHEMA_VERSION,
  type Column,
  type Project,
  type Ticket,
  type Workspace,
} from '../types/workspace'

function nowIso(): string {
  return new Date().toISOString()
}

export function createTicket(title: string): Ticket {
  const trimmed = title.trim()
  if (!trimmed) {
    throw new Error('Ticket title cannot be empty.')
  }

  return {
    id: crypto.randomUUID(),
    title: trimmed,
    createdAt: nowIso(),
  }
}

export function createColumn(title: string): Column {
  const trimmed = title.trim()
  if (!trimmed) {
    throw new Error('Column title cannot be empty.')
  }

  return {
    id: crypto.randomUUID(),
    title: trimmed,
    tickets: [],
  }
}

export function createProject(name: string): Project {
  const trimmed = name.trim()
  if (!trimmed) {
    throw new Error('Project name cannot be empty.')
  }

  return {
    id: crypto.randomUUID(),
    name: trimmed,
    createdAt: nowIso(),
    columns: DEFAULT_COLUMN_TITLES.map((title) => createColumn(title)),
  }
}

export function createWorkspace(name: string): Workspace {
  const trimmed = name.trim()
  if (!trimmed) {
    throw new Error('Workspace name cannot be empty.')
  }

  const timestamp = nowIso()
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    id: crypto.randomUUID(),
    name: trimmed,
    createdAt: timestamp,
    updatedAt: timestamp,
    projects: [],
  }
}

export function touchWorkspace(workspace: Workspace): Workspace {
  return {
    ...workspace,
    updatedAt: nowIso(),
  }
}

export function serializeWorkspace(workspace: Workspace): string {
  return `${JSON.stringify(workspace, null, 2)}\n`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertNonEmptyString(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`Invalid workspace file: "${label}" must be a non-empty string.`)
  }
  return value
}

function parseTicket(raw: unknown, path: string): Ticket {
  if (!isRecord(raw)) {
    throw new Error(`Invalid workspace file: ${path} must be an object.`)
  }

  return {
    id: assertNonEmptyString(raw.id, `${path}.id`),
    title: assertNonEmptyString(raw.title, `${path}.title`),
    createdAt: assertNonEmptyString(raw.createdAt, `${path}.createdAt`),
  }
}

function parseColumn(raw: unknown, path: string): Column {
  if (!isRecord(raw)) {
    throw new Error(`Invalid workspace file: ${path} must be an object.`)
  }

  if (!Array.isArray(raw.tickets)) {
    throw new Error(`Invalid workspace file: ${path}.tickets must be an array.`)
  }

  return {
    id: assertNonEmptyString(raw.id, `${path}.id`),
    title: assertNonEmptyString(raw.title, `${path}.title`),
    tickets: raw.tickets.map((ticket, index) => parseTicket(ticket, `${path}.tickets[${index}]`)),
  }
}

function parseProject(raw: unknown, path: string): Project {
  if (!isRecord(raw)) {
    throw new Error(`Invalid workspace file: ${path} must be an object.`)
  }

  if (!Array.isArray(raw.columns)) {
    throw new Error(`Invalid workspace file: ${path}.columns must be an array.`)
  }

  return {
    id: assertNonEmptyString(raw.id, `${path}.id`),
    name: assertNonEmptyString(raw.name, `${path}.name`),
    createdAt: assertNonEmptyString(raw.createdAt, `${path}.createdAt`),
    columns: raw.columns.map((column, index) => parseColumn(column, `${path}.columns[${index}]`)),
  }
}

export function parseWorkspaceJson(rawText: string): Workspace {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('Invalid workspace file: could not parse JSON.')
  }

  if (!isRecord(parsed)) {
    throw new Error('Invalid workspace file: root value must be an object.')
  }

  if (parsed.schemaVersion !== WORKSPACE_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported workspace schemaVersion: expected ${WORKSPACE_SCHEMA_VERSION}, got ${String(parsed.schemaVersion)}.`,
    )
  }

  if (!Array.isArray(parsed.projects)) {
    throw new Error('Invalid workspace file: "projects" must be an array.')
  }

  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    id: assertNonEmptyString(parsed.id, 'id'),
    name: assertNonEmptyString(parsed.name, 'name'),
    createdAt: assertNonEmptyString(parsed.createdAt, 'createdAt'),
    updatedAt: assertNonEmptyString(parsed.updatedAt, 'updatedAt'),
    projects: parsed.projects.map((project, index) => parseProject(project, `projects[${index}]`)),
  }
}

function mapProject(
  workspace: Workspace,
  projectId: string,
  updater: (project: Project) => Project,
): Workspace {
  return {
    ...workspace,
    projects: workspace.projects.map((project) =>
      project.id === projectId ? updater(project) : project,
    ),
  }
}

function mapColumn(
  project: Project,
  columnId: string,
  updater: (column: Column) => Column,
): Project {
  return {
    ...project,
    columns: project.columns.map((column) =>
      column.id === columnId ? updater(column) : column,
    ),
  }
}

export function renameWorkspace(workspace: Workspace, name: string): Workspace {
  const trimmed = name.trim()
  if (!trimmed || trimmed === workspace.name) {
    return workspace
  }
  return { ...workspace, name: trimmed }
}

export function addProject(workspace: Workspace, project: Project): Workspace {
  return {
    ...workspace,
    projects: [...workspace.projects, project],
  }
}

export function renameProject(workspace: Workspace, projectId: string, name: string): Workspace {
  const trimmed = name.trim()
  if (!trimmed) {
    return workspace
  }
  return mapProject(workspace, projectId, (project) =>
    project.name === trimmed ? project : { ...project, name: trimmed },
  )
}

export function deleteProject(workspace: Workspace, projectId: string): Workspace {
  return {
    ...workspace,
    projects: workspace.projects.filter((project) => project.id !== projectId),
  }
}

export function addColumn(workspace: Workspace, projectId: string, title: string): Workspace {
  const trimmed = title.trim()
  if (!trimmed) {
    return workspace
  }
  return mapProject(workspace, projectId, (project) => ({
    ...project,
    columns: [...project.columns, createColumn(trimmed)],
  }))
}

export function renameColumn(
  workspace: Workspace,
  projectId: string,
  columnId: string,
  title: string,
): Workspace {
  const trimmed = title.trim()
  if (!trimmed) {
    return workspace
  }
  return mapProject(workspace, projectId, (project) =>
    mapColumn(project, columnId, (column) =>
      column.title === trimmed ? column : { ...column, title: trimmed },
    ),
  )
}

export function deleteColumn(
  workspace: Workspace,
  projectId: string,
  columnId: string,
): Workspace {
  return mapProject(workspace, projectId, (project) => ({
    ...project,
    columns: project.columns.filter((column) => column.id !== columnId),
  }))
}

export function reorderColumn(
  workspace: Workspace,
  projectId: string,
  columnId: string,
  targetIndex: number,
): Workspace {
  return mapProject(workspace, projectId, (project) => {
    const sourceIndex = project.columns.findIndex((column) => column.id === columnId)
    if (sourceIndex === -1) {
      return project
    }

    const clampedTarget = Math.max(0, Math.min(targetIndex, project.columns.length - 1))
    if (sourceIndex === clampedTarget) {
      return project
    }

    const nextColumns = [...project.columns]
    const [moved] = nextColumns.splice(sourceIndex, 1)
    nextColumns.splice(clampedTarget, 0, moved)

    return {
      ...project,
      columns: nextColumns,
    }
  })
}

export function addTicket(
  workspace: Workspace,
  projectId: string,
  columnId: string,
  title: string,
): Workspace {
  const trimmed = title.trim()
  if (!trimmed) {
    return workspace
  }
  return mapProject(workspace, projectId, (project) =>
    mapColumn(project, columnId, (column) => ({
      ...column,
      tickets: [...column.tickets, createTicket(trimmed)],
    })),
  )
}

export function renameTicket(
  workspace: Workspace,
  projectId: string,
  columnId: string,
  ticketId: string,
  title: string,
): Workspace {
  const trimmed = title.trim()
  if (!trimmed) {
    return workspace
  }
  return mapProject(workspace, projectId, (project) =>
    mapColumn(project, columnId, (column) => ({
      ...column,
      tickets: column.tickets.map((ticket) =>
        ticket.id === ticketId && ticket.title !== trimmed ? { ...ticket, title: trimmed } : ticket,
      ),
    })),
  )
}

export function deleteTicket(
  workspace: Workspace,
  projectId: string,
  columnId: string,
  ticketId: string,
): Workspace {
  return mapProject(workspace, projectId, (project) =>
    mapColumn(project, columnId, (column) => ({
      ...column,
      tickets: column.tickets.filter((ticket) => ticket.id !== ticketId),
    })),
  )
}

export function moveTicket(
  workspace: Workspace,
  projectId: string,
  sourceColumnId: string,
  ticketId: string,
  targetColumnId: string,
  targetIndex: number,
): Workspace {
  return mapProject(workspace, projectId, (project) => {
    const sourceColumn = project.columns.find((column) => column.id === sourceColumnId)
    const targetColumn = project.columns.find((column) => column.id === targetColumnId)
    if (!sourceColumn || !targetColumn) {
      return project
    }

    const sourceIndex = sourceColumn.tickets.findIndex((ticket) => ticket.id === ticketId)
    if (sourceIndex === -1) {
      return project
    }

    const ticket = sourceColumn.tickets[sourceIndex]

    if (sourceColumnId === targetColumnId) {
      const adjustedTarget = sourceIndex < targetIndex ? targetIndex - 1 : targetIndex
      const clampedTarget = Math.max(0, Math.min(adjustedTarget, sourceColumn.tickets.length - 1))
      if (clampedTarget === sourceIndex) {
        return project
      }

      const nextTickets = [...sourceColumn.tickets]
      nextTickets.splice(sourceIndex, 1)
      nextTickets.splice(clampedTarget, 0, ticket)

      return mapColumn(project, sourceColumnId, (column) => ({
        ...column,
        tickets: nextTickets,
      }))
    }

    const clampedTarget = Math.max(0, Math.min(targetIndex, targetColumn.tickets.length))
    return {
      ...project,
      columns: project.columns.map((column) => {
        if (column.id === sourceColumnId) {
          return {
            ...column,
            tickets: column.tickets.filter((item) => item.id !== ticketId),
          }
        }
        if (column.id === targetColumnId) {
          const nextTickets = [...column.tickets]
          nextTickets.splice(clampedTarget, 0, ticket)
          return {
            ...column,
            tickets: nextTickets,
          }
        }
        return column
      }),
    }
  })
}
