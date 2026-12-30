'use server'

import { apiRequest } from '@/lib/api'
import { ApiError } from '@/lib/apiErrors'
import type { OrganizeBatchBook, OrganizeBatchPreview, OrganizeBatchStatus, OrganizeSettings } from '@/types/api'

/** Next hides the messages of errors that a server action throws, but here they tell the user what to change */
type Result<T> = { data: T; error?: undefined } | { data?: undefined; error: string }

async function toResult<T>(request: Promise<T>): Promise<Result<T>> {
  try {
    return { data: await request }
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message }
    throw error
  }
}

/** The examples are for `template`, or for the saved template without it */
export async function getOrganizeSettings(template?: string): Promise<OrganizeSettings> {
  return apiRequest<OrganizeSettings>(`/api/tools/organize/settings${template === undefined ? '' : `?template=${encodeURIComponent(template)}`}`)
}

export async function updateOrganizeTemplate(template: string): Promise<Result<OrganizeSettings>> {
  return updateOrganizeSettings({ template })
}

/** Destinations are added to the saved ones */
export async function updateOrganizeSettings(
  changes: Partial<Pick<OrganizeSettings, 'template' | 'organizeAfterMatch' | 'destinations'>>
): Promise<Result<OrganizeSettings>> {
  return toResult(apiRequest<OrganizeSettings>('/api/tools/organize/settings', { method: 'PATCH', body: JSON.stringify(changes) }))
}

/** Organizes in the background, into the destination of the settings. The task of the book shows how it went. */
export async function queueOrganize(libraryItemId: string): Promise<Result<unknown>> {
  return toResult(apiRequest(`/api/tools/item/${encodeURIComponent(libraryItemId)}/organize/queue`, { method: 'POST' }))
}

interface BatchTarget {
  libraryId: string
  libraryFolderId: string
}

export async function previewOrganizeLibrary(
  payload: BatchTarget & { fromFolderId?: string; template?: string; offset: number; limit: number }
): Promise<Result<OrganizeBatchPreview>> {
  return toResult(apiRequest<OrganizeBatchPreview>('/api/tools/organize/batch/preview', { method: 'POST', body: JSON.stringify(payload) }))
}

export async function organizeLibrary(payload: BatchTarget & { template: string; books: OrganizeBatchBook[] }): Promise<Result<OrganizeBatchStatus>> {
  return toResult(apiRequest<OrganizeBatchStatus>('/api/tools/organize/batch', { method: 'POST', body: JSON.stringify(payload) }))
}

export async function getOrganizeLibraryStatus(): Promise<OrganizeBatchStatus | null> {
  return (await apiRequest<{ status: OrganizeBatchStatus | null }>('/api/tools/organize/batch')).status
}

export async function cancelOrganizeLibrary(): Promise<OrganizeBatchStatus | null> {
  return (await apiRequest<{ status: OrganizeBatchStatus | null }>('/api/tools/organize/batch', { method: 'DELETE' })).status
}
