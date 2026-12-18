import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'
import { fmt, fmtDate, num } from './reportFormat'

// "Purchase Invoices" of the Reports Center (classic compta/resultat/purchase_report.php) on GET compta/resultat/fapi/purchase_report.php
// (API #499, 4 Dec 2026), replacing the page's session-only POST action=getReportData. Params: date_from / date_to, type -1 All | 0 Purchases |
// 2 Returns, source manual | automatic | asycuda. Answer: items (id, ref, ref_supplier, type_label, date, date_due, socid, vendor,
// code_fournisseur, mode_label, cond_label, source_label, total_ht, total_tva, total_ttc, paid, balance, currency, author, status_label), totals and
// summary (invoice_count, total_purchase, total_paid, total_unpaid, by_source). The backend compared 15 filter sets with the classic page on its
// whtest clone (rows, order, cells, totals, summary equal). newecuenta holds no supplier invoice (0 rows on 4 Dec 2026).
// The table keeps the 18 columns of the classic page on the 172.16.5.10 instance (the newecuenta page now shows 14: no Ref.Vendor, Due Date,
// Vendor Code, Payment Terms) and a totals row.

export type PurchaseTypeFilter = '-1' | '0' | '2'
export type PurchaseSourceFilter = '' | 'manual' | 'automatic' | 'asycuda'

export const PURCHASE_TYPE_OPTIONS: Array<{ value: PurchaseTypeFilter; label: string }> = [
  { value: '-1', label: 'All' },
  { value: '0', label: 'Purchases' },
  { value: '2', label: 'Returns' },
]
export const PURCHASE_SOURCE_OPTIONS: Array<{ value: PurchaseSourceFilter; label: string }> = [
  { value: '', label: 'All Sources' },
  { value: 'manual', label: 'Manual' },
  { value: 'automatic', label: 'Automatic' },
  { value: 'asycuda', label: 'Asycuda' },
]

export interface PurchaseInvoice {
  id: number
  ref: string
  refSupplier: string
  type: string
  date: string
  dueDate: string
  vendorId: number
  vendor: string
  vendorCode: string
  paymentMode: string
  paymentTerms: string
  source: string
  totalHt: number
  totalVat: number
  amount: number
  paid: number
  currency: string
  author: string
  status: string
}

export interface PurchaseSummary {
  invoiceCount: number
  totalPurchase: number
  totalPaid: number
  totalUnpaid: number
  manual: number
  automatic: number
  asycuda: number
}

export interface PurchaseReport {
  periodLabel: string
  summary: PurchaseSummary
  invoices: PurchaseInvoice[]
  // the live Vendor / Payment type / Author selects (purchase_report.php options, 16 Dec 2026)
  options: { vendors: Array<{ value: string; label: string }>; modes: Array<{ value: string; label: string }>; authors: Array<{ value: string; label: string }> }
}

// the live Payment status pills (purchase_report.php options.pay_status) and the other filters the endpoint takes (vendorid, modeid, userid)
export const PURCHASE_PAY_STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partially Paid' },
  { value: 'paid', label: 'Paid' },
] as const
export interface PurchaseExtraFilters {
  vendorid?: string
  modeid?: string
  userid?: string
  pay_status?: string
}

interface FapiInvoice {
  id: number
  ref: string
  ref_supplier?: string | null
  type_label?: string | null
  date?: string | null
  date_due?: string | null
  socid?: number | null
  vendor?: string | null
  code_fournisseur?: string | null
  mode_label?: string | null
  cond_label?: string | null
  source_label?: string | null
  total_ht?: number | string
  total_tva?: number | string
  total_ttc?: number | string
  paid?: number | string
  currency?: string | null
  author?: string | null
  status_label?: string | null
}

interface FapiAnswer {
  period?: { from?: string; to?: string }
  summary?: { invoice_count?: number; total_purchase?: number; total_paid?: number; total_unpaid?: number; by_source?: { Manual?: number; Automatic?: number; Asycuda?: number } }
  items?: FapiInvoice[]
  options?: {
    vendors?: Array<{ id: number; name: string; code?: string }>
    payment_modes?: Array<{ id: number; label: string }>
    authors?: Array<{ id: number; name: string }>
  }
}

export function mapPurchaseReport(d: FapiAnswer, from: string, to: string): PurchaseReport {
  const s = d.summary ?? {}
  return {
    // The classic data call's display text: "2026-10-01 To 2026-11-10".
    periodLabel: `${d.period?.from ?? from} To ${d.period?.to ?? to}`,
    summary: {
      invoiceCount: s.invoice_count ?? 0,
      totalPurchase: num(s.total_purchase),
      totalPaid: num(s.total_paid),
      totalUnpaid: num(s.total_unpaid),
      manual: s.by_source?.Manual ?? 0,
      automatic: s.by_source?.Automatic ?? 0,
      asycuda: s.by_source?.Asycuda ?? 0,
    },
    invoices: (d.items ?? []).map((r) => ({
      id: r.id,
      ref: r.ref,
      refSupplier: r.ref_supplier ?? '',
      type: r.type_label ?? '',
      date: fmtDate(r.date),
      dueDate: fmtDate(r.date_due),
      vendorId: Number(r.socid) || 0,
      vendor: r.vendor ?? '',
      vendorCode: r.code_fournisseur ?? '',
      paymentMode: r.mode_label ?? '',
      paymentTerms: r.cond_label ?? '',
      source: r.source_label || 'Manual',
      totalHt: num(r.total_ht),
      totalVat: num(r.total_tva),
      amount: num(r.total_ttc),
      paid: num(r.paid),
      currency: r.currency ?? '',
      author: r.author ?? '',
      status: r.status_label ?? '',
    })),
    options: {
      vendors: (d.options?.vendors ?? []).map((v) => ({ value: String(v.id), label: v.name })),
      modes: (d.options?.payment_modes ?? []).map((m) => ({ value: String(m.id), label: m.label })),
      authors: (d.options?.authors ?? []).map((u) => ({ value: String(u.id), label: u.name })),
    },
  }
}

// One page of 1000 rows: the classic page lists the whole period at once.
export async function loadPurchaseReport(from: string, to: string, type: PurchaseTypeFilter, source: PurchaseSourceFilter, signal?: AbortSignal, extra: PurchaseExtraFilters = {}): Promise<PurchaseReport> {
  const more = Object.fromEntries(Object.entries(extra).filter(([, v]) => v))
  const d = await fapiGet<FapiAnswer>('/compta/resultat/fapi/purchase_report.php', { date_from: from, date_to: to, type, ...(source ? { source } : {}), ...more, limit: 1000 }, signal)
  return mapPurchaseReport(d, from, to)
}

export function usePurchaseReport(from: string, to: string, type: PurchaseTypeFilter, source: PurchaseSourceFilter, extra: PurchaseExtraFilters = {}) {
  return useQuery({
    queryKey: ['reports', 'purchaseInvoices', from, to, type, source, extra],
    queryFn: ({ signal }) => loadPurchaseReport(from, to, type, source, signal, extra),
    enabled: Boolean(from && to),
    staleTime: 30_000,
  })
}

// The 18 columns of the classic table and its totals row (excl. tax, VAT, incl. tax, paid and balance of every row listed).
export function purchaseTable(rows: PurchaseInvoice[]): ReportTable {
  const body = rows.map((r) => [
    r.ref,
    r.refSupplier,
    r.type,
    r.date,
    r.dueDate,
    r.vendor,
    r.vendorCode,
    r.paymentMode,
    r.paymentTerms,
    r.source,
    fmt(r.totalHt),
    fmt(r.totalVat),
    fmt(r.amount),
    fmt(r.paid),
    fmt(r.amount - r.paid),
    r.currency,
    r.author,
    r.status,
  ])
  if (rows.length) {
    const sum = (f: (r: PurchaseInvoice) => number) => fmt(rows.reduce((a, r) => a + f(r), 0))
    body.push(['Total :', '', '', '', '', '', '', '', '', '', sum((r) => r.totalHt), sum((r) => r.totalVat), sum((r) => r.amount), sum((r) => r.paid), sum((r) => r.amount - r.paid), '', '', ''])
  }
  return {
    headers: ['Ref', 'Ref.Vendor', 'Type', 'Invoice Date', 'Due Date', 'Vendor', 'Vendor Code', 'Payment Mode', 'Payment Terms', 'Source', 'Amount Excl Tax', 'VAT', 'Amount Incl Tax', 'Paid', 'Balance', 'Currency', 'Author', 'Status'],
    rows: body,
  }
}
