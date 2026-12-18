import React, { useEffect, useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { cn } from '@/lib/class-names'
import {
  fileNameOfRelativePath,
  findInFilesRowParts,
  type FindInFilesRow
} from './find-in-files-rows'

const ROW_HEIGHT_PX = 26

export function findInFilesOptionId(listboxId: string, index: number): string {
  return `${listboxId}-option-${index}`
}

const ResultRow = React.memo(function ResultRow({
  row,
  index,
  optionId,
  selected,
  onSelect,
  onOpen,
  onFocusQuery
}: {
  row: FindInFilesRow
  index: number
  optionId: string
  selected: boolean
  onSelect: (index: number) => void
  onOpen: (index: number) => void
  onFocusQuery: () => void
}): React.JSX.Element {
  const parts = findInFilesRowParts(row.match)
  return (
    <div
      id={optionId}
      role="option"
      aria-selected={selected}
      data-selected={selected}
      className="jump-palette-item flex h-full cursor-default items-center gap-3 rounded-md px-2 hover:bg-accent"
      // Why: the query input takes focus back, so arrows and Enter work after a visit to the preview.
      onMouseDown={(event) => {
        event.preventDefault()
        onFocusQuery()
      }}
      onClick={() => onSelect(index)}
      onDoubleClick={() => onOpen(index)}
    >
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
    </div>
  )
})

export function FindInFilesResultsList({
  listboxId,
  label,
  rows,
  selectedIndex,
  className,
  onSelect,
  onOpen,
  onFocusQuery
}: {
  listboxId: string
  label: string
  rows: FindInFilesRow[]
  selectedIndex: number
  className?: string
  onSelect: (index: number) => void
  onOpen: (index: number) => void
  onFocusQuery: () => void
}): React.JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: 12
  })

  useEffect(() => {
    if (selectedIndex >= 0 && selectedIndex < rows.length) {
      virtualizer.scrollToIndex(selectedIndex, { align: 'auto' })
    }
  }, [rows, selectedIndex, virtualizer])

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
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((item) => {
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
