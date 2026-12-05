import type { InvoiceRow } from './invoices.queries'

export type InvoiceStatusFilter = 'all' | 'draft' | 'validated' | 'paid' | 'unpaid' | 'abandoned'
export type InvoiceZraFilter = 'all' | 'succeeded' | 'error' | 'not_uploaded'
export type InvoiceDueDateFilter = 'all' | 'overdue' | 'today' | 'next_7_days' | 'next_30_days' | 'no_due_date'

export interface InvoiceListFilters {
  status: InvoiceStatusFilter
  zra: InvoiceZraFilter
  dueDate: InvoiceDueDateFilter
  dateFrom: string
  dateTo: string
  search: string
  customerId: number | null
}

function isoDate(value: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const us = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value)
  return us ? `${us[3]}-${us[1]}-${us[2]}` : ''
}

function dateOffset(date: Date, days: number): string {
  const shifted = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
  const month = String(shifted.getMonth() + 1).padStart(2, '0')
  const day = String(shifted.getDate()).padStart(2, '0')
  return `${shifted.getFullYear()}-${month}-${day}`
}

function matchesStatus(row: InvoiceRow, status: InvoiceStatusFilter): boolean {
  switch (status) {
    case 'draft':
      return row.invoiceStatus === 0
    case 'validated':
      return row.invoiceStatus === 1
    case 'paid':
      return row.status === 'Paid'
    case 'unpaid':
      return row.status === 'Unpaid'
    case 'abandoned':
      return row.invoiceStatus === 3
    case 'all':
      return true
  }
}

function matchesZra(row: InvoiceRow, zra: InvoiceZraFilter): boolean {
  if (zra === 'all') return true
  const code = row.zraUploadError?.trim() ?? ''
  if (zra === 'succeeded') return code === '000'
  if (zra === 'error') return code !== '' && code !== '000'
  return code === ''
}

function matchesDueDate(row: InvoiceRow, filter: InvoiceDueDateFilter, today: string): boolean {
  if (filter === 'all') return true
  const due = isoDate(row.dueDate)
  if (filter === 'no_due_date') return due === ''
  if (!due || !row.canRecordPayment) return false
  if (filter === 'overdue') return due < today
  if (filter === 'today') return due === today
  if (filter === 'next_7_days') return due > today && due <= dateOffset(new Date(`${today}T12:00:00`), 7)
  return due > today && due <= dateOffset(new Date(`${today}T12:00:00`), 30)
}

export function filterInvoiceRows(rows: InvoiceRow[], filters: InvoiceListFilters, now = new Date()): InvoiceRow[] {
  const query = filters.search.trim().toLowerCase().replace(/,/g, '')
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  return rows.filter((row) => {
    if (filters.customerId !== null && row.socid !== filters.customerId) return false
    if (!matchesStatus(row, filters.status) || !matchesZra(row, filters.zra) || !matchesDueDate(row, filters.dueDate, today)) return false
    if (filters.dateFrom && (!row.invoiceDate || row.invoiceDate.slice(0, 10) < filters.dateFrom)) return false
    if (filters.dateTo && (!row.invoiceDate || row.invoiceDate.slice(0, 10) > filters.dateTo)) return false
    if (!query) return true

    const searchable = [
      row.ref,
      row.invoiceNo,
      row.thirdParty,
      row.city,
      row.paymentType,
      row.author,
      row.amountInclTax.toFixed(2),
      row.statusLabel,
      row.zraStatus,
    ]
    return searchable.some((value) => value.toLowerCase().replace(/,/g, '').includes(query))
  })
}
