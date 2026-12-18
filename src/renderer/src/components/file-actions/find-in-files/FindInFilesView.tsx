import React, { Suspense, lazy, useId } from 'react'
import { CaseSensitive, Loader2, Regex, Search as SearchIcon, WholeWord } from 'lucide-react'
import { ImeInput } from '@/lib/text-input/ime/ime-text-field'
import { isImeCompositionKeyDown } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { splitTrailingSegment } from '@/components/file-actions/file-path-cursor-tooltip'
import { ToggleButton } from '@/components/right-sidebar/file-explorer/content-search/SearchResultItems'
import {
  EXPLORER_QUERY_FIELD_CLASS,
  EXPLORER_QUERY_INPUT_CLASS
} from '@/components/right-sidebar/file-explorer/panel/explorer-query-field-class'
import { cn } from '@/lib/class-names'
import type { FindInFilesDraft } from './find-in-files-draft'
import type { FindInFilesPreviewBuffers } from './find-in-files-preview-buffers'
import { rowFilePath, rowRelativePath, type FindInFilesRow } from './find-in-files-rows'
import type { FindInFilesPreviewState } from './use-find-in-files-preview'
import { FindInFilesResultsList, findInFilesOptionId } from './FindInFilesResultsList'

const FindInFilesPreview = lazy(() => import('./FindInFilesPreview'))

const PAGE_STEP = 10

export type FindInFilesViewProps = {
  inputRef: React.RefObject<HTMLInputElement | null>
  draft: FindInFilesDraft
  rows: FindInFilesRow[]
  selectedIndex: number
  totalMatches: number
  fileCount: number
  truncated: boolean
  loading: boolean
  /** A scan has answered the current query, so an empty list means no matches. */
  settled: boolean
  /** How many of the rows are files matched by name; they lead the list. */
  fileRowCount: number
  error: string | null
  preview: FindInFilesPreviewState
  previewBuffers: FindInFilesPreviewBuffers
  canOpenInSidebar: boolean
  onDraftChange: (patch: Partial<FindInFilesDraft>) => void
  onSelectIndex: (index: number) => void
  onOpenIndex: (index: number) => void
  /** Enter arrived while a newer search is still running; open its selected result once it lands. */
  onOpenWhenSettled: () => void
  onOpenInSidebar: () => void
}

function FooterKey({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="rounded-full border border-border/60 bg-muted/35 px-2 py-0.5 text-3xs font-medium text-foreground/85">
      {children}
    </span>
  )
}

export function FindInFilesView({
  inputRef,
  draft,
  rows,
  selectedIndex,
  totalMatches,
  fileCount,
  truncated,
  loading,
  settled,
  fileRowCount,
  error,
  preview,
  previewBuffers,
  canOpenInSidebar,
  onDraftChange,
  onSelectIndex,
  onOpenIndex,
  onOpenWhenSettled,
  onOpenInSidebar
}: FindInFilesViewProps): React.JSX.Element {
  const t = useTranslate()
  const listboxId = useId()
  const isMac = navigator.userAgent.includes('Mac')
  const selectedRow = rows[selectedIndex] ?? null
  const hasRows = rows.length > 0
  // Why: text rows of the previous query stay up while the next scan runs, and must not be opened as
  // its answer. File rows are ranked in step with typing, so they are always current.
  const rowsAreCurrent = settled
  const openIndex = (index: number): void => {
    if (rowsAreCurrent || rows[index]?.kind === 'file') {
      onOpenIndex(index)
    } else {
      onOpenWhenSettled()
    }
  }

  const moveSelection = (next: number): void => {
    if (hasRows) {
      onSelectIndex(Math.max(0, Math.min(rows.length - 1, next)))
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    // Why: inside the preview the keys belong to its editor, so the code can be edited.
    if (
      isImeCompositionKeyDown(event) ||
      (event.target instanceof Element && event.target.closest('[data-find-in-files-preview]'))
    ) {
      return
    }
    const mod = isMac ? event.metaKey : event.ctrlKey
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        moveSelection(selectedIndex + 1)
        return
      case 'ArrowUp':
        event.preventDefault()
        moveSelection(selectedIndex - 1)
        return
      case 'PageDown':
        event.preventDefault()
        moveSelection(selectedIndex + PAGE_STEP)
        return
      case 'PageUp':
        event.preventDefault()
        moveSelection(selectedIndex - PAGE_STEP)
        return
      case 'Enter':
        if (event.target instanceof HTMLButtonElement) {
          return
        }
        event.preventDefault()
        if (mod) {
          if (canOpenInSidebar) {
            onOpenInSidebar()
          }
        } else if (selectedRow || !rowsAreCurrent) {
          openIndex(selectedIndex)
        }
    }
  }

  const textSummary =
    totalMatches === 0
      ? ''
      : truncated
        ? t('findInFiles.summaryTruncated', '{{count}}+ matches', { count: totalMatches })
        : t('findInFiles.summary', '{{matches}} in {{files}}', {
            matches: t('findInFiles.matchCount', '{{count}} matches', {
              count: totalMatches,
              defaultValue_one: '{{count}} match'
            }),
            files: t('findInFiles.fileCount', '{{count}} files', {
              count: fileCount,
              defaultValue_one: '{{count}} file'
            })
          })
  const fileSummary =
    fileRowCount === 0
      ? ''
      : t('findInFiles.fileNameCount', '{{count}} file names', {
          count: fileRowCount,
          defaultValue_one: '{{count}} file name'
        })
  const summary = [fileSummary, textSummary].filter(Boolean).join(' · ')

  const emptyMessage = error
    ? null
    : loading
      ? t('findInFiles.searching', 'Searching…')
      : settled
        ? t('findInFiles.noMatches', 'No matches')
        : t('findInFiles.prompt', 'Type to search the files in this workspace')

  const selectedPath = selectedRow ? splitTrailingSegment(rowRelativePath(selectedRow)) : null
  const previewMatch =
    selectedRow?.kind === 'match' &&
    preview.status === 'ready' &&
    preview.document.filePath === rowFilePath(selectedRow)
      ? selectedRow.match
      : null

  return (
    <div className="flex h-full min-h-0 flex-col" onKeyDown={handleKeyDown}>
      <div className="flex items-center gap-3 px-3 pt-3 pb-2">
        <span className="text-sm font-medium text-foreground">
          {t('findInFiles.title', 'Find in Files')}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" aria-live="polite">
          {summary}
        </span>
        <label className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {t('findInFiles.fileMask', 'File mask')}
          </span>
          <div className={cn(EXPLORER_QUERY_FIELD_CLASS, 'w-52')}>
            <ImeInput
              type="text"
              className={EXPLORER_QUERY_INPUT_CLASS}
              placeholder={t(
                'auto.components.right.sidebar.SearchFilters.8a77efcbd1',
                'e.g. *.ts, src/**'
              )}
              value={draft.fileMask}
              onChange={(event) => onDraftChange({ fileMask: event.target.value })}
              spellCheck={false}
            />
          </div>
        </label>
      </div>
      <div className="px-3 pb-2">
        <div className={cn(EXPLORER_QUERY_FIELD_CLASS, 'h-8')}>
          <SearchIcon className="size-3.5 shrink-0 text-muted-foreground/80" />
          <ImeInput
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={hasRows}
            aria-controls={hasRows ? listboxId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={
              selectedRow ? findInFilesOptionId(listboxId, selectedIndex) : undefined
            }
            aria-label={t('findInFiles.queryLabel', 'Text to find')}
            className={cn(EXPLORER_QUERY_INPUT_CLASS, 'text-sm')}
            placeholder={t('auto.components.right.sidebar.SearchHeader.693cbeadd0', 'Search')}
            value={draft.query}
            onChange={(event) => onDraftChange({ query: event.target.value })}
            spellCheck={false}
          />
          {loading ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
          ) : null}
          <span className="flex shrink-0 items-center gap-0.5">
            <ToggleButton
              active={draft.caseSensitive}
              onClick={() => onDraftChange({ caseSensitive: !draft.caseSensitive })}
              title={t('auto.components.right.sidebar.SearchHeader.464ae3974f', 'Match Case')}
            >
              <CaseSensitive className="size-3.5" />
            </ToggleButton>
            <ToggleButton
              active={draft.wholeWord}
              onClick={() => onDraftChange({ wholeWord: !draft.wholeWord })}
              title={t('auto.components.right.sidebar.SearchHeader.4567e6e0b6', 'Match Whole Word')}
            >
              <WholeWord className="size-3.5" />
            </ToggleButton>
            <ToggleButton
              active={draft.useRegex}
              onClick={() => onDraftChange({ useRegex: !draft.useRegex })}
              title={t(
                'auto.components.right.sidebar.SearchHeader.6234a5ef85',
                'Use Regular Expression'
              )}
            >
              <Regex className="size-3.5" />
            </ToggleButton>
          </span>
        </div>
      </div>
      <div className="flex min-h-0 flex-[2] flex-col border-t border-border/60">
        {error ? (
          <div role="alert" className="wrap-anywhere px-4 py-3 text-xs text-destructive">
            {error}
          </div>
        ) : null}
        {hasRows ? (
          <FindInFilesResultsList
            listboxId={listboxId}
            label={t('findInFiles.resultsLabel', 'Matches')}
            rows={rows}
            selectedIndex={selectedIndex}
            dimMatchRows={!rowsAreCurrent}
            className="min-h-0 flex-1"
            onSelect={onSelectIndex}
            onOpen={openIndex}
            onFocusQuery={() => inputRef.current?.focus()}
          />
        ) : emptyMessage ? (
          <div className="flex flex-1 items-center justify-center px-4 text-sm text-muted-foreground">
            {emptyMessage}
          </div>
        ) : null}
      </div>
      <div className="flex min-h-0 flex-[3] flex-col border-t border-border/60">
        {selectedRow && selectedPath ? (
          <div className="flex items-center gap-2 px-3 py-1.5 text-xs">
            <FileTypeIcon
              filePath={rowRelativePath(selectedRow)}
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <span className="shrink-0 font-medium text-foreground">{selectedPath.filename}</span>
            {selectedPath.directory ? (
              <span className="min-w-0 truncate text-muted-foreground">
                {selectedPath.directory}
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="min-h-0 flex-1 bg-editor-surface">
          {preview.status === 'ready' ? (
            <Suspense fallback={null}>
              <FindInFilesPreview
                preview={preview.document}
                buffers={previewBuffers}
                match={previewMatch}
              />
            </Suspense>
          ) : preview.status === 'unavailable' ? (
            <div className="flex h-full items-center justify-center px-4 text-xs text-muted-foreground">
              {preview.message}
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border/60 px-3 py-2 text-2xs text-muted-foreground/82">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={!canOpenInSidebar}
          onClick={onOpenInSidebar}
        >
          {t('findInFiles.openInSidebar', 'Open in sidebar')}
          <ShortcutKeyCombo size="compact" keys={isMac ? ['⌘', '↵'] : ['Ctrl', 'Enter']} />
        </Button>
        <div className="flex items-center gap-2">
          <FooterKey>{t('auto.components.QuickOpen.250e5b2dfb', 'Enter')}</FooterKey>
          <span>{t('auto.components.QuickOpen.61b1c871a6', 'Open')}</span>
          <FooterKey>{t('auto.components.QuickOpen.95fccbae88', 'Esc')}</FooterKey>
          <span>{t('auto.components.QuickOpen.73b2c581f1', 'Close')}</span>
          <FooterKey>↑↓</FooterKey>
          <span>{t('auto.components.QuickOpen.1dbd3f59ff', 'Move')}</span>
        </div>
      </div>
    </div>
  )
}
