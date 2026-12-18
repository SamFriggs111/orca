import React, { useEffect, useRef } from 'react'
import { cn } from '@/lib/class-names'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { useFindInFilesVirtualizer } from './use-find-in-files-virtualizer'
import {
  fileNameOfRelativePath,
  findInFilesRowParts,
  highlightedRuns,
  type FindInFilesFileRow,
  type FindInFilesMatchRow,
  type FindInFilesRow
} from './find-in-files-rows'

const ROW_HEIGHT_PX = 26

export function findInFilesOptionId(listboxId: string, index: number): string {
  return `${listboxId}-option-${index}`
}

function HighlightedText({
  text,
  offset,
  indexes
}: {
  text: string
  offset: number
  indexes: ReadonlySet<number>
}): React.JSX.Element {
  return (
    <>
      {highlightedRuns(text, offset, indexes).map((run, index) =>
        run.highlighted ? (
          <span key={index} className="rounded-[2px] bg-annotation-highlight/30 text-foreground">
            {run.text}
          </span>
        ) : (
          <React.Fragment key={index}>{run.text}</React.Fragment>
        )
      )}
    </>
  )
}

function FileRowContent({ row }: { row: FindInFilesFileRow }): React.JSX.Element {
  const fileName = fileNameOfRelativePath(row.relativePath)
  const directory = row.relativePath.slice(0, row.relativePath.length - fileName.length)
  const indexes = row.matched
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2 text-xs">
      <FileTypeIcon
        filePath={row.relativePath}
        className="size-3.5 shrink-0 text-muted-foreground"
      />
      <span className="max-w-full shrink-0 truncate text-foreground">
        <HighlightedText text={fileName} offset={directory.length} indexes={indexes} />
      </span>
      {directory ? (
        <span className="min-w-0 truncate text-muted-foreground">
          <HighlightedText text={directory} offset={0} indexes={indexes} />
        </span>
      ) : null}
    </span>
  )
}

function MatchRowContent({ row }: { row: FindInFilesMatchRow }): React.JSX.Element {
  const parts = findInFilesRowParts(row.match)
  return (
    <>
      <span className="flex min-w-0 flex-1 items-baseline overflow-hidden font-mono text-xs whitespace-pre">
        <span className="shrink-0 text-muted-foreground">{parts.before}</span>
        {parts.match ? (
          <span className="max-w-full shrink-0 truncate rounded-[2px] bg-annotation-highlight/30 text-foreground">
            {parts.match}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis text-muted-foreground">
          {parts.after}
        </span>
      </span>
      <span className="flex max-w-[40%] shrink-0 items-baseline gap-1.5 text-xs text-muted-foreground">
        <span className="truncate">{fileNameOfRelativePath(row.file.relativePath)}</span>
        <span className="tabular-nums">{row.match.line}</span>
      </span>
    </>
  )
}

const ResultRow = React.memo(function ResultRow({
  row,
  index,
  dimmed,
  optionId,
  selected,
  onSelect,
  onOpen,
  onFocusQuery
}: {
  row: FindInFilesRow
  index: number
  dimmed: boolean
  optionId: string
  selected: boolean
  onSelect: (index: number) => void
  onOpen: (index: number) => void
  onFocusQuery: () => void
}): React.JSX.Element {
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={selected}
      data-selected={selected}
      data-row-kind={row.kind}
      className={cn(
        'jump-palette-item flex h-full cursor-default items-center gap-3 rounded-md px-2 hover:bg-accent',
        dimmed && 'opacity-60'
      )}
      // Why: the query input takes focus back, so arrows and Enter work after a visit to the preview.
      onMouseDown={(event) => {
        event.preventDefault()
        onFocusQuery()
      }}
      onClick={() => onSelect(index)}
      onDoubleClick={() => onOpen(index)}
    >
      {row.kind === 'file' ? <FileRowContent row={row} /> : <MatchRowContent row={row} />}
    </div>
  )
})

export function FindInFilesResultsList({
  listboxId,
  label,
  rows,
  dimMatchRows,
  selectedIndex,
  className,
  onSelect,
  onOpen,
  onFocusQuery
}: {
  listboxId: string
  label: string
  rows: FindInFilesRow[]
  /** Text rows still belong to the previous query while the next scan runs. */
  dimMatchRows: boolean
  selectedIndex: number
  className?: string
  onSelect: (index: number) => void
  onOpen: (index: number) => void
  onFocusQuery: () => void
}): React.JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null)
  const { items, totalSize, scrollToIndex } = useFindInFilesVirtualizer(
    rows.length,
    ROW_HEIGHT_PX,
    scrollRef
  )

  useEffect(() => {
    if (selectedIndex >= 0 && selectedIndex < rows.length) {
      scrollToIndex(selectedIndex)
    }
  }, [rows, selectedIndex, scrollToIndex])

  return (
    <div
      ref={scrollRef}
      className={cn('scrollbar-sleek overflow-y-auto px-2 py-1', className)}
      onClick={onFocusQuery}
    >
      <div
        id={listboxId}
        role="listbox"
        aria-label={label}
        className="relative w-full"
        style={{ height: totalSize }}
      >
        {items.map((item) => {
          const row = rows[item.index]
          return (
            <div
              key={row.key}
              className="absolute top-0 left-0 w-full"
              style={{ height: item.size, transform: `translateY(${item.start}px)` }}
            >
              <ResultRow
                row={row}
                index={item.index}
                dimmed={dimMatchRows && row.kind === 'match'}
                optionId={findInFilesOptionId(listboxId, item.index)}
                selected={item.index === selectedIndex}
                onSelect={onSelect}
                onOpen={onOpen}
                onFocusQuery={onFocusQuery}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
