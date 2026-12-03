export type LastWorkspaceSource =
	| { kind: 'file' }
	| { kind: 'indexeddb'; workspaceId: string }

const STORAGE_KEY = 'forge:lastWorkspaceSource'

export function saveLastWorkspaceSource(source: LastWorkspaceSource): void {
	try {
		if (typeof localStorage === 'undefined') {
			return
		}
		localStorage.setItem(STORAGE_KEY, JSON.stringify(source))
	} catch {
		// Ignore storage restrictions.
	}
}

export function loadLastWorkspaceSource(): LastWorkspaceSource | null {
	try {
		if (typeof localStorage === 'undefined') {
			return null
		}
		const raw = localStorage.getItem(STORAGE_KEY)
		if (!raw) {
			return null
		}
		const parsed: unknown = JSON.parse(raw)
		if (typeof parsed !== 'object' || parsed === null) {
			return null
		}
		const record = parsed as Record<string, unknown>
		if (record.kind === 'file') {
			return { kind: 'file' }
		}
		if (
			record.kind === 'indexeddb' &&
			typeof record.workspaceId === 'string' &&
			record.workspaceId.trim().length > 0
		) {
			return { kind: 'indexeddb', workspaceId: record.workspaceId }
		}
		return null
	} catch {
		return null
	}
}

export function clearLastWorkspaceSource(): void {
	try {
		if (typeof localStorage === 'undefined') {
			return
		}
		localStorage.removeItem(STORAGE_KEY)
	} catch {
		// Ignore storage restrictions.
	}
}
