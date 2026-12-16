import { fapiGet } from '../../../../api/fapiEnvelope'

// POS "Invoice history & reports", from JSON only. The classic takeposnew/api/reports_data.php and payment_summary.php answer the login page to an API key
// (session cookie only, no CORS headers), so this builds the same rows from key-authenticated endpoints:
//   invoices      compta/facture/fapi/list.php?date_from=&date_to=   POS ones: module_source "takepos" and pos_source = the terminal
//   payments      compta/paiement/fapi/list.php?date_start=          each payment lists the invoices it settles (invoices[].amount_paid) and its type
//   credit notes  compta/facture/fapi/credit_notes.php               credited_ttc and corrects_invoice.id
//   modes         compta/facture/fapi/form_settings.php              mode_options: the payment-mode dictionary (invoice.fk_mode_reglement)
// Checked on newecuenta (20 Nov 2026) against the classic reports_data.php for all 20 POS invoices: Excl. Tax, VAT, Total, Received, Pending and Payment type
// are identical on 20 of 20 rows. Status is the same state under another name (JSON "Paid" = classic "Classified Paid", "Not paid" = "Validated (Unpaid)").
//   Received  = what the payments settle for that invoice
//   Pending   = total minus received minus the credit notes against the invoice (never below 0)
//   Payment   = the invoice's own payment mode (the classic page shows the same); "Not Specified" when it has none
//   Change    = null: no JSON field carries the change given at the till (it is 0 on all 20 classic rows, but that is not a source)
export interface HistoryInvoice {
  id: number | string
  ref: string
  invoice_date?: string | null
  third_party_name?: string | null
  total_ht?: number | string | null
  total_vat?: number | string | null
  total_ttc?: number | string | null
  fk_statut?: number | string | null
  status_label?: string | null
  author_login?: string | null
  fk_mode_reglement?: number | string | null
  multicurrency_code?: string | null
  module_source?: string | null
  pos_source?: string | number | null
}
export interface HistoryPayment {
  id: number | string
  amount?: number | string | null
  type_code?: string | null
  type_label?: string | null
  invoices?: Array<{ id: number | string; amount_paid?: number | string | null }>
}
export interface HistoryCredit {
  corrects_invoice?: { id?: number | string | null } | null
  credited_ttc?: number | string | null
}
export interface HistoryMode {
  id: number | string
  label: string
}

export interface PosHistoryEntry {
  id: number
  ref: string
  date: string // MM/DD/YYYY, as the classic rows
  customer: string
  paymentType: string
  total_ht: number
  total_tva: number
  total_ttc: number
  pending: number
  change: number | null
  received: number
  author: string
  currency: string
  status: string
  payments: Array<{ code: string; label: string; amount: number }>
}

const num = (v: unknown) => Number(v) || 0

// "2026-11-11" -> "11/11/2026"
export const usDate = (iso: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}

// The classic page's own words for the two common states; any other state keeps the JSON label.
export function classicStatus(i: Pick<HistoryInvoice, 'fk_statut' | 'status_label'>): string {
  if (Number(i.fk_statut) === 0) return 'Draft'
  if (i.status_label === 'Paid') return 'Classified Paid'
  if (i.status_label === 'Not paid') return 'Validated (Unpaid)'
  return i.status_label ?? ''
}

export interface HistoryInput {
  invoices: HistoryInvoice[]
  payments: HistoryPayment[]
  credits: HistoryCredit[]
  modes: HistoryMode[]
  terminal?: string | number
}

export function buildPosHistory(input: HistoryInput): PosHistoryEntry[] {
  const modes = new Map(input.modes.map((m) => [String(m.id), m.label]))
  const paid = new Map<string, Array<{ code: string; label: string; amount: number }>>()
  for (const p of input.payments) {
    for (const link of p.invoices ?? []) {
      const list = paid.get(String(link.id)) ?? []
      list.push({ code: p.type_code ?? '', label: p.type_label ?? 'Not Specified', amount: num(link.amount_paid ?? p.amount) })
      paid.set(String(link.id), list)
    }
  }
  const credited = new Map<string, number>()
  for (const c of input.credits) {
    const id = c.corrects_invoice?.id
    if (id !== undefined && id !== null) credited.set(String(id), (credited.get(String(id)) ?? 0) + num(c.credited_ttc))
  }
  return input.invoices
    .filter((i) => i.module_source === 'takepos' && (input.terminal === undefined || String(i.pos_source) === String(input.terminal)))
    .map((i) => {
      const payments = paid.get(String(i.id)) ?? []
      const received = payments.reduce((s, p) => s + p.amount, 0)
      const total = num(i.total_ttc)
      return {
        id: Number(i.id),
        ref: i.ref,
        date: usDate(i.invoice_date),
        customer: i.third_party_name || '-',
        paymentType: modes.get(String(i.fk_mode_reglement)) ?? 'Not Specified',
        total_ht: num(i.total_ht),
        total_tva: num(i.total_vat),
        total_ttc: total,
        pending: Math.max(0, Math.round((total - received - (credited.get(String(i.id)) ?? 0)) * 100) / 100),
        change: null,
        received,
        author: i.author_login || '-',
        currency: i.multicurrency_code || 'ZMW',
        status: classicStatus(i),
        payments,
      }
    })
}

// The payment-method cards: what the payments of the listed invoices settle, by payment type.
export function summarizePayments(entries: Array<Pick<PosHistoryEntry, 'payments'>>) {
  const byType = new Map<string, { code: string; label: string; amount: number; count: number }>()
  let total = 0
  let totalCount = 0
  for (const e of entries) {
    for (const p of e.payments) {
      const key = p.code || p.label
      const row = byType.get(key) ?? { code: p.code, label: p.label, amount: 0, count: 0 }
      row.amount += p.amount
      row.count += 1
      byType.set(key, row)
      total += p.amount
      totalCount += 1
    }
  }
  return totalCount === 0 ? null : { payments: [...byType.values()], total, totalCount }
}

export function sumTotals(entries: PosHistoryEntry[]) {
  const sum = (k: 'total_ht' | 'total_tva' | 'total_ttc' | 'pending' | 'received') => entries.reduce((s, e) => s + e[k], 0)
  return { total_ht: sum('total_ht'), total_tva: sum('total_tva'), total_ttc: sum('total_ttc'), pending: sum('pending'), change: null, received: sum('received') }
}

interface Page<T> {
  items?: T[]
  pagination?: { pages?: number }
}

async function allPages<T>(path: string, params: Record<string, string | number | undefined>): Promise<T[]> {
  const out: T[] = []
  for (let page = 1; page <= 50; page++) {
    const d = await fapiGet<Page<T>>(path, { ...params, limit: 100, page })
    out.push(...(d.items ?? []))
    if (page >= (d.pagination?.pages ?? 1)) break
  }
  return out
}

export interface PosHistoryQuery {
  startDate: string // YYYY-MM-DD
  endDate: string
  search?: string
  terminal?: string | number
}

export async function fetchPosHistory(q: PosHistoryQuery) {
  const [invoices, payments, credits, settings] = await Promise.all([
    allPages<HistoryInvoice>('/compta/facture/fapi/list.php', { date_from: q.startDate, date_to: q.endDate, search: q.search || undefined, sort: 'date', direction: 'desc' }),
    // a payment is never dated before the invoice it settles: everything from the start date on covers the listed invoices
    allPages<HistoryPayment>('/compta/paiement/fapi/list.php', { date_start: q.startDate }),
    allPages<HistoryCredit>('/compta/facture/fapi/credit_notes.php', {}),
    fapiGet<{ mode_options?: Array<{ id: number | string; label: string }> }>('/compta/facture/fapi/form_settings.php'),
  ])
  const entries = buildPosHistory({ invoices, payments, credits, modes: settings.mode_options ?? [], terminal: q.terminal })
  return { entries, totals: sumTotals(entries) }
}
