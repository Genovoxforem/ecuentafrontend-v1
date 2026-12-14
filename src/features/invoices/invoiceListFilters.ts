import type { InvoiceState } from '../zra/invoiceListFilters'
import { matchesInvoiceTab } from '../zra/invoiceListFilters'
import type { InvoiceRow } from './invoices.queries'

// The filters of the classic Sales Invoices list (compta/facture/js/invoice-list.js). The status tabs are '' All, '0' Draft, '1' Validated, '8' Paid,
// '9' Unpaid and '3' Abandoned.
export type InvoiceZraFilter = '' | 'succeeded' | 'not_succeeded'
export type InvoiceDueFilter = '' | 'overdue' | 'notdue'

export interface InvoiceViewFilters {
  dateFrom: string
  dateTo: string
  search: string
  customerId: number | null
}

const today = (now: Date) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

function dueIso(row: InvoiceRow): string {
  const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(row.dueDate)
  return us ? `${us[3]}-${us[1]}-${us[2]}` : ''
}

// The classic list's warning triangle: a draft or validated invoice with an amount still open, past its due date.
export function isOverdue(row: InvoiceRow, now = new Date()): boolean {
  const due = dueIso(row)
  return (row.invoiceStatus === 0 || row.invoiceStatus === 1) && row.balanceDue !== 0 && due !== '' && due < today(now)
}

// Search, invoice dates and the one-customer view.
export function matchesView(row: InvoiceRow, f: InvoiceViewFilters): boolean {
  if (f.customerId !== null && row.socid !== f.customerId) return false
  if (f.dateFrom && (!row.invoiceDate || row.invoiceDate < f.dateFrom)) return false
  if (f.dateTo && (!row.invoiceDate || row.invoiceDate > f.dateTo)) return false
  const query = f.search.trim().toLowerCase().replace(/,/g, '')
  if (!query) return true
  return [row.ref, row.invoiceNo, row.thirdParty, row.city, row.paymentType, row.author, row.amountInclTax.toFixed(2), row.statusLabel, row.zraStatus].some((value) => value.toLowerCase().replace(/,/g, '').includes(query))
}

// The status tabs, ZRA and due date.
export function matchesChoice(row: InvoiceRow, tab: string, zra: InvoiceZraFilter, due: InvoiceDueFilter, now = new Date()): boolean {
  const state: InvoiceState = { status: row.invoiceStatus, paid: row.paid, docType: row.invoiceType }
  if (!matchesInvoiceTab(tab, state)) return false
  // "Succeeded" is exactly the rows whose badge says so (ZRA code 000).
  if (zra === 'succeeded' && row.zraStatus !== 'Succeeded') return false
  if (zra === 'not_succeeded' && row.zraStatus === 'Succeeded') return false
  if (due === 'overdue') return isOverdue(row, now)
  if (due === 'notdue') return dueIso(row) >= today(now)
  return true
}

export interface InvoiceCards {
  clients: number
  count: number
  draft: number
  validated: number
  paidCount: number
  paidAmount: number
  unpaidCount: number
  unpaidAmount: number
}

// The four cards as the classic list counts them: Paid = closed and paid, Unpaid = every invoice still in the validated state, each by its total.
export function invoiceCards(rows: InvoiceRow[]): InvoiceCards {
  const paid = rows.filter((r) => r.invoiceStatus === 2 && r.paid)
  const open = rows.filter((r) => r.invoiceStatus === 1)
  const total = (list: InvoiceRow[]) => list.reduce((sum, r) => sum + r.amountInclTax, 0)
  return {
    clients: new Set(rows.map((r) => r.socid ?? r.thirdParty).filter(Boolean)).size,
    count: rows.length,
    draft: rows.filter((r) => r.invoiceStatus === 0).length,
    validated: rows.filter((r) => r.invoiceStatus === 1 || r.invoiceStatus === 2).length,
    paidCount: paid.length,
    paidAmount: total(paid),
    unpaidCount: open.length,
    unpaidAmount: total(open),
  }
}
