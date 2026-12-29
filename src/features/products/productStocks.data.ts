import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live "Stocks and location (warehouse) of products" page (product/reassort.php, redesigned on live): five figure
// cards (Products, Out of stock, Low stock, To reorder, Stock value at cost), the filters Search / Barcode / Warehouse /
// ZRA / Sell / Buy / Low stock only / To reorder only, Clear / CSV / Search, and the columns Ref / Label / Barcode /
// Stock On Hand / Min. Stock / Target Stock / To Order / Stock Value / Supplier / Unit Price / Status / Flags, sortable
// on Ref, Label, Stock On Hand and To Order, 50 a page. Live reads the session-only reassort_api.php; the app reads
// product/stock/fapi/reassort.php. Checked 28 Dec 2026 on newecuenta, both at the same moment, all 117 rows:
// stock, stock value, price and flags agree. Since round 21 (BUG-277, GET-checked 29 Dec 2026) the key API also sends live's
// `summary` {total 118, out_of_stock 9, never_stocked, low 0, reorder 0, stock_value 69469.76} for the filters asked, the
// supplier (PANADOL500: one), takes reorder=1 (0 rows, as live's To reorder 0) and sorts, and sets to_order / below_alert only
// when a target / minimum is set. The five figures are the server's summary; the rows (118) are still loaded whole and
// sorted and paged in the browser, which gives the same order as the server sort.
const URL = '/product/stock/fapi/reassort.php'

export type ZraFilter = '' | 'synced' | 'notsynced'
export interface StockFilters {
  search: string
  barcode: string
  warehouse: string
  zra: ZraFilter
  tosell: '' | '0' | '1'
  tobuy: '' | '0' | '1'
  low: boolean
  /** live "To reorder only": reorder=1 on the server */
  reorder: boolean
}
/** live's five figure cards, reassort.php `summary` for the same filters */
export interface StockSummary {
  total: number
  outOfStock: number
  low: number
  reorder: number
  stockValue: number
}
export interface StockRow {
  id: number
  ref: string
  label: string
  barcode: string
  stock: number
  unit: string
  alert: number
  desired: number
  toOrder: number
  cost: number
  stockValue: number
  supplier: string | null
  priceTtc: number
  low: boolean
  zra: string
  toSell: boolean
  toBuy: boolean
  batch: boolean
}

const n = (v: unknown) => Number(v) || 0
const toRow = (r: any): StockRow => {
  const desired = n(r.desired_stock)
  const alert = n(r.stock_limit)
  return {
    id: n(r.id),
    ref: String(r.ref ?? ''),
    label: String(r.label ?? ''),
    barcode: String(r.barcode ?? ''),
    stock: n(r.stock_physique),
    unit: String(r.unit ?? ''),
    alert,
    desired,
    toOrder: n(r.to_order),
    cost: n(r.pmp),
    stockValue: n(r.stock_value),
    supplier: r.supplier ? String(r.supplier) : null,
    priceTtc: n(r.price_ttc),
    low: Boolean(r.below_alert),
    zra: String(r.zra?.status ?? ''),
    toSell: n(r.to_sell) === 1,
    toBuy: n(r.to_buy) === 1,
    batch: Boolean(r.batch_enabled),
  }
}

/** The live row colouring: Out of stock (<= 0), Low stock (below the alert level), Reorder (under the target), In stock. */
export function stockStatus(r: StockRow): { label: string; tone: 'bad' | 'warn' | 'ok' } {
  if (r.stock <= 0) return { label: 'Out of stock', tone: 'bad' }
  if (r.low) return { label: 'Low stock', tone: 'bad' }
  if (r.desired > 0 && r.stock < r.desired) return { label: 'Reorder', tone: 'warn' }
  return { label: 'In stock', tone: 'ok' }
}
export const needsReorder = (r: StockRow) => r.desired > 0 && r.stock < r.desired

async function readAll(params: Record<string, string | number>, signal?: AbortSignal): Promise<{ rows: StockRow[]; summary: StockSummary | null }> {
  const out: StockRow[] = []
  let summary: StockSummary | null = null
  for (let page = 1; page < 50; page++) {
    const d = await fapiGet<any>(URL, { ...params, page, limit: 500 }, signal)
    if (page === 1 && d.summary) {
      const s = d.summary
      summary = { total: n(s.total), outOfStock: n(s.out_of_stock), low: n(s.low), reorder: n(s.reorder), stockValue: n(s.stock_value) }
    }
    const items = (d.items ?? []) as any[]
    out.push(...items.map(toRow))
    const total = n(d.pagination?.total)
    if (!items.length || out.length >= total) break
  }
  return { rows: out, summary }
}

/** Every row matching the server-side filters (the page then sorts, pages and counts them). */
export function useProductStocks(f: StockFilters) {
  return useQuery({
    queryKey: ['products', 'stocksTable', f],
    queryFn: async ({ signal }) => {
      const base: Record<string, string | number> = { type: 0 }
      if (f.search.trim()) base.search_all = f.search.trim()
      if (f.barcode.trim()) base.barcode = f.barcode.trim()
      if (f.warehouse) base.warehouse = f.warehouse
      if (f.tosell) base.tosell = f.tosell
      if (f.tobuy) base.tobuy = f.tobuy
      if (f.low) base.toolowstock = 1
      if (f.reorder) base.reorder = 1
      // The live ZRA choice, search_zrastatus=1 (synced) / 0 (not synced), round 20 (BUG-183). Read on newecuenta 28 Dec 2026: 2 + 116 = all 118
      // products, so every product falls in one of the two.
      if (f.zra) base.search_zrastatus = f.zra === 'synced' ? 1 : 0
      return readAll(base, signal)
    },
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  })
}

// The live "Stocks by lot/serial" page (product/reassortlot.php): Search / Batch / Warehouse / Expiry / Low stock,
// "N lot(s)", Ref / Label / Batch/Lot / Warehouse / Eat-by / Sell-by / Stock In / Stock Out / Current Stock /
// Min. stock / Status. The app reads product/stock/fapi/reassort_lot.php (search_all, batch, warehouse ref). Since fapi round 14
// it also takes `expiry` (30 / -1) and `toolowstock` (it echoes both in `filters`), so they are sent to the server. NOT VERIFIED:
// newecuenta has 0 lots, so whether the server applies them as the live page does, and the names of the Stock In / Stock Out
// fields (read as stock_in / stock_out, the names asked for in BUG-184), could not be checked; the two columns show "—" without them.
export type ExpiryFilter = '0' | '30' | '-1'
export interface LotFilters {
  page: number
  limit: number
  search: string
  batch: string
  warehouse: string
  expiry: ExpiryFilter
  low: boolean
}
export interface LotRow {
  key: string
  productId: number
  ref: string
  label: string
  batch: string
  warehouse: string
  eatby: string
  sellby: string
  stock: number
  alert: number
  stockIn: number | null
  stockOut: number | null
}

const isoDay = (v: unknown) => {
  const t = Number(v)
  if (!t) return ''
  const d = new Date(t * 1000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const daysTo = (iso: string) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(iso + 'T00:00:00').getTime() - today.getTime()) / 86400000)
}

/** The live status: Out of stock, Low stock (at or under a set minimum), Expired, Expires in Nd (30 days), OK. */
export function lotStatus(r: LotRow): { label: string; tone: 'bad' | 'warn' | 'ok' } {
  let s: { label: string; tone: 'bad' | 'warn' | 'ok' } = { label: 'OK', tone: 'ok' }
  if (r.sellby) {
    const days = daysTo(r.sellby)
    if (days < 0) s = { label: 'Expired', tone: 'bad' }
    else if (days <= 30) s = { label: `Expires in ${days}d`, tone: 'warn' }
  }
  if (r.stock <= 0) return { label: 'Out of stock', tone: 'bad' }
  if (r.alert > 0 && r.stock <= r.alert && s.tone !== 'bad') return { label: 'Low stock', tone: 'bad' }
  return s
}

export function useLotStocks(f: LotFilters) {
  const { page, limit, ...server } = f
  const q = useQuery({
    queryKey: ['products', 'lotStocksTable', server],
    queryFn: async ({ signal }) => {
      const p: Record<string, string | number> = { type: 0, page: 1, limit: 500 }
      if (server.search.trim()) p.search_all = server.search.trim()
      if (server.batch.trim()) p.batch = server.batch.trim()
      if (server.warehouse) p.warehouse = server.warehouse
      if (server.expiry !== '0') p.expiry = server.expiry
      if (server.low) p.toolowstock = 1
      const d = await fapiGet<any>('/product/stock/fapi/reassort_lot.php', p, signal)
      return ((d.items ?? []) as any[]).map(
        (r, i): LotRow => ({
          key: `${r.product?.id}-${r.warehouse?.id}-${r.batch}-${i}`,
          productId: n(r.product?.id),
          ref: String(r.product?.ref ?? ''),
          label: String(r.product?.label ?? ''),
          batch: String(r.batch ?? ''),
          warehouse: String(r.warehouse?.ref ?? ''),
          eatby: isoDay(r.eatby),
          sellby: isoDay(r.sellby),
          stock: n(r.stock_physique),
          alert: n(r.product?.stock_limit),
          stockIn: r.stock_in == null ? null : n(r.stock_in),
          stockOut: r.stock_out == null ? null : n(r.stock_out),
        }),
      )
    },
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  })
  const all = q.data ?? []
  return { ...q, rows: all.slice((page - 1) * limit, page * limit), total: all.length }
}
