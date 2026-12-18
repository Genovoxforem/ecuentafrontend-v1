import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'

// Reports Center > Payments Received > "Refund History" (classic compta/resultat/refundhistory.php) and "Credit Note List", read from the key-authenticated JSON.
//
// Refund History reads its own endpoint since 10 Dec 2026 (API #551, compta/resultat/fapi/refundhistory.php): the rows, the totals and the period come from it.
// With no date_from/date_to it answers the current fiscal year.
//
// Credit Note List is the Credit notes view of the live aging.php page: it reads custom/reports/fapi/aging.php?view=creditnotes (serverReports.data.ts).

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
