export type FindInFilesDraft = {
  query: string
  caseSensitive: boolean
  wholeWord: boolean
  useRegex: boolean
  fileMask: string
}

const MAX_REMEMBERED_DRAFTS = 32
const draftsByWorktree = new Map<string, FindInFilesDraft>()

export function emptyFindInFilesDraft(): FindInFilesDraft {
  return { query: '', caseSensitive: false, wholeWord: false, useRegex: false, fileMask: '' }
}

/** The last search of a workspace, so reopening the overlay continues where it closed. */
export function readFindInFilesDraft(worktreeId: string | null): FindInFilesDraft {
  return (worktreeId ? draftsByWorktree.get(worktreeId) : undefined) ?? emptyFindInFilesDraft()
}

export function rememberFindInFilesDraft(worktreeId: string | null, draft: FindInFilesDraft): void {
  if (!worktreeId) {
    return
  }
  draftsByWorktree.delete(worktreeId)
  draftsByWorktree.set(worktreeId, draft)
  if (draftsByWorktree.size > MAX_REMEMBERED_DRAFTS) {
    const oldest = draftsByWorktree.keys().next().value
    if (oldest !== undefined) {
      draftsByWorktree.delete(oldest)
    }
  }
}
