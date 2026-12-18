import type { IDisposable, editor } from 'monaco-editor'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { monaco } from '@/lib/editor/monaco/monaco-setup'
import { applyModelLanguage } from '@/lib/monaco-languages/plugin-syntax-editor-options'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import type { FileSearchResultOwner } from '@/lib/files/search/file-search-result-owner'
import {
  normalizeAutoSaveDelayMs,
  notifyEditorExternalFileChange
} from '@/components/editor/autosave/editor-autosave'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import { writeRuntimeFile } from '@/runtime/files/mutations/runtime-file-mutation-client'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { useAppStore } from '@/store/index'
import {
  getDiskBaselineSignature,
  getWrittenContentDiskSignature
} from '../../../../../shared/file-write/disk-baseline-signature'
import { fileNameOfRelativePath } from './find-in-files-rows'

const MAX_KEPT_BUFFERS = 24

export type FindInFilesPreviewSource = {
  filePath: string
  relativePath: string
  language: string
  content: string
  /** The copy that was read cannot be written back where it came from. */
  readOnly: boolean
  owner: FileSearchResultOwner
}

type PreviewBuffer = {
  source: FindInFilesPreviewSource
  model: editor.ITextModel
  listener: IDisposable
  baselineSignature: string
  savedVersionId: number
  timer: number | null
  saving: Promise<void> | null
  /** Disk moved under the edits; further writes would overwrite someone else's change. */
  conflicted: boolean
}

function hasUnsavedTab(filePath: string): boolean {
  return useAppStore.getState().openFiles.some((file) => file.filePath === filePath && file.isDirty)
}

/** Editable models of the previewed files, written back shortly after each edit. */
export class FindInFilesPreviewBuffers {
  private buffers = new Map<string, PreviewBuffer>()
  private onSaved: (filePath: string, content: string) => void = () => {}
  private editabilityListeners = new Set<(filePath: string) => void>()

  setOnSaved(onSaved: (filePath: string, content: string) => void): void {
    this.onSaved = onSaved
  }

  /** Fires when a file stops accepting edits, so its editor can lock straight away. */
  onDidChangeEditability(listener: (filePath: string) => void): () => void {
    this.editabilityListeners.add(listener)
    return () => this.editabilityListeners.delete(listener)
  }

  acquire(source: FindInFilesPreviewSource): editor.ITextModel {
    const existing = this.buffers.get(source.filePath)
    if (existing && !existing.model.isDisposed()) {
      this.buffers.delete(source.filePath)
      this.buffers.set(source.filePath, existing)
      return existing.model
    }
    const model = monaco.editor.createModel(source.content, source.language)
    // Why: syntax plugins match on the file path, which an in-memory model's URI does not carry.
    applyModelLanguage([model], source.language, source.filePath)
    const buffer: PreviewBuffer = {
      source,
      model,
      listener: model.onDidChangeContent(() => this.schedule(buffer)),
      baselineSignature: getDiskBaselineSignature(source.content),
      savedVersionId: model.getAlternativeVersionId(),
      timer: null,
      saving: null,
      conflicted: false
    }
    this.buffers.set(source.filePath, buffer)
    this.evictClean()
    return model
  }

  editorOptions(filePath: string): editor.IEditorOptions {
    const buffer = this.buffers.get(filePath)
    if (hasUnsavedTab(filePath)) {
      return {
        readOnly: true,
        readOnlyMessage: {
          value: translate(
            'findInFiles.preview.unsavedTab',
            'This file has unsaved changes in a tab. Edit it there.'
          )
        }
      }
    }
    if (buffer?.conflicted) {
      return {
        readOnly: true,
        readOnlyMessage: {
          value: translate(
            'findInFiles.preview.conflicted',
            'This file changed outside the preview. Reopen Find in Files to edit it.'
          )
        }
      }
    }
    return { readOnly: !buffer || buffer.source.readOnly, readOnlyMessage: undefined }
  }

  /** Writes pending edits now; resolves once every write has settled. */
  flush(filePath?: string): Promise<void> {
    const targets = filePath
      ? [this.buffers.get(filePath)].filter((buffer) => buffer !== undefined)
      : [...this.buffers.values()]
    return Promise.all(targets.map((buffer) => this.save(buffer))).then(() => undefined)
  }

  /** Saves what is pending and frees the models; the instance stays usable afterwards. */
  release(): void {
    const released = [...this.buffers.values()]
    this.buffers = new Map()
    for (const buffer of released) {
      void this.save(buffer).finally(() => this.discard(buffer))
    }
  }

  private isDirty(buffer: PreviewBuffer): boolean {
    return (
      !buffer.model.isDisposed() && buffer.model.getAlternativeVersionId() !== buffer.savedVersionId
    )
  }

  private schedule(buffer: PreviewBuffer): void {
    if (buffer.timer !== null) {
      window.clearTimeout(buffer.timer)
    }
    const delay = normalizeAutoSaveDelayMs(useAppStore.getState().settings?.editorAutoSaveDelayMs)
    buffer.timer = window.setTimeout(() => void this.save(buffer), delay)
  }

  private save(buffer: PreviewBuffer): Promise<void> {
    if (buffer.timer !== null) {
      window.clearTimeout(buffer.timer)
      buffer.timer = null
    }
    if (buffer.saving) {
      return buffer.saving.then(() => (this.isDirty(buffer) ? this.save(buffer) : undefined))
    }
    if (!this.isDirty(buffer) || buffer.conflicted || buffer.source.readOnly) {
      return Promise.resolve()
    }
    const { filePath, relativePath, owner } = buffer.source
    const file = fileNameOfRelativePath(relativePath)
    if (hasUnsavedTab(filePath)) {
      this.markConflicted(buffer)
      toast.error(
        translate(
          'findInFiles.preview.saveBlockedByTab',
          '{{file}} has unsaved changes in a tab. Preview edits were not saved.',
          { file }
        )
      )
      return Promise.resolve()
    }
    const content = buffer.model.getValue()
    const versionId = buffer.model.getAlternativeVersionId()
    const saving = writeRuntimeFile(
      {
        target: runtimeTargetForOwnerEnvironment(owner.runtimeEnvironmentId),
        worktreeId: owner.worktreeId,
        worktreePath: owner.rootPath,
        connectionId: getConnectionId(owner.worktreeId) ?? undefined
      },
      filePath,
      content,
      undefined,
      { expectedSignature: buffer.baselineSignature, requireLosslessUtf8: true }
    )
      .then(
        (result) => {
          if (result.ok) {
            buffer.baselineSignature = getWrittenContentDiskSignature(content)
            buffer.savedVersionId = versionId
            this.onSaved(filePath, content)
            // Why: a clean tab of this file reloads instead of sitting on the text from before the edit.
            if (owner.rootPath) {
              notifyEditorExternalFileChange({
                worktreeId: owner.worktreeId,
                worktreePath: owner.rootPath,
                relativePath,
                runtimeEnvironmentId: owner.runtimeEnvironmentId
              })
            }
            return
          }
          this.markConflicted(buffer)
          toast.error(
            translate(
              'findInFiles.preview.saveConflict',
              '{{file}} changed on disk. Preview edits were not saved.',
              { file }
            )
          )
        },
        (error: unknown) => {
          toast.error(
            readIpcErrorDetail(error) ??
              translate('findInFiles.preview.saveFailed', 'Could not save {{file}}', { file })
          )
        }
      )
      .finally(() => {
        buffer.saving = null
      })
    buffer.saving = saving
    return saving
  }

  private markConflicted(buffer: PreviewBuffer): void {
    buffer.conflicted = true
    for (const listener of this.editabilityListeners) {
      listener(buffer.source.filePath)
    }
  }

  private evictClean(): void {
    for (const [filePath, buffer] of this.buffers) {
      if (this.buffers.size <= MAX_KEPT_BUFFERS) {
        return
      }
      if (!this.isDirty(buffer) && !buffer.saving && !buffer.model.isAttachedToEditor()) {
        this.buffers.delete(filePath)
        this.discard(buffer)
      }
    }
  }

  private discard(buffer: PreviewBuffer): void {
    buffer.listener.dispose()
    buffer.model.dispose()
  }
}
