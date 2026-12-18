import type { ExportFormat } from '../../shared/components/TableExportButtons'

// The export buttons of each live report page, in the live order (read on newecuenta, 15 Dec 2026, every Reports Center entry, read-only browser).
// Most reports show CSV, Excel, PDF, Print. Extra live buttons not built here: Sales Invoices "Export Excel" + "Share" (BUG-244), the journals'
// "Export filtered list", Best Selling Services "Export".
const LIVE_DEFAULT: ExportFormat[] = ['csv', 'excel', 'pdf', 'print']
const NO_PRINT: ExportFormat[] = ['excel', 'pdf', 'csv']
const NO_PRINT_CSV_FIRST: ExportFormat[] = ['csv', 'excel', 'pdf']

const BY_SLUG: Record<string, ExportFormat[]> = {
  'combine-commission-report': NO_PRINT,
  'combine-commission-detailed-report': NO_PRINT,
  'expenses-by-category': NO_PRINT,
  'turnover-invoices': NO_PRINT,
  'invoiced-by-third-parties': NO_PRINT,
  'turnover-collected': NO_PRINT,
  'purchase-turnover-invoiced': NO_PRINT,
  'purchase-turnover-by-vendor': NO_PRINT,
  'cash-flow-statement': NO_PRINT,
  'stock-movement': NO_PRINT,
  'stocks-by-lot-serial': NO_PRINT,
  'non-movement-stock': NO_PRINT,
  'terminal-wise-stock': NO_PRINT,
  'purchase-journal': NO_PRINT_CSV_FIRST,
  'sales-journal': NO_PRINT_CSV_FIRST,
  'expenses-journal': NO_PRINT_CSV_FIRST,
  'finance-journal': NO_PRINT_CSV_FIRST,
  'income-expense': NO_PRINT_CSV_FIRST,
  // live: "Export to Excel", "Export to CSV"
  'stock-at-date': ['excel', 'csv'],
}

export function reportExportFormats(slug: string): ExportFormat[] {
  return BY_SLUG[slug] ?? LIVE_DEFAULT
}
