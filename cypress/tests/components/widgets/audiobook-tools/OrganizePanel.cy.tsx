import OrganizePanel from '@/components/widgets/audiobook-tools/OrganizePanel'
import type { BookLibraryItem, OrganizePlan } from '@/types/api'

const folders = ['/new', '/audiobooks'].map((fullPath, index) => ({ id: `folder-${index}`, fullPath, libraryId: 'lib', updatedAt: 0 }))
const libraryItem = { id: 'book', libraryId: 'lib', path: '/new/rip' } as BookLibraryItem
const movedItem = { ...libraryItem, path: '/audiobooks/Jane Doe/Alone' } as BookLibraryItem
const plan: OrganizePlan = {
  currentPath: '/new/rip',
  newPath: movedItem.path,
  isOrganized: false,
  moves: [{ from: '/new/rip/final.m4b', to: `${movedItem.path}/Alone.m4b` }],
  warnings: ['A warning'],
  errors: []
}

describe('<OrganizePanel />', () => {
  const mountPanel = (item = libraryItem) => cy.mount(<OrganizePanel libraryItem={item} folders={folders} />)
  const stubPreview = (body: object) => cy.intercept('POST', '**/internal-api/items/book/organize/preview', { body }).as('preview')
  const openPreview = () => {
    cy.contains('button', 'Preview').click()
    cy.wait('@preview').its('request.body').should('deep.equal', { libraryFolderId: 'folder-1' })
  }

  beforeEach(() => {
    localStorage.setItem('organizeFolder-lib', 'folder-1')
  })

  it('does not guess the destination folder', () => {
    localStorage.clear()
    mountPanel()
    cy.contains('button', 'Preview').should('be.disabled')
  })

  it('shows the plan, then organizes', () => {
    stubPreview(plan)
    cy.intercept('POST', '**/internal-api/items/book/organize', { body: { ...plan, isMoved: true, warnings: ['A warning', 'Cleanup failed'] } }).as('organize')
    mountPanel()
    openPreview()
    cy.contains('/audiobooks/Jane Doe/Alone')
    cy.contains('Alone.m4b')
    cy.contains('A warning')
    cy.contains('button', 'Organize').click()
    cy.wait('@organize').its('request.body').should('deep.equal', { libraryFolderId: 'folder-1' })
    cy.contains('Done. The book is now in /audiobooks/Jane Doe/Alone')
    cy.contains('Cleanup failed')
    cy.contains('A warning').should('not.exist')
  })

  it('has no Organize button when the plan has errors', () => {
    stubPreview({ ...plan, moves: [], errors: [{ code: 'ORGANIZE_DESTINATION_CONFLICT', message: 'It already exists' }] })
    mountPanel()
    openPreview()
    cy.contains('It already exists')
    cy.contains('button', 'Organize').should('not.exist')
  })

  it('drops the preview when the book changes', () => {
    stubPreview(plan)
    mountPanel().then(({ rerender }) => {
      openPreview()
      cy.contains('button', 'Organize').then(() => rerender(<OrganizePanel libraryItem={{ ...libraryItem }} folders={folders} />))
      cy.contains('button', 'Organize').should('not.exist')
    })
  })

  it('does not call a lost connection a failure, and notices when the move is done', () => {
    stubPreview(plan)
    cy.intercept('POST', '**/internal-api/items/book/organize', { statusCode: 504, body: 'Gateway timeout' })
    mountPanel().then(({ rerender }) => {
      openPreview()
      cy.contains('button', 'Organize').click()
      cy.contains('The connection was lost').then(() => rerender(<OrganizePanel libraryItem={movedItem} folders={folders} />))
      cy.contains('Done. The book is now in')
    })
  })
})
