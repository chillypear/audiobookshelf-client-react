import * as actions from '@/app/(main)/settings/organize/actions'
import OrganizeLayoutClient from '@/app/(main)/settings/organize/OrganizeLayoutClient'
import OrganizeLibraryClient from '@/app/(main)/settings/organize/OrganizeLibraryClient'
import { ToastProvider } from '@/contexts/ToastContext'
import type { Library, OrganizeBatchPlan, OrganizeBatchStatus, OrganizeSettings } from '@/types/api'
import { stubServerAction } from '../../../support/stubServerAction'

const settings: OrganizeSettings = {
  template: '{author}/{title}',
  defaultTemplate: '{author}/{title}',
  fields: ['author', 'title'],
  examples: ['Jane Doe/Alone'],
  organizeAfterMatch: false,
  destinations: {},
  error: null
}
const folders = ['/new', '/audiobooks'].map((fullPath, index) => ({ id: `folder-${index}`, fullPath, libraryId: 'lib', updatedAt: 0 }))
const library = { id: 'lib', name: 'Books', mediaType: 'book', folders } as unknown as Library
const book = (id: string, props: Partial<OrganizeBatchPlan>): OrganizeBatchPlan => ({
  libraryItemId: id,
  title: `Title ${id}`,
  currentPath: `/new/${id}`,
  newPath: `/audiobooks/${id}`,
  isOrganized: false,
  warnings: [],
  errors: [],
  ...props
})
const status: OrganizeBatchStatus = { libraryId: 'lib', isRunning: false, isCanceled: false, isStopped: false, total: 1, done: 1, moved: 1, problems: [] }

describe('<OrganizeLayoutClient />', () => {
  const mountLayout = () =>
    cy.mount(
      <ToastProvider>
        <OrganizeLayoutClient initialSettings={settings} />
      </ToastProvider>
    )

  it('shows an example and saves the chosen layout', () => {
    stubServerAction(actions.getOrganizeSettings, async () => ({ ...settings, examples: ['Series example'] }))
    stubServerAction(actions.updateOrganizeTemplate, async (template) => ({ data: { ...settings, template } })).as('save')
    mountLayout()
    cy.contains('button', 'Save').should('be.disabled')
    cy.get('[role=combobox]').click()
    cy.contains('[role=option]', 'Author / Series / Title').click()
    cy.contains('Series example')
    cy.contains('button', 'Save').click()
    cy.get('@save').should('have.been.calledOnceWith', '{author}/{series}/{title}')
    cy.contains('button', 'Save').should('be.disabled')
  })

  it('does not save a custom layout with an error', () => {
    stubServerAction(actions.getOrganizeSettings, async () => ({ ...settings, examples: [], error: 'Unknown field' }))
    mountLayout()
    cy.get('[role=combobox]').click()
    cy.contains('[role=option]', 'Custom').click()
    cy.get('input[type=text]').last().type('x')
    cy.contains('Unknown field')
    cy.contains('button', 'Save').should('be.disabled')
  })
})

describe('<OrganizeLibraryClient />', () => {
  beforeEach(() => {
    localStorage.setItem('organizeFolder-lib', 'folder-1')
  })

  it('previews, asks, and organizes only the books that can move', () => {
    const books = [
      book('a', {}),
      book('b', { newPath: '/audiobooks/A' }),
      book('c', { isOrganized: true }),
      book('d', { errors: [{ code: 'ORGANIZE_BUSY', message: 'It is playing' }] })
    ]
    stubServerAction(actions.previewOrganizeLibrary, async () => ({ data: { template: '{title}', total: 4, books } })).as('preview')
    stubServerAction(actions.organizeLibrary, async () => ({ data: status })).as('organize')
    cy.mount(<OrganizeLibraryClient libraries={[library]} initialStatus={null} />)
    cy.contains('button', 'Preview').click()
    // Not the books of other folders, unless asked
    cy.get('@preview').should('have.been.calledOnceWith', Cypress.sinon.match({ libraryId: 'lib', libraryFolderId: 'folder-1', fromFolderId: 'folder-1' }))
    cy.contains('1 book to move, 1 already organized, 2 with a problem')
    cy.contains('Another book of this preview would get the same folder')
    cy.contains('It is playing')
    cy.contains('button', 'Organize 1 Book').click()
    cy.get('@organize').should('not.have.been.called')
    cy.contains('button', /^Organize$/).click()
    cy.get('@organize').should('have.been.calledOnceWith', {
      libraryId: 'lib',
      libraryFolderId: 'folder-1',
      template: '{title}',
      books: [{ libraryItemId: 'a', newPath: '/audiobooks/a' }]
    })
    cy.contains('1 of 1 books moved')
  })

  it('shows a running batch, and cancels it', () => {
    stubServerAction(actions.getOrganizeLibraryStatus, async () => ({ ...status, total: 9, isRunning: true }))
    stubServerAction(actions.cancelOrganizeLibrary, async () => ({ ...status, total: 9, isCanceled: true })).as('cancel')
    cy.mount(<OrganizeLibraryClient libraries={[library]} initialStatus={{ ...status, total: 9, isRunning: true }} />)
    cy.contains('1 of 9 done')
    cy.contains('button', 'Preview').should('be.disabled')
    cy.contains('button', 'Cancel').click()
    cy.get('@cancel').should('have.been.calledOnce')
    cy.contains('1 of 9 books moved')
  })
})
