const DB_NAME = 'forge-handles'
const DB_VERSION = 1
const STORE_NAME = 'handles'
const LAST_WORKSPACE_KEY = 'lastWorkspace'

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'))
  })
}

export async function saveLastWorkspaceHandle(handle: FileSystemFileHandle): Promise<void> {
  try {
    const db = await openHandlesDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(handle, LAST_WORKSPACE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save file handle.'))
    })
    db.close()
  } catch {
    // Ignore storage failures in restricted contexts (e.g., private browsing).
  }
}

export async function loadLastWorkspaceHandle(): Promise<FileSystemFileHandle | null> {
  try {
    const db = await openHandlesDb()
    const handle = await new Promise<FileSystemFileHandle | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const request = tx.objectStore(STORE_NAME).get(LAST_WORKSPACE_KEY)
      request.onsuccess = () => {
        const result: unknown = request.result
        resolve(result && typeof result === 'object' ? (result as FileSystemFileHandle) : null)
      }
      request.onerror = () => reject(request.error ?? new Error('Failed to read file handle.'))
    })
    db.close()
    return handle
  } catch {
    return null
  }
}

export async function clearLastWorkspaceHandle(): Promise<void> {
  try {
    const db = await openHandlesDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(LAST_WORKSPACE_KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear file handle.'))
    })
    db.close()
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}
