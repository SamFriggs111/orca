/**
 * Ranks file paths against a fuzzy query the way an IDE's "go to file" does: letters must appear
 * in order, and a path scores higher when they start words, run together and sit in the file name.
 */

const MATCH = 16
const CONSECUTIVE = 8
const SEGMENT_START = 10
const WORD_START = 8
const CAMEL_HUMP = 7
const IN_FILE_NAME = 3
const GAP_START = 3
const GAP_EXTENSION = 1
const PATH_LENGTH_COST = 0.05
const FILE_NAME_LENGTH_COST = 0.25
// Why: `tak` covers most of `task.rb` but little of `selling_task_completed.json`.
const FILE_NAME_COVERAGE = 16
const RECENT_BONUS = 10
const MAX_SCORED_PATH_LENGTH = 400
// Why: far below the best score the letters are only scattered through a long path.
const MINIMUM_SHARE_OF_BEST = 0.75

export type FuzzyFileMatch = {
  path: string
  score: number
  /** Indexes into `path` of the characters that matched, for highlighting. */
  matched: number[]
}

type Prepared = { lower: string; bonus: Float32Array; fileNameStart: number }

function isLowerLetter(code: number): boolean {
  return code >= 97 && code <= 122
}

function isUpperLetter(code: number): boolean {
  return code >= 65 && code <= 90
}

function prepare(path: string): Prepared | null {
  const lower = path.toLowerCase()
  // Why: a case fold that changes length would shift every index after it.
  if (lower.length !== path.length || path.length > MAX_SCORED_PATH_LENGTH) {
    return null
  }
  const fileNameStart = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1
  const bonus = new Float32Array(path.length)
  for (let index = 0; index < path.length; index += 1) {
    const previous = index === 0 ? 47 : path.charCodeAt(index - 1)
    const current = path.charCodeAt(index)
    let value = 0
    if (previous === 47 || previous === 92) {
      value = SEGMENT_START
    } else if (previous === 95 || previous === 45 || previous === 46 || previous === 32) {
      value = WORD_START
    } else if (isLowerLetter(previous) && isUpperLetter(current)) {
      value = CAMEL_HUMP
    }
    bonus[index] = MATCH + value + (index >= fileNameStart ? IN_FILE_NAME : 0)
  }
  return { lower, bonus, fileNameStart }
}

function isSubsequence(text: string, term: string): boolean {
  let from = 0
  for (let index = 0; index < term.length; index += 1) {
    const found = text.indexOf(term[index], from)
    if (found === -1) {
      return false
    }
    from = found + 1
  }
  return true
}

/**
 * Best alignment of one term. `ending[i][j]` is the best score with term[i] matched at j;
 * `carried[i][j]` is the best of those up to j, less the cost of the characters skipped since.
 */
function scoreTerm(
  prepared: Prepared,
  term: string,
  wantPositions: boolean
): { score: number; matched: number[] } | null {
  const { lower, bonus } = prepared
  const length = lower.length
  const rows = term.length
  const ending: Float64Array[] = []
  const carried: Float64Array[] = []
  for (let row = 0; row < rows; row += 1) {
    const endingRow = new Float64Array(length).fill(-Infinity)
    const carriedRow = new Float64Array(length).fill(-Infinity)
    const character = term[row]
    for (let column = row; column < length; column += 1) {
      if (lower[column] === character) {
        if (row === 0) {
          endingRow[column] = bonus[column]
        } else {
          const consecutive = ending[row - 1][column - 1] + CONSECUTIVE
          const gapped = column >= 2 ? carried[row - 1][column - 2] - GAP_START : -Infinity
          const best = Math.max(consecutive, gapped)
          if (best > -Infinity) {
            endingRow[column] = best + bonus[column]
          }
        }
      }
      carriedRow[column] = Math.max(
        endingRow[column],
        column > 0 ? carriedRow[column - 1] - GAP_EXTENSION : -Infinity
      )
    }
    ending.push(endingRow)
    carried.push(carriedRow)
  }
  let bestColumn = -1
  let best = -Infinity
  const last = ending[rows - 1]
  for (let column = rows - 1; column < length; column += 1) {
    if (last[column] > best) {
      best = last[column]
      bestColumn = column
    }
  }
  if (bestColumn === -1) {
    return null
  }
  const matched: number[] = []
  if (wantPositions) {
    let column = bestColumn
    for (let row = rows - 1; row >= 0; row -= 1) {
      matched.push(column)
      if (row === 0) {
        break
      }
      const target = ending[row][column] - bonus[column]
      if (ending[row - 1][column - 1] + CONSECUTIVE === target) {
        column -= 1
        continue
      }
      // Walk back to the match the gapped score was carried from.
      let previous = column - 2
      let cost = GAP_START
      while (previous > row - 1 && ending[row - 1][previous] - cost !== target) {
        previous -= 1
        cost += GAP_EXTENSION
      }
      column = previous
    }
    matched.reverse()
  }
  return { score: best, matched }
}

function scorePath(
  path: string,
  terms: readonly string[],
  wantPositions: boolean
): { score: number; matched: number[] } | null {
  const prepared = prepare(path)
  if (!prepared) {
    return null
  }
  let score = 0
  const matched: number[] = []
  for (const term of terms) {
    if (!isSubsequence(prepared.lower, term)) {
      return null
    }
    const result = scoreTerm(prepared, term, true)
    if (!result) {
      return null
    }
    score += result.score
    matched.push(...result.matched)
  }
  const { fileNameStart } = prepared
  const extensionStart = path.lastIndexOf('.')
  const stemEnd = extensionStart > fileNameStart ? extensionStart : path.length
  const stemLength = Math.max(1, stemEnd - fileNameStart)
  const matchedInStem = new Set(
    matched.filter((index) => index >= fileNameStart && index < stemEnd)
  )
  score += (matchedInStem.size / stemLength) * FILE_NAME_COVERAGE
  score -= path.length * PATH_LENGTH_COST
  score -= (path.length - fileNameStart) * FILE_NAME_LENGTH_COST
  return { score, matched: wantPositions ? matched : [] }
}

export function splitFuzzyQuery(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean)
}

export function rankFilesFuzzy(
  query: string,
  paths: readonly string[],
  limit: number,
  recentPaths: readonly string[] = []
): FuzzyFileMatch[] {
  const terms = splitFuzzyQuery(query)
  if (terms.length === 0 || limit <= 0) {
    return []
  }
  const recent = new Set(recentPaths)
  const top: { path: string; score: number }[] = []
  for (const path of paths) {
    const result = scorePath(path, terms, false)
    if (!result) {
      continue
    }
    const score = result.score + (recent.has(path) ? RECENT_BONUS : 0)
    if (top.length < limit || score > (top.at(-1)?.score ?? -Infinity)) {
      let insertAt = top.length
      while (insertAt > 0 && top[insertAt - 1].score < score) {
        insertAt -= 1
      }
      top.splice(insertAt, 0, { path, score })
      if (top.length > limit) {
        top.pop()
      }
    }
  }
  const floor = top.length > 0 ? top[0].score * MINIMUM_SHARE_OF_BEST : 0
  return top
    .filter((entry) => entry.score >= floor)
    .map(({ path, score }) => ({
      path,
      score,
      matched: scorePath(path, terms, true)?.matched ?? []
    }))
}
