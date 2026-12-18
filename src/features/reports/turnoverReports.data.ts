import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'

// Sales Turnover and Purchase Turnover of the Reports Center: custom/reports/fapi/sales_turnover.php and purchase_turnover.php (fapi round 15, 17 Dec 2026).
// The two files describe themselves, so the screen is drawn from what they answer (read on newecuenta, 18 Dec 2026):
//   ?action=meta  [&view=month|thirdparty|stats] [&modecompta=CREANCES-DETTES|RECETTES-DEPENSES]
//        -> { filters [{k, t, label?, type select|date|preset|remote|text, opts [[value, label]], def, blank?, src?}], columns [{k, t, type text|int|money, sort}],
//             kpis [{k, t, type, note}], sort, dir, limit, notice?, detail }  (columns, kpis and notice depend on the view and the amounts)
//   ?action=list  &view &modecompta &from &to &socid &categ &search &page &limit(10|25|50|100|250, anything else is 25) &sort &dir  [&format=csv|xlsx|pdf]
//        -> { rows [{ ...columns, _id, _key {dym | dsocid}, _l {column: classic link} }], totals {..., period_label, prev_label, nbparty_label, months_label, delta_pct},
//             total_count, page, pages, limit, sort, dir }   empty from and to = all dates
//   ?action=detail &<_key of a row> &modecompta &from &to  -> { title, columns, rows (with _l) }  the invoices or payments behind a row
//   ?action=parties &q  -> { results [{ id, name }] }  the Customer / Vendor lookup

export type TurnoverSource = 'sales' | 'purchases'
export type TurnoverView = 'month' | 'thirdparty' | 'stats'

const FILE: Record<TurnoverSource, string> = { sales: '/custom/reports/fapi/sales_turnover.php', purchases: '/custom/reports/fapi/purchase_turnover.php' }

export interface TurnoverColumn {
  k: string
  t: string
  type: 'text' | 'int' | 'money' | string
  sort?: boolean
}

export interface TurnoverFilter {
  k: string
  t: string
  label?: string
  type: string
  opts?: Array<[string, string]>
  def?: string
  blank?: string
}

export interface TurnoverMeta {
  filters: TurnoverFilter[]
  columns: TurnoverColumn[]
  kpis: Array<{ k: string; t: string; type: string; note?: string }>
  sort: string
  dir: 'asc' | 'desc'
  limit: number
  notice?: string
}

export function useTurnoverMeta(source: TurnoverSource, view?: TurnoverView, mode?: string) {
  return useQuery({
    queryKey: ['reports', 'turnoverMeta', source, view ?? '', mode ?? ''],
    queryFn: () => fapiGet<TurnoverMeta>(FILE[source], { action: 'meta', view, modecompta: mode }),
    staleTime: 10 * 60_000,
    placeholderData: keepPreviousData,
  })
}

export interface TurnoverParams {
  view: TurnoverView
  mode: string
  from: string
  to: string
  socid: string
  categ: string
  search: string
  page: number
  limit: number
  sort: string
  dir: 'asc' | 'desc'
}

export type TurnoverRow = Record<string, unknown> & { _id: string; _key: Record<string, string | number>; _l?: Record<string, string> }
export type TurnoverTotals = Record<string, unknown>

export interface TurnoverList {
  rows: TurnoverRow[]
  totals: TurnoverTotals
  total: number
  page: number
  pages: number
}

const listParams = (p: TurnoverParams) => ({ action: 'list', view: p.view, modecompta: p.mode, from: p.from, to: p.to, socid: p.socid || undefined, categ: p.categ || undefined, search: p.search || undefined, page: p.page, limit: p.limit, sort: p.sort || undefined, dir: p.sort ? p.dir : undefined })

export function useTurnoverList(source: TurnoverSource, p: TurnoverParams, enabled: boolean) {
  return useQuery({
    queryKey: ['reports', 'turnoverList', source, p],
    queryFn: async (): Promise<TurnoverList> => {
      const d = await fapiGet<{ rows: TurnoverRow[]; totals: TurnoverTotals; total_count: number; page: number; pages: number }>(FILE[source], listParams(p))
      return { rows: d.rows ?? [], totals: d.totals ?? {}, total: Number(d.total_count) || 0, page: Number(d.page) || 1, pages: Number(d.pages) || 1 }
    },
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}

// Every row for the export icons (250 a page, the largest page the server gives).
export async function loadAllTurnoverRows(source: TurnoverSource, p: TurnoverParams): Promise<TurnoverRow[]> {
  const read = (page: number) => fapiGet<{ rows: TurnoverRow[]; pages: number }>(FILE[source], listParams({ ...p, page, limit: 250 }))
  const first = await read(1)
  const rest = await Promise.all(Array.from({ length: Math.max((Number(first.pages) || 1) - 1, 0) }, (_, i) => read(i + 2)))
  return [...first.rows, ...rest.flatMap((r) => r.rows)]
}

export interface TurnoverDetail {
  title: string
  columns: TurnoverColumn[]
  rows: Array<Record<string, unknown> & { _l?: Record<string, string> }>
}

export function useTurnoverDetail(source: TurnoverSource, row: TurnoverRow | null, p: TurnoverParams) {
  return useQuery({
    queryKey: ['reports', 'turnoverDetail', source, row?._id, p.mode, p.from, p.to],
    queryFn: () => fapiGet<TurnoverDetail>(FILE[source], { action: 'detail', ...(row?._key ?? {}), modecompta: p.mode, from: p.from, to: p.to }),
    enabled: !!row,
    staleTime: 60_000,
  })
}

export async function searchTurnoverParties(source: TurnoverSource, q: string): Promise<Array<{ id: number; name: string }>> {
  // this one action answers { success, results } with no data envelope
  const res = await fapi.get<{ results?: Array<{ id: number; name: string }> }>(FILE[source], { params: { action: 'parties', q } })
  return res.data.results ?? []
}

// The company currency printed after the money tiles ("90,647.85 ZMW").
export function useCompanyCurrency() {
  return useQuery({ queryKey: ['company', 'currency'], queryFn: async () => (await fapiGet<{ currency?: string }>('/core/fapi/company.php')).currency ?? '', staleTime: 60 * 60_000 })
}
