import { createContext, useContext, type ReactElement } from 'react'
import { Tooltip } from './Tooltip'
import { CsvGlyph, ExcelGlyph, PdfGlyph, PrintGlyph } from './ExportIcons'

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function downloadBlob(filename: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export interface ExportTableData {
  headers: string[]
  rows: string[][]
}

// An icon with its name under it: the same four, in the same order and place, on every table (Print, CSV, Excel, PDF).
// No box behind the icon. Keep `size-9`: the theme paints a blue gradient on any rounded `w-9 h-9` span with an icon (index.css).
const tileCls = 'flex size-9 items-center justify-center rounded-lg text-text hover:bg-surface-hover'
const labelCls = 'text-xs font-medium text-text-muted'

// Inline CSV/Excel/Print/PDF row (reference DataTables-style button group)
// used after the search box on every list table — one click per format
// instead of the old single dropdown menu.
export type ExportFormat = 'csv' | 'excel' | 'print' | 'pdf'

// A page can set which export buttons (and in which order) every table inside it shows, as its live page does (the Reports Center sets it per report).
// A table's own formats prop still wins.
export const ExportFormatsContext = createContext<ExportFormat[] | null>(null)

export function TableExportButtons({
  title,
  getExportData,
  formats: ownFormats,
}: {
  title: string
  getExportData: () => ExportTableData | Promise<ExportTableData>
  /** which buttons, in this order (a page that copies a server list shows only the server's ones) */
  formats?: ExportFormat[]
}) {
  const pageFormats = useContext(ExportFormatsContext)
  const formats = ownFormats ?? pageFormats ?? ['print', 'csv', 'excel', 'pdf']
  const filenameBase = title.replace(/\s+/g, '-').toLowerCase()

  // The rows may be read from the server first (a list read page by page); a plain array is used at once.
  function withData(run: (data: ExportTableData) => void, onFail?: () => void): void | Promise<void> {
    const result = getExportData()
    if (!(result instanceof Promise)) return run(result)
    return result.then(run, (e) => {
      onFail?.()
      throw e
    })
  }

  function handleCsv() {
    void withData(({ headers, rows }) => {
      const toCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
      const csv = [headers, ...rows].map((row) => row.map(toCell).join(',')).join('\r\n')
      downloadBlob(`${filenameBase}.csv`, 'text/csv;charset=utf-8;', csv)
    })
  }

  // .xls extension + application/vnd.ms-excel MIME on a plain HTML table —
  // Excel opens this natively (a common lightweight export trick), no xlsx
  // library dependency needed for a real, working "Excel" export.
  function handleExcel() {
    void withData(({ headers, rows }) => {
      const html = `<table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody></table>`
      downloadBlob(`${filenameBase}.xls`, 'application/vnd.ms-excel', html)
    })
  }

  // Print and PDF share the same print-friendly popup: every modern browser's
  // print dialog offers "Save as PDF" as a destination, so this gives a real,
  // working PDF export with no extra library.
  function handlePrint() {
    // Opened first: a browser only allows the pop-up while the click is still being handled, and the rows may take a moment (a list read page by page).
    const win = window.open('', '_blank')
    if (!win) return
    // BUG-112: keep the reference to write the page, but cut the link back to the app.
    win.opener = null
    void withData(
      ({ headers, rows }) => {
        win.document.write(`<html><head><title>${escapeHtml(title)}</title><style>
      body { font-family: sans-serif; padding: 24px; color: #111; }
      h2 { margin: 0 0 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
      th { background: #f3f4f6; }
    </style></head><body>
    <h2>${escapeHtml(title)}</h2>
    <table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
      .map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>
    </body></html>`)
        win.document.close()
        win.focus()
        win.print()
      },
      () => win.close(),
    )
  }

  const tile = (key: ExportFormat, label: string, tip: string, aria: string, glyph: ReactElement, onClick: () => void) => (
    <Tooltip key={key} content={tip}>
      <button type="button" onClick={onClick} aria-label={aria} className="flex flex-col items-center gap-0.5 !p-0 !min-h-0 !bg-transparent !border-0">
        <span className={tileCls}>{glyph}</span>
        <span className={labelCls}>{label}</span>
      </button>
    </Tooltip>
  )
  const buttons: Record<ExportFormat, ReactElement> = {
    print: tile('print', 'Print', 'Open a print view of the filtered rows', 'Print', <PrintGlyph />, handlePrint),
    csv: tile('csv', 'CSV', 'Download the filtered rows as a CSV file', 'Export CSV', <CsvGlyph />, handleCsv),
    excel: tile('excel', 'Excel', 'Download the filtered rows as an Excel file', 'Export Excel', <ExcelGlyph />, handleExcel),
    pdf: tile('pdf', 'PDF', 'Open the print view; choose “Save as PDF” in the print dialog', 'Export PDF', <PdfGlyph />, handlePrint),
  }

  return <div className="blue-density-export flex items-start gap-2">{formats.map((f) => buttons[f])}</div>
}
