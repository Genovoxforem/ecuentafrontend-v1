import { useQuery } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { formatMoney } from '../../utils/format'

// The classic "Product Prices" screen (product/prod_price_list.php) runs on these two JSON files. price_app.php can only be
// read with the app's key: it refuses every POST (403 "Security token expired", tested 10 Dec 2026), so undo and settings
// are not wired. Saved lists are written through price_lists.php, which accepts the key.
const APP = '/product/fapi/price_app.php'
const LISTS = '/product/fapi/price_lists.php'

export interface PriceOption {
  id: number | string
  label: string
}

export interface PriceSettings {
  round_step: string
  round_mode: string
  base: string
  batch_size: number | string
  block_below_min: number | string
  block_below_cost: number | string
  sync_update: number | string
  log_history: number | string
}

export interface PriceMeta {
  rights: { read: boolean; write: boolean; admin: boolean }
  multiprices: boolean
  levels: unknown[]
  customer_prices: boolean
  dynamic_prices: boolean
  zra: boolean
  currency: string
  default_vat: string
  vat_rates: PriceOption[]
  categories: PriceOption[]
  creators: PriceOption[]
  groups: PriceOption[]
  settings: PriceSettings
}

export interface Paged<T> {
  items: T[]
  pagination: { page: number; limit: number; total: number; pages: number }
}

export interface PriceLogRow {
  product_id: number
  ref: string
  label: string
  categories: string | null
  date: number | string
  cost: number | null
  base: string
  min: number | null
  max: number | null
  group_id: number | null
  group: string | null
  creator: string
}
export type PriceLog = Paged<PriceLogRow> & { kpi: { rows: number; products: number; users: number; last: number | string | null } }

export interface PriceBatchDay {
  day: string
  creator: string
  creator_id: number
  count: number
}

export interface PriceAuditRow {
  id: string
  date: number | string
  user: string
  summary: string
  counts: { changed: number; skipped: number; failed: number }
  undone: boolean
  final: boolean
}
export type PriceAudit = Paged<PriceAuditRow> & { kpi: { batches: number; changed: number; undone: number } }

export interface PriceAuditLine {
  id: number
  ref: string
  label: string
  level: number | string
  status: string
  base: string
  old_ht: number | null
  old_ttc: number | null
  new_ht: number | null
  new_ttc: number | null
  new_min: number | null
  message?: string
  undo?: string
}

export interface SavedList {
  id: number
  label: string
  description: string
  price_method: number | string
  min_price: number | null
  max_price: number | null
  line_count: number
  is_active: boolean | number
  date_created: number | string
  author: string
}

export interface PriceLogFilters {
  q: string
  categ: string
  creator: string
  group: string
  from: string
  to: string
  day: string
  sort: string
  dir: string
  page: number
  limit: number
}

type Params = Record<string, string | number | undefined>
// An empty filter is left out; "0" is a real value ("Direct updates (no list)").
const filled = (p: Record<string, string | number>): Params => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== ''))

export const getPriceLog = (f: PriceLogFilters) => fapiGet<PriceLog>(APP, { action: 'log', ...filled({ ...f }) })
export const getPriceBatchDays = (f: PriceLogFilters) => fapiGet<Paged<PriceBatchDay>>(APP, { action: 'log_batches', ...filled({ ...f }) })
export const getPriceAudit = (q: string, page: number, limit: number) => fapiGet<PriceAudit>(APP, { action: 'audit', ...filled({ q, page, limit }) })
export const getPriceAuditBatch = (id: string) => fapiGet<{ id: string; summary: string; rows: PriceAuditLine[] }>(APP, { action: 'audit', id })
export const getSavedLists = (search: string, page: number, limit: number) => fapiGet<Paged<SavedList>>(LISTS, filled({ page, limit, search }))


export interface SavedListInput {
  id?: number
  label: string
  description: string
  price_method: number
  min_price: string
  max_price: string
}
export const saveSavedList = (input: SavedListInput) => fapiPost(LISTS, { ...input, price_type: 1 }, { action: input.id ? 'update' : 'create' })
export const deleteSavedList = (id: number) => fapiPost(LISTS, { id, confirm: true }, { action: 'delete' })

export const PRICES_KEY = ['products', 'prices'] as const
export const usePriceMeta = () => useQuery({ queryKey: [...PRICES_KEY, 'meta'], queryFn: () => fapiGet<PriceMeta>(APP, { action: 'meta' }), staleTime: 1000 * 60 })

export const priceMoney = (n: number | string | null | undefined) => (n === null || n === undefined || n === '' ? '—' : formatMoney(n))
export function priceDate(v: number | string | null | undefined) {
  if (!v) return '—'
  const d = typeof v === 'number' ? new Date(v * 1000) : new Date(String(v).replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return String(v)
  return `${d.toLocaleDateString('en-GB')} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
}
