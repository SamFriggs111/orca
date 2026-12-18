import { useCallback } from 'react'
import { seedFindInFilesOverlay } from '@/components/file-actions/find-in-files/find-in-files-command'
import { useAppStore } from '../../../store/index'

export function useTerminalSelectionSearch() {
  const handleSearchSelectedText = useCallback((selectedText: string): void => {
    // Why: the app shortcut ran first and opened the overlay, which cannot read a terminal selection.
    if (!seedFindInFilesOverlay(selectedText)) {
      useAppStore.getState().showRightSidebarSearch({ query: selectedText })
    }
  }, [])
  return { handleSearchSelectedText }
}
