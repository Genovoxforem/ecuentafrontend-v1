import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import type { ReportPeriod } from './classicReports.data'

// The redesigned live "Stock reports" (16 Dec 2026): Stock movements, Stock by lot / serial, Non-moving products. The live pages read reportsapi/*.php, which
// answers only with the classic session (with the API key it returns the login page), so the app reads the fapi JSON below and lays it out as live does.
// The live column / card / filter definitions were read from reportsapi/<page>.php?action=meta (GET, session, 16 Dec 2026):
//   inventorysummary.php   columns Ref | Date | Product | Lot | Warehouse | Inventory code | Movement label | Type | Origin | Qty | Unit cost, newest first;
//                          filters from / to (preset Today), warehouse, product, mtype 0..3, direction, q, label, inventorycode, batch, author (user login)
//   batchwisestock.php     columns Product | Warehouse | Lots | Units | Average cost (PMP) | Stock value | Selling price | Sell value, by product ascending;
//                          filters product, warehouse, batch, eat_from / eat_to, sell_from / sell_to, categ, searchstock, q, lotonly
//   productnonmovement.php columns Ref | Type | Label | Qty sold | Stock now | Stock value | Last sale, by qty descending;
//                          filters from / to (01/01 .. 01/12 by default), scope notsold | sold, ptype 0 | 1, categ, instock 1 | 0, q
// Checked against reportsapi on 16 Dec 2026: instock=1 keeps the products with stock > 0 (3 sold products: 49 + 9 + 49 = 107), instock=0 the rest (services
// included, their stock is blank); Units in stock 600 and Stock value 62,500.00 of the default not-sold list = product/fapi/list.php stock and stock × pmp.
// Round 20 (BUG-245): productnonmovement.php rows carry stock, stock_value and last_sale, which the page now prints as live does (live and the endpoint
// both give 598 units and 62,500.00 on 28 Dec 2026; product/fapi/list.php stock adds up to 600, so it is no longer used for these columns).
// Not in the fapi JSON: "Lots expiring in 30 days" (no lot-tracked product on newecuenta, lot fields unseen).

const today = () => new Date().toISOString().slice(0, 10)

async function everyPage<T>(path: string, params: Record<string, string | number | undefined>, limit = 200): Promise<{ items: T[]; first: Record<string, unknown> }> {
  const first = await fapiGet<{ items: T[]; pagination?: { pages?: number } } & Record<string, unknown>>(path, { ...params, page: 1, limit })
  const rest = await loadRemainingPages(first.pagination?.pages ?? 1, async (page) => (await fapiGet<{ items: T[] }>(path, { ...params, page, limit })).items)
  return { items: first.items.concat(...rest), first }
}

const n = (v: unknown) => Number(v) || 0
const has = (text: string | null | undefined, needle: string) => !needle.trim() || (text ?? '').toLowerCase().includes(needle.trim().toLowerCase())

// ---- products: stock, average cost and categories (product/fapi/list.php) ------------------------------------------------------------------------------

export interface ProductInfo {
  stock: number
  pmp: number
  type: number
  categories: number[]
}

export interface ProductCatalog {
  byId: Map<number, ProductInfo>
  categories: Array<{ value: string; label: string }>
  products: Array<{ value: string; label: string }>
}

interface FapiProduct {
  id: number
  ref: string
  label: string
  type: number
  stock: number | null
  pmp: number | null
  categories?: Array<{ id: number; label: string }>
}

export async function loadProductCatalog(): Promise<ProductCatalog> {
  const { items } = await everyPage<FapiProduct>('/product/fapi/list.php', {}, 500)
  const cats = new Map<number, string>()
  for (const p of items) for (const c of p.categories ?? []) cats.set(c.id, c.label)
  return {
    byId: new Map(items.map((p) => [p.id, { stock: n(p.stock), pmp: n(p.pmp), type: n(p.type), categories: (p.categories ?? []).map((c) => c.id) }])),
    categories: [...cats].sort(([, a], [, b]) => a.localeCompare(b)).map(([id, label]) => ({ value: String(id), label })),
    products: items.map((p) => ({ value: String(p.id), label: `${p.ref} - ${p.label}` })),
  }
}

const EMPTY_CATALOG: ProductCatalog = { byId: new Map(), categories: [], products: [] }

export function useProductCatalog() {
  return useQuery({ queryKey: ['reports', 'stock', 'catalog'], queryFn: () => loadProductCatalog().catch(() => EMPTY_CATALOG), staleTime: 5 * 60_000 })
}

// ---- Stock movements (product/stock/fapi/movements.php) ------------------------------------------------------------------------------------------------

export interface StockMovement {
  id: number
  date: string
  productId: number
  productRef: string
  productLabel: string
  batch: string
  warehouseId: number
  warehouse: string
  inventoryCode: string
  label: string
  type: number
  typeLabel: string
  originRef: string
  originRoute: string | null
  qty: number
  unitCost: number | null
  value: number
  user: string
}

interface FapiMovement {
  id: number
  date: string
  product_id: number
  product_ref: string
  product_label: string
  warehouse_id: number
  warehouse_ref: string
  qty: number
  type: number
  type_label: string
  label: string
  inventory_code: string | null
  batch: string | null
  origin_ref: string | null
  origin_route: string | null
  unit_price: number | null
  value: number | null
  user_login: string | null
}

export async function loadStockMovementRows(period: ReportPeriod | null): Promise<StockMovement[]> {
  const scope = period ? { date_from: period.start, date_to: period.end } : { period: 'all' }
  const { items } = await everyPage<FapiMovement>('/product/stock/fapi/movements.php', scope)
  return items
    .map((m) => ({
      id: m.id,
      date: m.date,
      productId: m.product_id,
      productRef: m.product_ref,
      productLabel: m.product_label,
      batch: m.batch ?? '',
      warehouseId: m.warehouse_id,
      warehouse: m.warehouse_ref,
      inventoryCode: m.inventory_code ?? '',
      label: m.label,
      type: n(m.type),
      typeLabel: m.type_label,
      originRef: m.origin_ref ?? '',
      originRoute: m.origin_route,
      qty: n(m.qty),
      unitCost: m.unit_price == null ? null : n(m.unit_price),
      value: n(m.value),
      user: m.user_login ?? '',
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
}

export function useStockMovementRows(period: ReportPeriod | null) {
  return useQuery({ queryKey: ['reports', 'stock', 'movements', period?.start ?? 'all', period?.end ?? 'all'], queryFn: () => loadStockMovementRows(period), staleTime: 30_000, placeholderData: (prev) => prev })
}

export interface MovementFilters {
  warehouse: string
  product: string
  mtype: string
  direction: string
  q: string
  label: string
  inventorycode: string
  batch: string
  author: string
}

export const NO_MOVEMENT_FILTERS: MovementFilters = { warehouse: '', product: '', mtype: '', direction: '', q: '', label: '', inventorycode: '', batch: '', author: '' }

// the live Movement type options (reportsapi meta); the value is the movement's `type`
export const MOVEMENT_TYPES = [
  { value: '0', label: 'Increase by correction/transfer' },
  { value: '1', label: 'Decrease by correction/transfer' },
  { value: '2', label: 'Stock decrease' },
  { value: '3', label: 'Stock increase' },
]

export function filterMovements(rows: StockMovement[], f: MovementFilters) {
  return rows.filter(
    (m) =>
      (!f.warehouse || String(m.warehouseId) === f.warehouse) &&
      (!f.product || String(m.productId) === f.product) &&
      (!f.mtype || String(m.type) === f.mtype) &&
      (!f.direction || (f.direction === 'in' ? m.qty > 0 : m.qty < 0)) &&
      (has(m.productRef, f.q) || has(m.productLabel, f.q)) &&
      has(m.label, f.label) &&
      has(m.inventoryCode, f.inventorycode) &&
      has(m.batch, f.batch) &&
      has(m.user, f.author),
  )
}

export function movementTotals(rows: StockMovement[]) {
  const unitsIn = rows.reduce((a, m) => a + (m.qty > 0 ? m.qty : 0), 0)
  const unitsOut = rows.reduce((a, m) => a + (m.qty < 0 ? -m.qty : 0), 0)
  return {
    movements: rows.length,
    products: new Set(rows.map((m) => m.productId)).size,
    unitsIn,
    unitsOut,
    net: unitsIn - unitsOut,
    value: rows.reduce((a, m) => a + (m.qty < 0 ? -1 : 1) * Math.abs(m.value), 0),
  }
}

// ---- Non-moving products (product/fapi/productnonmovement.php) ---------------------------------------------------------------------------------------

export interface NonMovingRow {
  id: number
  ref: string
  type: number
  typeLabel: string
  label: string
  qty: number
  // the endpoint's own stock now, stock value and last sale date (null for a service / no sale)
  stock: number | null
  value: number | null
  lastSale: string
}

export interface NonMovingAnswer {
  rows: NonMovingRow[]
  // the period the endpoint used (its own default when none is sent: 01/01 .. the 1st of the month)
  period: ReportPeriod | null
}

// period: null = the endpoint's default, 'all' = every date
export async function loadNonMoving(period: ReportPeriod | 'all' | null, scope: 'notsold' | 'sold'): Promise<NonMovingAnswer> {
  const dates = period === 'all' ? { date_from: '1970-01-01', date_to: today() } : period ? { date_from: period.start, date_to: period.end } : {}
  const { items, first } = await everyPage<{ product_id: number; ref: string; type: number; type_label: string; label: string; qty: number; stock?: number | null; stock_value?: number | null; last_sale?: string | null }>(
    '/product/fapi/productnonmovement.php',
    { type: scope, ...dates },
  )
  const p = first.period as { from?: string; to?: string } | undefined
  return {
    rows: items.map((r) => ({
      id: r.product_id,
      ref: r.ref,
      type: n(r.type),
      typeLabel: r.type_label,
      label: r.label,
      qty: n(r.qty),
      stock: r.stock == null ? null : n(r.stock),
      value: r.stock_value == null ? null : n(r.stock_value),
      lastSale: r.last_sale ?? '',
    })),
    period: p?.from && p?.to ? { start: p.from, end: p.to } : null,
  }
}

export function useNonMoving(period: ReportPeriod | 'all' | null, scope: 'notsold' | 'sold') {
  const key = period === 'all' ? 'all' : period ? `${period.start}|${period.end}` : 'default'
  return useQuery({ queryKey: ['reports', 'stock', 'nonmoving', key, scope], queryFn: () => loadNonMoving(period, scope), staleTime: 30_000, placeholderData: (prev) => prev })
}

export interface NonMovingFilters {
  ptype: string
  categ: string
  instock: string
  q: string
}

export interface NonMovingLine extends NonMovingRow {
  // null for a service (live prints blank stock and value)
  stock: number | null
  value: number | null
}

export function nonMovingLines(rows: NonMovingRow[], catalog: ProductCatalog, f: NonMovingFilters): NonMovingLine[] {
  return rows
    .map((r) => {
      const p = catalog.byId.get(r.id)
      return { ...r, categories: p?.categories ?? [] }
    })
    .filter(
      (r) =>
        (!f.ptype || String(r.type) === f.ptype) &&
        (!f.categ || r.categories.includes(Number(f.categ))) &&
        (!f.instock || (f.instock === '1' ? (r.stock ?? 0) > 0 : !((r.stock ?? 0) > 0))) &&
        (has(r.ref, f.q) || has(r.label, f.q)),
    )
    .map(({ categories: _c, ...r }) => r)
}

// ---- Stock by lot / serial (custom/reports/fapi/batchwisestock.php) -------------------------------------------------------------------------------------

export interface LotStockLine {
  productId: number
  ref: string
  label: string
  warehouseId: number
  warehouse: string
  lots: number
  units: number
  pmp: number | null
  stockValue: number | null
  price: number | null
  sellValue: number
}

export interface LotServerFilters {
  product: string
  warehouse: string
  batch: string
  eat_from: string
  eat_to: string
  sell_from: string
  sell_to: string
  searchstock: string
  lotonly: boolean
}

export const NO_LOT_FILTERS: LotServerFilters = { product: '', warehouse: '', batch: '', eat_from: '', eat_to: '', sell_from: '', sell_to: '', searchstock: '', lotonly: false }

interface FapiBatchProduct {
  product_id: number
  ref: string
  label: string
  warehouses: Array<{ warehouse_id: number; ref: string; units: number; pmp: number | null; stock_value: number | null; sell_price: number | null; sell_value: number; lots: unknown[] }>
}

export async function loadLotStock(f: LotServerFilters): Promise<LotStockLine[]> {
  const { items } = await everyPage<FapiBatchProduct>('/custom/reports/fapi/batchwisestock.php', {
    product: f.product || undefined,
    warehouse: f.warehouse || undefined,
    batch: f.batch.trim() || undefined,
    eatby_from: f.eat_from || undefined,
    eatby_to: f.eat_to || undefined,
    sellby_from: f.sell_from || undefined,
    sellby_to: f.sell_to || undefined,
    with_stock: f.searchstock || undefined,
    subject_to_lot_serial: f.lotonly ? 1 : undefined,
  })
  const num = (v: number | null) => (v == null ? null : n(v))
  return items
    .flatMap((p) =>
      p.warehouses.map((w) => ({
        productId: p.product_id,
        ref: p.ref,
        label: p.label,
        warehouseId: w.warehouse_id,
        warehouse: w.ref,
        lots: w.lots.length,
        units: n(w.units),
        pmp: num(w.pmp),
        stockValue: num(w.stock_value),
        price: num(w.sell_price),
        sellValue: n(w.sell_value),
      })),
    )
    .sort((a, b) => a.ref.localeCompare(b.ref, 'en', { sensitivity: 'base' }) || a.warehouse.localeCompare(b.warehouse))
}

export function useLotStock(f: LotServerFilters) {
  return useQuery({ queryKey: ['reports', 'stock', 'lots', f], queryFn: () => loadLotStock(f), staleTime: 30_000, placeholderData: (prev) => prev })
}

export function filterLotLines(lines: LotStockLine[], catalog: ProductCatalog, categ: string, q: string) {
  return lines.filter((l) => (!categ || (catalog.byId.get(l.productId)?.categories ?? []).includes(Number(categ))) && (has(l.ref, q) || has(l.label, q)))
}
