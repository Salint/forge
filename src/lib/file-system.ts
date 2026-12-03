import type { Workspace } from '../types/workspace'
import { parseWorkspaceJson, serializeWorkspace } from './workspace'

interface FilePickerAcceptType {
  description?: string
  accept: Record<string, string[]>
}

interface OpenFilePickerOptions {
  multiple?: boolean
  excludeAcceptAllOption?: boolean
  types?: FilePickerAcceptType[]
}

interface SaveFilePickerOptions {
  suggestedName?: string
  excludeAcceptAllOption?: boolean
  types?: FilePickerAcceptType[]
}

interface FileSystemPickerWindow extends Window {
  showOpenFilePicker?: (options?: OpenFilePickerOptions) => Promise<FileSystemFileHandle[]>
  showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandle>
}

interface PermissionDescriptor {
  mode?: 'read' | 'readwrite'
}

interface PermissionedFileHandle extends FileSystemFileHandle {
  queryPermission?: (descriptor?: PermissionDescriptor) => Promise<PermissionState>
  requestPermission?: (descriptor?: PermissionDescriptor) => Promise<PermissionState>
}

export type OpenHandleResult =
  | {
      status: 'opened'
      workspace: Workspace
      handle: FileSystemFileHandle
      fileName: string
    }
  | {
      status: 'needs_permission'
      handle: FileSystemFileHandle
      fileName: string
    }
  | {
      status: 'not_found'
      fileName: string
    }
  | {
      status: 'permission_denied'
      fileName: string
    }
  | {
      status: 'invalid'
      fileName: string
      message: string
    }

const FORGE_FILE_TYPES: FilePickerAcceptType[] = [
  {
    description: 'Forge Workspace (.forge.json)',
    accept: {
      'application/json': ['.json'],
    },
  },
]

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') {
    return false
  }
  const pickerWindow = window as FileSystemPickerWindow
  return (
    typeof pickerWindow.showOpenFilePicker === 'function' &&
    typeof pickerWindow.showSaveFilePicker === 'function'
  )
}

export function buildWorkspaceFileName(workspaceName: string): string {
  const slug = workspaceName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'workspace'}.forge.json`
}

export async function writeWorkspaceToHandle(
  handle: FileSystemFileHandle,
  workspace: Workspace,
): Promise<void> {
  const writable = await handle.createWritable()
  try {
    await writable.write(serializeWorkspace(workspace))
    await writable.close()
  } catch (error) {
    await writable.abort().catch(() => undefined)
    throw error
  }
}

export async function pickAndOpenWorkspaceFile(): Promise<{
  workspace: Workspace
  handle: FileSystemFileHandle
  fileName: string
} | null> {
  const pickerWindow = window as FileSystemPickerWindow
  if (typeof pickerWindow.showOpenFilePicker !== 'function') {
    throw new Error('File System Access API is not supported in this browser.')
  }

  let handles: FileSystemFileHandle[]
  try {
    handles = await pickerWindow.showOpenFilePicker({
      multiple: false,
      types: FORGE_FILE_TYPES,
    })
  } catch (error) {
    if (isAbortError(error)) {
      return null
    }
    throw error
  }

  const handle = handles[0]
  if (!handle) {
    return null
  }

  const file = await handle.getFile()
  const content = await file.text()
  const workspace = parseWorkspaceJson(content)

  return {
    workspace,
    handle,
    fileName: file.name,
  }
}

export async function pickAndCreateWorkspaceFile(workspace: Workspace): Promise<{
  handle: FileSystemFileHandle
  fileName: string
} | null> {
  const pickerWindow = window as FileSystemPickerWindow
  if (typeof pickerWindow.showSaveFilePicker !== 'function') {
    throw new Error('File System Access API is not supported in this browser.')
  }

  let handle: FileSystemFileHandle
  try {
    handle = await pickerWindow.showSaveFilePicker({
      suggestedName: buildWorkspaceFileName(workspace.name),
      types: FORGE_FILE_TYPES,
    })
  } catch (error) {
    if (isAbortError(error)) {
      return null
    }
    throw error
  }

  await writeWorkspaceToHandle(handle, workspace)
  return {
    handle,
    fileName: handle.name,
  }
}

export async function readWorkspaceFromFile(file: File): Promise<{
  workspace: Workspace
  fileName: string
}> {
  const content = await file.text()
  const workspace = parseWorkspaceJson(content)
  return {
    workspace,
    fileName: file.name,
  }
}

export function downloadWorkspaceFile(workspace: Workspace, fileName?: string): void {
  const blob = new Blob([serializeWorkspace(workspace)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName || buildWorkspaceFileName(workspace.name)
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function openWorkspaceFromHandle(
  handle: FileSystemFileHandle,
  options?: { requestPermission?: boolean },
): Promise<OpenHandleResult> {
  const permissioned = handle as PermissionedFileHandle
  const descriptor: PermissionDescriptor = { mode: 'readwrite' }

  let permission: PermissionState =
    typeof permissioned.queryPermission === 'function'
      ? await permissioned.queryPermission(descriptor)
      : 'granted'

  if (permission !== 'granted') {
    if (!options?.requestPermission) {
      if (permission === 'denied') {
        return { status: 'permission_denied', fileName: handle.name }
      }
      return { status: 'needs_permission', handle, fileName: handle.name }
    }

    if (typeof permissioned.requestPermission === 'function') {
      permission = await permissioned.requestPermission(descriptor)
    }

    if (permission !== 'granted') {
      return { status: 'permission_denied', fileName: handle.name }
    }
  }

  let file: File
  try {
    file = await handle.getFile()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') {
      return { status: 'not_found', fileName: handle.name }
    }
    if (error instanceof DOMException && error.name === 'NotAllowedError') {
      return { status: 'permission_denied', fileName: handle.name }
    }
    throw error
  }

  try {
    const content = await file.text()
    const workspace = parseWorkspaceJson(content)
    return {
      status: 'opened',
      workspace,
      handle,
      fileName: file.name,
    }
  } catch (error) {
    return {
      status: 'invalid',
      fileName: file.name,
      message: error instanceof Error ? error.message : 'Invalid workspace file.',
    }
  }
}
