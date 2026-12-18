import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { saveBlob } from '../../utils/download'

// Products > Settings > Import To Entity (live product/multientity_clone.php, script product/js/multientity-v4.js, read 18 Dec 2026).
// Its JSON is product/api/multientity.php, which answers the API key (GET-checked on newecuenta 18 Dec 2026). Only the read actions are used
// here: entities, options, products (+ ids_only), history, job and overview. The import itself (preview -> execute, retry) is POST and has not
// been run against the live server, so it is not built.
const API = '/product/api/multientity.php'

export interface MultiEntity {
  id: number
  label: string
  currency: string
  country: string
  price_base_type: 'TTC' | 'HT' | string
  product_count: number
  can_read: boolean
  can_create: boolean
}
export interface MultiEntityMeta {
  entities: MultiEntity[]
  current_entity: number
  limits: { max_products: number; max_destinations: number }
}
export interface EntityOptions {
  categories: { id: number; path: string }[]
}
export interface SourceProduct {
  id: number
  ref: string
  label: string
  barcode: string
  price: number
  price_ttc: number
  price_base_type: string
  on_sale: boolean
  type: string
  unit: string
  categories: string
  vendors: string
}
export interface Pagination {
  page: number
  limit: number
  total: number
  pages: number
}
export interface ProductFilters {
  q: string
  category: string
  zra: string
  status: string
  type: string
  price_min: string
  price_max: string
  sort: 'ref' | 'label' | 'price'
  dir: 'asc' | 'desc'
}
export const NO_FILTERS: ProductFilters = { q: '', category: '', zra: '', status: '', type: '', price_min: '', price_max: '', sort: 'ref', dir: 'asc' }
export const PAGE_SIZE = 25

export interface JobCounts {
  created: number
  skipped: number
  blocked: number
  failed: number
  pending: number
}
export interface ImportJob {
  id: number
  status: string
  date_creation: string
  operator: string
  source_label: string
  dest_entities: number[]
  counts: JobCounts
  items?: {
    product_id: number
    source_ref: string
    entity_label: string
    status: string
    dest_id: number | null
    dest_ref?: string
    zra?: { zraid?: string; registered?: boolean; code?: string; status?: string }
    message: string
    action_hint?: string
    attempts: number
  }[]
}
export interface OverviewRow {
  ref: string
  copies: { entity: number; id: number; label: string; price_ttc: number }[]
}

export function useMultiEntityMeta() {
  return useQuery({ queryKey: ['importToEntity', 'entities'], queryFn: ({ signal }) => fapiGet<MultiEntityMeta>(API, { action: 'entities' }, signal), staleTime: 60_000 })
}
export function useEntityOptions(entity: number | null) {
  return useQuery({
    queryKey: ['importToEntity', 'options', entity],
    queryFn: ({ signal }) => fapiGet<EntityOptions>(API, { action: 'options', entity: entity ?? 0 }, signal),
    enabled: entity !== null,
    staleTime: 10 * 60_000,
  })
}

// The live list call: the filters that are set, or only the selected ids ("Show selected only").
export function productParams(source: number, page: number, f: ProductFilters, onlyIds: number[] | null): Record<string, string | number> {
  const p: Record<string, string | number> = { action: 'products', source, page, limit: PAGE_SIZE, sort: f.sort, dir: f.dir }
  if (onlyIds) return { ...p, ids: onlyIds.join(',') || '0' }
  for (const [k, v] of Object.entries(f)) if (v !== '' && k !== 'sort' && k !== 'dir') p[k] = v
  return p
}
export function useSourceProducts(source: number | null, page: number, f: ProductFilters, onlyIds: number[] | null) {
  const params = source === null ? null : productParams(source, page, f, onlyIds)
  return useQuery({
    queryKey: ['importToEntity', 'products', params],
    queryFn: ({ signal }) => fapiGet<{ items: SourceProduct[]; currency: string; pagination: Pagination }>(API, params ?? {}, signal),
    enabled: params !== null,
    placeholderData: keepPreviousData,
  })
}
// "Select all N matching": the ids of every product the filters match (the server caps it and says so)
export const loadMatchingIds = (source: number, f: ProductFilters) =>
  fapiGet<{ ids: number[]; total: number; truncated: boolean; message: string | null }>(API, { ...productParams(source, 1, f, null), ids_only: 1 })

export function useImportHistory(page: number, enabled: boolean) {
  return useQuery({
    queryKey: ['importToEntity', 'history', page],
    queryFn: ({ signal }) => fapiGet<{ jobs: ImportJob[]; pagination: Pagination }>(API, { action: 'history', page }, signal),
    enabled,
    placeholderData: keepPreviousData,
  })
}
export function useImportJob(id: number | null) {
  return useQuery({
    queryKey: ['importToEntity', 'job', id],
    queryFn: ({ signal }) => fapiGet<{ job: ImportJob }>(API, { action: 'job', id: id ?? 0 }, signal),
    enabled: id !== null,
  })
}
// Job view "Export results (CSV)": live links action=export&id=; fetched here with the key and saved as a file.
export async function exportJobCsv(id: number) {
  const res = await fapi.get<Blob>(API, { params: { action: 'export', id }, responseType: 'blob' })
  saveBlob(res.data, `import-${id}.csv`)
}
export function useEntityOverview(q: string, page: number, enabled: boolean) {
  return useQuery({
    queryKey: ['importToEntity', 'overview', q, page],
    queryFn: ({ signal }) => fapiGet<{ items: OverviewRow[]; entities: { id: number; label: string }[]; pagination: Pagination }>(API, { action: 'overview', q, page }, signal),
    enabled,
    placeholderData: keepPreviousData,
  })
}
