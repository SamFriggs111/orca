import React, { useEffect, useRef, useState } from 'react'
import type { editor } from 'monaco-editor'
import { monaco } from '@/lib/editor/monaco/monaco-setup'
import { monacoTypographyOptions } from '@/lib/editor/appearance/editor-typography'
import { useEditorTypography } from '@/lib/editor/appearance/use-editor-typography'
import { useMonacoTheme } from '@/lib/editor/appearance/use-monaco-theme'
import { usePluginSyntaxLanguage } from '@/components/editor/monaco/use-plugin-syntax-language'
import { MAX_TOKENIZATION_LINE_LENGTH } from '@/lib/monaco-languages/monarch-embed-entry-budget'
import {
  PLUGIN_SYNTAX_EDITOR_OPTIONS,
  applyModelLanguage
} from '@/lib/monaco-languages/plugin-syntax-editor-options'
import type { FindInFilesPreviewBuffers } from './find-in-files-preview-buffers'
import type { FindInFilesPreviewDocument } from './use-find-in-files-preview'
import './find-in-files.css'

export type FindInFilesPreviewMatch = {
  line: number
  column: number
  matchLength: number
}

/** A real editor, so the preview paints with the same syntax plugins as an open file and can be edited. */
export default function FindInFilesPreview({
  preview,
  buffers,
  match
}: {
  preview: FindInFilesPreviewDocument
  buffers: FindInFilesPreviewBuffers
  /** Null while the preview still belongs to the previously selected file. */
  match: FindInFilesPreviewMatch | null
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const decorationsRef = useRef<editor.IEditorDecorationsCollection | null>(null)
  const [previewEditor, setPreviewEditor] = useState<editor.IStandaloneCodeEditor | null>(null)
  const [model, setModel] = useState<editor.ITextModel | null>(null)
  const monacoTheme = useMonacoTheme()
  const typography = useEditorTypography()
  const language = usePluginSyntaxLanguage(preview.filePath, preview.language)
  const matchLine = match?.line ?? null
  const matchColumn = match?.column ?? 0
  const matchLength = match?.matchLength ?? 0

  useEffect(() => {
    const container = containerRef.current
    if (!container) {
      return
    }
    const instance = monaco.editor.create(container, {
      model: null,
      automaticLayout: true,
      // Why: a suggestion popup would take Escape and Enter from the overlay.
      quickSuggestions: false,
      suggestOnTriggerCharacters: false,
      wordBasedSuggestions: 'off',
      parameterHints: { enabled: false },
      dropIntoEditor: { enabled: false },
      maxTokenizationLineLength: MAX_TOKENIZATION_LINE_LENGTH,
      ...PLUGIN_SYNTAX_EDITOR_OPTIONS,
      minimap: { enabled: false },
      overviewRulerLanes: 0,
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: true,
      lineNumbers: 'on',
      glyphMargin: false,
      folding: false,
      renderLineHighlight: 'none',
      occurrencesHighlight: 'off',
      selectionHighlight: false,
      scrollBeyondLastLine: false,
      stickyScroll: { enabled: false },
      contextmenu: false,
      wordWrap: 'off',
      tabSize: 2,
      padding: { top: 4, bottom: 4 }
    })
    decorationsRef.current = instance.createDecorationsCollection()
    setPreviewEditor(instance)
    return () => {
      decorationsRef.current = null
      instance.dispose()
    }
  }, [])

  useEffect(() => {
    monaco.editor.setTheme(monacoTheme)
  }, [monacoTheme])

  useEffect(() => {
    previewEditor?.updateOptions(monacoTypographyOptions(typography))
  }, [previewEditor, typography])

  useEffect(() => {
    if (!previewEditor) {
      return
    }
    const nextModel = buffers.acquire(preview)
    previewEditor.setModel(nextModel)
    previewEditor.updateOptions(buffers.editorOptions(preview.filePath))
    setModel(nextModel)
    const stopListening = buffers.onDidChangeEditability((filePath) => {
      if (filePath === preview.filePath) {
        previewEditor.updateOptions(buffers.editorOptions(filePath))
      }
    })
    return () => {
      stopListening()
      void buffers.flush(preview.filePath)
    }
    // Why this may rerun for the same file: acquire returns the kept buffer, and Monaco ignores
    // setModel with the model it already shows, so edits and the caret survive.
  }, [previewEditor, buffers, preview])

  useEffect(
    () => applyModelLanguage([model], language, preview.filePath),
    [model, language, preview.filePath]
  )

  useEffect(() => {
    const decorations = decorationsRef.current
    if (!previewEditor || !decorations || !model || model.isDisposed()) {
      return
    }
    if (matchLine === null || matchLine < 1 || matchLine > model.getLineCount()) {
      decorations.clear()
      return
    }
    const endColumn = Math.min(matchColumn + matchLength, model.getLineMaxColumn(matchLine))
    const range = new monaco.Range(matchLine, matchColumn, matchLine, endColumn)
    decorations.set([
      {
        range,
        options: { isWholeLine: true, className: 'find-in-files-preview-line' }
      },
      { range, options: { className: 'find-in-files-preview-match' } }
    ])
    previewEditor.revealRangeInCenter(range, monaco.editor.ScrollType.Immediate)
  }, [previewEditor, model, matchLine, matchColumn, matchLength])

  return <div ref={containerRef} data-find-in-files-preview="" className="h-full w-full" />
}
