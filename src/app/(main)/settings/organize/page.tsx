import { getCurrentUser, getData, getLibraries } from '@/lib/api'
import { getTypeSafeTranslations } from '@/lib/getTypeSafeTranslations'
import { staticPageMetadata } from '@/lib/pageMetadata'
import { isUserAdminOrUp } from '@/lib/userPermissions'
import type { Metadata } from 'next'
import SettingsContent from '../SettingsContent'
import { getOrganizeLibraryStatus, getOrganizeSettings } from './actions'
import OrganizeLayoutClient from './OrganizeLayoutClient'
import OrganizeLibraryClient from './OrganizeLibraryClient'

export async function generateMetadata(): Promise<Metadata> {
  return staticPageMetadata('TitleSettingsOrganize')
}

export default async function OrganizeSettingsPage() {
  const t = await getTypeSafeTranslations()
  const [currentUser] = await getData(getCurrentUser())
  if (!isUserAdminOrUp(currentUser.user.type)) return <div>{t('MessageFailedToLoadData')}</div>

  const [settings, status, { libraries }] = await getData(getOrganizeSettings(), getOrganizeLibraryStatus(), getLibraries())

  return (
    <>
      <SettingsContent title={t('HeaderOrganizeFiles')} description={t('MessageOrganizeLayoutDescription')}>
        <OrganizeLayoutClient initialSettings={settings} />
      </SettingsContent>
      <SettingsContent title={t('HeaderOrganizeLibrary')} description={t('MessageOrganizeLibraryDescription')}>
        <OrganizeLibraryClient libraries={libraries.filter((library) => library.mediaType === 'book' && library.folders?.length)} initialStatus={status} />
      </SettingsContent>
    </>
  )
}
