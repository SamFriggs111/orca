import { useCallback, useEffect, useRef, useState } from 'react'
import { translate } from '@/i18n/i18n'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { readWorktreeFileContent } from '@/runtime/files/reads/runtime-file-read-client'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import type { FileSearchResultOwner } from '@/lib/files/search/file-search-result-owner'
import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import type { FindInFilesPreviewSource } from './find-in-files-preview-buffers'
import type { FindInFilesRow } from './find-in-files-rows'

const PREVIEW_READ_DELAY_MS = 60
const MAX_CACHED_FILES = 12

export type FindInFilesPreviewDocument = FindInFilesPreviewSource

export type FindInFilesPreviewState =
  | { status: 'empty' }
  | { status: 'loading' }
  | { status: 'unavailable'; message: string }
  | { status: 'ready'; document: FindInFilesPreviewDocument }

type CachedFile = { document: FindInFilesPreviewDocument } | { unavailable: string }

export function useFindInFilesPreview({
  enabled,
  resultOwner,
  row
}: {
  enabled: boolean
  resultOwner: FileSearchResultOwner | null
  row: FindInFilesRow | null
}): {
  preview: FindInFilesPreviewState
  /** Keeps a later reselection of the file on what the preview last wrote. */
  rememberContent: (filePath: string, content: string) => void
} {
  const [state, setState] = useState<FindInFilesPreviewState>({ status: 'empty' })
  const cacheRef = useRef(new Map<string, CachedFile>())
  const filePath = row?.file.filePath ?? null
  const relativePath = row?.file.relativePath ?? null

  useEffect(() => {
    if (!enabled) {
      return
    }
    if (!filePath || !relativePath || !resultOwner) {
      setState({ status: 'empty' })
      return
    }
    const cache = cacheRef.current
    const show = (cached: CachedFile): void =>
      setState(
        'unavailable' in cached
          ? { status: 'unavailable', message: cached.unavailable }
          : { status: 'ready', document: cached.document }
      )
    const cached = cache.get(filePath)
    if (cached) {
      show(cached)
      return
    }
    let cancelled = false
    const remember = (entry: CachedFile): void => {
      cache.set(filePath, entry)
      if (cache.size > MAX_CACHED_FILES) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) {
          cache.delete(oldest)
        }
      }
      if (!cancelled) {
        show(entry)
      }
    }
    const timer = window.setTimeout(() => {
      setState((current) => (current.status === 'ready' ? current : { status: 'loading' }))
      readWorktreeFileContent(
        {
          target: runtimeTargetForOwnerEnvironment(resultOwner.runtimeEnvironmentId),
          worktreeId: resultOwner.worktreeId,
          worktreePath: resultOwner.rootPath,
          connectionId: getConnectionId(resultOwner.worktreeId) ?? undefined
        },
        filePath
      ).then(
        (file) =>
          remember(
            file.isBinary
              ? {
                  unavailable: translate(
                    'findInFiles.preview.binary',
                    'No preview for binary files'
                  )
                }
              : {
                  document: {
                    filePath,
                    relativePath,
                    language: detectLanguage(relativePath),
                    content: file.content,
                    readOnly: file.readOnly === true,
                    owner: resultOwner
                  }
                }
          ),
        (error: unknown) => {
          if (!cancelled) {
            setState({
              status: 'unavailable',
              message:
                readIpcErrorDetail(error) ??
                translate('findInFiles.preview.failed', 'Could not load the preview')
            })
          }
        }
      )
    }, PREVIEW_READ_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, filePath, relativePath, resultOwner])

  const rememberContent = useCallback((savedFilePath: string, content: string) => {
    const cached = cacheRef.current.get(savedFilePath)
    if (cached && 'document' in cached) {
      cacheRef.current.set(savedFilePath, { document: { ...cached.document, content } })
    }
  }, [])

  return { preview: state, rememberContent }
}
