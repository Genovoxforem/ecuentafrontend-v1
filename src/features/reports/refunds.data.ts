import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'

// Reports Center > Payments Received > "Refund History" (classic compta/resultat/refundhistory.php) and "Credit Note List" (creditnote_details.php), read from
// the key-authenticated JSON instead of the classic pages.
//
// Refund History reads its own endpoint since 10 Dec 2026 (API #551, compta/resultat/fapi/refundhistory.php): the rows, the totals and the period come from it.
// With no date_from/date_to it answers the current fiscal year. Credit Note List has no endpoint of its own and is still built from the payments, as follows.
//
// Read on newecuenta on 18 Nov 2026 with the classic pages for the whole period (newdatepicker=01/01/2020-12/31/2026): both print the same 4 rows, one per
// REFUND PAYMENT of a credit note (the credit notes CR-V-26-0002..0005, 30 Oct 2026, 1.00 each, paid in Cash). The 5th credit note of the instance (validated,
// not refunded) is in neither list. compta/paiement/fapi/list.php answers exactly those 4 payments as the payments with a NEGATIVE amount (invoices[] holds the
// credit note: ref, total_ttc, amount_paid), so:
//   Credit Note List = No | Ref (the invoice the credit note corrects) | Customer | Credit Note | Invoice Date | Credit Note Date | Total Amount | Refund Amount | Balance Amount
// The credit note's own date and the corrected invoice come from compta/facture/fapi/credit_notes.php (date, corrects_invoice.ref); the invoice date from
// compta/facture/fapi/list.php (invoice_date).
// Classic prints the status as the word "paid"; the classic word of a refund that is not paid yet is not known (none exists on the instance), so it is left blank.
// The classic Balance Amount is 0.00 for all four rows = the credit note total minus what was refunded.

interface FapiPayment {
  id: number
  ref: string
  date: string // "10/30/2026"
  date_raw?: number
  amount: number
  type_label?: string
  thirdparty?: { id?: number; name?: string } | null
  invoices?: Array<{ id: number; ref: string; total_ttc?: number; amount_paid?: number; fk_statut?: number; paid?: number }>
}

interface FapiCreditNote {
  id: number
  ref: string
  date: string // "2026-10-30"
  company?: { id?: number; name?: string }
  credited_ttc?: number
  corrects_invoice?: { id: number; ref: string } | null
}

interface Paged<T> {
  items: T[]
  pagination?: { pages?: number }
}

async function allPages<T>(path: string, params: Record<string, string | number | undefined>): Promise<T[]> {
  const read = (page: number) => fapiGet<Paged<T>>(path, { ...params, page, limit: 100 })
  const first = await read(1)
  const pages = Math.min(first.pagination?.pages ?? 1, 30)
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => read(i + 2)))
  return [...first.items, ...rest.flatMap((r) => r.items)]
}

export interface RefundPayment {
  no: number
  paymentRef: string
  creditNoteRef: string
  creditNoteId: number
  customer: string
  mode: string
  date: string // YYYY-MM-DD
  amount: number
  total: number
  remaining: number
  paid: boolean
}

const isoFromUs = (us: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(us)
  return m ? `${m[3]}-${m[1]}-${m[2]}` : us
}

// Pure mapping, exported for the tests: the refund payments (negative amount) of a payments answer, oldest first like the classic lists (the endpoint sends the newest
// first): by payment date, then by payment reference.
export function refundPayments(items: FapiPayment[]): RefundPayment[] {
  return items
    .filter((p) => p.amount < 0 && (p.invoices?.length ?? 0) > 0)
    .sort((a, b) => (a.date_raw ?? 0) - (b.date_raw ?? 0) || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0))
    .map((p, i) => {
      const inv = p.invoices![0]
      const total = Math.abs(inv.total_ttc ?? p.amount)
      return {
        no: i + 1,
        paymentRef: p.ref,
        creditNoteRef: inv.ref,
        creditNoteId: inv.id,
        customer: p.thirdparty?.name ?? '',
        mode: p.type_label ?? '',
        date: isoFromUs(p.date),
        amount: p.amount,
        total,
        // what is still to be refunded on the credit note: its total minus what has been paid back
        remaining: total - Math.abs(inv.amount_paid ?? p.amount),
        paid: inv.paid === 1 || inv.fk_statut === 2,
      }
    })
}

export interface RefundHistoryAnswer {
  period?: { from?: string | null; to?: string | null } | null
  items: Array<{ no: number; invoice_ref: string; payment_ref: string; customer: string; mode: string; date: string; amount: number; status_label: string }>
}

export function refundHistoryTable(items: RefundHistoryAnswer['items']): ReportTable {
  return {
    headers: ['No', 'Invoice', 'Transaction', 'Customer Name', 'Mode', 'Date', 'Amount', 'Status'],
    rows: items.map((r) => [String(r.no), r.invoice_ref, r.payment_ref, r.customer, r.mode, r.date, Number(r.amount).toFixed(2), r.status_label]),
  }
}

export interface CreditNoteInfo {
  date: string
  invoiceRef: string
  invoiceDate: string
}

export function creditNoteListTable(rows: RefundPayment[], info: Map<number, CreditNoteInfo>): ReportTable {
  return {
    headers: ['No', 'Ref', 'Customer', 'Credit Note', 'Invoice Date', 'Credit Note Date', 'Total Amount', 'Refund Amount', 'Balance Amount'],
    rows: rows.map((r, i) => {
      const c = info.get(r.creditNoteId)
      return [String(i + 1), c?.invoiceRef ?? '', r.customer, r.creditNoteRef, c?.invoiceDate ?? '', c?.date ?? r.date, r.total.toFixed(2), r.amount.toFixed(2), r.remaining.toFixed(2)]
    }),
  }
}

async function loadRefunds(from: string, to: string): Promise<RefundPayment[]> {
  const payments = await allPages<FapiPayment>('/compta/paiement/fapi/list.php', { date_start: from, date_end: to })
  return refundPayments(payments)
}

// No range = the backend's default period (the current fiscal year).
export function useRefundHistory(range: { start: string; end: string } | null) {
  return useQuery({
    queryKey: ['reports', 'refundHistory', range?.start ?? '', range?.end ?? ''],
    queryFn: async () => {
      const d = await fapiGet<RefundHistoryAnswer>('/compta/resultat/fapi/refundhistory.php', range ? { date_from: range.start, date_to: range.end } : {})
      return { period: { start: d.period?.from ?? range?.start ?? '', end: d.period?.to ?? range?.end ?? '' }, table: refundHistoryTable(d.items ?? []) }
    },
    staleTime: 60_000,
    retry: false,
  })
}

export function useCreditNoteList(from: string, to: string) {
  return useQuery({
    queryKey: ['reports', 'creditNoteList', from, to],
    queryFn: async () => {
      const refunds = await loadRefunds(from, to)
      const info = new Map<number, CreditNoteInfo>()
      if (refunds.length > 0) {
        const notes = await allPages<FapiCreditNote>('/compta/facture/fapi/credit_notes.php', {})
        const wanted = new Map(notes.filter((n) => refunds.some((r) => r.creditNoteId === n.id)).map((n) => [n.id, n]))
        // the date of each corrected invoice: one search by its ref (a few refunds per period)
        const refs = [...new Set([...wanted.values()].map((n) => n.corrects_invoice?.ref).filter((r): r is string => !!r))]
        const dates = new Map<string, string>()
        await Promise.all(
          refs.map(async (ref) => {
            const d = await fapiGet<{ items?: Array<{ ref: string; invoice_date?: string }> }>('/compta/facture/fapi/list.php', { type: 'all', search: ref, limit: 5 })
            const hit = (d.items ?? []).find((i) => i.ref === ref)
            if (hit?.invoice_date) dates.set(ref, hit.invoice_date)
          }),
        )
        for (const n of wanted.values()) info.set(n.id, { date: n.date, invoiceRef: n.corrects_invoice?.ref ?? '', invoiceDate: dates.get(n.corrects_invoice?.ref ?? '') ?? '' })
      }
      return creditNoteListTable(refunds, info)
    },
    staleTime: 60_000,
    retry: false,
  })
}
