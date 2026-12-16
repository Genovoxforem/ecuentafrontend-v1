import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live "Stocks and location (warehouse) of products" page (product/reassort.php) is one table: Ref, Label,
// Barcode, Stock on hand (+ unit), Min. stock, Target stock, Unit price (TTC), Status, Flags, 50 rows a page, with the
// Search / Barcode / Warehouse / ZRA / Sell / Buy / Low stock filters. The page itself reads the session-only
// reassort_api.php; the app reads product/stock/fapi/reassort.php, which since fapi round 14 lists every product of the type
// (114 on newecuenta, as the live page) with `unit` ("Millilitre" for 1001), checked 12 Dec 2026.
const URL = '/product/stock/fapi/reassort.php'

export type ZraFilter = '' | 'synced' | 'notsynced'
export interface StockFilters {
  page: number
  limit: number
  search: string
  barcode: string
  warehouse: string
  zra: ZraFilter
  tosell: '' | '0' | '1'
  tobuy: '' | '0' | '1'
  low: boolean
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
  priceTtc: number
  low: boolean
  toSell: boolean
  toBuy: boolean
  batch: boolean
}

const n = (v: unknown) => Number(v) || 0
const toRow = (r: any): StockRow => ({
  id: n(r.id),
  ref: String(r.ref ?? ''),
  label: String(r.label ?? ''),
  barcode: String(r.barcode ?? ''),
  stock: n(r.stock_physique),
  unit: String(r.unit ?? ''),
  alert: n(r.stock_limit),
  desired: n(r.desired_stock),
  priceTtc: n(r.price_ttc),
  low: Boolean(r.below_alert),
  toSell: n(r.to_sell) === 1,
  toBuy: n(r.to_buy) === 1,
  batch: Boolean(r.batch_enabled),
})

/** The live row colouring: Out of stock (<= 0), Low stock (below the alert level), Reorder (under the target), In stock. */
export function stockStatus(r: StockRow): { label: string; tone: 'bad' | 'warn' | 'ok' } {
  if (r.stock <= 0) return { label: 'Out of stock', tone: 'bad' }
  if (r.low) return { label: 'Low stock', tone: 'bad' }
  if (r.desired > 0 && r.stock < r.desired) return { label: 'Reorder', tone: 'warn' }
  return { label: 'In stock', tone: 'ok' }
}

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
      // "Not synced" is every status but succeeded; the API takes one status per call (succeeded | queued | none),
      // so that choice reads queued and none whole and pages the two together here.
      if (f.zra === 'notsynced') {
        const parts = await Promise.all(['queued', 'none'].map((z) => fapiGet<any>(URL, { ...base, zrastatus: z, page: 1, limit: 500 }, signal)))
        const all = parts.flatMap((d) => ((d.items ?? []) as any[]).map(toRow)).sort((a, b) => a.ref.localeCompare(b.ref))
        return { rows: all.slice((f.page - 1) * f.limit, f.page * f.limit), total: all.length }
      }
      const d = await fapiGet<any>(URL, { ...base, ...(f.zra === 'synced' ? { zrastatus: 'succeeded' } : {}), page: f.page, limit: f.limit }, signal)
      return { rows: ((d.items ?? []) as any[]).map(toRow), total: n(d.pagination?.total) }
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
