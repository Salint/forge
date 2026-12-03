import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import {
	clearLastWorkspaceHandle,
	loadLastWorkspaceHandle,
	saveLastWorkspaceHandle,
} from '../../src/lib/recent-handle'

describe('recent-handle IndexedDB storage', () => {
	afterEach(async () => {
		await clearLastWorkspaceHandle()
	})

	it('returns null when no handle is stored', async () => {
		expect(await loadLastWorkspaceHandle()).toBeNull()
	})

	it('saves, loads, and clears a handle object', async () => {
		const mockHandle = { kind: 'file', name: 'work.forge.json' } as unknown as FileSystemFileHandle
		await saveLastWorkspaceHandle(mockHandle)

		const loaded = await loadLastWorkspaceHandle()
		expect(loaded).toEqual({ kind: 'file', name: 'work.forge.json' })

		await clearLastWorkspaceHandle()
		expect(await loadLastWorkspaceHandle()).toBeNull()
	})

	it('degrades gracefully when indexedDB is unavailable', async () => {
		const original = globalThis.indexedDB
		Object.defineProperty(globalThis, 'indexedDB', {
			value: undefined,
			configurable: true,
		})

		try {
			await expect(
				saveLastWorkspaceHandle({ name: 'x.forge.json' } as FileSystemFileHandle),
			).resolves.toBeUndefined()
			await expect(loadLastWorkspaceHandle()).resolves.toBeNull()
			await expect(clearLastWorkspaceHandle()).resolves.toBeUndefined()
		} finally {
			Object.defineProperty(globalThis, 'indexedDB', {
				value: original,
				configurable: true,
			})
		}
	})
})
