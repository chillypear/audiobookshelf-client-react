'use client'

import Dropdown from '@/components/ui/Dropdown'
import { useGlobalToast } from '@/contexts/ToastContext'
import { useTypeSafeTranslations } from '@/hooks/useTypeSafeTranslations'
import type { Library, OrganizeSettings } from '@/types/api'
import { useState, useTransition } from 'react'
import SettingsToggleSwitch from '../SettingsToggleSwitch'
import { updateOrganizeSettings } from './actions'

export default function OrganizeAfterMatchClient({ libraries, initialSettings }: { libraries: Library[]; initialSettings: OrganizeSettings }) {
  const t = useTypeSafeTranslations()
  const { showToast } = useGlobalToast()
  const [isPending, startTransition] = useTransition()
  const [settings, setSettings] = useState(initialSettings)

  const save = (changes: Parameters<typeof updateOrganizeSettings>[0]) =>
    startTransition(async () => {
      try {
        const { data, error } = await updateOrganizeSettings(changes)
        if (data) setSettings(data)
        else showToast(error, { type: 'error' })
      } catch (error) {
        console.error('Failed to save organize settings', error)
        showToast(t('ToastFailedToUpdate'), { type: 'error' })
      }
    })

  return (
    <div className="flex flex-col gap-4">
      <SettingsToggleSwitch
        label={t('LabelOrganizeAfterMatch')}
        value={settings.organizeAfterMatch}
        disabled={isPending}
        onChange={(organizeAfterMatch) => save({ organizeAfterMatch })}
      />
      {/* The only folder of a library needs no choice */}
      {libraries
        .filter((library) => (library.folders?.length ?? 0) > 1)
        .map((library) => {
          const folders = library.folders!
          const folderId = folders.find((folder) => folder.id === settings.destinations[library.id])?.id
          return (
            <div key={library.id} className="w-full max-w-96">
              <Dropdown
                label={t('LabelDestinationFolderOf', { library: library.name })}
                items={folders.map((folder) => ({ text: folder.fullPath, value: folder.id }))}
                value={folderId}
                displayText={folderId ? undefined : t('LabelSelectAFolder')}
                disabled={isPending}
                onChange={(value) => save({ destinations: { [library.id]: String(value) } })}
              />
            </div>
          )
        })}
    </div>
  )
}
