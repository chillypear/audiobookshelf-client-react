import { withBasePath } from '@/lib/basePath'
import type { LibraryFolder, OrganizePlan } from '@/types/api'

const folderStorageKey = (libraryId: string) => `organizeFolder-${libraryId}`

/** The destination that was last chosen for a library, if it still exists */
export function getStoredOrganizeFolder(libraryId: string, folders: LibraryFolder[]): string | null {
  const storedId = localStorage.getItem(folderStorageKey(libraryId))
  return folders.some((folder) => folder.id === storedId) ? storedId : null
}

export function storeOrganizeFolder(libraryId: string, folderId: string) {
  localStorage.setItem(folderStorageKey(libraryId), folderId)
}

export type OrganizeResponse =
  /** The server's answer. The book can't be organized when it has errors. */
  | { kind: 'plan'; plan: OrganizePlan }
  /** The request was refused before the server looked at the book */
  | { kind: 'refused'; message: string }
  /** No answer, for example because a reverse proxy gave up waiting. The server may still be moving files. */
  | { kind: 'unknown' }

async function postOrganize(url: string, payload: { libraryFolderId: string; template?: string }): Promise<OrganizeResponse> {
  try {
    const response = await fetch(withBasePath(url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const body = await response.json()
    if (Array.isArray(body?.errors)) return { kind: 'plan', plan: body }
    if (typeof body?.error === 'string') return { kind: 'refused', message: body.error }
  } catch (error) {
    console.error('Organize request failed', error)
  }
  return { kind: 'unknown' }
}

export function previewOrganize(libraryItemId: string, libraryFolderId: string) {
  return postOrganize(`/internal-api/items/${encodeURIComponent(libraryItemId)}/organize/preview`, { libraryFolderId })
}

/** `template` is the one of the preview, so that a change of the settings since then has no effect */
export function organizeLibraryItem(libraryItemId: string, libraryFolderId: string, template?: string) {
  return postOrganize(`/internal-api/items/${encodeURIComponent(libraryItemId)}/organize`, { libraryFolderId, template })
}
