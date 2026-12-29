import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { fapi } from '../../api/axios'

// The live Inventories list (product/inventory/list.php, a page that reads product/inventory/fapi/list.php and
// options.php). The server pages, sorts and filters: search_all, status, warehouse, date_inventory_start / _end,
// sortfield + sortorder, page + limit. The answer also carries the status counts shown above the filters.

const LIST = '/product/inventory/fapi/list.php'
const OPTIONS = '/product/inventory/fapi/options.php'
const CARD = '/product/inventory/fapi/card.php'

export interface InventoryRow {
  id: number
  ref: string
  title: string
  warehouse: { id: number; ref: string; label: string } | null
  product: { id: number; ref: string; label: string } | null
  dateInventory: string
  dateCreation: string
  lineCount: number
  status: number
  statusLabel: string
  /** API #683 round (29 Dec 2026): counted lines, counted minus expected (counted lines only, at average cost), categories */
  countedCount: number
  lotCount: number
  difference: { units: number; value: number; lines: number }
  categories: { id: number; label: string }[]
  author: string
}

export interface InventoryFilters {
  page: number
  limit: number
  sortfield: string
  sortorder: 'ASC' | 'DESC'
  search_all: string
  status: string
  warehouse: string
  product: string
  date_inventory_start: string
  date_inventory_end: string
}

export interface InventoryListAnswer {
  rows: InventoryRow[]
  page: number
  pages: number
  total: number
  byStatus: { draft: number; validated: number; recorded: number; cancelled: number } | null
  statuses: { value: string; label: string }[]
  canAdd: boolean
  canDelete: boolean
  canStock: boolean
  currency: string
}

const ref = (v: any) => (v && v.id ? { id: Number(v.id), ref: String(v.ref ?? ''), label: String(v.label ?? '') } : null)

export function useInventories(f: InventoryFilters) {
  return useQuery({
    queryKey: ['warehouses', 'inventoryList', 'fapi', f],
    queryFn: async ({ signal }): Promise<InventoryListAnswer> => {
      const params: Record<string, string | number> = { page: f.page, limit: f.limit, sortfield: f.sortfield, sortorder: f.sortorder }
      for (const k of ['search_all', 'status', 'warehouse', 'product', 'date_inventory_start', 'date_inventory_end'] as const) if (f[k] !== '') params[k] = f[k]
      const d = await fapiGet<any>(LIST, params, signal)
      const pg = d.pagination ?? {}
      return {
        rows: ((d.items ?? []) as any[]).map((x) => ({
          id: Number(x.id),
          ref: String(x.ref ?? ''),
          title: String(x.title ?? ''),
          warehouse: ref(x.warehouse),
          product: ref(x.product),
          dateInventory: String(x.date_inventory ?? ''),
          dateCreation: String(x.date_creation ?? '').slice(0, 10),
          lineCount: Number(x.line_count) || 0,
          status: Number(x.status),
          statusLabel: String(x.status_label ?? x.status ?? ''),
          countedCount: Number(x.counted_count) || 0,
          lotCount: Number(x.lot_count) || 0,
          difference: { units: Number(x.difference?.units) || 0, value: Number(x.difference?.value) || 0, lines: Number(x.difference?.lines) || 0 },
          categories: ((x.categories ?? []) as any[]).map((c) => ({ id: Number(c.id), label: String(c.label ?? '') })),
          author: String(x.author?.name || x.author?.login || ''),
        })),
        page: Number(pg.page) || f.page,
        pages: Number(pg.pages) || 0,
        total: Number(pg.total) || 0,
        byStatus: d.by_status
          ? { draft: Number(d.by_status.draft) || 0, validated: Number(d.by_status.validated) || 0, recorded: Number(d.by_status.recorded) || 0, cancelled: Number(d.by_status.cancelled) || 0 }
          : null,
        statuses: Object.entries((d.statuses ?? {}) as Record<string, string>).map(([value, label]) => ({ value, label })),
        canAdd: d.rights?.add !== false,
        canDelete: d.rights?.delete !== false,
        canStock: d.rights?.updatestock !== false,
        currency: String(d.currency ?? ''),
      }
    },
    placeholderData: keepPreviousData,
  })
}

export interface InventoryWarehouseOption {
  id: number
  ref: string
  label: string
}

/** The warehouse choices of the Inventories pages (options.php?warehouses=1). */
export function useInventoryWarehouses() {
  return useQuery({
    queryKey: ['warehouses', 'inventoryOptions', 'warehouses'],
    queryFn: async ({ signal }): Promise<InventoryWarehouseOption[]> => {
      const d = await fapiGet<any>(OPTIONS, { warehouses: 1 }, signal)
      return ((d.warehouses ?? []) as any[]).map((w) => ({ id: Number(w.id), ref: String(w.ref ?? ''), label: String(w.label ?? '') }))
    },
    staleTime: 10 * 60 * 1000,
  })
}

/** "Oct 30, 2026": the date format the live Inventories / credit-note pages print. */
export function shortDay(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso.slice(0, 10) + 'T00:00:00')
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
}

export interface InventoryProductOption {
  id: number
  ref: string
  label: string
  barcode: string
  usesLots?: boolean
}

/** The New inventory product picker: options.php?products=1&search=…&limit=20, asked as the user types. */
export function useInventoryProductSearch(search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['warehouses', 'inventoryOptions', 'products', search],
    queryFn: async ({ signal }): Promise<InventoryProductOption[]> => {
      const d = await fapiGet<any>(OPTIONS, { products: 1, search, limit: 20 }, signal)
      return ((d.products ?? []) as any[]).map((p) => ({ id: Number(p.id), ref: String(p.ref ?? ''), label: String(p.label ?? ''), barcode: String(p.barcode ?? ''), usesLots: Boolean(p.uses_lots) }))
    },
    enabled,
    staleTime: 60 * 1000,
  })
}

export interface CreateInventoryInput {
  ref: string
  title: string
  warehouseId: string
  productId: string
  dateInventory: string
  /** category ids, comma separated ('' = every product) */
  categories: string
  /** "Create and start counting" (true) or "Save as draft" (false) */
  start: boolean
}

/** Create, as the live New inventory form sends it (product/inventory/js/app.js, 29 Dec 2026): POST
 *  product/inventory/fapi/card.php {action:'create', start, ref, title, fk_warehouse, fk_product, categories, date_inventory}.
 *  An empty ref takes the next free INV-year-number, an empty date today. The answer carries data.inventory {id, ref}.
 *  Not run on the live server. */
export function useCreateInventory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (i: CreateInventoryInput) => {
      const d = await fapiPost<any>(CARD, {
        action: 'create',
        ref: i.ref,
        title: i.title,
        fk_warehouse: Number(i.warehouseId) || 0,
        fk_product: Number(i.productId) || 0,
        categories: i.categories,
        start: i.start,
        include_sub_warehouse: false,
        date_inventory: i.dateInventory,
      })
      return { id: Number(d.inventory?.id), ref: String(d.inventory?.ref ?? i.ref) }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses', 'inventoryList'] })
    },
  })
}


/** "Leave empty to use INV-2026-0001": options.php?suggest_ref=1. */
export function useSuggestedInventoryRef() {
  return useQuery({
    queryKey: ['warehouses', 'inventoryOptions', 'suggestRef'],
    queryFn: async ({ signal }) => String((await fapiGet<any>(OPTIONS, { suggest_ref: 1 }, signal)).ref ?? ''),
    staleTime: 0,
  })
}

export interface InventoryCategory {
  id: number
  label: string
  products: number
}

/** The "Product categories" ticks of New inventory: options.php?categories=1 (supported:false = none to show). */
export function useInventoryCategories() {
  return useQuery({
    queryKey: ['warehouses', 'inventoryOptions', 'categories'],
    queryFn: async ({ signal }): Promise<InventoryCategory[]> => {
      const d = await fapiGet<any>(OPTIONS, { categories: 1 }, signal)
      if (d.supported === false) return []
      return ((d.categories ?? []) as any[]).map((c) => ({ id: Number(c.id), label: String(c.label ?? ''), products: Number(c.products) || 0 }))
    },
    staleTime: 10 * 60 * 1000,
  })
}

export interface InventoryScope {
  lines: number
  products: number
  warehouses: number
  lots: number
  withoutLot: number
  units: number
  stockValue: number
  negativeLines: number
  productsWithoutCost: number
  currency: string
  overlapping: { id: number; ref: string }[]
}

/** "What will be counted": options.php?scope=1&warehouse=&product=&categories= (the started counts on the same stock too). */
export function useInventoryScope(warehouse: string, product: string, categories: string) {
  return useQuery({
    queryKey: ['warehouses', 'inventoryOptions', 'scope', warehouse, product, categories],
    queryFn: async ({ signal }): Promise<InventoryScope> => {
      const d = await fapiGet<any>(OPTIONS, { scope: 1, warehouse, sub: '', product, categories }, signal)
      const s = d.scope ?? {}
      return {
        lines: Number(s.lines) || 0,
        products: Number(s.products) || 0,
        warehouses: Number(s.warehouses) || 0,
        lots: Number(s.lots) || 0,
        withoutLot: Number(s.without_lot) || 0,
        units: Number(s.units) || 0,
        stockValue: Number(s.stock_value) || 0,
        negativeLines: Number(s.negative_lines) || 0,
        productsWithoutCost: Number(s.products_without_cost) || 0,
        currency: String(s.currency ?? ''),
        overlapping: ((d.overlapping ?? []) as any[]).map((o) => ({ id: Number(o.id), ref: String(o.ref ?? '') })),
      }
    },
    placeholderData: keepPreviousData,
  })
}

export type InventoryRowAction = 'validate' | 'clone' | 'delete'

/** The list's row and bulk actions, as live posts them: card.php {action:'validate'|'clone'|'delete', id}. Not run on the live server. */
export function useInventoryRowAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ action, id }: { action: InventoryRowAction; id: number }) => {
      const d = await fapiPost<any>(CARD, { action, id }, undefined, 120000)
      return { id: Number(d?.inventory?.id) || id, ref: String(d?.inventory?.ref ?? '') }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses', 'inventoryList'] })
    },
  })
}

/** list.php?…&export=xlsx|pdf: the file of the filtered list (at most 5000 rows), saved as the server names it. */
export async function downloadInventories(params: Record<string, string | number>, format: 'xlsx' | 'pdf') {
  const res = await fapi.get<Blob>(LIST, { params: { ...params, export: format }, responseType: 'blob', timeout: 120000 })
  const name = /filename="([^"]+)"/.exec(String(res.headers?.['content-disposition'] ?? ''))?.[1] ?? `inventories.${format}`
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export interface CountSheetLine {
  warehouse: string
  ref: string
  label: string
  barcode: string
  batch: string
  usesLots: boolean
  eatby: string
  expected: number
}

/** The printable count sheet of one inventory: list.php?id= (its lines). */
export async function fetchCountSheet(id: number) {
  const d = await fapiGet<any>(LIST, { id })
  const inv = d.inventory ?? {}
  return {
    ref: String(inv.ref ?? ''),
    title: String(inv.title ?? ''),
    warehouse: String(inv.warehouse?.ref ?? ''),
    dateInventory: String(inv.date_inventory ?? ''),
    lines: ((d.lines ?? []) as any[]).map(
      (l): CountSheetLine => ({
        warehouse: String(l.warehouse?.ref ?? ''),
        ref: String(l.product?.ref ?? ''),
        label: String(l.product?.label ?? ''),
        barcode: String(l.product?.barcode ?? ''),
        batch: String(l.batch ?? ''),
        usesLots: Boolean(l.uses_lots),
        eatby: String(l.lot?.eatby ?? ''),
        expected: Number(l.expected) || 0,
      }),
    ),
  }
}
