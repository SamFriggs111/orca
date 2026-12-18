import { useEffect, useState } from 'react'
import { translate } from '@/i18n/i18n'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { RuntimeRpcDeadlineError } from '@/runtime/rpc/calls/abortable-runtime-environment-call'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { getRuntimeFileSearchRejectedField } from '@/runtime/files/search/runtime-file-search-bounds'
import { searchRuntimeFiles } from '@/runtime/files/search/runtime-file-search-client'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import { isTwinWorkspace } from '@/lib/workspace/ownership/resolve-owner'
import {
  getExecutionHostIdForWorktree,
  runtimeEnvironmentIdOrLocalUnlessTwin
} from '@/lib/workspace/ownership/worktree-runtime-owner'
import {
  createFileSearchResultOwner,
  type FileSearchResultOwner
} from '@/lib/files/search/file-search-result-owner'
import {
  getTextSearchTimeoutMessage,
  getTextSearchTooLongMessage,
  isTextSearchQuery
} from '@/components/right-sidebar/file-explorer/content-search/useFileSearchRunner'
import { useAppStore } from '@/store/index'
import type { SearchResult } from '../../../../../shared/file-search/code-search-types'
import type { FindInFilesDraft } from './find-in-files-draft'

const SEARCH_DEBOUNCE_MS = 200
const SEARCH_MAX_RESULTS = 1000

export type FindInFilesSearchState = {
  /** The query the visible rows answer; rows of an older query stay up while the next scan runs. */
  settledQuery: string
  result: SearchResult | null
  resultOwner: FileSearchResultOwner | null
  error: string | null
  loading: boolean
}

const IDLE_STATE: FindInFilesSearchState = {
  settledQuery: '',
  result: null,
  resultOwner: null,
  error: null,
  loading: false
}

/** The route to a workspace's files, for rows and previews that exist before any text scan answers. */
export function createFindInFilesOwner(
  worktreeId: string,
  rootPath: string
): FileSearchResultOwner {
  const appState = useAppStore.getState()
  return createFileSearchResultOwner(
    worktreeId,
    runtimeEnvironmentIdOrLocalUnlessTwin(appState, worktreeId),
    { rootPath, executionHostId: getExecutionHostIdForWorktree(appState, worktreeId) }
  )
}

export function useFindInFilesSearch({
  enabled,
  worktreeId,
  rootPath,
  draft
}: {
  enabled: boolean
  worktreeId: string | null
  rootPath: string | null
  draft: FindInFilesDraft
}): FindInFilesSearchState {
  const [state, setState] = useState<FindInFilesSearchState>(IDLE_STATE)
  const { query, caseSensitive, wholeWord, useRegex, fileMask } = draft

  useEffect(() => {
    // Why: a closing overlay keeps its rows through the exit animation.
    if (!enabled) {
      return
    }
    if (!isTextSearchQuery(query)) {
      setState(IDLE_STATE)
      return
    }
    const settle = (next: Omit<FindInFilesSearchState, 'settledQuery' | 'loading'>): void =>
      setState({ ...next, settledQuery: query, loading: false })
    const includePattern = fileMask.trim() || undefined
    const rejectedField = getRuntimeFileSearchRejectedField({ query, includePattern })
    if (rejectedField) {
      settle({
        result: null,
        resultOwner: null,
        error: getTextSearchTooLongMessage(rejectedField)
      })
      return
    }
    const appState = useAppStore.getState()
    if (!worktreeId || !rootPath || isTwinWorkspace(appState, worktreeId)) {
      settle({
        result: null,
        resultOwner: null,
        error: translate('fileSearch.unavailable', 'Not available here')
      })
      return
    }
    const resultOwner = createFindInFilesOwner(worktreeId, rootPath)
    const runtimeEnvironmentId = resultOwner.runtimeEnvironmentId
    const controller = new AbortController()
    setState((current) => ({ ...current, loading: true }))
    const timer = window.setTimeout(() => {
      searchRuntimeFiles(
        {
          target: runtimeTargetForOwnerEnvironment(runtimeEnvironmentId),
          worktreeId,
          worktreePath: rootPath,
          connectionId: getConnectionId(worktreeId) ?? undefined
        },
        {
          query,
          rootPath,
          caseSensitive,
          wholeWord,
          useRegex,
          includePattern,
          maxResults: SEARCH_MAX_RESULTS,
          searchLane: 'find-in-files'
        },
        controller.signal
      ).then(
        (result) => {
          if (!controller.signal.aborted) {
            settle({ result, resultOwner, error: null })
          }
        },
        (error: unknown) => {
          if (controller.signal.aborted) {
            return
          }
          settle({
            result: null,
            resultOwner: null,
            error:
              error instanceof RuntimeRpcDeadlineError
                ? getTextSearchTimeoutMessage()
                : (readIpcErrorDetail(error) ??
                  translate('fileSearch.failed', 'Search failed. Try again.'))
          })
        }
      )
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, worktreeId, rootPath, query, caseSensitive, wholeWord, useRegex, fileMask])

  return state
}
