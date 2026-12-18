import { useMemo } from 'react'
import { joinPath } from '@/lib/path'
import { useQuickOpenHistory } from '@/lib/files/search/quick-open-file-history'
import { useRuntimeFileListForWorktree } from '@/components/file-actions/quick-open/quick-open-file-list'
import { isTextSearchQuery } from '@/components/right-sidebar/file-explorer/content-search/useFileSearchRunner'
import { rankFilesFuzzy } from './find-in-files-fuzzy-rank'
import type { FindInFilesFileRow } from './find-in-files-rows'

const FILE_ROW_LIMIT = 6

/** Files whose path fuzzily matches the query, to list above the text matches. */
export function useFindInFilesFileMatches({
  enabled,
  worktreeId,
  rootPath,
  query
}: {
  enabled: boolean
  worktreeId: string | null
  rootPath: string | null
  query: string
}): { rows: FindInFilesFileRow[]; loading: boolean } {
  const trimmedQuery = query.trim()
  const active = enabled && isTextSearchQuery(trimmedQuery)
  const history = useQuickOpenHistory(worktreeId, rootPath)
  const { files, loading } = useRuntimeFileListForWorktree({
    enabled: active,
    worktreeId,
    query: trimmedQuery,
    recentPaths: history
  })
  const rows = useMemo<FindInFilesFileRow[]>(() => {
    if (!active || !rootPath) {
      return []
    }
    return rankFilesFuzzy(trimmedQuery, files, FILE_ROW_LIMIT, history).map((item) => ({
      kind: 'file',
      key: `file\u0000${item.path}`,
      filePath: joinPath(rootPath, item.path),
      relativePath: item.path,
      matched: new Set(item.matched)
    }))
  }, [active, files, history, rootPath, trimmedQuery])
  return { rows, loading: active && loading }
}
