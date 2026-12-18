import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The Movements tab of the Warehouse Workspace (product/stock/workspace/index.php#/movements) on product/stock/fapi/movements.php: the same
// parameters the live screen sends; the server filters, sorts and pages.

export interface WorkspaceMovement {
  id: number
  date: string
  product_id: number
  product_ref: string
  product_label: string
  warehouse_id: number
  warehouse_ref: string
  entity_label?: string | null
  qty: number
  type_label: string
  label: string
  inventory_code: string | null
  batch: string | null
  lot_id?: number | null
  eatby?: string | null
  tobatch?: number | boolean
  unit_price?: number | null
  value?: number | null
  origin_type?: string | null
  origin_id?: number | null
  origin_ref: string | null
  thirdparty_name?: string | null
  user_name: string
  user_login: string
  zra_status: string | null
  zra_sent_ok: boolean
  uom?: { transaction_qty?: number; transaction_unit?: { label?: string } | null } | null
}

export interface MovementFigures {
  movements: number
  products: number
  qty_in: number
  qty_out: number
  net: number
  sale_use_qty: number
  sold_qty: number
  purchase_qty: number
  lot_used_count: number
  correction_count: number
}

export interface MovementsAnswer {
  items: WorkspaceMovement[]
  pagination: { page: number; limit: number; total: number; pages: number }
  stats: { period: MovementFigures; today: MovementFigures }
  filter_options?: {
    products: Array<{ id: number; ref: string; label: string }>
    warehouses: Array<{ id: number; ref: string; location?: string | null }>
    users: Array<{ id: number; name: string }>
    lots: string[]
    inventory_codes: string[]
  }
  movement_types?: Array<{ label: string; direction: string }>
  columns?: { lots?: boolean; zra?: boolean }
}

export interface MovementFilters {
  from: string
  to: string
  all: boolean
  warehouse: string
  product: string
  type: string
  user: string
  code: string
  lot: string
}

export interface MovementQuery {
  page: number
  per: number
  q: string
  sort: string
  dir: 'asc' | 'desc'
}

export const movementParams = (f: MovementFilters, q: MovementQuery) => ({
  search: q.q.trim() || undefined,
  warehouse: f.warehouse || undefined,
  product: f.product || undefined,
  type: f.type || undefined,
  user: f.user || undefined,
  inventory_code: f.code.trim() || undefined,
  lot: f.lot.trim() || undefined,
  sort: q.sort,
  order: q.dir,
  page: q.page,
  limit: q.per,
  ...(f.all ? { period: 'all' } : { date_from: f.from || undefined, date_to: f.to || undefined }),
  with_options: 1,
})

export function useWorkspaceMovements(filters: MovementFilters, query: MovementQuery) {
  return useQuery({
    queryKey: ['warehouses', 'stockMovementsList', 'workspace', filters, query],
    queryFn: () => fapiGet<MovementsAnswer>('/product/stock/fapi/movements.php', movementParams(filters, query)),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

/** Every row matching the filters, for the export (the live export asks for up to 5000 at once). */
export const fetchAllMovements = async (filters: MovementFilters, query: MovementQuery) =>
  (await fapiGet<MovementsAnswer>('/product/stock/fapi/movements.php', { ...movementParams(filters, { ...query, page: 1, per: 5000 }), with_options: 0, with_stats: 0 })).items
