'use client'

import Btn from '@/components/ui/Btn'
import Dropdown from '@/components/ui/Dropdown'
import Alert from '@/components/widgets/Alert'
import { InfoNote } from '@/components/widgets/audiobook-tools/ToolsInfoNotes'
import { useTypeSafeTranslations } from '@/hooks/useTypeSafeTranslations'
import { getStoredOrganizeFolder, organizeLibraryItem, previewOrganize, storeOrganizeFolder } from '@/lib/organize'
import { mergeClasses } from '@/lib/merge-classes'
import type { BookLibraryItem, LibraryFolder, OrganizePlan } from '@/types/api'
import Link from 'next/link'
import { useEffect, useState } from 'react'

interface OrganizePanelProps {
  libraryItem: BookLibraryItem
  /** Folders of the book's library */
  folders: LibraryFolder[]
}

type Outcome =
  /** `warnings` are only those that the preview did not show */
  | { kind: 'done'; newPath: string; warnings: string[] }
  | { kind: 'failed'; messages: string[] }
  /** The connection was lost during the move. `libraryItem` is the book as it was before. */
  | { kind: 'unknown'; newPath: string; libraryItem: BookLibraryItem }

/** Path of a file inside the book's folder. A loose book has no folder: its path is the file itself. */
function pathInside(folderPath: string, filePath: string) {
  return filePath.startsWith(`${folderPath}/`) ? filePath.slice(folderPath.length + 1) : filePath.slice(filePath.lastIndexOf('/') + 1)
}

function MessageList({ messages }: { messages: string[] }) {
  return (
    <ul className="space-y-1 wrap-anywhere">
      {messages.map((message, index) => (
        <li key={index}>{message}</li>
      ))}
    </ul>
  )
}

/** Same look as a row of MetadataPreviewTable */
function PathRow({ label, path, className }: { label: string; path: string; className?: string }) {
  return (
    <div className={mergeClasses('flex px-4 py-1 text-sm', className)}>
      <div className="w-36 min-w-36 font-semibold">{label}</div>
      <div className="grow wrap-anywhere">{path}</div>
    </div>
  )
}

export default function OrganizePanel({ libraryItem, folders }: OrganizePanelProps) {
  const t = useTypeSafeTranslations()
  const { id: libraryItemId, libraryId } = libraryItem

  const [folderId, setFolderId] = useState(folders.length === 1 ? folders[0].id : null)
  const [action, setAction] = useState<'preview' | 'organize' | null>(null)
  const [preview, setPreview] = useState<{ plan: OrganizePlan; libraryItem: BookLibraryItem } | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  // Never guess the first time: the wrong folder would organize books into the incoming folder
  useEffect(() => {
    const storedId = getStoredOrganizeFolder(libraryId, folders)
    if (storedId) setFolderId(storedId)
  }, [folders, libraryId])

  // The book is a new object after every change, and a preview from before the change may be wrong
  const plan = preview?.libraryItem === libraryItem || action === 'organize' ? preview?.plan : undefined
  const canOrganize = !!plan?.newPath && !plan.errors.length && !plan.isOrganized

  // The server announces a finished move to every open page, also when the answer to the request was lost
  const isDone = outcome?.kind === 'done' || (outcome?.kind === 'unknown' && outcome.libraryItem !== libraryItem && outcome.newPath === libraryItem.path)

  const handleFolderChange = (value: string | number) => {
    setFolderId(String(value))
    storeOrganizeFolder(libraryId, String(value))
    setPreview(null)
    setOutcome(null)
  }

  const handlePreview = async () => {
    if (!folderId) return
    setAction('preview')
    setPreview(null)
    setOutcome(null)
    const response = await previewOrganize(libraryItemId, folderId)
    if (response.kind === 'plan') {
      setPreview({ plan: response.plan, libraryItem })
    } else {
      setOutcome({ kind: 'failed', messages: [response.kind === 'refused' ? response.message : t('MessageOrganizePreviewFailed')] })
    }
    setAction(null)
  }

  const handleOrganize = async () => {
    if (!folderId || !plan?.newPath) return
    const { newPath } = plan
    setAction('organize')
    setOutcome(null)
    const response = await organizeLibraryItem(libraryItemId, folderId, plan.template)
    if (response.kind === 'unknown') {
      setOutcome({ kind: 'unknown', newPath, libraryItem })
    } else if (response.kind === 'refused') {
      setOutcome({ kind: 'failed', messages: [response.message] })
    } else if (response.plan.errors.length) {
      setOutcome({ kind: 'failed', messages: response.plan.errors.map((error) => error.message) })
    } else {
      setOutcome({
        kind: 'done',
        newPath: response.plan.newPath ?? newPath,
        warnings: response.plan.warnings.filter((warning) => !plan.warnings.includes(warning))
      })
    }
    setPreview(null)
    setAction(null)
  }

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-60 flex-1">
          {' '}
          <Dropdown
            label={t('LabelDestinationFolder')}
            value={folderId ?? undefined}
            displayText={folderId ? undefined : t('LabelSelectAFolder')}
            items={folders.map((folder) => ({ text: folder.fullPath, value: folder.id }))}
            disabled={!!action}
            onChange={handleFolderChange}
          />
        </div>{' '}
        <Btn loading={action === 'preview'} disabled={!folderId || !!action} onClick={handlePreview}>
          {t('ButtonPreview')}
        </Btn>
      </div>

      {plan && (
        <div className="flex flex-col gap-4">
          {plan.errors.length > 0 && (
            <Alert type="error">
              <MessageList messages={plan.errors.map((error) => error.message)} />
            </Alert>
          )}
          {plan.warnings.length > 0 && (
            <Alert type="warning" autoFocus={false}>
              <MessageList messages={plan.warnings} />
            </Alert>
          )}
          {plan.isOrganized && !plan.errors.length && (
            <Alert type="success">
              <p>{t('MessageOrganizeAlreadyOrganized')}</p>
            </Alert>
          )}

          {plan.currentPath && (
            <div className="border-border bg-bg w-full border">
              <PathRow label={t('LabelCurrentLocation')} path={plan.currentPath} className="bg-primary/25" />
              {plan.newPath && !plan.isOrganized && <PathRow label={t('LabelNewLocation')} path={plan.newPath} />}
            </div>
          )}

          {plan.newPath && plan.currentPath && plan.moves.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">{t('HeaderLibraryFiles')}</p>
              <div className="border-border bg-bg w-full border">
                <div className="bg-primary/25 text-foreground-muted flex gap-4 px-4 py-2 text-xs font-semibold uppercase">
                  <div className="flex-1">{t('LabelCurrentFileName')}</div>
                  <div className="flex-1">{t('LabelNewFileName')}</div>
                </div>
                <div className="max-h-96 overflow-auto">
                  {plan.moves.map((move, index) => {
                    const from = pathInside(plan.currentPath!, move.from)
                    const to = pathInside(plan.newPath!, move.to)
                    return (
                      <div key={move.from} className={mergeClasses('flex gap-4 px-4 py-2 text-xs sm:text-sm', index % 2 === 1 && 'bg-primary/25')}>
                        <div className="flex-1 wrap-anywhere">{from}</div>
                        <div className={mergeClasses('flex-1 wrap-anywhere', from === to ? 'text-foreground-muted' : 'font-semibold')}>{to}</div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {canOrganize && (
            <div className="flex flex-wrap items-center justify-end gap-4">
              {action === 'organize' && <p className="text-foreground-muted">{t('MessageOrganizeMoving')}</p>}
              <Btn color="bg-primary" loading={action === 'organize'} onClick={handleOrganize}>
                {t('ButtonOrganize')}
              </Btn>
            </div>
          )}
        </div>
      )}

      {isDone ? (
        <>
          <Alert type="success">
            <p className="wrap-anywhere">{t('MessageOrganizeFinished', { path: outcome.newPath })}</p>
          </Alert>
          {outcome.kind === 'done' && outcome.warnings.length > 0 && (
            <Alert type="warning" autoFocus={false}>
              <MessageList messages={outcome.warnings} />
            </Alert>
          )}
        </>
      ) : outcome?.kind === 'unknown' ? (
        <Alert type="warning">
          <p>{t('MessageOrganizeConnectionLost')}</p>
        </Alert>
      ) : outcome?.kind === 'failed' ? (
        <Alert type="error">
          <MessageList messages={outcome.messages} />
        </Alert>
      ) : null}

      <div>
        <InfoNote>
          {t.rich('MessageOrganizeLayoutLink', {
            a: (chunks) => (
              <Link href="/settings/organize" className="underline">
                {chunks}
              </Link>
            )
          })}
        </InfoNote>
        <InfoNote>{t('MessageOrganizeFileNames')}</InfoNote>
      </div>
    </div>
  )
}
