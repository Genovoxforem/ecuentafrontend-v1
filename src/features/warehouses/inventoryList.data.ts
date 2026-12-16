import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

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
}

export interface InventoryFilters {
  page: number
  limit: number
  sortfield: string
  sortorder: 'ASC' | 'DESC'
  search_all: string
  status: string
  warehouse: string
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
}

const ref = (v: any) => (v && v.id ? { id: Number(v.id), ref: String(v.ref ?? ''), label: String(v.label ?? '') } : null)

export function useInventories(f: InventoryFilters) {
  return useQuery({
    queryKey: ['warehouses', 'inventoryList', 'fapi', f],
    queryFn: async ({ signal }): Promise<InventoryListAnswer> => {
      const params: Record<string, string | number> = { page: f.page, limit: f.limit, sortfield: f.sortfield, sortorder: f.sortorder }
      for (const k of ['search_all', 'status', 'warehouse', 'date_inventory_start', 'date_inventory_end'] as const) if (f[k] !== '') params[k] = f[k]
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
        })),
        page: Number(pg.page) || f.page,
        pages: Number(pg.pages) || 0,
        total: Number(pg.total) || 0,
        byStatus: d.by_status
          ? { draft: Number(d.by_status.draft) || 0, validated: Number(d.by_status.validated) || 0, recorded: Number(d.by_status.recorded) || 0, cancelled: Number(d.by_status.cancelled) || 0 }
          : null,
        statuses: Object.entries((d.statuses ?? {}) as Record<string, string>).map(([value, label]) => ({ value, label })),
        canAdd: d.rights?.add !== false,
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
}

/** The New inventory product picker: options.php?products=1&search=…&limit=20, asked as the user types. */
export function useInventoryProductSearch(search: string, enabled: boolean) {
  return useQuery({
    queryKey: ['warehouses', 'inventoryOptions', 'products', search],
    queryFn: async ({ signal }): Promise<InventoryProductOption[]> => {
      const d = await fapiGet<any>(OPTIONS, { products: 1, search, limit: 20 }, signal)
      return ((d.products ?? []) as any[]).map((p) => ({ id: Number(p.id), ref: String(p.ref ?? ''), label: String(p.label ?? ''), barcode: String(p.barcode ?? '') }))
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
}

/** Create, as the live New inventory form sends it: POST product/inventory/fapi/card.php {action:'create', ref, title,
 *  fk_warehouse, fk_product, date_inventory}; the answer carries data.inventory {id, ref}. Not run on the live server. */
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
        date_inventory: i.dateInventory,
      })
      return { id: Number(d.inventory?.id), ref: String(d.inventory?.ref ?? i.ref) }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['warehouses', 'inventoryList'] })
    },
  })
}
