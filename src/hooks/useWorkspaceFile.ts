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
  clearLastWorkspaceHandle,
  loadLastWorkspaceHandle,
  saveLastWorkspaceHandle,
} from '../lib/recent-handle'
import { createWorkspace, touchWorkspace } from '../lib/workspace'
import type { Workspace } from '../types/workspace'

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

const AUTO_SAVE_DELAY_MS = 400

export function useWorkspaceFile() {
  const isSupported = isFileSystemAccessSupported()

  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [hasFileHandle, setHasFileHandle] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState(isSupported)
  const [pendingHandle, setPendingHandle] = useState<{
    handle: FileSystemFileHandle
    fileName: string
  } | null>(null)

  const handleRef = useRef<FileSystemFileHandle | null>(null)
  const latestWorkspaceRef = useRef<Workspace | null>(null)
  const timerRef = useRef<number | null>(null)
  const writeChainRef = useRef<Promise<void>>(Promise.resolve())
  const pendingVersionRef = useRef(0)

  const clearScheduledSave = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const persistSnapshot = useCallback(
    (handle: FileSystemFileHandle, snapshot: Workspace, version: number) => {
      writeChainRef.current = writeChainRef.current
        .catch(() => undefined)
        .then(async () => {
          if (handleRef.current !== handle) {
            return
          }
          setSaveStatus('saving')
          try {
            await writeWorkspaceToHandle(handle, snapshot)
            if (handleRef.current !== handle) {
              return
            }
            setLastSavedAt(new Date().toISOString())
            setError(null)
            if (pendingVersionRef.current === version) {
              setSaveStatus('saved')
            }
          } catch (err) {
            if (handleRef.current !== handle) {
              return
            }
            const message = err instanceof Error ? err.message : 'Failed to save workspace file.'
            setError(message)
            setSaveStatus('error')
          }
        })

      return writeChainRef.current
    },
    [],
  )

  const scheduleAutoSave = useCallback(
    (nextWorkspace: Workspace) => {
      const handle = handleRef.current
      if (!handle) {
        return
      }

      clearScheduledSave()
      pendingVersionRef.current += 1
      const version = pendingVersionRef.current
      setSaveStatus('pending')

      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void persistSnapshot(handle, nextWorkspace, version)
      }, AUTO_SAVE_DELAY_MS)
    },
    [clearScheduledSave, persistSnapshot],
  )

  const flushPendingSave = useCallback(async () => {
    const handle = handleRef.current
    const current = latestWorkspaceRef.current
    if (!handle || !current) {
      return
    }

    if (timerRef.current !== null) {
      clearScheduledSave()
      await persistSnapshot(handle, current, pendingVersionRef.current)
      return
    }

    await writeChainRef.current
  }, [clearScheduledSave, persistSnapshot])

  const loadWorkspaceIntoState = useCallback(
    (
      nextWorkspace: Workspace,
      nextFileName: string,
      handle: FileSystemFileHandle | null,
      initialStatus: SaveStatus,
    ) => {
      clearScheduledSave()
      pendingVersionRef.current = 0
      handleRef.current = handle
      latestWorkspaceRef.current = nextWorkspace
      setWorkspace(nextWorkspace)
      setFileName(nextFileName)
      setHasFileHandle(handle !== null)
      setSaveStatus(initialStatus)
      setLastSavedAt(handle ? new Date().toISOString() : null)
      setError(null)
      setPendingHandle(null)
    },
    [clearScheduledSave],
  )

  const applyOpenHandleResult = useCallback(
    (result: OpenHandleResult) => {
      switch (result.status) {
        case 'opened':
          loadWorkspaceIntoState(result.workspace, result.fileName, result.handle, 'saved')
          break
        case 'needs_permission':
          setPendingHandle({ handle: result.handle, fileName: result.fileName })
          break
        case 'not_found':
          setPendingHandle(null)
          void clearLastWorkspaceHandle()
          setError(
            `Could not load "${result.fileName}": the file no longer exists on disk (it may have been moved or deleted).`,
          )
          break
        case 'permission_denied':
          setPendingHandle(null)
          void clearLastWorkspaceHandle()
          setError(`Permission to access "${result.fileName}" was denied.`)
          break
        case 'invalid':
          setPendingHandle(null)
          void clearLastWorkspaceHandle()
          setError(`Could not load "${result.fileName}": ${result.message}`)
          break
      }
    },
    [loadWorkspaceIntoState],
  )

  const createNewWorkspace = useCallback(
    async (name: string) => {
      setError(null)
      let nextWorkspace: Workspace
      try {
        nextWorkspace = createWorkspace(name)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invalid workspace name.')
        return
      }

      if (isSupported) {
        try {
          const picked = await pickAndCreateWorkspaceFile(nextWorkspace)
          if (!picked) {
            return
          }
          void saveLastWorkspaceHandle(picked.handle)
          loadWorkspaceIntoState(nextWorkspace, picked.fileName, picked.handle, 'saved')
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not create workspace file.')
        }
        return
      }

      loadWorkspaceIntoState(nextWorkspace, buildWorkspaceFileName(nextWorkspace.name), null, 'idle')
    },
    [isSupported, loadWorkspaceIntoState],
  )

  const openWorkspace = useCallback(async () => {
    setError(null)
    try {
      const opened = await pickAndOpenWorkspaceFile()
      if (!opened) {
        return
      }
      void saveLastWorkspaceHandle(opened.handle)
      loadWorkspaceIntoState(opened.workspace, opened.fileName, opened.handle, 'saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open workspace file.')
    }
  }, [loadWorkspaceIntoState])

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
      setError(err instanceof Error ? err.message : 'Could not reopen workspace file.')
    }
  }, [applyOpenHandleResult, pendingHandle])

  const dismissLastWorkspace = useCallback(() => {
    setPendingHandle(null)
    void clearLastWorkspaceHandle()
  }, [])

  const dismissError = useCallback(() => {
    setError(null)
  }, [])

  const importWorkspaceFile = useCallback(
    async (file: File) => {
      setError(null)
      try {
        const imported = await readWorkspaceFromFile(file)
        loadWorkspaceIntoState(imported.workspace, imported.fileName, null, 'idle')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not import workspace file.')
      }
    },
    [loadWorkspaceIntoState],
  )

  const exportWorkspaceFile = useCallback(() => {
    const current = latestWorkspaceRef.current
    if (!current) {
      return
    }
    downloadWorkspaceFile(current, fileName ?? undefined)
    if (!handleRef.current) {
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
        if (handleRef.current) {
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
    latestWorkspaceRef.current = null
    setWorkspace(null)
    setFileName(null)
    setHasFileHandle(false)
    setSaveStatus('idle')
    setLastSavedAt(null)
    setError(null)
  }, [clearScheduledSave, flushPendingSave])

  useEffect(() => {
    const shouldWarnOnUnload =
      saveStatus === 'pending' ||
      saveStatus === 'saving' ||
      saveStatus === 'error' ||
      (workspace !== null && !hasFileHandle && saveStatus !== 'saved')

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
  }, [hasFileHandle, saveStatus, workspace])

  useEffect(() => {
    if (!isSupported) {
      return
    }

    let cancelled = false

    async function restoreLastWorkspace() {
      try {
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
          setError(err instanceof Error ? err.message : 'Could not restore last workspace.')
        }
      } finally {
        if (!cancelled) {
          setIsRestoring(false)
        }
      }
    }

    void restoreLastWorkspace()
    return () => {
      cancelled = true
    }
  }, [applyOpenHandleResult, isSupported])

  useEffect(() => {
    return () => {
      clearScheduledSave()
    }
  }, [clearScheduledSave])

  return {
    workspace,
    fileName,
    hasFileHandle,
    saveStatus,
    lastSavedAt,
    error,
    isSupported,
    isRestoring,
    pendingHandleFileName: pendingHandle?.fileName ?? null,
    createNewWorkspace,
    openWorkspace,
    resumeLastWorkspace,
    dismissLastWorkspace,
    dismissError,
    importWorkspaceFile,
    exportWorkspaceFile,
    updateWorkspace,
    closeWorkspace,
  }
}
