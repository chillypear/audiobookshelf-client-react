import { withBasePath } from '@/lib/basePath'
import type { OrganizePlan } from '@/types/api'

export type OrganizeResponse =
  /** The server's answer. The book can't be organized when it has errors. */
  | { kind: 'plan'; plan: OrganizePlan }
  /** The request was refused before the server looked at the book */
  | { kind: 'refused'; message: string }
  /** No answer, for example because a reverse proxy gave up waiting. The server may still be moving files. */
  | { kind: 'unknown' }

async function postOrganize(url: string, libraryFolderId: string): Promise<OrganizeResponse> {
  try {
    const response = await fetch(withBasePath(url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ libraryFolderId })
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
  return postOrganize(`/internal-api/items/${encodeURIComponent(libraryItemId)}/organize/preview`, libraryFolderId)
}

export function organizeLibraryItem(libraryItemId: string, libraryFolderId: string) {
  return postOrganize(`/internal-api/items/${encodeURIComponent(libraryItemId)}/organize`, libraryFolderId)
}
