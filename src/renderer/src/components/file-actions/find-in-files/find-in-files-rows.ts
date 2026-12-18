import type {
  SearchFileResult,
  SearchMatch,
  SearchResult
} from '../../../../../shared/file-search/code-search-types'
import { sliceTailAtCodeUnitLimit } from '../../../../../shared/text/surrogate-safe-text-slice'

export type FindInFilesRow = {
  key: string
  file: SearchFileResult
  match: SearchMatch
}

// Why: the overlay row is several times a sidebar's width, so it keeps more leading context.
const BEFORE_MAX_CHARS = 64

/** One row per match, in file order, like a flat usage list. */
export function flattenFindInFilesResult(result: SearchResult | null): FindInFilesRow[] {
  if (!result) {
    return []
  }
  const rows: FindInFilesRow[] = []
  for (const file of result.files) {
    file.matches.forEach((match, index) => {
      rows.push({
        key: `${file.relativePath}\u0000${match.line}:${match.column}:${index}`,
        file,
        match
      })
    })
  }
  return rows
}

export function findInFilesRowParts(match: SearchMatch): {
  before: string
  match: string
  after: string
} {
  const content = match.lineContent
  const column = (match.displayColumn ?? match.column) - 1
  const length = match.displayMatchLength ?? match.matchLength
  if (column < 0 || column + length > content.length) {
    return { before: content.trimStart(), match: '', after: '' }
  }
  const rawBefore = content.slice(0, column).trimStart()
  const before =
    rawBefore.length > BEFORE_MAX_CHARS
      ? `…${sliceTailAtCodeUnitLimit(rawBefore, BEFORE_MAX_CHARS).replace(/^\p{M}+/u, '')}`
      : rawBefore
  return {
    before,
    match: content.slice(column, column + length),
    after: content.slice(column + length)
  }
}

export function fileNameOfRelativePath(relativePath: string): string {
  const separator = Math.max(relativePath.lastIndexOf('/'), relativePath.lastIndexOf('\\'))
  return separator === -1 ? relativePath : relativePath.slice(separator + 1)
}
