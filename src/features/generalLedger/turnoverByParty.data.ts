import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The "By customer" / "By vendor" view of the live Sales / Purchase Turnover pages (custom/reports/sales_turnover.php?view=thirdparty, 16 Dec 2026).
//   Sales: compta/stats/fapi/turnovertprepo.php (params start / end, GET-checked 16 Dec 2026). Invoiced mode only: modecompta=RECETTES-DEPENSES answers
//   success:false "Only modecompta=CREANCES-DETTES (invoiced) is implemented in this endpoint".
//   Purchases: compta/stats/fapi/supplier_turnover_by_thirdparty.php (params date_from / date_to / modecompta, both modes; GET-checked 16 Dec 2026).
// Not in either JSON, so not shown: the customer / vendor code and the invoice count per row (live columns Code and Invoices / Vendor invoices).

export interface TurnoverPartyRow {
  socid: number
  name: string
  town: string
  ht: number | null
  ttc: number
  percent: number
}

export interface TurnoverByParty {
  rows: TurnoverPartyRow[]
  total: { ht: number | null; ttc: number }
}

interface FapiPartyRow {
  socid: number
  name: string
  town?: string | null
  amount_ht: number | null
  amount_ttc: number
  percent: number
}

export async function loadTurnoverByParty(purchases: boolean, basis: string, startIso: string, endIso: string): Promise<TurnoverByParty> {
  const d = purchases
    ? await fapiGet<{ items: FapiPartyRow[]; totals: { amount_ht: number | null; amount_ttc: number } }>('/compta/stats/fapi/supplier_turnover_by_thirdparty.php', {
        modecompta: basis,
        date_from: startIso || undefined,
        date_to: endIso || undefined,
      })
    : await fapiGet<{ items: FapiPartyRow[]; totals: { amount_ht: number | null; amount_ttc: number } }>('/compta/stats/fapi/turnovertprepo.php', {
        start: startIso || undefined,
        end: endIso || undefined,
      })
  // the live table opens sorted by Total excl. tax, highest first
  const rows = d.items
    .map((r) => ({ socid: Number(r.socid), name: r.name, town: r.town ?? '', ht: r.amount_ht, ttc: Number(r.amount_ttc) || 0, percent: Number(r.percent) || 0 }))
    .sort((a, b) => (b.ht ?? b.ttc) - (a.ht ?? a.ttc))
  return { rows, total: { ht: d.totals.amount_ht, ttc: Number(d.totals.amount_ttc) || 0 } }
}

export function useTurnoverByParty(enabled: boolean, purchases: boolean, basis: string, startIso: string, endIso: string) {
  return useQuery({
    queryKey: ['generalLedger', 'turnoverByParty', purchases, basis, startIso, endIso],
    queryFn: () => loadTurnoverByParty(purchases, basis, startIso, endIso),
    enabled: enabled && (purchases || basis === 'CREANCES-DETTES'),
    staleTime: 30_000,
  })
}
 