import { summarizeOrganizeBatch } from '@/lib/organizeBatch'
import type { OrganizeBatchPlan } from '@/types/api'

const messages = { sameFolder: 'same folder', blockerStays: (title: string) => `${title} stays` }
const plan = (id: string, newPath: string | null, props: Partial<OrganizeBatchPlan> = {}): OrganizeBatchPlan => ({
  libraryItemId: id,
  title: id.toUpperCase(),
  currentPath: `/old/${id}`,
  newPath,
  isOrganized: false,
  warnings: [],
  errors: [],
  ...props
})
const blocked = (...blockedBy: string[]) => ({ errors: [{ code: 'ORGANIZE_DESTINATION_CONFLICT', message: 'Blocked', blockedBy }] })
const summarize = (books: OrganizeBatchPlan[]) => {
  const { toMove, problems, organizedCount } = summarizeOrganizeBatch(books, messages)
  return {
    moves: toMove.map((book) => book.libraryItemId),
    problems: problems.map(({ libraryItemId, message }) => `${libraryItemId}: ${message}`),
    organizedCount
  }
}

describe('summarizeOrganizeBatch', () => {
  it('moves the book in the way first', () => {
    const books = [plan('c', '/b/c', blocked('b')), plan('b', '/a/b', blocked('a')), plan('a', '/a/a')]
    expect(summarize(books)).to.deep.equal({ moves: ['a', 'b', 'c'], problems: [], organizedCount: 0 })
  })

  it('explains a book in the way that stays where it is', () => {
    const books = [plan('a', '/s', { isOrganized: true }), plan('b', '/s/b', blocked('a'))]
    expect(summarize(books)).to.deep.equal({ moves: [], problems: ['b: Blocked. A stays'], organizedCount: 1 })
  })

  it('keeps books that are blocked by each other, by another folder, or for another reason', () => {
    const busy = { errors: [...blocked('a').errors, { code: 'ORGANIZE_BUSY', message: 'Playing' }] }
    const books = [plan('a', '/a'), plan('b', '/b', blocked('c')), plan('c', '/c', blocked('b')), plan('d', '/d', blocked('x')), plan('e', '/e', busy)]
    expect(summarize(books)).to.deep.equal({ moves: ['a'], problems: ['e: Blocked. Playing', 'b: Blocked', 'c: Blocked', 'd: Blocked'], organizedCount: 0 })
  })

  it('finds folders that are the same or inside each other', () => {
    const books = [plan('a', '/x/One/Two'), plan('b', '/X/one/two'), plan('c', '/x/one'), plan('d', '/x/one/two/three'), plan('e', '/x/one/two b')]
    expect(summarize(books)).to.deep.equal({ moves: ['a', 'e'], problems: ['b: same folder', 'c: same folder', 'd: same folder'], organizedCount: 0 })
  })
})
