import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { usDateFromIso } from '../../utils/dates'
import { formatMoney } from '../../utils/format'

// "Value credit history" of one customer on the Create Rebate Invoice page, from JSON: custom/zra/fapi/rebate_list.php?socid=
// -> { items [{id, ref, date, statut, status_label, source_refs, rebate_percentage, total_ttc, rebate_reason, zra_status, zra_error,
//      zra_synced}], totals {count, total_ttc, synced, pending, failed}, pagination }.
// The classic page's own wording: "Applied notes are accepted by ZRA. Drafts and unsuccessful submissions are shown separately."
// States, from those fields: draft (statut 0) | cancelled (statut 3, the invoice's "abandoned") | applied (ZRA accepted it: zra_synced)
// | otherwise not accepted by ZRA. Read on newecuenta (18 Nov 2026): one rebate, statut 1, zra_synced false, zra_error 894, so only
// "Not accepted by ZRA" was seen on real data; the other three states follow the field meanings above and were not seen live.
export type RebateState = 'Applied' | 'Draft' | 'Not accepted by ZRA' | 'Cancelled'
export const REBATE_STATES: RebateState[] = ['Applied', 'Draft', 'Not accepted by ZRA', 'Cancelled']

export interface RebateListItem {
  id: number
  ref: string
  date?: string | null
  statut?: number | string | null
  source_refs?: string | null
  rebate_percentage?: number | string | null
  total_ttc?: number | string | null
  rebate_reason?: string | null
  zra_status?: string | null
  zra_error?: string | number | null
  zra_synced?: boolean | number | string | null
}

export interface RebateHistoryRow {
  id: string
  ref: string
  date: string
  againstInvoice: string
  percentage: string
  amount: string
  amountValue: number
  state: RebateState
  zraResponse: string
  reason: string
}

const truthy = (v: unknown) => v === true || v === 1 || v === '1' || v === 'true'

export function rebateState(r: Pick<RebateListItem, 'statut' | 'zra_synced'>): RebateState {
  const statut = Number(r.statut)
  if (statut === 0) return 'Draft'
  if (statut === 3) return 'Cancelled'
  return truthy(r.zra_synced) ? 'Applied' : 'Not accepted by ZRA'
}

export function mapRebateHistory(items: RebateListItem[]): RebateHistoryRow[] {
  return items.map((r) => ({
    id: String(r.id),
    ref: r.ref,
    date: usDateFromIso(r.date),
    againstInvoice: r.source_refs ?? '',
    percentage: r.rebate_percentage === null || r.rebate_percentage === undefined || r.rebate_percentage === '' ? '' : `${Number(r.rebate_percentage)}%`,
    amount: formatMoney(Math.abs(Number(r.total_ttc ?? 0))),
    amountValue: Math.abs(Number(r.total_ttc ?? 0)),
    state: rebateState(r),
    zraResponse: [r.zra_status, r.zra_error !== undefined && r.zra_error !== null && String(r.zra_error) !== '' && String(r.zra_error) !== '000' ? `(${r.zra_error})` : ''].filter(Boolean).join(' '),
    reason: r.rebate_reason ?? '',
  }))
}

export interface RebateSummary {
  applied: number
  valueCredited: number
  drafts: number
  notAccepted: number
}

export function summarizeRebates(rows: RebateHistoryRow[]): RebateSummary {
  const applied = rows.filter((r) => r.state === 'Applied')
  return {
    applied: applied.length,
    valueCredited: applied.reduce((s, r) => s + r.amountValue, 0),
    drafts: rows.filter((r) => r.state === 'Draft').length,
    notAccepted: rows.filter((r) => r.state === 'Not accepted by ZRA').length,
  }
}

interface RebateListAnswer {
  items?: RebateListItem[]
  pagination?: { page?: number; pages?: number }
}

const PAGE = 100
const MAX_PAGES = 20

export function useCustomerRebates(socid: string) {
  return useQuery({
    queryKey: ['zra', 'rebates', 'customer', socid],
    enabled: socid !== '',
    staleTime: 0,
    queryFn: async (): Promise<RebateHistoryRow[]> => {
      const items: RebateListItem[] = []
      for (let page = 1; page <= MAX_PAGES; page++) {
        const d = await fapiGet<RebateListAnswer>('/custom/zra/fapi/rebate_list.php', { socid, limit: PAGE, page })
        items.push(...(d.items ?? []))
        if (page >= (d.pagination?.pages ?? 1)) break
      }
      return mapRebateHistory(items)
    },
  })
}
