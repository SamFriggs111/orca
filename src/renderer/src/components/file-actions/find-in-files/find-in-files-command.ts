import { getSelectedTextForFileSearch } from '@/lib/files/search/file-search-selection'
import { selectedExplorerFolderIncludeGlob } from '@/components/right-sidebar/file-explorer/content-search/file-search-include-pattern'
import { useAppStore } from '@/store/index'
import type { AppState } from '../../../store/types'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'

export type FindInFilesSeed = {
  query?: string | null
  fileMask?: string | null
}

const REPLACEABLE_MODALS = new Set<AppState['activeModal']>([
  'none',
  'quick-open',
  'worktree-palette'
])

/** Returns whether the shortcut was claimed, so an unavailable overlay leaves the key alone. */
export function toggleFindInFilesFromShortcut(
  state: Pick<
    AppState,
    'activeModal' | 'activeView' | 'activeWorktreeId' | 'openModal' | 'closeModal'
  >,
  seed: FindInFilesSeed = {}
): boolean {
  if (state.activeModal === 'find-in-files') {
    state.closeModal()
    return true
  }
  if (
    state.activeView !== 'terminal' ||
    state.activeWorktreeId === null ||
    !REPLACEABLE_MODALS.has(state.activeModal)
  ) {
    return false
  }
  state.openModal('find-in-files', {
    ...(seed.query ? { initialQuery: seed.query } : {}),
    ...(seed.fileMask ? { fileMask: seed.fileMask } : {})
  })
  return true
}

export function isFindInFilesOverlayEnabled(
  settings: Pick<GlobalSettings, 'findInFilesOverlay'> | null | undefined
): boolean {
  return settings?.findInFilesOverlay !== false
}

/** Seeds from the selection or the explorer's selected folder; false when the setting leaves the shortcut to the sidebar. */
export function toggleFindInFilesFromKeyboard(): boolean {
  const state = useAppStore.getState()
  if (state.activeModal !== 'find-in-files' && !isFindInFilesOverlayEnabled(state.settings)) {
    return false
  }
  return toggleFindInFilesFromShortcut(state, {
    query: getSelectedTextForFileSearch(),
    fileMask: selectedExplorerFolderIncludeGlob(document.activeElement)
  })
}

/** Gives an overlay opened in this same key press its query; false when the sidebar search owns the shortcut. */
export function seedFindInFilesOverlay(query: string): boolean {
  const state = useAppStore.getState()
  if (!isFindInFilesOverlayEnabled(state.settings)) {
    return false
  }
  if (state.activeModal === 'find-in-files') {
    state.openModal('find-in-files', { initialQuery: query })
  }
  return true
}
