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
