import { useCallback, useEffect, useRef, useState } from 'react'
import {
	buildWorkspaceFileName,
	downloadWorkspaceFile,
	isFileSystemAccessSupported,
	openWorkspaceFromHandle,
	pickAndCreateWorkspaceFile,
	pickAndOpenWorkspaceFile,
	readWorkspaceFromFile,
	writeWorkspaceToHandle,
	type OpenHandleResult,
} from '../lib/file-system'
import {
	deleteIndexedDbWorkspace,
	listIndexedDbWorkspaces,
	loadIndexedDbWorkspace,
	saveIndexedDbWorkspace,
} from '../lib/indexeddb-store'
import {
	clearLastWorkspaceHandle,
	loadLastWorkspaceHandle,
	saveLastWorkspaceHandle,
} from '../lib/recent-handle'
import {
	clearLastWorkspaceSource,
	loadLastWorkspaceSource,
	saveLastWorkspaceSource,
} from '../lib/storage-source'
import { createWorkspace, touchWorkspace } from '../lib/workspace'
import type { Workspace } from '../types/workspace'

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'
export type StorageMode = 'file' | 'indexeddb' | 'memory'
export type CreateWorkspaceTarget = 'file' | 'indexeddb'

const AUTO_SAVE_DELAY_MS = 400

type PersistTarget =
	| { mode: 'file'; handle: FileSystemFileHandle }
	| { mode: 'indexeddb'; id: string }

export function useWorkspaceFile() {
	const isSupported = isFileSystemAccessSupported()
	const initialSource = loadLastWorkspaceSource()
	const shouldRestoreOnMount = initialSource?.kind === 'indexeddb' || isSupported

	const [workspace, setWorkspace] = useState<Workspace | null>(null)
	const [fileName, setFileName] = useState<string | null>(null)
	const [storageMode, setStorageMode] = useState<StorageMode | null>(null)
	const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
	const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
	const [error, setError] = useState<string | null>(null)
	const [isRestoring, setIsRestoring] = useState(shouldRestoreOnMount)
	const [indexedDbWorkspaces, setIndexedDbWorkspaces] = useState<Workspace[]>([])
	const [pendingHandle, setPendingHandle] = useState<{
		handle: FileSystemFileHandle
		fileName: string
	} | null>(null)

	const handleRef = useRef<FileSystemFileHandle | null>(null)
	const storageModeRef = useRef<StorageMode | null>(null)
	const activeWorkspaceIdRef = useRef<string | null>(null)
	const latestWorkspaceRef = useRef<Workspace | null>(null)
	const timerRef = useRef<number | null>(null)
	const writeChainRef = useRef<Promise<void>>(Promise.resolve())
	const pendingVersionRef = useRef(0)

	const refreshIndexedDbList = useCallback(async () => {
		const list = await listIndexedDbWorkspaces()
		setIndexedDbWorkspaces(list)
	}, [])

	const clearScheduledSave = useCallback(() => {
		if (timerRef.current !== null) {
			window.clearTimeout(timerRef.current)
			timerRef.current = null
		}
	}, [])

	const isTargetStillActive = (target: PersistTarget): boolean => {
		if (target.mode === 'file') {
			return storageModeRef.current === 'file' && handleRef.current === target.handle
		}
		return (
			storageModeRef.current === 'indexeddb' &&
			activeWorkspaceIdRef.current === target.id
		)
	}

	const persistSnapshot = useCallback(
		(target: PersistTarget, snapshot: Workspace, version: number) => {
			writeChainRef.current = writeChainRef.current
				.catch(() => undefined)
				.then(async () => {
					if (!isTargetStillActive(target)) {
						return
					}
					setSaveStatus('saving')
					try {
						if (target.mode === 'file') {
							await writeWorkspaceToHandle(target.handle, snapshot)
						} else {
							await saveIndexedDbWorkspace(snapshot)
							setIndexedDbWorkspaces((prev) => {
								const filtered = prev.filter((item) => item.id !== snapshot.id)
								return [snapshot, ...filtered]
							})
						}
						if (!isTargetStillActive(target)) {
							return
						}
						setLastSavedAt(new Date().toISOString())
						setError(null)
						if (pendingVersionRef.current === version) {
							setSaveStatus('saved')
						}
					} catch (err) {
						if (!isTargetStillActive(target)) {
							return
						}
						const message =
							err instanceof Error ? err.message : 'Failed to save workspace.'
						setError(message)
						setSaveStatus('error')
					}
				})

			return writeChainRef.current
		},
		[],
	)

	const getCurrentPersistTarget = useCallback((): PersistTarget | null => {
		if (storageModeRef.current === 'file' && handleRef.current) {
			return { mode: 'file', handle: handleRef.current }
		}
		if (storageModeRef.current === 'indexeddb' && activeWorkspaceIdRef.current) {
			return { mode: 'indexeddb', id: activeWorkspaceIdRef.current }
		}
		return null
	}, [])

	const scheduleAutoSave = useCallback(
		(nextWorkspace: Workspace) => {
			const target = getCurrentPersistTarget()
			if (!target) {
				return
			}

			clearScheduledSave()
			pendingVersionRef.current += 1
			const version = pendingVersionRef.current
			setSaveStatus('pending')

			timerRef.current = window.setTimeout(() => {
				timerRef.current = null
				void persistSnapshot(target, nextWorkspace, version)
			}, AUTO_SAVE_DELAY_MS)
		},
		[clearScheduledSave, getCurrentPersistTarget, persistSnapshot],
	)

	const flushPendingSave = useCallback(async () => {
		const target = getCurrentPersistTarget()
		const current = latestWorkspaceRef.current
		if (!target || !current) {
			return
		}

		if (timerRef.current !== null) {
			clearScheduledSave()
			await persistSnapshot(target, current, pendingVersionRef.current)
			return
		}

		await writeChainRef.current
	}, [clearScheduledSave, getCurrentPersistTarget, persistSnapshot])

	const loadWorkspaceIntoState = useCallback(
		(
			nextWorkspace: Workspace,
			nextMode: StorageMode,
			nextFileName: string | null,
			handle: FileSystemFileHandle | null,
			initialStatus: SaveStatus,
		) => {
			clearScheduledSave()
			pendingVersionRef.current = 0
			handleRef.current = handle
			storageModeRef.current = nextMode
			activeWorkspaceIdRef.current = nextWorkspace.id
			latestWorkspaceRef.current = nextWorkspace
			setWorkspace(nextWorkspace)
			setFileName(nextFileName)
			setStorageMode(nextMode)
			setSaveStatus(initialStatus)
			setLastSavedAt(nextMode === 'memory' ? null : new Date().toISOString())
			setError(null)
			setPendingHandle(null)
		},
		[clearScheduledSave],
	)

	const applyOpenHandleResult = useCallback(
		(result: OpenHandleResult) => {
			switch (result.status) {
				case 'opened':
					saveLastWorkspaceSource({ kind: 'file' })
					loadWorkspaceIntoState(
						result.workspace,
						'file',
						result.fileName,
						result.handle,
						'saved',
					)
					break
				case 'needs_permission':
					setPendingHandle({ handle: result.handle, fileName: result.fileName })
					break
				case 'not_found':
					setPendingHandle(null)
					void clearLastWorkspaceHandle()
					clearLastWorkspaceSource()
					setError(
						`Could not load "${result.fileName}": the file no longer exists on disk (it may have been moved or deleted).`,
					)
					break
				case 'permission_denied':
					setPendingHandle(null)
					void clearLastWorkspaceHandle()
					clearLastWorkspaceSource()
					setError(`Permission to access "${result.fileName}" was denied.`)
					break
				case 'invalid':
					setPendingHandle(null)
					void clearLastWorkspaceHandle()
					clearLastWorkspaceSource()
					setError(`Could not load "${result.fileName}": ${result.message}`)
					break
			}
		},
		[loadWorkspaceIntoState],
	)

	const createNewWorkspace = useCallback(
		async (name: string, target: CreateWorkspaceTarget = 'file') => {
			setError(null)
			let nextWorkspace: Workspace
			try {
				nextWorkspace = createWorkspace(name)
			} catch (err) {
				setError(err instanceof Error ? err.message : 'Invalid workspace name.')
				return
			}

			if (target === 'indexeddb') {
				try {
					await flushPendingSave()
					await saveIndexedDbWorkspace(nextWorkspace)
					saveLastWorkspaceSource({ kind: 'indexeddb', workspaceId: nextWorkspace.id })
					await refreshIndexedDbList()
					loadWorkspaceIntoState(nextWorkspace, 'indexeddb', null, null, 'saved')
				} catch (err) {
					setError(
						err instanceof Error
							? err.message
							: 'Could not save workspace to browser storage.',
					)
				}
				return
			}

			if (isSupported) {
				try {
					const picked = await pickAndCreateWorkspaceFile(nextWorkspace)
					if (!picked) {
						return
					}
					await flushPendingSave()
					void saveLastWorkspaceHandle(picked.handle)
					saveLastWorkspaceSource({ kind: 'file' })
					loadWorkspaceIntoState(
						nextWorkspace,
						'file',
						picked.fileName,
						picked.handle,
						'saved',
					)
				} catch (err) {
					setError(err instanceof Error ? err.message : 'Could not create workspace file.')
				}
				return
			}

			loadWorkspaceIntoState(
				nextWorkspace,
				'memory',
				buildWorkspaceFileName(nextWorkspace.name),
				null,
				'idle',
			)
		},
		[flushPendingSave, isSupported, loadWorkspaceIntoState, refreshIndexedDbList],
	)

	const openWorkspace = useCallback(async () => {
		setError(null)
		try {
			const opened = await pickAndOpenWorkspaceFile()
			if (!opened) {
				return
			}
			await flushPendingSave()
			void saveLastWorkspaceHandle(opened.handle)
			saveLastWorkspaceSource({ kind: 'file' })
			loadWorkspaceIntoState(opened.workspace, 'file', opened.fileName, opened.handle, 'saved')
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Could not open workspace file.')
		}
	}, [flushPendingSave, loadWorkspaceIntoState])

	const openIndexedDbWorkspace = useCallback(
		async (id: string) => {
			setError(null)
			try {
				await flushPendingSave()
				const loaded = await loadIndexedDbWorkspace(id)
				if (!loaded) {
					await refreshIndexedDbList()
					setError('Could not load browser workspace: it no longer exists in IndexedDB.')
					return
				}
				saveLastWorkspaceSource({ kind: 'indexeddb', workspaceId: loaded.id })
				loadWorkspaceIntoState(loaded, 'indexeddb', null, null, 'saved')
			} catch (err) {
				setError(
					err instanceof Error
						? err.message
						: 'Could not open workspace from browser storage.',
				)
			}
		},
		[flushPendingSave, loadWorkspaceIntoState, refreshIndexedDbList],
	)

	const deleteIndexedDbWorkspaceById = useCallback(
		async (id: string) => {
			setError(null)
			try {
				await deleteIndexedDbWorkspace(id)
				await refreshIndexedDbList()

				const source = loadLastWorkspaceSource()
				if (source?.kind === 'indexeddb' && source.workspaceId === id) {
					clearLastWorkspaceSource()
				}

				if (storageModeRef.current === 'indexeddb' && activeWorkspaceIdRef.current === id) {
					clearScheduledSave()
					pendingVersionRef.current = 0
					handleRef.current = null
					storageModeRef.current = null
					activeWorkspaceIdRef.current = null
					latestWorkspaceRef.current = null
					setWorkspace(null)
					setFileName(null)
					setStorageMode(null)
					setSaveStatus('idle')
					setLastSavedAt(null)
				}
			} catch (err) {
				setError(
					err instanceof Error
						? err.message
						: 'Could not delete workspace from browser storage.',
				)
			}
		},
		[clearScheduledSave, refreshIndexedDbList],
	)

	const saveCurrentToIndexedDb = useCallback(async () => {
		const current = latestWorkspaceRef.current
		if (!current) {
			return
		}
		setError(null)
		try {
			await flushPendingSave()
			await saveIndexedDbWorkspace(current)
			saveLastWorkspaceSource({ kind: 'indexeddb', workspaceId: current.id })
			await refreshIndexedDbList()
			loadWorkspaceIntoState(current, 'indexeddb', null, null, 'saved')
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: 'Could not save workspace to browser storage.',
			)
		}
	}, [flushPendingSave, loadWorkspaceIntoState, refreshIndexedDbList])

	const saveCurrentToDiskFile = useCallback(async () => {
		const current = latestWorkspaceRef.current
		if (!current) {
			return
		}
		setError(null)
		try {
			const picked = await pickAndCreateWorkspaceFile(current)
			if (!picked) {
				return
			}
			await flushPendingSave()
			void saveLastWorkspaceHandle(picked.handle)
			saveLastWorkspaceSource({ kind: 'file' })
			loadWorkspaceIntoState(current, 'file', picked.fileName, picked.handle, 'saved')
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Could not save workspace to file.')
		}
	}, [flushPendingSave, loadWorkspaceIntoState])

	const resumeLastWorkspace = useCallback(async () => {
		if (!pendingHandle) {
			return
		}
		setError(null)
		try {
			const result = await openWorkspaceFromHandle(pendingHandle.handle, {
				requestPermission: true,
			})
			applyOpenHandleResult(result)
		} catch (err) {
			setPendingHandle(null)
			void clearLastWorkspaceHandle()
			clearLastWorkspaceSource()
			setError(err instanceof Error ? err.message : 'Could not reopen workspace file.')
		}
	}, [applyOpenHandleResult, pendingHandle])

	const dismissLastWorkspace = useCallback(() => {
		setPendingHandle(null)
		void clearLastWorkspaceHandle()
		const source = loadLastWorkspaceSource()
		if (source?.kind === 'file') {
			clearLastWorkspaceSource()
		}
	}, [])

	const dismissError = useCallback(() => {
		setError(null)
	}, [])

	const reportError = useCallback((message: string) => {
		setError(message)
	}, [])

	const importWorkspaceFile = useCallback(
		async (file: File) => {
			setError(null)
			try {
				await flushPendingSave()
				const imported = await readWorkspaceFromFile(file)
				loadWorkspaceIntoState(imported.workspace, 'memory', imported.fileName, null, 'idle')
			} catch (err) {
				setError(err instanceof Error ? err.message : 'Could not import workspace file.')
			}
		},
		[flushPendingSave, loadWorkspaceIntoState],
	)

	const exportWorkspaceFile = useCallback(() => {
		const current = latestWorkspaceRef.current
		if (!current) {
			return
		}
		downloadWorkspaceFile(current, fileName ?? undefined)
		if (storageModeRef.current === 'memory') {
			setSaveStatus('saved')
			setLastSavedAt(new Date().toISOString())
		}
	}, [fileName])

	const updateWorkspace = useCallback(
		(updater: (prev: Workspace) => Workspace) => {
			setWorkspace((prev) => {
				if (!prev) {
					return prev
				}
				const next = updater(prev)
				if (next === prev) {
					return prev
				}
				const updated = touchWorkspace(next)
				latestWorkspaceRef.current = updated
				if (storageModeRef.current === 'file' || storageModeRef.current === 'indexeddb') {
					scheduleAutoSave(updated)
				} else {
					setSaveStatus('pending')
				}
				return updated
			})
		},
		[scheduleAutoSave],
	)

	const closeWorkspace = useCallback(async () => {
		await flushPendingSave()
		clearScheduledSave()
		pendingVersionRef.current = 0
		handleRef.current = null
		storageModeRef.current = null
		activeWorkspaceIdRef.current = null
		latestWorkspaceRef.current = null
		setWorkspace(null)
		setFileName(null)
		setStorageMode(null)
		setSaveStatus('idle')
		setLastSavedAt(null)
		setError(null)
	}, [clearScheduledSave, flushPendingSave])

	useEffect(() => {
		const shouldWarnOnUnload =
			saveStatus === 'pending' ||
			saveStatus === 'saving' ||
			saveStatus === 'error' ||
			(workspace !== null && storageMode === 'memory' && saveStatus !== 'saved')

		if (!shouldWarnOnUnload) {
			return
		}

		const handleBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault()
		}

		window.addEventListener('beforeunload', handleBeforeUnload)
		return () => {
			window.removeEventListener('beforeunload', handleBeforeUnload)
		}
	}, [saveStatus, storageMode, workspace])

	useEffect(() => {
		let cancelled = false

		async function initializeWorkspaces() {
			try {
				const list = await listIndexedDbWorkspaces()
				if (cancelled) {
					return
				}
				setIndexedDbWorkspaces(list)

				const source = loadLastWorkspaceSource()
				if (source?.kind === 'indexeddb') {
					const loaded = await loadIndexedDbWorkspace(source.workspaceId)
					if (cancelled) {
						return
					}
					if (!loaded) {
						clearLastWorkspaceSource()
						setError(
							'Could not load last browser workspace: it no longer exists in IndexedDB.',
						)
						return
					}
					loadWorkspaceIntoState(loaded, 'indexeddb', null, null, 'saved')
					return
				}

				if (!isSupported) {
					return
				}

				const handle = await loadLastWorkspaceHandle()
				if (cancelled || !handle) {
					return
				}

				const result = await openWorkspaceFromHandle(handle, { requestPermission: false })
				if (cancelled) {
					return
				}
				applyOpenHandleResult(result)
			} catch (err) {
				if (!cancelled) {
					void clearLastWorkspaceHandle()
					clearLastWorkspaceSource()
					setError(err instanceof Error ? err.message : 'Could not restore last workspace.')
				}
			} finally {
				if (!cancelled) {
					setIsRestoring(false)
				}
			}
		}

		void initializeWorkspaces()
		return () => {
			cancelled = true
		}
	}, [applyOpenHandleResult, isSupported, loadWorkspaceIntoState])

	useEffect(() => {
		return () => {
			clearScheduledSave()
		}
	}, [clearScheduledSave])

	return {
		workspace,
		fileName,
		storageMode,
		hasFileHandle: storageMode === 'file',
		saveStatus,
		lastSavedAt,
		error,
		isSupported,
		isRestoring,
		indexedDbWorkspaces,
		pendingHandleFileName: pendingHandle?.fileName ?? null,
		createNewWorkspace,
		openWorkspace,
		openIndexedDbWorkspace,
		deleteIndexedDbWorkspaceById,
		saveCurrentToIndexedDb,
		saveCurrentToDiskFile,
		resumeLastWorkspace,
		dismissLastWorkspace,
		dismissError,
		reportError,
		importWorkspaceFile,
		exportWorkspaceFile,
		updateWorkspace,
		closeWorkspace,
	}
}
