import { getOrganizeSettings, queueOrganize } from '@/app/(main)/settings/organize/actions'
import { useGlobalToast } from '@/contexts/ToastContext'
import { useUser } from '@/contexts/UserContext'
import { useTypeSafeTranslations } from '@/hooks/useTypeSafeTranslations'
import { useEffect, useRef, useState } from 'react'

/** Whether to organize a book after a match is chosen for it. Starts as the settings say, and only admins can do it. */
export function useOrganizeAfterMatch(libraryItemId: string) {
  const t = useTypeSafeTranslations()
  const { showToast } = useGlobalToast()
  const { userIsAdminOrUp } = useUser()

  const [defaultValue, setDefaultValue] = useState<boolean | null>(null)
  const [choice, setChoice] = useState<boolean | null>(null)
  /** The match can be submitted before the settings are loaded */
  const loading = useRef<Promise<boolean | null>>(Promise.resolve(null))

  useEffect(() => {
    if (!userIsAdminOrUp) return
    let isObsolete = false
    loading.current = getOrganizeSettings()
      .then((settings) => settings.organizeAfterMatch)
      .catch((error) => {
        console.error('Failed to load organize settings', error)
        return null
      })
    loading.current.then((value) => {
      if (!isObsolete) setDefaultValue(value)
    })
    return () => {
      isObsolete = true
    }
  }, [userIsAdminOrUp])

  const organizeAfterMatch = async () => {
    if (!(choice ?? (await loading.current))) return
    try {
      const { error } = await queueOrganize(libraryItemId)
      if (error) showToast(error, { type: 'error' })
      else showToast(t('ToastOrganizeStarted'), { type: 'info' })
    } catch (error) {
      console.error('Failed to organize after a match', error)
      showToast(t('ToastOrganizeFailed'), { type: 'error' })
    }
  }

  return {
    isAvailable: defaultValue !== null,
    isOrganizing: choice ?? !!defaultValue,
    setIsOrganizing: (value: boolean) => setChoice(value),
    organizeAfterMatch
  }
}
