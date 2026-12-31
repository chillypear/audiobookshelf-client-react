'use client'

import Btn from '@/components/ui/Btn'
import Dropdown from '@/components/ui/Dropdown'
import TextInput from '@/components/ui/TextInput'
import Alert from '@/components/widgets/Alert'
import { useGlobalToast } from '@/contexts/ToastContext'
import { useTypeSafeTranslations } from '@/hooks/useTypeSafeTranslations'
import type { OrganizeSettings } from '@/types/api'
import { FormEvent, useEffect, useState, useTransition } from 'react'
import { getOrganizeSettings, updateOrganizeTemplate } from './actions'

const CUSTOM = 'custom'
const EXAMPLE_DELAY_MS = 300

const LAYOUTS = [
  { messageKey: 'LabelLayoutAuthorSeriesNumberTitle', value: '{author}/{series}/{series_number - }{title}' },
  { messageKey: 'LabelLayoutAuthorSeriesHashNumberTitle', value: '{author}/{series}/{#series_number - }{title}' },
  { messageKey: 'LabelLayoutAuthorSeriesTitle', value: '{author}/{series}/{title}' },
  { messageKey: 'LabelLayoutAuthorTitle', value: '{author}/{title}' },
  { messageKey: 'LabelLayoutSeriesNumberTitle', value: '{series}/{series_number - }{title}' }
] as const

export default function OrganizeLayoutClient({ initialSettings }: { initialSettings: OrganizeSettings }) {
  const t = useTypeSafeTranslations()
  const { showToast } = useGlobalToast()
  const [isPending, startTransition] = useTransition()
  const [savedTemplate, setSavedTemplate] = useState(initialSettings.template)
  const [template, setTemplate] = useState(initialSettings.template)
  const [isCustom, setIsCustom] = useState(!LAYOUTS.some((layout) => layout.value === initialSettings.template))
  const [result, setResult] = useState({ template: initialSettings.template, examples: initialSettings.examples, error: initialSettings.error })

  const hasUpdates = template !== savedTemplate
  const isResultCurrent = result.template === template

  // The server works out the examples, so they are exactly what it would do
  useEffect(() => {
    if (isResultCurrent) return
    let isObsolete = false
    const timeout = setTimeout(async () => {
      try {
        const { examples, error } = await getOrganizeSettings(template)
        if (!isObsolete) setResult({ template, examples, error })
      } catch (error) {
        console.error('Failed to load organize examples', error)
      }
    }, EXAMPLE_DELAY_MS)
    return () => {
      isObsolete = true
      clearTimeout(timeout)
    }
  }, [isResultCurrent, template])

  const handleLayoutChange = (value: string | number) => {
    setIsCustom(value === CUSTOM)
    if (value !== CUSTOM) setTemplate(String(value))
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isPending || !hasUpdates) return
    startTransition(async () => {
      try {
        const { data, error } = await updateOrganizeTemplate(template)
        if (data) {
          setSavedTemplate(data.template)
          showToast(t('ToastOrganizeLayoutSaved'), { type: 'success' })
        } else {
          showToast(error, { type: 'error' })
        }
      } catch (error) {
        console.error('Failed to save organize layout', error)
        showToast(t('ToastFailedToUpdate'), { type: 'error' })
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="w-full max-w-96">
        <Dropdown
          label={t('LabelFolderLayout')}
          items={[...LAYOUTS.map((layout) => ({ text: t(layout.messageKey), value: layout.value })), { text: t('LabelCustomLayout'), value: CUSTOM }]}
          value={isCustom ? CUSTOM : template}
          disabled={isPending}
          onChange={handleLayoutChange}
        />
      </div>

      {isCustom && (
        <div>
          <TextInput label={t('LabelCustomLayout')} value={template} disabled={isPending} onChange={setTemplate} />
          <p className="text-foreground-muted mt-1 px-1 text-xs">{t('MessageOrganizeLayoutHelp')}</p>
          <p className="text-foreground-muted mt-1 px-1 font-mono text-xs wrap-anywhere">{initialSettings.fields.map((field) => `{${field}}`).join(' ')}</p>
        </div>
      )}

      {result.error ? (
        <Alert type="error" autoFocus={false}>
          <p>{result.error}</p>
        </Alert>
      ) : (
        <div className={isResultCurrent ? '' : 'opacity-50'}>
          {result.examples.map((example) => (
            <p key={example} className="text-foreground-muted px-1 text-sm wrap-anywhere">
              {t('LabelExampleWithValue', { 0: example })}
            </p>
          ))}
        </div>
      )}

      <div className="flex justify-end">
        <Btn type="submit" color="bg-success text-success-foreground" loading={isPending} disabled={!hasUpdates || !isResultCurrent || !!result.error}>
          {t('ButtonSave')}
        </Btn>
      </div>
    </form>
  )
}
