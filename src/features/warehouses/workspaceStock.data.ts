/* eslint-disable @typescript-eslint/no-explicit-any */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { pickNum, pickStr } from '../../api/fapiRow'

// The Stock list, Stock by lot, Lots / Serials and Barcode scan tabs of the live Warehouse Workspace
// (product/stock/workspace/index.php). Live reads product/stock/api/*.php with a login session; these are the key-authenticated
// fapi files beside them, which take the same filter names.
const DIR = '/product/stock/fapi/'

export type Params = Record<string, string | number>

export interface Paged<T> {
  rows: T[]
  page: number
  pages: number
  total: number
}

// Empty filters are left out of the address.
const clean = (params: Record<string, string | number>) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '')) as Params

function paged<T>(d: any, map: (r: any, i: number) => T): Paged<T> {
  const rows = ((d?.items ?? []) as any[]).map(map)
  return { rows, page: pickNum(d, 'pagination.page') || 1, pages: pickNum(d, 'pagination.pages') || 1, total: d?.pagination ? pickNum(d, 'pagination.total') : rows.length }
}

/** Every page of a list, for an export (at most 50 pages of 200). */
export async function everyRow<T>(fetch: (page: number) => Promise<Paged<T>>): Promise<T[]> {
  const all: T[] = []
  let pages = 1
  for (let page = 1; page <= pages && page <= 50; page += 1) {
    const d = await fetch(page)
    pages = d.pages
    all.push(...d.rows)
  }
  return all
}

const day = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return ''
  const t = Number(v)
  if (!Number.isFinite(t)) return String(v).slice(0, 10)
  if (!t) return ''
  const d = new Date(t * 1000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const orNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))

export interface StockListRow {
  id: number
  ref: string
  label: string
  barcode: string
  unit: string
  physical: number
  virtual: number | null
  alert: number | null
  desired: number | null
  toOrder: number
  pmp: number
  value: number
  price: number
  belowAlert: boolean
  toSell: boolean
  toBuy: boolean
  zraStatus: string
}
export interface StockListPage extends Paged<StockListRow> {
  units: number
  stockValue: number
  belowAlert: number
  toOrder: number
}

export async function fetchStockList(params: Params): Promise<StockListPage> {
  const d = await fapiGet<any>(`${DIR}reassort.php`, clean(params))
  return {
    ...paged(d, (r): StockListRow => ({
      id: pickNum(r, 'id'),
      ref: pickStr(r, 'ref'),
      label: pickStr(r, 'label'),
      barcode: pickStr(r, 'barcode'),
      unit: pickStr(r, 'unit'),
      physical: pickNum(r, 'stock_physique'),
      virtual: orNull(r.stock_virtual),
      alert: orNull(r.stock_limit),
      desired: orNull(r.desired_stock),
      toOrder: pickNum(r, 'to_order'),
      pmp: pickNum(r, 'pmp'),
      value: pickNum(r, 'stock_value'),
      price: pickNum(r, 'price'),
      belowAlert: Boolean(r.below_alert),
      toSell: Number(r.to_sell) === 1,
      toBuy: Number(r.to_buy) === 1,
      zraStatus: pickStr(r, 'zra.status'),
    })),
    units: pickNum(d, 'totals.page_stock_units'),
    stockValue: pickNum(d, 'totals.page_stock_value'),
    belowAlert: pickNum(d, 'totals.page_below_alert'),
    toOrder: pickNum(d, 'totals.page_to_order'),
  }
}

export interface StockByLotRow {
  key: string
  productId: number
  ref: string
  label: string
  warehouseId: number
  warehouse: string
  lotId: number
  batch: string
  eatby: string
  sellby: string
  stock: number
  stockIn: number | null
  stockOut: number | null
  expired: boolean
}
export interface StockByLotPage extends Paged<StockByLotRow> {
  units: number
  expiredLots: number
}

export async function fetchStockByLot(params: Params): Promise<StockByLotPage> {
  const d = await fapiGet<any>(`${DIR}reassort_lot.php`, clean(params))
  return {
    ...paged(d, (r, i): StockByLotRow => ({
      key: `${pickStr(r, 'product.id')}-${pickStr(r, 'warehouse.id')}-${pickStr(r, 'batch')}-${i}`,
      productId: pickNum(r, 'product.id'),
      ref: pickStr(r, 'product.ref'),
      label: pickStr(r, 'product.label'),
      warehouseId: pickNum(r, 'warehouse.id'),
      warehouse: pickStr(r, 'warehouse.ref'),
      lotId: pickNum(r, 'lot_id'),
      batch: pickStr(r, 'batch'),
      eatby: day(r.eatby),
      sellby: day(r.sellby),
      stock: pickNum(r, 'stock_physique'),
      stockIn: orNull(r.stock_in),
      stockOut: orNull(r.stock_out),
      expired: Boolean(r.expired),
    })),
    units: pickNum(d, 'totals.page_units'),
    expiredLots: pickNum(d, 'totals.page_expired_lots'),
  }
}

export interface LotListRow {
  id: number
  batch: string
  productId: number
  productRef: string
  productLabel: string
  eatby: string
  sellby: string
  created: string
  qty: number
  expired: boolean
}

export async function fetchLots(params: Params): Promise<Paged<LotListRow>> {
  const d = await fapiGet<any>(`${DIR}lots.php`, clean(params))
  return paged(d, (r): LotListRow => ({
    id: pickNum(r, 'id'),
    batch: pickStr(r, 'batch'),
    productId: pickNum(r, 'product_id', 'product.id'),
    productRef: pickStr(r, 'product_ref', 'product.ref'),
    productLabel: pickStr(r, 'product_label', 'product.label'),
    eatby: day(r.eatby),
    sellby: day(r.sellby),
    created: day(r.datec),
    qty: pickNum(r, 'qty'),
    expired: Boolean(r.expired),
  }))
}

const usePaged = <T>(name: string, fetch: (params: Params) => Promise<T>, params: Params) =>
  useQuery({ queryKey: ['warehouses', 'workspace', name, params], queryFn: () => fetch(params), placeholderData: keepPreviousData })

export const useStockList = (params: Params) => usePaged('stockList', fetchStockList, params)
export const useStockByLot = (params: Params) => usePaged('stockByLot', fetchStockByLot, params)
export const useLotsList = (params: Params) => usePaged('lots', fetchLots, params)

export interface BarcodeMatch {
  matchType: string
  barcode: string
  product: { id: number; ref: string; label: string; typeLabel: string; hasBatch: boolean; stock: number; pmp: number; price: number }
  lot: { batch: string; eatby: string; sellby: string } | null
  warehouse: { ref: string; qty: number; batches: { batch: string; qty: number; eatby: string; sellby: string }[] } | null
}

// barcode.php answers 404 with a sentence when nothing carries the code; that sentence is shown as is.
export function useBarcodeMatch(code: string, warehouse: string) {
  return useQuery({
    queryKey: ['warehouses', 'workspace', 'barcode', code, warehouse],
    enabled: Boolean(code),
    retry: false,
    queryFn: async (): Promise<BarcodeMatch> => {
      const d = await fapiGet<any>(`${DIR}barcode.php`, clean({ barcode: code, warehouse }))
      return {
        matchType: pickStr(d, 'match_type'),
        barcode: pickStr(d, 'barcode'),
        product: {
          id: pickNum(d, 'product.id'),
          ref: pickStr(d, 'product.ref'),
          label: pickStr(d, 'product.label'),
          typeLabel: pickStr(d, 'product.type_label'),
          hasBatch: Boolean(d.product?.has_batch),
          stock: pickNum(d, 'product.stock_real'),
          pmp: pickNum(d, 'product.pmp'),
          price: pickNum(d, 'product.price'),
        },
        lot: d.lot ? { batch: pickStr(d, 'lot.batch'), eatby: day(d.lot.eatby), sellby: day(d.lot.sellby) } : null,
        warehouse: d.warehouse
          ? {
              ref: pickStr(d, 'warehouse.ref'),
              qty: pickNum(d, 'warehouse.real'),
              batches: ((d.warehouse.batches ?? []) as any[]).map((b) => ({ batch: pickStr(b, 'batch'), qty: pickNum(b, 'qty'), eatby: day(b.eatby), sellby: day(b.sellby) })),
            }
          : null,
      }
    },
  })
}

// ── Reservations and Valuation tabs (fapi round 16, 18 Dec 2026: product/stock/fapi/reservations.php + valuation.php) ──
// These two answer a 0-based `page` (page=0 is the first page; pagination.page echoes 0), unlike the other tabs.
export interface ReservationRow {
  id: number
  date: string
  productId: number
  productRef: string
  productLabel: string
  warehouseId: number
  warehouse: string
  qty: number
  batch: string
  originType: string
  originId: number
  origin: string
  status: number
  statusLabel: string
  autoReleaseDays: string
}
export interface ReservationPage extends Paged<ReservationRow> {
  reservedQty: number
  reserved: number
  released: number
  consumed: number
}

export async function fetchReservations(params: Params): Promise<ReservationPage> {
  const d = await fapiGet<any>(`${DIR}reservations.php`, clean(params))
  const rows = ((d?.items ?? []) as any[]).map(
    (r): ReservationRow => ({
      id: pickNum(r, 'id'),
      date: pickStr(r, 'date'),
      productId: pickNum(r, 'product_id'),
      productRef: pickStr(r, 'product_ref'),
      productLabel: pickStr(r, 'product_label'),
      warehouseId: pickNum(r, 'warehouse_id'),
      warehouse: pickStr(r, 'warehouse_ref'),
      qty: pickNum(r, 'qty'),
      batch: pickStr(r, 'batch'),
      originType: pickStr(r, 'origin_type'),
      originId: pickNum(r, 'origin_id'),
      origin: pickStr(r, 'origin_label'),
      status: pickNum(r, 'status'),
      statusLabel: pickStr(r, 'status_label'),
      autoReleaseDays: pickStr(r, 'auto_release_days'),
    }),
  )
  return {
    rows,
    page: pickNum(d, 'pagination.page') + 1,
    pages: Math.max(1, pickNum(d, 'pagination.pages')),
    total: pickNum(d, 'pagination.total'),
    reservedQty: pickNum(d, 'totals.reserved_qty'),
    reserved: pickNum(d, 'totals.count_by_status.reserved'),
    released: pickNum(d, 'totals.count_by_status.released'),
    consumed: pickNum(d, 'totals.count_by_status.consumed'),
  }
}
export const useReservations = (params: Params) => usePaged('reservations', fetchReservations, params)

export interface ValuationRow {
  id: number
  ref: string
  location: string
  address: string
  town: string
  status: number
  statusLabel: string
  valuePmp: number
  valueSell: number
  products: number
  qty: number
}
export interface ValuationPage extends Paged<ValuationRow> {
  valuePmp: number
  valueSell: number
  qty: number
}

export async function fetchValuation(params: Params): Promise<ValuationPage> {
  const d = await fapiGet<any>(`${DIR}valuation.php`, { action: 'warehouses', ...clean(params) })
  const rows = ((d?.items ?? []) as any[]).map(
    (r): ValuationRow => ({
      id: pickNum(r, 'id'),
      ref: pickStr(r, 'ref'),
      location: pickStr(r, 'lieu'),
      address: pickStr(r, 'address'),
      town: pickStr(r, 'town'),
      status: pickNum(r, 'status'),
      statusLabel: pickStr(r, 'status_label'),
      valuePmp: pickNum(r, 'value_pmp'),
      valueSell: pickNum(r, 'value_sell'),
      products: pickNum(r, 'nb_products'),
      qty: pickNum(r, 'qty'),
    }),
  )
  return {
    rows,
    page: pickNum(d, 'pagination.page') + 1,
    pages: Math.max(1, pickNum(d, 'pagination.pages')),
    total: pickNum(d, 'pagination.total'),
    valuePmp: pickNum(d, 'totals.value_pmp'),
    valueSell: pickNum(d, 'totals.value_sell'),
    qty: pickNum(d, 'totals.qty'),
  }
}
export const useValuation = (params: Params) => usePaged('valuation', fetchValuation, params)

// "Cost price & margin analysis": two lists for a period (and one product). No row has been seen yet (0 rows for 11-18 Dec 2026), so the rows
// keep the server's own field names and the page prints them as they come.
export type CostRow = Record<string, unknown>
export interface CostAnalysis {
  products: CostRow[]
  movements: CostRow[]
}
export async function fetchCostAnalysis(params: Params): Promise<CostAnalysis> {
  const [p, m] = await Promise.all([
    fapiGet<any>(`${DIR}valuation.php`, { action: 'cost_products', ...clean(params) }),
    fapiGet<any>(`${DIR}valuation.php`, { action: 'cost_movements', ...clean(params) }),
  ])
  return { products: (p?.items ?? []) as CostRow[], movements: (m?.items ?? []) as CostRow[] }
}
export const useCostAnalysis = (params: Params) => usePaged('cost-analysis', fetchCostAnalysis, params)
