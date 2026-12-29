'use client'

import Btn from '@/components/ui/Btn'
import Dropdown from '@/components/ui/Dropdown'
import Alert from '@/components/widgets/Alert'
import ConfirmDialog from '@/components/widgets/ConfirmDialog'
import { useTypeSafeTranslations } from '@/hooks/useTypeSafeTranslations'
import { getStoredOrganizeFolder, storeOrganizeFolder } from '@/lib/organize'
import type { Library, OrganizeBatchPlan, OrganizeBatchStatus } from '@/types/api'
import { ReactNode, useEffect, useRef, useState } from 'react'
import { cancelOrganizeLibrary, getOrganizeLibraryStatus, organizeLibrary, previewOrganizeLibrary } from './actions'

const PREVIEW_PAGE_SIZE = 50
const STATUS_INTERVAL_MS = 2000
const ALL_FOLDERS = 'all'

interface Preview {
  template: string
  toMove: OrganizeBatchPlan[]
  problems: { libraryItemId: string; title: string; message: string }[]
  organizedCount: number
}

/** Two books that would get the same folder don't conflict yet on disk, so the server can't see it in the preview */
function toPreview(template: string, books: OrganizeBatchPlan[], sameFolderMessage: string): Preview {
  const preview: Preview = { template, toMove: [], problems: [], organizedCount: 0 }
  const takenPaths = new Set<string>()
  for (const book of books) {
    const addProblem = (message: string) => preview.problems.push({ libraryItemId: book.libraryItemId, title: book.title, message })
    if (book.errors.length) {
      addProblem(book.errors.map((error) => error.message).join('. '))
    } else if (book.isOrganized) {
      preview.organizedCount++
    } else if (book.newPath) {
      const key = book.newPath.normalize('NFC').toLowerCase()
      if (takenPaths.has(key)) addProblem(sameFolderMessage)
      else preview.toMove.push(book)
      takenPaths.add(key)
    }
  }
  return preview
}

function BookList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-2 font-semibold">{title}</p>
      <div className="border-border bg-bg max-h-96 w-full overflow-auto border">{children}</div>
    </div>
  )
}

function ProblemList({ title, problems }: { title: string; problems: Preview['problems'] }) {
  if (!problems.length) return null
  return (
    <BookList title={title}>
      {problems.map((problem) => (
        <div key={problem.libraryItemId} className="even:bg-primary/25 px-4 py-2 text-sm wrap-anywhere">
          <p className="font-semibold">{problem.title}</p>
          <p className="text-error">{problem.message}</p>
        </div>
      ))}
    </BookList>
  )
}

export default function OrganizeLibraryClient({ libraries, initialStatus }: { libraries: Library[]; initialStatus: OrganizeBatchStatus | null }) {
  const t = useTypeSafeTranslations()
  const [libraryId, setLibraryId] = useState(libraries[0]?.id)
  const [folderId, setFolderId] = useState<string | null>(null)
  const [fromFolderId, setFromFolderId] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [previewProgress, setPreviewProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isConfirming, setIsConfirming] = useState(false)
  const [isStarting, setIsStarting] = useState(false)
  const [status, setStatus] = useState(initialStatus)
  /** Changes when a running preview is no longer wanted */
  const previewId = useRef(0)

  const library = libraries.find((item) => item.id === libraryId)
  const folders = library?.folders ?? []
  const folderItems = folders.map((folder) => ({ text: folder.fullPath, value: folder.id }))
  const isRunning = !!status?.isRunning
  const isBusy = isRunning || isStarting || previewProgress !== null

  // By default only books that are already in the destination, because books in an incoming folder may not be matched yet
  useEffect(() => {
    const libraryFolders = libraries.find((item) => item.id === libraryId)?.folders ?? []
    const id = libraryFolders.length === 1 ? libraryFolders[0].id : libraryId ? getStoredOrganizeFolder(libraryId, libraryFolders) : null
    setFolderId(id)
    setFromFolderId(id)
  }, [libraries, libraryId])

  useEffect(() => {
    if (!isRunning) return
    const interval = setInterval(async () => {
      try {
        setStatus(await getOrganizeLibraryStatus())
      } catch (error) {
        console.error('Failed to load organize status', error)
      }
    }, STATUS_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [isRunning])

  const clearResults = () => {
    previewId.current++
    setPreview(null)
    setPreviewProgress(null)
    setError(null)
    setStatus(null)
  }

  const handlePreview = async () => {
    if (!libraryId || !folderId || !fromFolderId) return
    clearResults()
    const id = previewId.current
    setPreviewProgress('0%')
    try {
      const books = new Map<string, OrganizeBatchPlan>()
      let template: string | undefined
      let total = 1
      for (let offset = 0; offset < total; offset += PREVIEW_PAGE_SIZE) {
        const { data, error }: Awaited<ReturnType<typeof previewOrganizeLibrary>> = await previewOrganizeLibrary({
          libraryId,
          libraryFolderId: folderId,
          fromFolderId: fromFolderId === ALL_FOLDERS ? undefined : fromFolderId,
          template,
          offset,
          limit: PREVIEW_PAGE_SIZE
        })
        if (previewId.current !== id) return
        if (!data) throw new Error(error)
        // Every page has to use the layout of the first one
        template = data.template
        total = data.total
        data.books.forEach((book) => books.set(book.libraryItemId, book))
        setPreviewProgress(`${total ? Math.min(100, Math.round(((offset + PREVIEW_PAGE_SIZE) / total) * 100)) : 100}%`)
      }
      setPreview(toPreview(template!, [...books.values()], t('MessageOrganizeSameFolder')))
    } catch (error) {
      if (previewId.current !== id) return
      console.error('Failed to preview library', error)
      setError(t('MessageOrganizePreviewFailed'))
    }
    setPreviewProgress(null)
  }

  const handleOrganize = async () => {
    setIsConfirming(false)
    if (!preview || !libraryId || !folderId) return
    setIsStarting(true)
    try {
      const books = preview.toMove.map(({ libraryItemId, newPath }) => ({ libraryItemId, newPath: newPath! }))
      const { data, error } = await organizeLibrary({ libraryId, libraryFolderId: folderId, template: preview.template, books })
      if (data) {
        setPreview(null)
        setStatus(data)
      } else {
        setError(error)
      }
    } catch (error) {
      // The server may have started. Its status says so.
      console.error('Failed to start organizing', error)
      setPreview(null)
      setStatus(await getOrganizeLibraryStatus().catch(() => null))
    }
    setIsStarting(false)
  }

  const handleCancel = async () => {
    try {
      setStatus(await cancelOrganizeLibrary())
    } catch (error) {
      console.error('Failed to cancel organizing', error)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Dropdown
          label={t('LabelLibrary')}
          items={libraries.map((item) => ({ text: item.name, value: item.id }))}
          value={libraryId}
          disabled={isBusy}
          onChange={(value) => {
            clearResults()
            setLibraryId(String(value))
          }}
        />
        <Dropdown
          label={t('LabelBooksInFolder')}
          items={[...folderItems, { text: t('LabelAllFolders'), value: ALL_FOLDERS }]}
          value={fromFolderId ?? undefined}
          displayText={fromFolderId ? undefined : t('LabelSelectAFolder')}
          disabled={isBusy}
          onChange={(value) => {
            clearResults()
            setFromFolderId(String(value))
          }}
        />
        <Dropdown
          label={t('LabelDestinationFolder')}
          items={folderItems}
          value={folderId ?? undefined}
          displayText={folderId ? undefined : t('LabelSelectAFolder')}
          disabled={isBusy}
          onChange={(value) => {
            clearResults()
            setFolderId(String(value))
            storeOrganizeFolder(libraryId, String(value))
          }}
        />
      </div>

      <div className="flex justify-end">
        <Btn loading={previewProgress !== null} progress={previewProgress ?? undefined} disabled={isBusy || !folderId || !fromFolderId} onClick={handlePreview}>
          {t('ButtonPreview')}
        </Btn>
      </div>

      {error && (
        <Alert type="error">
          <p>{error}</p>
        </Alert>
      )}

      {preview && (
        <>
          <Alert type="info">
            <p>{t('MessageOrganizeLibrarySummary', { move: preview.toMove.length, organized: preview.organizedCount, problems: preview.problems.length })}</p>
          </Alert>
          <ProblemList title={t('HeaderOrganizeProblems')} problems={preview.problems} />
          {preview.toMove.length > 0 && (
            <>
              <BookList title={t('HeaderOrganizeMoves')}>
                {preview.toMove.map((book) => (
                  <div key={book.libraryItemId} className="even:bg-primary/25 px-4 py-2 text-sm wrap-anywhere">
                    <p className="font-semibold">{book.title}</p>
                    <p className="text-foreground-muted">{book.currentPath}</p>
                    <p className="flex">
                      <span className="material-symbols me-1 text-base" aria-hidden="true">
                        subdirectory_arrow_right
                      </span>
                      <span>{book.newPath}</span>
                    </p>
                    {book.warnings.map((warning) => (
                      <p key={warning} className="text-warning">
                        {warning}
                      </p>
                    ))}
                  </div>
                ))}
              </BookList>
              <div className="flex justify-end">
                <Btn color="bg-primary" loading={isStarting} onClick={() => setIsConfirming(true)}>
                  {t('ButtonOrganizeBooks', { count: preview.toMove.length })}
                </Btn>
              </div>
            </>
          )}
        </>
      )}

      {status && (
        <>
          {status.isRunning ? (
            <div className="flex flex-wrap items-center justify-end gap-4">
              <p className="grow" role="status">
                {t('MessageOrganizeLibraryRunning', { done: status.done, total: status.total })}
              </p>
              <Btn color="bg-error text-error-foreground" loading={status.isCanceled} onClick={handleCancel}>
                {t('ButtonCancel')}
              </Btn>
            </div>
          ) : (
            <Alert type={status.isStopped ? 'error' : 'success'}>
              <p>
                {status.isStopped
                  ? t('MessageOrganizeLibraryStopped', { moved: status.moved, total: status.total })
                  : t('MessageOrganizeLibraryFinished', { moved: status.moved, total: status.total })}
              </p>
            </Alert>
          )}
          <ProblemList title={t('HeaderOrganizeProblems')} problems={status.problems} />
        </>
      )}

      <ConfirmDialog
        isOpen={isConfirming}
        message={t('MessageConfirmOrganizeLibrary', { count: preview?.toMove.length ?? 0 })}
        yesButtonText={t('ButtonOrganize')}
        yesButtonClassName="bg-primary"
        onClose={() => setIsConfirming(false)}
        onConfirm={handleOrganize}
      />
    </div>
  )
}
