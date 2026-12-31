import * as organizeActions from '@/app/(main)/settings/organize/actions'
import OrganizeAfterMatchClient from '@/app/(main)/settings/organize/OrganizeAfterMatchClient'
import * as matchActions from '@/app/actions/matchActions'
import BookMatchView from '@/components/widgets/match/BookMatchView'
import { ToastProvider } from '@/contexts/ToastContext'
import { UserContext, type UserContextType } from '@/contexts/UserContext'
import type { BookLibraryItem, BookSearchResult, Library, OrganizeSettings } from '@/types/api'
import { stubServerAction } from '../../../../support/stubServerAction'

const settings: OrganizeSettings = {
  template: '{title}',
  defaultTemplate: '{title}',
  organizeAfterMatch: false,
  destinations: {},
  fields: ['title'],
  examples: [],
  error: null
}

describe('Organize after a match', () => {
  const mountMatch = (organizeAfterMatch: boolean, userIsAdminOrUp = true) => {
    stubServerAction(organizeActions.getOrganizeSettings, async () => ({ ...settings, organizeAfterMatch })).as('settings')
    stubServerAction(organizeActions.queueOrganize, async () => ({ data: 'Accepted' })).as('queue')
    stubServerAction(matchActions.applyMatchAction, async () => ({ updated: true }) as matchActions.ApplyMatchActionResult).as('apply')
    const metadata = { title: 'Old' } as BookLibraryItem['media']['metadata']
    cy.mount(
      <UserContext.Provider value={{ userIsAdminOrUp } as UserContextType}>
        <ToastProvider>
          <BookMatchView
            selectedMatchOrig={{ title: 'New' } as BookSearchResult}
            libraryItemId="item"
            media={{ metadata, tags: [] } as unknown as BookLibraryItem['media']}
            mediaMetadata={metadata}
            coverUrl={null}
            availableGenres={[]}
            availableTags={[]}
            availableNarrators={[]}
            availableSeries={[]}
            onDone={cy.stub().as('done')}
          />
        </ToastProvider>
      </UserContext.Provider>
    )
  }
  const submit = () => {
    cy.contains('button', 'Submit').click()
    cy.get('@done').should('have.been.calledOnce')
  }

  it('does not organize when the setting is off', () => {
    mountMatch(false)
    cy.contains('label', 'Organize Files')
    submit()
    cy.get('@queue').should('not.have.been.called')
  })

  it('organizes when the setting is on', () => {
    mountMatch(true)
    cy.contains('label', 'Organize Files')
    submit()
    cy.get('@queue').should('have.been.calledOnceWith', 'item')
  })

  it('can be changed for one match', () => {
    mountMatch(true)
    cy.contains('[cy-id=checkbox-and-label-wrapper]', 'Organize Files').find('input').should('be.checked').click()
    submit()
    cy.get('@queue').should('not.have.been.called')
  })

  it('is not there for other users', () => {
    mountMatch(true, false)
    submit()
    cy.contains('Organize Files').should('not.exist')
    cy.get('@settings').should('not.have.been.called')
    cy.get('@queue').should('not.have.been.called')
  })
})

describe('<OrganizeAfterMatchClient />', () => {
  it('saves the switch and the destination of a library with several folders', () => {
    const folder = (id: string) => ({ id, fullPath: `/${id}`, libraryId: 'lib', updatedAt: 0 })
    const libraries = [
      { id: 'lib', name: 'Books', folders: [folder('new'), folder('audiobooks')] },
      { id: 'single', name: 'Single', folders: [folder('other')] }
    ] as unknown as Library[]
    stubServerAction(organizeActions.updateOrganizeSettings, async (changes) => ({ data: { ...settings, ...changes } })).as('save')
    cy.mount(
      <ToastProvider>
        <OrganizeAfterMatchClient libraries={libraries} initialSettings={settings} />
      </ToastProvider>
    )
    cy.contains('Destination Folder of Single').should('not.exist')
    cy.get('[role=switch]').should('have.attr', 'aria-checked', 'false').click()
    cy.get('[role=switch]').should('have.attr', 'aria-checked', 'true')
    cy.get('[role=combobox]').click()
    cy.contains('[role=option]', '/audiobooks').click()
    cy.get('@save').should('have.been.calledWith', { organizeAfterMatch: true })
    cy.get('@save').should('have.been.calledWith', { destinations: { lib: 'audiobooks' } })
  })
})
