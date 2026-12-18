import { useCallback, type RefObject } from 'react'
import { useVirtualizer, type VirtualItem } from '@tanstack/react-virtual'

/**
 * Owns the virtualizer apart from the list, so the list component stays compiler-memoized.
 * Returns fresh window values each render; the virtualizer instance never changes identity.
 */
export function useFindInFilesVirtualizer(
  count: number,
  rowHeight: number,
  scrollRef: RefObject<HTMLDivElement | null>
): { items: VirtualItem[]; totalSize: number; scrollToIndex: (index: number) => void } {
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 12
  })
  const scrollToIndex = useCallback(
    (index: number) => virtualizer.scrollToIndex(index, { align: 'auto' }),
    [virtualizer]
  )
  return {
    items: virtualizer.getVirtualItems(),
    totalSize: virtualizer.getTotalSize(),
    scrollToIndex
  }
}
