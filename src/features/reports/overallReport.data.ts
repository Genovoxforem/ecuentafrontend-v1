import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'
import { fmt, periodLabelDate } from './reportFormat'

// "Overall Report Dashboard" (titled "Overall Analysis Report" in the Reports Center): custom/reports/fapi/overall_report.php (API #452, key-authenticated,
// 3 Dec 2026), built from the classic page's own read-only functions; the classic overall_report.php page is no longer parsed.
//   GET ?date_from&date_to&entity&warehouse&tab=dashboard|purchases|daily_sales|sales|stock|dispatch|cashbook|receivables|grn|taxrecon|compare|products|price_history|opening_stock
//   -> {period, entity{id,label}, warehouse{id,label}, currency, cards{total_sales, purchases, stock_value, gross_profit, net_profit, cash_flow},
//       tabs[{key,label}], tab{key, label, sections[{caption, columns[{key,label,type}], rows[[...]], totals[...]|null}], notes[]},
//       options{entities[], warehouses[]}, pagination (list tabs: 200 rows a page)}
// Checked live 3 Dec 2026: all 14 tabs answer 200. Numbers come raw: they are printed with two decimals and thousands separators, except whole-number
// count columns (no., days, history, qty); dates as sent (YYYY-MM-DD).

export interface OverallKpi {
  label: string
  value: string
  currency: string
}

export type OverallBlock =
  | { kind: 'caption'; text: string }
  | { kind: 'table'; table: ReportTable }
  | { kind: 'note'; text: string }
  | { kind: 'stat'; text: string }

export interface OverallTab {
  key: string
  label: string
}

export interface OverallOption {
  value: string
  label: string
}

export interface OverallReport {
  title: string
  subtitle: string
  kpis: OverallKpi[]
  tabs: OverallTab[]
  entities: OverallOption[]
  warehouses: OverallOption[]
  selectedEntity: string
  selectedWarehouse: string
  paneTitle: string
  blocks: OverallBlock[]
}

type Cell = string | number | boolean | null
interface FapiColumn {
  key: string
  label: string
  type: 'text' | 'number' | 'date' | 'boolean' | string
}
interface FapiSection {
  key: string
  caption: string | null
  columns: FapiColumn[]
  rows: Cell[][]
  totals: Cell[] | null
}
export interface FapiOverall {
  period: { from: string; to: string }
  entity: { id: number; label: string }
  warehouse: { id: number; label: string }
  currency: string
  cards: { total_sales: number; purchases: number; stock_value: number; gross_profit: number; net_profit: number; cash_flow: number; currency?: string }
  tabs: OverallTab[]
  tab: { key: string; label: string; sections: FapiSection[]; notes: string[] }
  options: { entities: Array<{ id: number; label: string }>; warehouses: Array<{ id: number; label: string }> }
  pagination: { page: number; limit: number; total: number; pages: number } | null
}

const COUNT_KEY = /(^|_)(no|days|history|qty|count)$/i

function cellText(v: Cell, col: FapiColumn | undefined): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (typeof v === 'number') return Number.isInteger(v) && col && COUNT_KEY.test(col.key) ? v.toLocaleString('en-US') : fmt(v)
  return String(v)
}

function sectionTable(s: FapiSection): ReportTable {
  const rows = s.rows.map((r) => r.map((v, i) => cellText(v, s.columns[i])))
  if (s.totals) rows.push(s.totals.map((v, i) => cellText(v, s.columns[i])))
  return { headers: s.columns.map((c) => c.label), rows }
}

const CARDS: Array<[keyof FapiOverall['cards'], string]> = [
  ['total_sales', 'Total Sales'],
  ['purchases', 'Purchases'],
  ['stock_value', 'Stock Value'],
  ['gross_profit', 'Gross Profit'],
  ['net_profit', 'Net Profit'],
  ['cash_flow', 'Cash Flow'],
]

export function mapOverallReport(d: FapiOverall): OverallReport {
  const currency = d.cards.currency || d.currency
  const blocks: OverallBlock[] = []
  for (const s of d.tab.sections) {
    if (s.caption) blocks.push({ kind: 'caption', text: s.caption })
    blocks.push({ kind: 'table', table: sectionTable(s) })
  }
  for (const n of d.tab.notes ?? []) blocks.push({ kind: 'note', text: n })
  return {
    title: 'Overall Report Dashboard',
    subtitle: `Business Report · ${periodLabelDate(d.period.from)} - ${periodLabelDate(d.period.to)} · ${d.warehouse.label}`,
    kpis: CARDS.map(([key, label]) => ({ label, value: fmt(d.cards[key] as number), currency })),
    tabs: d.tabs,
    entities: d.options.entities.map((o) => ({ value: String(o.id), label: o.label })),
    warehouses: d.options.warehouses.map((o) => ({ value: String(o.id), label: o.label })),
    selectedEntity: String(d.entity.id),
    selectedWarehouse: String(d.warehouse.id),
    paneTitle: `${d.tab.label} Report`,
    blocks,
  }
}

export interface OverallFilters {
  entity: string
  warehouse: string
  tab: string
  from: string
  to: string
}

const URL = '/custom/reports/fapi/overall_report.php'

// A list tab comes 200 rows a page: every page is read (up to 20) and its rows joined, so the tab shows the whole list as the classic page does.
export async function loadOverallReport(f: OverallFilters): Promise<OverallReport> {
  const params = { tab: f.tab, date_from: f.from, date_to: f.to, entity: f.entity || undefined, warehouse: f.warehouse || undefined }
  const first = await fapiGet<FapiOverall>(URL, { ...params, page: 1 })
  const pages = Math.min(first.pagination?.pages ?? 1, 20)
  // the paged list is the section that filled the first page; the summary sections repeat on every page and are kept once
  const limit = first.pagination?.limit ?? 0
  const paged = new Set(first.tab.sections.filter((s) => limit > 0 && s.rows.length === limit).map((s) => s.key))
  for (let page = 2; page <= pages && paged.size > 0; page++) {
    const next = await fapiGet<FapiOverall>(URL, { ...params, page })
    for (const s of next.tab.sections) {
      const target = first.tab.sections.find((t) => t.key === s.key)
      if (target && paged.has(s.key)) target.rows.push(...s.rows)
    }
  }
  return mapOverallReport(first)
}

export function useOverallReport(f: OverallFilters) {
  return useQuery({ queryKey: ['reports', 'overall', f], queryFn: () => loadOverallReport(f), placeholderData: keepPreviousData, staleTime: 60_000 })
}
