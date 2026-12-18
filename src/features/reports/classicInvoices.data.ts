import { fetchInvoiceFormSettings } from '../../api/invoices'
import { loadUserDirectory } from '../users/userDirectory.data'
import { useQuery } from '@tanstack/react-query'
import { loadRemainingPages } from '../../api/paging'
import { fetchInvoices, type InvoiceListParams, type InvoiceRow as FapiInvoice } from '../../api/invoices'
import type { ReportTable } from '../../shared/legacyReportTableParser'
import { fmt } from './reportFormat'

// compta/facture/fapi/list.php is the key-authenticated invoice list used by the classic Sales Invoices report.

export type InvoiceTypeFilter = '' | '0' | '2'
export type InvoiceStatusFilter = '' | '1' | '4' | '2' | '3'

export const INVOICE_TYPE_OPTIONS: Array<{ value: InvoiceTypeFilter; label: string }> = [
  { value: '', label: 'All' },
  { value: '0', label: 'Sales' },
  { value: '2', label: 'Returns' },
]
export const INVOICE_STATUS_OPTIONS: Array<{ value: InvoiceStatusFilter; label: string }> = [
  { value: '', label: 'All' },
  { value: '1', label: 'Due' },
  { value: '4', label: 'Partially Paid' },
  { value: '2', label: 'Paid' },
  { value: '3', label: 'Canceled' },
]

// ZRA Status of the classic Sales Invoices form: All, Succeed, Failed.
export const ZRA_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'All' },
  { value: '1', label: 'Succeed' },
  { value: '2', label: 'Failed' },
]

export interface ClassicInvoiceFilters {
  from: string
  to: string
  type: InvoiceTypeFilter
  status: InvoiceStatusFilter
  userId: string
  // the Customer select ('' or '-1' = every customer), ZRA Status and Filter by Currency of the classic Sales Invoices form
  customerId?: string
  paymentMode?: string
  zraStatus?: string
  currency?: string
}

// The figures the classic page prints in its four summary cards and its payment summary (from the same answer, see updateSummaryCards in the page).
export interface InvoiceSummary {
  // counts and amounts by invoice kind (Total Invoices and Total Amount cards)
  invoiceCount: number
  salesCount: number
  creditNoteCount: number
  salesAmount: number
  creditNoteAmount: number
  // Amount (Incl. Tax) card, Received / Pending card
  ttc: number
  vat: number
  ht: number
  received: number
  pending: number
  overpaid: number
  // the currency the figures are in (the filter, ZMW when none)
  currency: string
}

export interface PaymentSummaryItem {
  mode: string
  invoiceCount: number
  amount: number
}

export interface ClassicInvoice {
  id: number
  ref: string
  refClient: string
  receiptNo: string
  date: string
  thirdParty: string
  type: string
  typeCode: number
  paymentMode: string
  paymentTerms: string
  totalHt: number
  totalVat: number
  totalTtc: number
  pending: number
  received: number
  author: string
  status: string
  posSource: string | null
}

export interface ClassicInvoicesAnswer {
  invoices: ClassicInvoice[]
  total: number
  totals: { ht: number; vat: number; ttc: number; received: number; pending: number }
  summary: InvoiceSummary
  payments: PaymentSummaryItem[]
  // the currencies present in the period (the Filter by Currency select)
  currencies: string[]
}

// "1,234.50" -> 1234.5.
function amount(v: string | number | null | undefined): number {
  const n = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

function receiptNo(raw: string | null | undefined): string {
  if (!raw) return ''
  try {
    const response = JSON.parse(raw) as { rcptNo?: number | string }
    return response.rcptNo == null ? '' : String(response.rcptNo)
  } catch {
    return ''
  }
}

function reportSummary(rows: ClassicInvoice[], currency: string): InvoiceSummary {
  const sales = rows.filter((row) => row.typeCode !== 2)
  const credits = rows.filter((row) => row.typeCode === 2)
  const sum = (items: ClassicInvoice[], key: 'totalHt' | 'totalVat' | 'totalTtc' | 'received' | 'pending') => items.reduce((total, row) => total + row[key], 0)
  return {
    invoiceCount: rows.length,
    salesCount: sales.length,
    creditNoteCount: credits.length,
    salesAmount: sum(sales, 'totalTtc'),
    creditNoteAmount: sum(credits, 'totalTtc'),
    ttc: sum(rows, 'totalTtc'),
    vat: sum(rows, 'totalVat'),
    ht: sum(rows, 'totalHt'),
    received: sum(rows, 'received'),
    pending: sum(rows, 'pending'),
    overpaid: 0,
    currency: currency || 'ZMW',
  }
}

type FapiReportInvoice = Pick<FapiInvoice, 'id' | 'ref' | 'type' | 'total_ht' | 'total_vat' | 'total_ttc' | 'paye'> &
  Partial<
    Pick<
      FapiInvoice,
      | 'ref_client'
      | 'zra_upload_response'
      | 'invoice_date'
      | 'third_party_name'
      | 'type_label'
      | 'payment_mode'
      | 'fk_mode_reglement'
      | 'payment_terms'
      | 'received'
      | 'pending'
      | 'author_firstname'
      | 'author_lastname'
      | 'author_login'
      | 'status_label'
      | 'pos_source'
    >
  >

export function mapFapiInvoiceToClassic(row: FapiReportInvoice): ClassicInvoice {
  const total = amount(row.total_ttc)
  const received = row.received == null ? (row.paye ? total : 0) : amount(row.received)
  const type = row.type_label || (row.type === 2 ? 'Credit note' : 'Sales')
  const author = `${row.author_firstname ?? ''} ${row.author_lastname ?? ''}`.trim() || row.author_login || ''
  return {
    id: row.id,
    ref: row.ref,
    refClient: row.ref_client ?? '',
    receiptNo: receiptNo(row.zra_upload_response),
    date: row.invoice_date?.slice(0, 10) ?? '',
    thirdParty: row.third_party_name ?? '',
    type,
    typeCode: row.type,
    paymentMode: row.payment_mode?.label || 'Not Specified',
    paymentTerms: row.payment_terms?.label ?? '',
    totalHt: amount(row.total_ht),
    totalVat: amount(row.total_vat),
    totalTtc: total,
    pending: row.pending == null ? total - received : amount(row.pending),
    received,
    author,
    status: row.status_label ?? '',
    posSource: row.pos_source ?? null,
  }
}

export function classicInvoiceListParams(f: ClassicInvoiceFilters): InvoiceListParams {
  return {
    date_from: f.from,
    date_to: f.to,
    type: f.type === '' ? 'all' : Number(f.type),
    // list.php takes 0|1|2|3|8|9 only (status=4 answers 422 "Invalid status", 15 Dec 2026): Partially Paid is asked as 1 (unpaid) and narrowed in loadClassicInvoices
    status: f.status === '4' ? 1 : f.status ? Number(f.status) : undefined,
    socid: f.customerId ? Number(f.customerId) : undefined,
    payment_mode: f.paymentMode ? Number(f.paymentMode) : undefined,
    zra_status: f.zraStatus || undefined,
    currency: f.currency || undefined,
    userid: f.userId ? Number(f.userId) : undefined,
    page: 1,
    limit: 1000,
  }
}

export async function loadClassicInvoices(f: ClassicInvoiceFilters): Promise<ClassicInvoicesAnswer> {
  const params = classicInvoiceListParams(f)
  const first = await fetchInvoices(params)
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await fetchInvoices({ ...params, page })).items)
  const all = first.items.concat(...rest).map(mapFapiInvoiceToClassic)
  // Partially Paid: unpaid invoices with a payment received and an amount still pending
  const invoices = f.status === '4' ? all.filter((row) => row.received > 0 && row.pending > 0) : all
  const currencies = [...new Set(first.items.map((row) => row.multicurrency_code).filter(Boolean))]
  const totals = {
    ht: invoices.reduce((sum, row) => sum + row.totalHt, 0),
    vat: invoices.reduce((sum, row) => sum + row.totalVat, 0),
    ttc: invoices.reduce((sum, row) => sum + row.totalTtc, 0),
    received: invoices.reduce((sum, row) => sum + row.received, 0),
    pending: invoices.reduce((sum, row) => sum + row.pending, 0),
  }
  return {
    total: f.status === '4' ? invoices.length : first.pagination.total,
    totals,
    summary: reportSummary(invoices, f.currency ?? ''),
    payments: [],
    currencies,
    invoices,
  }
}

export function useClassicInvoices(f: ClassicInvoiceFilters) {
  return useQuery({
    queryKey: ['reports', 'classicInvoices', f],
    queryFn: () => loadClassicInvoices(f),
    enabled: Boolean(f.from && f.to),
    staleTime: 30_000,
  })
}

// The table of the two pages, with the columns and the two-line cells of the classic list: Ref. with the customer reference under it, Third-party with
// the invoice type, Payment Type with the terms, Amount (excl. tax) with the VAT. The Till Report also has Ref. customer and Vat as columns of their own.
export function invoicesTable(rows: ClassicInvoice[], variant: 'sales' | 'till'): ReportTable {
  if (variant === 'till') {
    return {
      headers: ['Ref.', 'Receipt No', 'Ref. customer', 'Invoice date', 'Third-party', 'Payment Type', 'Amount (excl. tax)', 'Vat', 'Amount (inc. tax)', 'Pending', 'Received', 'Author', 'Status'],
      rows: rows.map((r) => [
        r.ref,
        r.receiptNo,
        r.refClient,
        r.date,
        r.type ? `${r.thirdParty}\n${r.type}` : r.thirdParty,
        r.paymentTerms ? `${r.paymentMode}\n${r.paymentTerms}` : r.paymentMode,
        fmt(r.totalHt),
        fmt(r.totalVat),
        fmt(r.totalTtc),
        fmt(r.pending),
        fmt(r.received),
        r.author,
        r.status,
      ]),
    }
  }
  return {
    // the live page (15 Dec 2026) has no Amount (excl. tax) column any more
    headers: ['Ref.', 'Receipt No', 'Invoice date', 'Third-party', 'Payment type', 'Amount (inc. tax)', 'Pending', 'Received', 'Author', 'Status'],
    rows: rows.map((r) => [
      r.refClient ? `${r.ref}\nref: ${r.refClient}` : r.ref,
      r.receiptNo,
      r.date,
      r.type ? `${r.thirdParty}\n${r.type}` : r.thirdParty,
      r.paymentTerms ? `${r.paymentMode}\n${r.paymentTerms}` : r.paymentMode,
      fmt(r.totalTtc),
      fmt(r.pending),
      fmt(r.received),
      r.author,
      r.status,
    ]),
  }
}

// The Employee select of the classic Till Report: the users of the instance (the filter is the invoice author, `userid`).
export function useReportUsers() {
  return useQuery({
    queryKey: ['reports', 'users'],
    queryFn: async () => {
      return (await loadUserDirectory()).map((u) => ({ id: String(u.id), name: u.name || u.fullname || u.login }))
    },
    staleTime: 10 * 60_000,
  })
}

export function useReportPaymentModes() {
  return useQuery({
    queryKey: ['reports', 'paymentModes'],
    queryFn: async () => {
      const settings = await fetchInvoiceFormSettings()
      return settings.mode_options.map((mode) => ({ value: String(mode.id), label: mode.label }))
    },
    staleTime: 10 * 60_000,
  })
}
