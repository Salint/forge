import { parseWorkspaceJson, serializeWorkspace } from './workspace'
import type { Workspace } from '../types/workspace'

const DB_NAME = 'forge-workspaces'
const DB_VERSION = 1
const STORE_NAME = 'workspaces'

function openWorkspacesDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			reject(new Error('IndexedDB is unavailable in this browser.'))
			return
		}

		const request = indexedDB.open(DB_NAME, DB_VERSION)
		request.onupgradeneeded = () => {
			const db = request.result
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME, { keyPath: 'id' })
			}
		}
		request.onsuccess = () => resolve(request.result)
		request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'))
	})
}

export async function saveIndexedDbWorkspace(workspace: Workspace): Promise<void> {
	const db = await openWorkspacesDb()
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readwrite')
			tx.objectStore(STORE_NAME).put(workspace)
			tx.oncomplete = () => resolve()
			tx.onerror = () => reject(tx.error ?? new Error('Failed to save workspace to IndexedDB.'))
		})
	} finally {
		db.close()
	}
}

export async function loadIndexedDbWorkspace(id: string): Promise<Workspace | null> {
	const db = await openWorkspacesDb()
	try {
		const raw = await new Promise<unknown>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readonly')
			const request = tx.objectStore(STORE_NAME).get(id)
			request.onsuccess = () => resolve(request.result ?? null)
			request.onerror = () =>
				reject(request.error ?? new Error('Failed to read workspace from IndexedDB.'))
		})
		if (!raw) {
			return null
		}
		return parseWorkspaceJson(serializeWorkspace(raw as Workspace))
	} finally {
		db.close()
	}
}

export async function listIndexedDbWorkspaces(): Promise<Workspace[]> {
	try {
		const db = await openWorkspacesDb()
		try {
			const items = await new Promise<unknown[]>((resolve, reject) => {
				const tx = db.transaction(STORE_NAME, 'readonly')
				const request = tx.objectStore(STORE_NAME).getAll()
				request.onsuccess = () =>
					resolve(Array.isArray(request.result) ? request.result : [])
				request.onerror = () =>
					reject(request.error ?? new Error('Failed to list workspaces from IndexedDB.'))
			})

			const workspaces: Workspace[] = []
			for (const item of items) {
				try {
					workspaces.push(parseWorkspaceJson(serializeWorkspace(item as Workspace)))
				} catch {
					// Skip malformed entries rather than breaking the workspace list.
				}
			}

			return workspaces.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
		} finally {
			db.close()
		}
	} catch {
		return []
	}
}

export async function deleteIndexedDbWorkspace(id: string): Promise<void> {
	const db = await openWorkspacesDb()
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_NAME, 'readwrite')
			tx.objectStore(STORE_NAME).delete(id)
			tx.oncomplete = () => resolve()
			tx.onerror = () =>
				reject(tx.error ?? new Error('Failed to delete workspace from IndexedDB.'))
		})
	} finally {
		db.close()
	}
}
