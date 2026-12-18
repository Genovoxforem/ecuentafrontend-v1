import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fmt } from './reportFormat'

// "Till Sales Report" and "Till Sessions Report" of the Reports Center (first two entries of "Turnover -Sale/Purchase Invoices"). Read from
// takeposnew/fapi/till_sales_report.php (API #458) and till_sessions_report.php (API #459), key-authenticated, 3 Dec 2026; the classic pages
// (takeposnew/till_sales_report.php / till_sessions_report.php, session only) are no longer read.
//   GET ?date_from&date_to&view=orders|products|tables&terminals[]&tillusers[]&q&ordertype&category&product_search&itemkind&paytypes[]&orderstatus
//       -> {title, period, note, filters, cards[{key,label,value,format,note,lines}], orders|products_by_category|tables {columns, items, totals}, options}
//   GET ?date_from&date_to&terminals[]&tillusers[]&sessstatus -> {..., cards, sessions {columns, items, totals}, options}
//   ?action=orderdetail&order_id=N -> {order, lines, payments}      ?action=sessiondetail&session_id=N -> {session, payments, totals}
// The page is built as the classic page shows it: the filter form in the classic order and labels, the cards, then the tables, cells printed as
// the classic page prints them (dates "MM/DD/YYYY hh:mm AM", amounts with two decimals, "-" for an empty table / payment, "still open" for a session
// with no close). Checked live 3 Dec 2026 against the classic fixtures of 10 Nov (tests/fixtures/reports-till-*.html). The per-table quantities of the
// products view ("F1 VIP1 (4)") are this app's format: the classic fixture has no product sold at a table.

export type TillKind = 'sales' | 'sessions'

export const TILL_PATH: Record<TillKind, string> = {
  sales: '/takeposnew/fapi/till_sales_report.php',
  sessions: '/takeposnew/fapi/till_sessions_report.php',
}

export interface TillOption {
  value: string
  label: string
}

export interface TillField {
  name: string
  label: string
  multiple: boolean
  // null = a text box
  options: TillOption[] | null
  value: string[]
}

export interface TillCard {
  label: string
  value: string
  lines: string[]
}

export interface TillRowEvents {
  created: string
  validated: string
  updated: string
}

export interface TillRow {
  cells: string[]
  // an order id or a session id: the row can be opened.
  detailId: string | null
  events: TillRowEvents | null
}

export interface TillTable {
  heading: string
  headers: string[]
  rows: TillRow[]
  // The one-cell row of an empty table ("No till orders found for the selected period/filters.").
  emptyNote: string
}

export interface TillPage {
  note: string
  // The endpoint's warnings (3 Dec 2026: "open_sessions_not_closed" when sessions opened before today are still open, so Payments Recorded counts
  // later payments twice); the classic page prints none.
  warnings: string[]
  range: { start: string; end: string }
  fields: TillField[]
  cards: TillCard[]
  tables: TillTable[]
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Item = Record<string, any>
interface FapiList {
  columns: Array<{ key: string; label: string }>
  items: Item[]
  totals?: Item | null
}
interface FapiOptionRow {
  id?: number | string
  value?: number | string
  label: string
}
export interface FapiTill {
  title: string
  period: { from: string; to: string }
  note: string
  view?: string
  warnings?: Array<{ code: string; count?: number; message: string }>
  filters: Record<string, string | number | Array<string | number>>
  cards: Array<{ key: string; label: string; value: number | null; format: 'int' | 'money' | string; note: string; lines: Array<{ label: string; value: number }> }>
  orders?: FapiList
  products_by_category?: { columns: FapiList['columns']; items: Array<{ category: string; products_count: number; revenue: number; products: Item[] }> }
  tables?: FapiList
  sessions?: FapiList
  options: Record<string, FapiOptionRow[]>
}

const dash = (v: unknown) => (v === null || v === undefined || v === '' ? '-' : String(v))

// "2026-11-11 05:33:44" -> "11/11/2026 05:33 AM" (the classic row date); a date alone -> "11/11/2026".
export function usDateTime(s: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s ?? '')
  if (!m) return s ?? ''
  const date = `${m[2]}/${m[3]}/${m[1]}`
  if (m[4] === undefined) return date
  const h = Number(m[4])
  return `${date} ${String(h % 12 || 12).padStart(2, '0')}:${m[5]} ${h < 12 ? 'AM' : 'PM'}`
}

const qty = (n: unknown, uom: unknown) => `${fmt(Number(n) || 0)} ${uom ?? ''}`.trim()

function cardOf(c: FapiTill['cards'][number]): TillCard {
  const value = c.value === null || c.value === undefined ? '' : c.format === 'money' ? fmt(c.value) : Number(c.value).toLocaleString('en-US')
  // "By Payment Type" prints one line per type; the other cards print their note as one line
  const lines = c.key === 'by_payment_type' ? c.lines.map((l) => `${l.label}: ${fmt(l.value)}`) : c.note ? [c.note] : []
  return { label: c.label, value, lines }
}

const opts = (list: FapiOptionRow[] | undefined, skipAll = false): TillOption[] =>
  (list ?? []).filter((o) => !(skipAll && (o.id === 0 || o.value === ''))).map((o) => ({ value: String(o.id ?? o.value ?? ''), label: o.label }))

const valueOf = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v === undefined || v === null ? [''] : [String(v)])

// The filter form in the classic order and with the classic labels (the date range is placed by the view).
function fieldsOf(kind: TillKind, d: FapiTill): TillField[] {
  const o = d.options
  const f = d.filters
  const field = (name: string, label: string, options: TillOption[] | null, multiple = false, value?: string[]): TillField => ({ name, label, multiple, options, value: value ?? valueOf(f[name]) })
  if (kind === 'sessions') {
    return [field('terminals', 'POS Terminals', opts(o.terminals), true), field('tillusers', 'Opened By', opts(o.tillusers), true), field('sessstatus', 'Session Status', opts(o.sessstatus))]
  }
  return [
    field('view', 'Report View', opts(o.views), false, [d.view ?? 'orders']),
    field('q', 'Search (ref / token / customer)', null),
    field('terminals', 'POS Terminals', opts(o.terminals), true),
    field('tillusers', 'Till Users', opts(o.tillusers), true),
    field('ordertype', 'Order Type', opts(o.ordertypes)),
    field('category', 'Category', opts(o.categories)),
    field('product_search', 'Product', null),
    field('itemkind', 'Item kind', opts(o.itemkinds)),
    field('paytypes', 'Payment Types', opts(o.paytypes), true),
    field('orderstatus', 'Status', opts(o.orderstatus)),
  ]
}

function orderRow(it: Item): TillRow {
  return {
    cells: [it.ref, usDateTime(it.date), dash(it.terminal_label), dash(it.token), dash(it.table_label), dash(it.customer), dash(it.till_user), dash(it.type_label), String(it.items ?? 0), dash(it.payment), fmt(it.total), dash(it.status_label)],
    detailId: it.order_id != null ? String(it.order_id) : null,
    events: { created: it.created ?? '', validated: it.validated ?? '', updated: it.updated ?? '' },
  }
}

function sessionRow(it: Item): TillRow {
  return {
    cells: [
      String(it.session ?? it.ref ?? it.session_id),
      dash(it.terminal_label),
      usDateTime(it.opened),
      it.opened_by ?? '',
      it.closed ? usDateTime(it.closed) : 'still open',
      it.closed_by ?? '',
      fmt(it.opening),
      String(it.orders ?? 0),
      dash(it.payments_by_type_label),
      fmt(it.payments),
      fmt(it.declared),
      fmt(it.variance),
      dash(it.status_label),
    ],
    detailId: it.session_id != null ? String(it.session_id) : null,
    events: null,
  }
}

function productRow(p: Item): TillRow {
  const flags = (p.flags ?? []).map((x: unknown) => (typeof x === 'string' ? x : (x as { label?: string })?.label ?? '')).filter(Boolean).join(' ')
  const tables = (p.tables ?? []).map((t: { table: string; qty: number }) => `${t.table} (${t.qty})`).join(', ')
  return {
    cells: [
      `${p.ref ?? ''} ${p.label ?? ''}`.trim(),
      flags,
      (p.transaction_qty ?? []).map((t: { qty: number; uom: string }) => qty(t.qty, t.uom)).join(' '),
      qty(p.base_qty, p.base_uom),
      String(p.orders ?? 0),
      tables || 'counter/pickup',
      fmt(p.revenue),
      `${p.share ?? 0}%`,
    ],
    detailId: null,
    events: null,
  }
}

function tableRow(it: Item): TillRow {
  return {
    cells: [it.label ?? '', String(it.orders ?? 0), String(it.dinein ?? 0), String(it.pickup ?? 0), String(it.items ?? 0), fmt(it.sales_ttc), fmt(it.collected), fmt(it.avg_order), it.tokens_label ?? ''],
    detailId: null,
    events: null,
  }
}

const headersOf = (l: { columns: Array<{ label: string }> }) => l.columns.map((c) => c.label)

export function mapTillPage(kind: TillKind, d: FapiTill): TillPage {
  const tables: TillTable[] = []
  if (kind === 'sessions' && d.sessions) tables.push({ heading: 'Sessions', headers: headersOf(d.sessions), rows: d.sessions.items.map(sessionRow), emptyNote: '' })
  if (kind === 'sales' && d.orders) tables.push({ heading: 'Orders', headers: headersOf(d.orders), rows: d.orders.items.map(orderRow), emptyNote: 'No till orders found for the selected period/filters.' })
  if (kind === 'sales' && d.tables) tables.push({ heading: '', headers: headersOf(d.tables), rows: d.tables.items.map(tableRow), emptyNote: '' })
  if (kind === 'sales' && d.products_by_category) {
    const cols = headersOf(d.products_by_category)
    for (const c of d.products_by_category.items) {
      tables.push({ heading: `${c.category} ${c.products_count} products · ${fmt(c.revenue)}`, headers: cols, rows: c.products.map(productRow), emptyNote: '' })
    }
  }
  return { note: d.note ?? '', warnings: (d.warnings ?? []).map((w) => w.message).filter(Boolean), range: { start: d.period.from, end: d.period.to }, fields: fieldsOf(kind, d), cards: d.cards.map(cardOf), tables }
}

// The query string for the chosen filters (the fapi names: date_from / date_to; a multi-select repeats its name with []).
export function tillParams(values: Record<string, string[]>, range?: { start: string; end: string }): URLSearchParams {
  const p = new URLSearchParams()
  if (range?.start && range.end) {
    p.set('date_from', range.start)
    p.set('date_to', range.end)
  }
  for (const [name, list] of Object.entries(values)) {
    const multi = list.length > 1 || ['terminals', 'tillusers', 'paytypes'].includes(name)
    for (const v of list) if (v !== '') p.append(multi ? `${name.replace(/\[\]$/, '')}[]` : name, v)
  }
  return p
}

export function useTillPage(kind: TillKind, query: string) {
  return useQuery({
    queryKey: ['reports', 'till', kind, query],
    queryFn: async () => mapTillPage(kind, await fapiGet<FapiTill>(query ? `${TILL_PATH[kind]}?${query}` : TILL_PATH[kind])),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

export interface OrderDetail {
  lines: Array<{ label: string; ref: string; qty: number; price: number; ttc: number; kot: string | null; cats: string[]; is_supp: boolean; is_comp: boolean; comps: Array<{ qty: number; label: string; yw?: string }>; mods: Array<{ qty: number; label: string; ttc: number }> }>
  payments: Array<{ date: string; label: string; amount: number; num: string | null; change: number; user: string }>
}

export interface SessionDetail {
  payments: Array<{ date: string; invoice: string; label: string; num: string | null; amount: number; change: number; user: string }>
}

// The detail behind a row (action=orderdetail | sessiondetail), with the filters of the page as it is shown (an order outside the period answers 403).
export async function loadTillDetail<T>(kind: TillKind, id: string, query: string): Promise<T> {
  const p = new URLSearchParams(query)
  p.set('action', kind === 'sales' ? 'orderdetail' : 'sessiondetail')
  p.set(kind === 'sales' ? 'order_id' : 'session_id', id)
  return fapiGet<T>(`${TILL_PATH[kind]}?${p.toString()}`)
}
