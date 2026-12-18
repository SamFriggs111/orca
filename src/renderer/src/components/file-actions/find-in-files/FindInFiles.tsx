import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { workspaceFileRoot } from '@/lib/files/search/workspace-file-root'
import { useModalReturnFocus } from '@/lib/pane-manager/pane-focus/useModalReturnFocus'
import { canRevealRightSidebar } from '@/components/right-sidebar/visibility/right-sidebar-visibility'
import { openMatchResult } from '@/components/right-sidebar/file-explorer/content-search/search-match-open'
import { appStoreActions } from '@/store/actions'
import { toast } from 'sonner'
import { openQuickOpenFile } from '@/components/file-actions/quick-open/quick-open-file-navigation'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import {
  readFindInFilesDraft,
  rememberFindInFilesDraft,
  type FindInFilesDraft
} from './find-in-files-draft'
import { FindInFilesPreviewBuffers } from './find-in-files-preview-buffers'
import { flattenFindInFilesResult, rowFilePath, rowRelativePath } from './find-in-files-rows'
import { FindInFilesView } from './FindInFilesView'
import { useFindInFilesPreview } from './use-find-in-files-preview'
import { useFindInFilesFileMatches } from './use-find-in-files-file-matches'
import { createFindInFilesOwner, useFindInFilesSearch } from './use-find-in-files-search'
import { useFindInFilesSize } from './use-find-in-files-size'
import { FindInFilesResizeHandles } from './FindInFilesResizeHandles'

const CLOSE_LINGER_MS = 300

// Why: the reveal lands after the overlay unmounts, so its frames cannot live in component refs.
const revealFrame: { current: number | null } = { current: null }
const revealInnerFrame: { current: number | null } = { current: null }

export default function FindInFiles(): React.JSX.Element | null {
  const visible = useAppStoreKey('activeModal', (activeModal) => activeModal === 'find-in-files')
  const [lingering, setLingering] = useState(visible)
  useEffect(() => {
    if (visible) {
      setLingering(true)
      return
    }
    const timer = window.setTimeout(() => setLingering(false), CLOSE_LINGER_MS)
    return () => window.clearTimeout(timer)
  }, [visible])

  if (!visible && !lingering) {
    return null
  }
  return <FindInFilesContent visible={visible} />
}

function seededDraft(
  worktreeId: string | null,
  modalData: Record<string, unknown>
): FindInFilesDraft {
  const remembered = readFindInFilesDraft(worktreeId)
  return {
    ...remembered,
    ...(typeof modalData.initialQuery === 'string' ? { query: modalData.initialQuery } : {}),
    ...(typeof modalData.fileMask === 'string' ? { fileMask: modalData.fileMask } : {})
  }
}

function FindInFilesContent({ visible }: { visible: boolean }): React.JSX.Element {
  const t = useTranslate()
  const closeModal = appStoreActions.closeModal
  const modalData = useAppStoreKey('modalData')
  const activeView = useAppStoreKey('activeView')
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const rootPath = workspaceFileRoot(useActiveWorktree())
  const inputRef = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState(() => seededDraft(activeWorktreeId, modalData))
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [openWhenSettled, setOpenWhenSettled] = useState(false)

  const { captureReturnFocus, skipReturnFocus } = useModalReturnFocus(visible)
  const { size, resizeTo, commitSize, resetSize } = useFindInFilesSize()

  const [previousVisible, setPreviousVisible] = useState(visible)
  // Why modalData too: a terminal hands over its selection just after the same key press opened the overlay.
  const [seededFrom, setSeededFrom] = useState(modalData)
  if (visible !== previousVisible || (visible && modalData !== seededFrom)) {
    setPreviousVisible(visible)
    setSeededFrom(modalData)
    if (visible) {
      setDraft(seededDraft(activeWorktreeId, modalData))
      setSelectedKey(null)
    }
  }
  useEffect(() => {
    if (visible) {
      inputRef.current?.select()
    }
  }, [seededFrom, visible])

  const search = useFindInFilesSearch({
    enabled: visible,
    worktreeId: activeWorktreeId,
    rootPath,
    draft
  })
  // Why: a file mask or a regular expression is a text search of chosen files, not a hunt for a file.
  const fileMatches = useFindInFilesFileMatches({
    enabled: visible && !draft.useRegex && draft.fileMask.trim() === '',
    worktreeId: activeWorktreeId,
    rootPath,
    query: draft.query
  })
  const rows = useMemo(
    () => [...fileMatches.rows, ...flattenFindInFilesResult(search.result)],
    [fileMatches.rows, search.result]
  )
  const workspaceOwner = useMemo(
    () =>
      activeWorktreeId && rootPath ? createFindInFilesOwner(activeWorktreeId, rootPath) : null,
    [activeWorktreeId, rootPath]
  )
  const selectedIndex = useMemo(() => {
    if (rows.length === 0) {
      return -1
    }
    const index = selectedKey === null ? -1 : rows.findIndex((row) => row.key === selectedKey)
    return index === -1 ? 0 : index
  }, [rows, selectedKey])
  const selectedRow = rows[selectedIndex] ?? null
  const previewTarget = useMemo(
    () =>
      selectedRow
        ? { filePath: rowFilePath(selectedRow), relativePath: rowRelativePath(selectedRow) }
        : null,
    [selectedRow]
  )
  const { preview, rememberContent } = useFindInFilesPreview({
    enabled: visible,
    resultOwner: workspaceOwner,
    target: previewTarget
  })
  const [previewBuffers] = useState(() => new FindInFilesPreviewBuffers())
  useEffect(() => {
    previewBuffers.setOnSaved(rememberContent)
    return () => previewBuffers.release()
  }, [previewBuffers, rememberContent])

  const handleDraftChange = useCallback(
    (patch: Partial<FindInFilesDraft>) => {
      setDraft((current) => {
        const next = { ...current, ...patch }
        rememberFindInFilesDraft(activeWorktreeId, next)
        return next
      })
      setSelectedKey(null)
      setOpenWhenSettled(false)
    },
    [activeWorktreeId]
  )

  const handleSelectIndex = useCallback(
    (index: number) => setSelectedKey(rows[index]?.key ?? null),
    [rows]
  )

  const handleOpenIndex = useCallback(
    (index: number) => {
      const row = rows[index]
      if (!row || !activeWorktreeId || !rootPath) {
        return
      }
      const resultOwner = search.resultOwner
      if (row.kind === 'match' && !resultOwner) {
        return
      }
      const query = draft.query.trim()
      skipReturnFocus()
      closeModal()
      // Why: the tab reads from disk, so preview edits are written before it opens.
      void previewBuffers.flush().then(() => {
        if (row.kind === 'file') {
          return openQuickOpenFile(
            row.relativePath,
            activeWorktreeId,
            rootPath,
            { pathQuery: query },
            query
          ).catch((error: unknown) => {
            toast.error(error instanceof Error ? error.message : String(error))
          })
        }
        openMatchResult({
          resultOwner,
          fileResult: row.file,
          match: row.match,
          openFile: appStoreActions.openFile,
          setMarkdownViewMode: appStoreActions.setMarkdownViewMode,
          setPendingEditorReveal: appStoreActions.setPendingEditorReveal,
          revealRafRef: revealFrame,
          revealInnerRafRef: revealInnerFrame
        })
        return undefined
      })
    },
    [
      activeWorktreeId,
      closeModal,
      draft.query,
      previewBuffers,
      rootPath,
      rows,
      search.resultOwner,
      skipReturnFocus
    ]
  )

  const settled = !search.loading && search.settledQuery === draft.query && draft.query !== ''
  useEffect(() => {
    if (openWhenSettled && settled) {
      setOpenWhenSettled(false)
      handleOpenIndex(selectedIndex)
    }
  }, [handleOpenIndex, openWhenSettled, selectedIndex, settled])

  const canOpenInSidebar =
    canRevealRightSidebar({ activeView, creationLayoutActive: false }) &&
    draft.query.trim().length > 0
  const handleOpenInSidebar = useCallback(() => {
    skipReturnFocus()
    closeModal()
    appStoreActions.showRightSidebarSearch({
      query: draft.query,
      includePattern: draft.fileMask
    })
  }, [closeModal, draft.fileMask, draft.query, skipReturnFocus])

  const handleOpenAutoFocus = useCallback(
    (event: Event) => {
      captureReturnFocus()
      event.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    },
    [captureReturnFocus]
  )

  return (
    <Dialog
      open={visible}
      onOpenChange={(open) => {
        if (!open) {
          closeModal()
        }
      }}
    >
      <DialogContent
        size="flush"
        showCloseButton={false}
        className="w-max max-w-none overflow-hidden sm:max-w-none"
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {/* Why: the sized box sits inside, so a drag never runs through the dialog's own transition. */}
        <div
          className="relative flex max-h-[calc(100dvh-2rem)] max-w-[calc(100vw-2rem)] flex-col"
          style={size}
        >
          <DialogTitle className="sr-only">{t('findInFiles.title', 'Find in Files')}</DialogTitle>
          <DialogDescription className="sr-only">
            {t('findInFiles.description', 'Search file contents and preview each match')}
          </DialogDescription>
          <FindInFilesView
            inputRef={inputRef}
            draft={draft}
            rows={rows}
            selectedIndex={selectedIndex}
            totalMatches={search.result?.totalMatches ?? 0}
            fileCount={search.result?.files.length ?? 0}
            truncated={search.result?.truncated ?? false}
            loading={search.loading}
            settled={settled}
            fileRowCount={fileMatches.rows.length}
            error={search.error}
            preview={preview}
            previewBuffers={previewBuffers}
            canOpenInSidebar={canOpenInSidebar}
            onDraftChange={handleDraftChange}
            onSelectIndex={handleSelectIndex}
            onOpenIndex={handleOpenIndex}
            onOpenWhenSettled={() => setOpenWhenSettled(true)}
            onOpenInSidebar={handleOpenInSidebar}
          />
          <FindInFilesResizeHandles
            size={size}
            onResize={resizeTo}
            onCommit={commitSize}
            onReset={resetSize}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
