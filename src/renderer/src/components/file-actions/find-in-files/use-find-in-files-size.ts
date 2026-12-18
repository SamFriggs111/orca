import { useCallback, useRef, useState } from 'react'

export type FindInFilesSize = { width: number; height: number }

const STORAGE_KEY = 'orca.findInFiles.size'
const DEFAULT_SIZE: FindInFilesSize = { width: 896, height: 672 }
const MIN_SIZE: FindInFilesSize = { width: 560, height: 420 }
const VIEWPORT_MARGIN_PX = 32

function clampSize(size: FindInFilesSize): FindInFilesSize {
  const maxWidth = Math.max(MIN_SIZE.width, window.innerWidth - VIEWPORT_MARGIN_PX)
  const maxHeight = Math.max(MIN_SIZE.height, window.innerHeight - VIEWPORT_MARGIN_PX)
  return {
    width: Math.round(Math.min(maxWidth, Math.max(MIN_SIZE.width, size.width))),
    height: Math.round(Math.min(maxHeight, Math.max(MIN_SIZE.height, size.height)))
  }
}

function readStoredSize(): FindInFilesSize {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (
      typeof stored === 'object' &&
      stored !== null &&
      'width' in stored &&
      'height' in stored &&
      typeof stored.width === 'number' &&
      typeof stored.height === 'number' &&
      Number.isFinite(stored.width) &&
      Number.isFinite(stored.height)
    ) {
      return clampSize({ width: stored.width, height: stored.height })
    }
  } catch {
    // Why: unreadable storage falls back to the default size.
  }
  return clampSize(DEFAULT_SIZE)
}

function storeSize(size: FindInFilesSize | null): void {
  try {
    if (size) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(size))
    } else {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Why: the size still applies for this session when storage is unavailable.
  }
}

/** The overlay's size, kept across openings and restarts. */
export function useFindInFilesSize(): {
  size: FindInFilesSize
  resizeTo: (size: FindInFilesSize) => void
  commitSize: () => void
  resetSize: () => void
} {
  const [size, setSize] = useState(readStoredSize)
  const latestSizeRef = useRef(size)
  const resizeTo = useCallback((next: FindInFilesSize) => {
    latestSizeRef.current = clampSize(next)
    setSize(latestSizeRef.current)
  }, [])
  const commitSize = useCallback(() => storeSize(latestSizeRef.current), [])
  const resetSize = useCallback(() => {
    storeSize(null)
    latestSizeRef.current = clampSize(DEFAULT_SIZE)
    setSize(latestSizeRef.current)
  }, [])
  return { size, resizeTo, commitSize, resetSize }
}
