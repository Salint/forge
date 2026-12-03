import { vi } from 'vitest'
import { WORKSPACE_SCHEMA_VERSION, type Column, type Project, type Ticket, type Workspace } from '../src/types/workspace'

const DEFAULT_TS = '2026-12-01T10:00:00.000Z'

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
	return {
		id: overrides.id ?? 'ticket-1',
		title: overrides.title ?? 'Sample ticket',
		description: overrides.description ?? '',
		importance: overrides.importance ?? 'none',
		labels: overrides.labels ?? [],
		dueDate: overrides.dueDate ?? null,
		estimate: overrides.estimate ?? null,
		subtasks: overrides.subtasks ?? [],
		links: overrides.links ?? [],
		notes: overrides.notes ?? [],
		createdAt: overrides.createdAt ?? DEFAULT_TS,
		updatedAt: overrides.updatedAt ?? DEFAULT_TS,
	}
}

export function makeColumn(overrides: Partial<Column> = {}): Column {
	return {
		id: overrides.id ?? 'col-1',
		title: overrides.title ?? 'Todo',
		tickets: overrides.tickets ?? [],
	}
}

export function makeProject(overrides: Partial<Project> = {}): Project {
	return {
		id: overrides.id ?? 'proj-1',
		name: overrides.name ?? 'Core App',
		icon: overrides.icon ?? null,
		createdAt: overrides.createdAt ?? DEFAULT_TS,
		columns: overrides.columns ?? [
			makeColumn({ id: 'col-todo', title: 'Todo' }),
			makeColumn({ id: 'col-progress', title: 'In Progress' }),
			makeColumn({ id: 'col-done', title: 'Done' }),
		],
	}
}

export function makeWorkspace(overrides: Partial<Workspace> = {}): Workspace {
	return {
		schemaVersion: WORKSPACE_SCHEMA_VERSION,
		id: overrides.id ?? 'ws-1',
		name: overrides.name ?? 'Personal',
		icon: overrides.icon ?? null,
		createdAt: overrides.createdAt ?? DEFAULT_TS,
		updatedAt: overrides.updatedAt ?? DEFAULT_TS,
		projects: overrides.projects ?? [makeProject()],
	}
}

export interface MockFileHandleOptions {
	name?: string
	initialContent?: string
	permission?: PermissionState
	requestPermissionResult?: PermissionState
	getFileError?: Error
	writeError?: Error
}

export type MockFileHandle = FileSystemFileHandle & {
	getWrittenContent: () => string
	setContent: (next: string) => void
	setGetFileError: (err: Error | null) => void
	queryPermission: ReturnType<typeof vi.fn>
	requestPermission: ReturnType<typeof vi.fn>
}

export function makeMockFileHandle(options: MockFileHandleOptions = {}): MockFileHandle {
	const fileName = options.name ?? 'personal.forge.json'
	let content = options.initialContent ?? ''
	let getFileError: Error | null = options.getFileError ?? null
	const permission = options.permission ?? 'granted'
	const requestResult = options.requestPermissionResult ?? permission

	const writable = {
		write: vi.fn(async (data: string) => {
			if (options.writeError) {
				throw options.writeError
			}
			content = data
		}),
		close: vi.fn(async () => undefined),
		abort: vi.fn(async () => undefined),
	}

	const handle = {
		kind: 'file' as const,
		name: fileName,
		isSameEntry: vi.fn(async () => false),
		queryPermission: vi.fn(async () => permission),
		requestPermission: vi.fn(async () => requestResult),
		getFile: vi.fn(async () => {
			if (getFileError) {
				throw getFileError
			}
			return new File([content], fileName, { type: 'application/json' })
		}),
		createWritable: vi.fn(async () => writable),
		getWrittenContent: () => content,
		setContent: (next: string) => {
			content = next
		},
		setGetFileError: (err: Error | null) => {
			getFileError = err
		},
	}

	return handle as unknown as MockFileHandle
}
