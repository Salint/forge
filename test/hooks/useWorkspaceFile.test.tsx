import 'fake-indexeddb/auto'
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
	deleteIndexedDbWorkspace,
	listIndexedDbWorkspaces,
} from '../../src/lib/indexeddb-store'
import {
	clearLastWorkspaceHandle,
	loadLastWorkspaceHandle,
	saveLastWorkspaceHandle,
} from '../../src/lib/recent-handle'
import { clearLastWorkspaceSource, saveLastWorkspaceSource } from '../../src/lib/storage-source'
import { renameWorkspace, serializeWorkspace } from '../../src/lib/workspace'
import { makeMockFileHandle, makeWorkspace } from '../factories'
import { useWorkspaceFile } from '../../src/hooks/useWorkspaceFile'

vi.mock('../../src/lib/recent-handle', () => {
	let stored: FileSystemFileHandle | null = null
	return {
		saveLastWorkspaceHandle: vi.fn(async (handle: FileSystemFileHandle) => {
			stored = handle
		}),
		loadLastWorkspaceHandle: vi.fn(async () => stored),
		clearLastWorkspaceHandle: vi.fn(async () => {
			stored = null
		}),
	}
})

function setPickerApis(openFn?: unknown, saveFn?: unknown) {
	Object.defineProperty(window, 'showOpenFilePicker', {
		value: openFn,
		configurable: true,
		writable: true,
	})
	Object.defineProperty(window, 'showSaveFilePicker', {
		value: saveFn,
		configurable: true,
		writable: true,
	})
}

describe('useWorkspaceFile', () => {
	beforeEach(async () => {
		clearLastWorkspaceSource()
		await clearLastWorkspaceHandle()
		for (const ws of await listIndexedDbWorkspaces()) {
			await deleteIndexedDbWorkspace(ws.id)
		}
		setPickerApis(undefined, undefined)
	})

	afterEach(async () => {
		vi.useRealTimers()
		vi.restoreAllMocks()
		setPickerApis(undefined, undefined)
		clearLastWorkspaceSource()
		await clearLastWorkspaceHandle()
		for (const ws of await listIndexedDbWorkspaces()) {
			await deleteIndexedDbWorkspace(ws.id)
		}
	})

	it('auto-loads last opened workspace when permission is granted', async () => {
		const ws = makeWorkspace({ name: 'Restored' })
		const handle = makeMockFileHandle({
			name: 'restored.forge.json',
			initialContent: serializeWorkspace(ws),
			permission: 'granted',
		})
		await saveLastWorkspaceHandle(handle)
		setPickerApis(vi.fn(), vi.fn())

		const { result } = renderHook(() => useWorkspaceFile())

		await waitFor(() => {
			expect(result.current.isRestoring).toBe(false)
		})

		expect(result.current.workspace).toEqual(ws)
		expect(result.current.fileName).toBe('restored.forge.json')
		expect(result.current.hasFileHandle).toBe(true)
		expect(result.current.saveStatus).toBe('saved')
	})

	it('shows error and clears handle when last workspace file no longer exists', async () => {
		const handle = makeMockFileHandle({
			name: 'deleted.forge.json',
			permission: 'granted',
			getFileError: new DOMException('missing', 'NotFoundError'),
		})
		await saveLastWorkspaceHandle(handle)
		setPickerApis(vi.fn(), vi.fn())

		const { result } = renderHook(() => useWorkspaceFile())

		await waitFor(() => {
			expect(result.current.isRestoring).toBe(false)
		})

		expect(result.current.workspace).toBeNull()
		expect(result.current.error).toMatch(/deleted\.forge\.json.*no longer exists/i)
		expect(await loadLastWorkspaceHandle()).toBeNull()

		act(() => {
			result.current.dismissError()
		})
		expect(result.current.error).toBeNull()
	})

	it('prompts for permission on reload and resumes or dismisses cleanly', async () => {
		const ws = makeWorkspace({ name: 'Prompted' })
		const handle = makeMockFileHandle({
			name: 'prompted.forge.json',
			initialContent: serializeWorkspace(ws),
			permission: 'prompt',
			requestPermissionResult: 'granted',
		})
		await saveLastWorkspaceHandle(handle)
		setPickerApis(vi.fn(), vi.fn())

		const { result } = renderHook(() => useWorkspaceFile())

		await waitFor(() => {
			expect(result.current.isRestoring).toBe(false)
		})

		expect(result.current.pendingHandleFileName).toBe('prompted.forge.json')

		await act(async () => {
			await result.current.resumeLastWorkspace()
		})

		expect(result.current.workspace).toEqual(ws)
		expect(result.current.pendingHandleFileName).toBeNull()

		// Verify dismissLastWorkspace clears stored handle
		await saveLastWorkspaceHandle(handle)
		const { result: result2 } = renderHook(() => useWorkspaceFile())
		await waitFor(() => {
			expect(result2.current.pendingHandleFileName).toBe('prompted.forge.json')
		})

		act(() => {
			result2.current.dismissLastWorkspace()
		})
		expect(result2.current.pendingHandleFileName).toBeNull()
		await waitFor(async () => {
			expect(await loadLastWorkspaceHandle()).toBeNull()
		})
	})

	it('creates, updates with debounced auto-save, flushes on close, and skips no-ops', async () => {
		const handle = makeMockFileHandle({ name: 'new-ws.forge.json' })
		setPickerApis(vi.fn(), vi.fn(async () => handle))

		const { result } = renderHook(() => useWorkspaceFile())
		await waitFor(() => {
			expect(result.current.isRestoring).toBe(false)
		})

		await act(async () => {
			await result.current.createNewWorkspace('New WS')
		})

		expect(result.current.workspace?.name).toBe('New WS')
		expect(result.current.saveStatus).toBe('saved')

		vi.useFakeTimers()

		// No-op update must not trigger pending save
		act(() => {
			result.current.updateWorkspace((prev) => prev)
		})
		expect(result.current.saveStatus).toBe('saved')

		// Real update schedules debounced save (400ms)
		act(() => {
			result.current.updateWorkspace((prev) => renameWorkspace(prev, 'Renamed WS'))
		})
		expect(result.current.saveStatus).toBe('pending')

		await act(async () => {
			await vi.advanceTimersByTimeAsync(450)
		})

		expect(result.current.saveStatus).toBe('saved')
		expect(handle.getWrittenContent()).toContain('"name": "Renamed WS"')

		// Pending update flushed on closeWorkspace
		act(() => {
			result.current.updateWorkspace((prev) => renameWorkspace(prev, 'Flushed WS'))
		})
		expect(result.current.saveStatus).toBe('pending')

		await act(async () => {
			await result.current.closeWorkspace()
		})

		expect(result.current.workspace).toBeNull()
		expect(handle.getWrittenContent()).toContain('"name": "Flushed WS"')
	})

	it('handles non-Chromium fallback import, export, and write errors', async () => {
		const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
		const ws = makeWorkspace({ name: 'Imported' })

		const { result } = renderHook(() => useWorkspaceFile())
		expect(result.current.isSupported).toBe(false)
		expect(result.current.isRestoring).toBe(false)

		const file = new File([serializeWorkspace(ws)], 'imported.forge.json', {
			type: 'application/json',
		})
		await act(async () => {
			await result.current.importWorkspaceFile(file)
		})

		expect(result.current.workspace).toEqual(ws)
		expect(result.current.hasFileHandle).toBe(false)

		act(() => {
			result.current.updateWorkspace((prev) => renameWorkspace(prev, 'Edited Fallback'))
		})
		expect(result.current.saveStatus).toBe('pending')

		// Verify beforeunload guard cancels default while unexported
		const unloadEvent = new Event('beforeunload', { cancelable: true })
		window.dispatchEvent(unloadEvent)
		expect(unloadEvent.defaultPrevented).toBe(true)

		act(() => {
			result.current.exportWorkspaceFile()
		})
		expect(clickSpy).toHaveBeenCalled()
		expect(result.current.saveStatus).toBe('saved')

		// Test write error state in Chromium mode
		vi.useFakeTimers()
		const failingHandle = makeMockFileHandle({
			name: 'fail.forge.json',
			initialContent: serializeWorkspace(ws),
			writeError: new Error('permission lost'),
		})
		setPickerApis(vi.fn(async () => [failingHandle]), vi.fn())
		const { result: chromiumResult } = renderHook(() => useWorkspaceFile())
		await act(async () => {
			await vi.runAllTimersAsync()
		})
		await act(async () => {
			await chromiumResult.current.openWorkspace()
		})
		act(() => {
			chromiumResult.current.updateWorkspace((prev) => renameWorkspace(prev, 'Fail Save'))
		})
		await act(async () => {
			await vi.advanceTimersByTimeAsync(450)
		})
		expect(chromiumResult.current.saveStatus).toBe('error')
		expect(chromiumResult.current.error).toBe('permission lost')
	})

	it('creates, auto-saves, restores, switches, and deletes IndexedDB workspaces', async () => {
		const { result } = renderHook(() => useWorkspaceFile())
		await waitFor(() => {
			expect(result.current.isRestoring).toBe(false)
		})

		await act(async () => {
			await result.current.createNewWorkspace('Browser Notes', 'indexeddb')
		})

		expect(result.current.storageMode).toBe('indexeddb')
		expect(result.current.saveStatus).toBe('saved')
		expect(result.current.workspace?.name).toBe('Browser Notes')
		expect(result.current.indexedDbWorkspaces).toHaveLength(1)
		const idbId = result.current.workspace!.id

		vi.useFakeTimers()
		act(() => {
			result.current.updateWorkspace((prev) => renameWorkspace(prev, 'Browser Notes v2'))
		})
		expect(result.current.saveStatus).toBe('pending')

		await act(async () => {
			await vi.advanceTimersByTimeAsync(450)
		})
		expect(result.current.saveStatus).toBe('saved')
		vi.useRealTimers()

		// Simulate page reload: new hook instance auto-loads last IndexedDB workspace
		const { result: reloaded } = renderHook(() => useWorkspaceFile())
		await waitFor(() => {
			expect(reloaded.current.isRestoring).toBe(false)
		})
		expect(reloaded.current.storageMode).toBe('indexeddb')
		expect(reloaded.current.workspace?.name).toBe('Browser Notes v2')

		// Delete currently open IndexedDB workspace clears active state
		await act(async () => {
			await reloaded.current.deleteIndexedDbWorkspaceById(idbId)
		})
		expect(reloaded.current.workspace).toBeNull()
		expect(reloaded.current.indexedDbWorkspaces).toEqual([])

		// Missing IndexedDB workspace on startup surfaces clear error
		saveLastWorkspaceSource({ kind: 'indexeddb', workspaceId: 'missing-idb-id' })
		const { result: missingReload } = renderHook(() => useWorkspaceFile())
		await waitFor(() => {
			expect(missingReload.current.isRestoring).toBe(false)
		})
		expect(missingReload.current.error).toMatch(/no longer exists in IndexedDB/i)
	})

	it('converts between memory/file and IndexedDB storage modes', async () => {
		const handle = makeMockFileHandle({ name: 'converted.forge.json' })
		setPickerApis(vi.fn(), vi.fn(async () => handle))

		const { result } = renderHook(() => useWorkspaceFile())
		await waitFor(() => {
			expect(result.current.isRestoring).toBe(false)
		})

		await act(async () => {
			await result.current.createNewWorkspace('Convertible', 'indexeddb')
		})
		expect(result.current.storageMode).toBe('indexeddb')

		await act(async () => {
			await result.current.saveCurrentToDiskFile()
		})
		expect(result.current.storageMode).toBe('file')
		expect(result.current.fileName).toBe('converted.forge.json')

		await act(async () => {
			await result.current.saveCurrentToIndexedDb()
		})
		expect(result.current.storageMode).toBe('indexeddb')
	})
})
