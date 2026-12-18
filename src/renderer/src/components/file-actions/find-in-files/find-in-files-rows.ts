import type {
  SearchFileResult,
  SearchMatch,
  SearchResult
} from '../../../../../shared/file-search/code-search-types'
import { sliceTailAtCodeUnitLimit } from '../../../../../shared/text/surrogate-safe-text-slice'

export type FindInFilesMatchRow = {
  kind: 'match'
  key: string
  file: SearchFileResult
  match: SearchMatch
}

/** A file whose name or path fuzzily matches the query, like a Go to File result. */
export type FindInFilesFileRow = {
  kind: 'file'
  key: string
  filePath: string
  relativePath: string
  /** Indexes into `relativePath` of the characters the query matched. */
  matched: ReadonlySet<number>
}

export type FindInFilesRow = FindInFilesFileRow | FindInFilesMatchRow

export function rowFilePath(row: FindInFilesRow): string {
  return row.kind === 'file' ? row.filePath : row.file.filePath
}

export function rowRelativePath(row: FindInFilesRow): string {
  return row.kind === 'file' ? row.relativePath : row.file.relativePath
}

// Why: the overlay row is several times a sidebar's width, so it keeps more leading context.
const BEFORE_MAX_CHARS = 64

/** One row per match, in file order, like a flat usage list. */
export function flattenFindInFilesResult(result: SearchResult | null): FindInFilesMatchRow[] {
  if (!result) {
    return []
  }
  const rows: FindInFilesMatchRow[] = []
  for (const file of result.files) {
    file.matches.forEach((match, index) => {
      rows.push({
        kind: 'match',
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

/** Splits `text` (which starts at `offset` in the path) into runs of highlighted and plain characters. */
export function highlightedRuns(
  text: string,
  offset: number,
  indexes: ReadonlySet<number>
): { text: string; highlighted: boolean }[] {
  const runs: { text: string; highlighted: boolean }[] = []
  for (let index = 0; index < text.length; index += 1) {
    const highlighted = indexes.has(offset + index)
    const last = runs.at(-1)
    if (last && last.highlighted === highlighted) {
      last.text += text[index]
    } else {
      runs.push({ text: text[index], highlighted })
    }
  }
  return runs
}
