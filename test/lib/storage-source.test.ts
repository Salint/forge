import { afterEach, describe, expect, it } from 'vitest'
import {
	clearLastWorkspaceSource,
	loadLastWorkspaceSource,
	saveLastWorkspaceSource,
} from '../../src/lib/storage-source'

describe('storage-source', () => {
	afterEach(() => {
		clearLastWorkspaceSource()
	})

	it('saves, loads, and clears file and indexeddb workspace sources', () => {
		expect(loadLastWorkspaceSource()).toBeNull()

		saveLastWorkspaceSource({ kind: 'file' })
		expect(loadLastWorkspaceSource()).toEqual({ kind: 'file' })

		saveLastWorkspaceSource({ kind: 'indexeddb', workspaceId: 'ws-42' })
		expect(loadLastWorkspaceSource()).toEqual({ kind: 'indexeddb', workspaceId: 'ws-42' })

		clearLastWorkspaceSource()
		expect(loadLastWorkspaceSource()).toBeNull()
	})

	it('returns null for malformed localStorage payloads', () => {
		localStorage.setItem('forge:lastWorkspaceSource', '{bad')
		expect(loadLastWorkspaceSource()).toBeNull()

		localStorage.setItem('forge:lastWorkspaceSource', JSON.stringify({ kind: 'indexeddb', workspaceId: '' }))
		expect(loadLastWorkspaceSource()).toBeNull()
	})
})
