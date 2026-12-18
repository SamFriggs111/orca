import React, { useRef } from 'react'
import { cn } from '@/lib/class-names'
import type { FindInFilesSize } from './use-find-in-files-size'

type Direction = -1 | 0 | 1

const HANDLES: readonly { x: Direction; y: Direction; className: string }[] = [
  { x: 0, y: -1, className: 'inset-x-3 top-0 h-1 cursor-ns-resize' },
  { x: 0, y: 1, className: 'inset-x-3 bottom-0 h-1 cursor-ns-resize' },
  { x: -1, y: 0, className: 'inset-y-3 left-0 w-1 cursor-ew-resize' },
  { x: 1, y: 0, className: 'inset-y-3 right-0 w-1 cursor-ew-resize' },
  { x: -1, y: -1, className: 'top-0 left-0 size-3 cursor-nwse-resize' },
  { x: 1, y: -1, className: 'top-0 right-0 size-3 cursor-nesw-resize' },
  { x: -1, y: 1, className: 'bottom-0 left-0 size-3 cursor-nesw-resize' },
  { x: 1, y: 1, className: 'right-0 bottom-0 size-3 cursor-nwse-resize' }
]

/** Edge and corner grips; the dialog stays centred, so each drag grows both sides. */
export function FindInFilesResizeHandles({
  size,
  onResize,
  onCommit,
  onReset
}: {
  size: FindInFilesSize
  onResize: (size: FindInFilesSize) => void
  onCommit: () => void
  onReset: () => void
}): React.JSX.Element {
  const dragRef = useRef<{ pointerX: number; pointerY: number; size: FindInFilesSize } | null>(null)
  return (
    <>
      {HANDLES.map((handle) => (
        <div
          key={`${handle.x}:${handle.y}`}
          aria-hidden="true"
          data-find-in-files-resize={`${handle.x}:${handle.y}`}
          className={cn('absolute z-10 touch-none select-none', handle.className)}
          onPointerDown={(event) => {
            if (event.button !== 0) {
              return
            }
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            dragRef.current = { pointerX: event.clientX, pointerY: event.clientY, size }
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current
            if (!drag) {
              return
            }
            onResize({
              width: drag.size.width + 2 * handle.x * (event.clientX - drag.pointerX),
              height: drag.size.height + 2 * handle.y * (event.clientY - drag.pointerY)
            })
          }}
          onPointerUp={(event) => {
            if (dragRef.current) {
              dragRef.current = null
              event.currentTarget.releasePointerCapture(event.pointerId)
              onCommit()
            }
          }}
          onPointerCancel={() => {
            dragRef.current = null
            onCommit()
          }}
          onDoubleClick={onReset}
        />
      ))}
    </>
  )
}
