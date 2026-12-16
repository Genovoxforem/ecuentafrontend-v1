import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live ReturnOrders page (retunorder/card.php?action=list) reads retunorder/fapi/list.php?kind=credit: credit
// notes with id, ref, source_ref, company, socid, date, total_ttc; `q` searches reference or customer; page + limit.
export interface ReturnCreditRow {
  id: number
  ref: string
  sourceRef: string
  company: string
  socid: number
  date: string
  totalTtc: number
}

export function useReturnCreditNotes(p: { page: number; limit: number; q: string }) {
  return useQuery({
    queryKey: ['warehouses', 'returnCreditNotes', p],
    queryFn: async ({ signal }) => {
      const d = await fapiGet<any>('/retunorder/fapi/list.php', { kind: 'credit', page: p.page, limit: p.limit, ...(p.q ? { q: p.q } : {}) }, signal)
      const pg = d.pagination ?? {}
      return {
        rows: ((d.items ?? []) as any[]).map(
          (x): ReturnCreditRow => ({
            id: Number(x.id),
            ref: String(x.ref ?? ''),
            sourceRef: String(x.source_ref ?? ''),
            company: String(x.company ?? ''),
            socid: Number(x.socid) || 0,
            date: String(x.date ?? ''),
            totalTtc: Number(x.total_ttc) || 0,
          }),
        ),
        page: Number(pg.page) || p.page,
        pages: Number(pg.pages) || 0,
        total: Number(pg.total) || 0,
      }
    },
    placeholderData: keepPreviousData,
  })
}
