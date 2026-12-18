import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'
import { fmt } from './reportFormat'

// compta/facture/fapi/till_report.php?detail=1 supplies the authenticated invoice rows and classic Till Report columns.
export interface TillReportItem {
  id: number
  ref: string
  ref_client: string | null
  date: string
  type?: number | string | null
  pos_source?: number | string | null
  // the till (POS terminal) number; till_report.php sends it as terminal (checked 16 Dec 2026), not pos_source
  terminal?: number | string | null
  third_party: string
  payment_type: { code: number | string; label: string } | null
  total_ht: number | string
  total_vat: number | string
  total_ttc: number | string
  remaining: number | string
  author: string
  status_label: string
}

interface TillReportAnswer {
  items: TillReportItem[]
}

const amount = (value: number | string): number => {
  const parsed = typeof value === 'string' ? Number(value.replace(/,/g, '')) : value
  return Number.isFinite(parsed) ? parsed : 0
}

export function tillReportTable(items: TillReportItem[]): ReportTable {
  return {
    headers: ['Ref.', 'Ref. customer', 'Invoice date', 'Third-party', 'Payment Type', 'Amount (excl. tax)', 'Vat', 'Amount (inc. tax)', 'Pending', 'Received', 'Author', 'Status'],
    rows: items.map((item) => {
      const total = amount(item.total_ttc)
      const remaining = amount(item.remaining)
      return [
        item.ref,
        item.ref_client ?? '',
        item.date,
        item.third_party,
        item.payment_type?.label ?? '',
        fmt(item.total_ht),
        fmt(item.total_vat),
        fmt(total),
        fmt(remaining),
        fmt(total - remaining),
        item.author,
        item.status_label,
      ]
    }),
  }
}

export function useTillReport(start: string, end: string) {
  return useQuery({
    queryKey: ['reports', 'tillReport', start, end],
    queryFn: async () => {
      const answer = await fapiGet<TillReportAnswer>('/compta/facture/fapi/till_report.php', {
        date_from: start,
        date_to: end,
        detail: 1,
      })
      return answer
    },
    enabled: Boolean(start && end),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  })
}
