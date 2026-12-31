import type { OrganizeBatchPlan } from '@/types/api'

export interface OrganizeBatchProblem {
  libraryItemId: string
  title: string
  message: string
}

export interface OrganizeBatchSummary {
  /** In the order they have to be moved */
  toMove: OrganizeBatchPlan[]
  problems: OrganizeBatchProblem[]
  organizedCount: number
}

interface Messages {
  sameFolder: string
  /** For a book whose folder is needed by others, but that is already where it belongs */
  blockerStays: (blockerTitle: string) => string
}

/** Keeps track of the folders that books will get. No book may be in the folder of another. */
class TakenFolders {
  private readonly folders = new Set<string>()
  private readonly parents = new Set<string>()

  /** Returns false when the folder overlaps with another one */
  add(path: string): boolean {
    const key = path.normalize('NFC').toLowerCase()
    const parents: string[] = []
    for (let end = key.lastIndexOf('/'); end > 0; end = key.lastIndexOf('/', end - 1)) parents.push(key.slice(0, end))
    if (this.folders.has(key) || this.parents.has(key) || parents.some((parent) => this.folders.has(parent))) return false
    this.folders.add(key)
    parents.forEach((parent) => this.parents.add(parent))
    return true
  }
}

/**
 * The server plans each book by itself, from how the disk is now. This finds the books that only have to wait for
 * another book to move away, and the books that would get the same folder.
 */
export function summarizeOrganizeBatch(books: OrganizeBatchPlan[], messages: Messages): OrganizeBatchSummary {
  const summary: OrganizeBatchSummary = { toMove: [], problems: [], organizedCount: 0 }
  const taken = new TakenFolders()
  const movedIds = new Set<string>()
  const organizedTitles = new Map<string, string>()

  const addProblem = ({ libraryItemId, title }: OrganizeBatchPlan, message: string) => summary.problems.push({ libraryItemId, title, message })
  const addMove = (book: OrganizeBatchPlan) => {
    if (!taken.add(book.newPath!)) return addProblem(book, messages.sameFolder)
    summary.toMove.push(book)
    movedIds.add(book.libraryItemId)
  }

  let waiting: OrganizeBatchPlan[] = []
  for (const book of books) {
    if (book.errors.length && book.newPath && book.errors.every((error) => error.blockedBy)) waiting.push(book)
    else if (book.errors.length || !book.newPath) addProblem(book, book.errors.map((error) => error.message).join('. '))
    else if (book.isOrganized) {
      summary.organizedCount++
      organizedTitles.set(book.libraryItemId, book.title)
    } else addMove(book)
  }

  // A book that moves can make room for a book that makes room for another
  const isFree = (book: OrganizeBatchPlan) => book.errors.every((error) => error.blockedBy!.every((id) => movedIds.has(id)))
  for (let ready = waiting.filter(isFree); ready.length; ready = waiting.filter(isFree)) {
    waiting = waiting.filter((book) => !ready.includes(book))
    ready.forEach(addMove)
  }

  for (const book of waiting) {
    const stayingId = book.errors.flatMap((error) => error.blockedBy!).find((id) => organizedTitles.has(id))
    const message = book.errors.map((error) => error.message).join('. ')
    addProblem(book, stayingId ? `${message}. ${messages.blockerStays(organizedTitles.get(stayingId)!)}` : message)
  }
  return summary
}
