import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	buildWorkspaceFileName,
	downloadWorkspaceFile,
	isFileSystemAccessSupported,
	openWorkspaceFromHandle,
	pickAndCreateWorkspaceFile,
	pickAndOpenWorkspaceFile,
	readWorkspaceFromFile,
	writeWorkspaceToHandle,
} from '../../src/lib/file-system'
import { serializeWorkspace } from '../../src/lib/workspace'
import { makeMockFileHandle, makeWorkspace } from '../factories'

function setPickerApis(
	openFn?: unknown,
	saveFn?: unknown,
) {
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

describe('file-system helpers', () => {
	afterEach(() => {
		setPickerApis(undefined, undefined)
		vi.restoreAllMocks()
	})

	it('detects File System Access API support', () => {
		setPickerApis(undefined, undefined)
		expect(isFileSystemAccessSupported()).toBe(false)

		setPickerApis(vi.fn(), undefined)
		expect(isFileSystemAccessSupported()).toBe(false)

		setPickerApis(vi.fn(), vi.fn())
		expect(isFileSystemAccessSupported()).toBe(true)
	})

	it('builds clean .forge.json filenames from workspace names', () => {
		expect(buildWorkspaceFileName('Personal')).toBe('personal.forge.json')
		expect(buildWorkspaceFileName('  My Client Work!  ')).toBe('my-client-work.forge.json')
		expect(buildWorkspaceFileName('***')).toBe('workspace.forge.json')
	})

	it('writes workspace to handle and aborts writable on error', async () => {
		const ws = makeWorkspace()
		const handle = makeMockFileHandle()
		await writeWorkspaceToHandle(handle, ws)
		expect(handle.getWrittenContent()).toBe(serializeWorkspace(ws))

		const writeErr = new Error('disk full')
		const failingHandle = makeMockFileHandle({ writeError: writeErr })
		await expect(writeWorkspaceToHandle(failingHandle, ws)).rejects.toThrow('disk full')
		const writable = await failingHandle.createWritable()
		expect(writable.abort).toHaveBeenCalled()
	})

	it('picks and opens workspace files and handles cancellation', async () => {
		await expect(pickAndOpenWorkspaceFile()).rejects.toThrow(/not supported/i)

		const ws = makeWorkspace({ name: 'Opened' })
		const handle = makeMockFileHandle({
			name: 'opened.forge.json',
			initialContent: serializeWorkspace(ws),
		})
		setPickerApis(vi.fn(async () => [handle]), vi.fn())

		const result = await pickAndOpenWorkspaceFile()
		expect(result).toEqual({
			workspace: ws,
			handle,
			fileName: 'opened.forge.json',
		})

		setPickerApis(
			vi.fn(async () => {
				throw new DOMException('cancelled', 'AbortError')
			}),
			vi.fn(),
		)
		expect(await pickAndOpenWorkspaceFile()).toBeNull()

		setPickerApis(vi.fn(async () => []), vi.fn())
		expect(await pickAndOpenWorkspaceFile()).toBeNull()
	})

	it('picks and creates workspace files and handles cancellation', async () => {
		const ws = makeWorkspace({ name: 'Side Project' })
		await expect(pickAndCreateWorkspaceFile(ws)).rejects.toThrow(/not supported/i)

		const handle = makeMockFileHandle({ name: 'side-project.forge.json' })
		const savePicker = vi.fn(async () => handle)
		setPickerApis(vi.fn(), savePicker)

		const created = await pickAndCreateWorkspaceFile(ws)
		expect(created).toEqual({ handle, fileName: 'side-project.forge.json' })
		expect(handle.getWrittenContent()).toBe(serializeWorkspace(ws))
		expect(savePicker).toHaveBeenCalledWith(
			expect.objectContaining({ suggestedName: 'side-project.forge.json' }),
		)

		setPickerApis(
			vi.fn(),
			vi.fn(async () => {
				throw new DOMException('cancelled', 'AbortError')
			}),
		)
		expect(await pickAndCreateWorkspaceFile(ws)).toBeNull()
	})

	it('reads uploaded File and downloads exported Blob', async () => {
		const ws = makeWorkspace({ name: 'Fallback' })
		const file = new File([serializeWorkspace(ws)], 'fallback.forge.json', {
			type: 'application/json',
		})
		expect(await readWorkspaceFromFile(file)).toEqual({
			workspace: ws,
			fileName: 'fallback.forge.json',
		})

		const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
		const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url')
		const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

		downloadWorkspaceFile(ws)
		expect(createUrlSpy).toHaveBeenCalled()
		expect(clickSpy).toHaveBeenCalled()
		expect(revokeSpy).toHaveBeenCalledWith('blob:test-url')
	})

	it('handles all openWorkspaceFromHandle states', async () => {
		const ws = makeWorkspace()
		const granted = makeMockFileHandle({
			name: 'ok.forge.json',
			initialContent: serializeWorkspace(ws),
			permission: 'granted',
		})
		expect(await openWorkspaceFromHandle(granted)).toEqual({
			status: 'opened',
			workspace: ws,
			handle: granted,
			fileName: 'ok.forge.json',
		})

		const promptHandle = makeMockFileHandle({
			name: 'prompt.forge.json',
			initialContent: serializeWorkspace(ws),
			permission: 'prompt',
			requestPermissionResult: 'granted',
		})
		expect(await openWorkspaceFromHandle(promptHandle, { requestPermission: false })).toEqual({
			status: 'needs_permission',
			handle: promptHandle,
			fileName: 'prompt.forge.json',
		})
		expect(await openWorkspaceFromHandle(promptHandle, { requestPermission: true })).toEqual({
			status: 'opened',
			workspace: ws,
			handle: promptHandle,
			fileName: 'prompt.forge.json',
		})

		const deniedHandle = makeMockFileHandle({
			name: 'denied.forge.json',
			permission: 'denied',
		})
		expect(await openWorkspaceFromHandle(deniedHandle)).toEqual({
			status: 'permission_denied',
			fileName: 'denied.forge.json',
		})

		const notFoundHandle = makeMockFileHandle({
			name: 'missing.forge.json',
			permission: 'granted',
			getFileError: new DOMException('gone', 'NotFoundError'),
		})
		expect(await openWorkspaceFromHandle(notFoundHandle)).toEqual({
			status: 'not_found',
			fileName: 'missing.forge.json',
		})

		const invalidHandle = makeMockFileHandle({
			name: 'corrupt.forge.json',
			initialContent: '{bad json',
			permission: 'granted',
		})
		const invalidRes = await openWorkspaceFromHandle(invalidHandle)
		expect(invalidRes.status).toBe('invalid')
	})
})
