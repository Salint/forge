import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it } from 'vitest'
import {
	deleteIndexedDbWorkspace,
	listIndexedDbWorkspaces,
	loadIndexedDbWorkspace,
	saveIndexedDbWorkspace,
} from '../../src/lib/indexeddb-store'
import { makeWorkspace } from '../factories'

describe('indexeddb-store', () => {
	const createdIds: string[] = []

	afterEach(async () => {
		for (const id of createdIds.splice(0)) {
			await deleteIndexedDbWorkspace(id)
		}
	})

	it('saves, loads, lists sorted by updatedAt, and deletes workspaces', async () => {
		const older = makeWorkspace({
			id: 'idb-1',
			name: 'Older',
			updatedAt: '2026-12-01T10:00:00.000Z',
		})
		const newer = makeWorkspace({
			id: 'idb-2',
			name: 'Newer',
			updatedAt: '2026-12-03T10:00:00.000Z',
		})
		createdIds.push(older.id, newer.id)

		await saveIndexedDbWorkspace(older)
		await saveIndexedDbWorkspace(newer)

		expect(await loadIndexedDbWorkspace(older.id)).toEqual(older)
		expect(await loadIndexedDbWorkspace('nonexistent')).toBeNull()

		const list = await listIndexedDbWorkspaces()
		expect(list.map((item) => item.id)).toEqual(['idb-2', 'idb-1'])

		await deleteIndexedDbWorkspace(older.id)
		expect(await loadIndexedDbWorkspace(older.id)).toBeNull()
	})
})
