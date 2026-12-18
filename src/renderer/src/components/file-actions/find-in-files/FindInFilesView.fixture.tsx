import type { ReactNode } from 'react'
import { Dialog } from '@/components/ui/dialog'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type {
  SearchFileResult,
  SearchResult
} from '../../../../../shared/file-search/code-search-types'
import { FindInFilesView, type FindInFilesViewProps } from './FindInFilesView'
import { FindInFilesPreviewBuffers } from './find-in-files-preview-buffers'
import { flattenFindInFilesResult } from './find-in-files-rows'
import type { FindInFilesPreviewState } from './use-find-in-files-preview'

const noop = (): void => {}
const PREVIEW_BUFFERS = new FindInFilesPreviewBuffers()
const QUERY = 'total_due'

// Why: the real dialog portals to the viewport; an inline surface lets the capture hug it.
function DialogSurface({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <Dialog open>
      <div className="flex h-[42rem] flex-col overflow-hidden rounded-lg border border-floating-border bg-dialog-surface text-foreground shadow-[0_20px_60px_rgba(0,0,0,0.28)]">
        {children}
      </div>
    </Dialog>
  )
}

const INVOICE_SOURCE = [
  'class Invoice < ApplicationRecord',
  '  belongs_to :customer',
  '  has_many :line_items, dependent: :destroy',
  '',
  '  validates :number, presence: true, uniqueness: true',
  '',
  '  def total_due',
  '    line_items.sum(&:amount) - payments.sum(&:amount)',
  '  end',
  '',
  '  def overdue?',
  '\treturn false if paid?',
  '',
  '\tdue_on < Date.current && total_due.positive?',
  '  end',
  '',
  '  def mark_paid!',
  '    update!(paid_at: Time.current)',
  '  end',
  'end'
]

function file(relativePath: string, matches: SearchFileResult['matches']): SearchFileResult {
  return { filePath: `/workspace/billing/${relativePath}`, relativePath, matches }
}

function match(line: number, lineContent: string): SearchFileResult['matches'][number] {
  return { line, column: lineContent.indexOf(QUERY) + 1, matchLength: QUERY.length, lineContent }
}

const RESULT: SearchResult = {
  totalMatches: 6,
  truncated: false,
  files: [
    file('app/models/invoice.rb', [match(7, INVOICE_SOURCE[6]), match(14, INVOICE_SOURCE[13])]),
    file('app/services/invoices/reminder_sender.rb', [
      match(18, '      return if invoice.total_due.zero?'),
      match(
        42,
        '      ReminderMailer.with(invoice: invoice, amount: invoice.total_due).overdue.deliver_later'
      )
    ]),
    file('app/views/invoices/_summary.html.erb', [
      match(9, '  <td><%= number_to_currency(invoice.total_due) %></td>')
    ]),
    file('spec/models/invoice_spec.rb', [match(31, '      expect(invoice.total_due).to eq(125)')])
  ]
}

const READY_PREVIEW: FindInFilesPreviewState = {
  status: 'ready',
  document: {
    filePath: '/workspace/billing/app/models/invoice.rb',
    relativePath: 'app/models/invoice.rb',
    language: 'ruby',
    content: INVOICE_SOURCE.join('\n'),
    readOnly: true,
    owner: { worktreeId: 'fixture', runtimeEnvironmentId: null }
  }
}

function view(overrides: Partial<FindInFilesViewProps> = {}): React.JSX.Element {
  return (
    <DialogSurface>
      <FindInFilesView
        inputRef={{ current: null }}
        draft={{
          query: QUERY,
          caseSensitive: false,
          wholeWord: true,
          useRegex: false,
          fileMask: ''
        }}
        rows={flattenFindInFilesResult(RESULT)}
        selectedIndex={1}
        totalMatches={RESULT.totalMatches}
        fileCount={RESULT.files.length}
        truncated={false}
        loading={false}
        settled
        fileRowCount={0}
        error={null}
        preview={READY_PREVIEW}
        previewBuffers={PREVIEW_BUFFERS}
        canOpenInSidebar
        onDraftChange={noop}
        onSelectIndex={noop}
        onOpenIndex={noop}
        onOpenWhenSettled={noop}
        onOpenInSidebar={noop}
        {...overrides}
      />
    </DialogSurface>
  )
}

export const results = defineFixture({ width: 896, render: () => view() })

export const noMatches = defineFixture({
  width: 896,
  render: () =>
    view({
      draft: {
        query: 'total_overdue',
        caseSensitive: false,
        wholeWord: false,
        useRegex: false,
        fileMask: 'app/**'
      },
      rows: [],
      selectedIndex: -1,
      totalMatches: 0,
      fileCount: 0,
      preview: { status: 'empty' }
    })
})

export const empty = defineFixture({
  width: 896,
  render: () =>
    view({
      draft: { query: '', caseSensitive: false, wholeWord: false, useRegex: false, fileMask: '' },
      rows: [],
      selectedIndex: -1,
      totalMatches: 0,
      fileCount: 0,
      settled: false,
      preview: { status: 'empty' }
    })
})
