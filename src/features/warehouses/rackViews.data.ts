import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The live Racks pages (custom/racks/racksindex.php: Racks, Shelves, Racks list, Assign products) read
// custom/racks/fapi/racks.php?shelves=1&limit=500 (racks with their shelves, occupancy and the warehouse choices) and
// custom/racks/fapi/assignments.php (placements, paged, with the rack / shelf / warehouse / lot / product filters).
// Every write is a JSON POST with an `action`, as the live page sends it.
const RACKS = '/custom/racks/fapi/racks.php'
const ASSIGN = '/custom/racks/fapi/assignments.php'
const KEY = ['warehouses', 'rackViews'] as const

export interface RackShelf {
  id: number
  ref: string
  rackId: number
  capacity: number | null
  usedQty: number
  entries: number
}
export interface RackCard {
  id: number
  name: string
  shortName: string
  status: number
  active: boolean
  warehouse: { id: number; ref: string } | null
  dateCreated: string
  shelves: RackShelf[]
  occupancy: { shelves: number; capacityTotal: number | null; usedTotal: number }
}
export interface RackWarehouse {
  id: number
  ref: string
  location: string
}

const num = (v: unknown) => Number(v) || 0

export function useRackCards() {
  return useQuery({
    queryKey: [...KEY, 'racks'],
    queryFn: async ({ signal }) => {
      const d = await fapiGet<any>(RACKS, { shelves: 1, limit: 500 }, signal)
      return {
        racks: ((d.items ?? []) as any[]).map(
          (r): RackCard => ({
            id: num(r.id),
            name: String(r.name ?? ''),
            shortName: String(r.short_name ?? ''),
            status: num(r.status),
            active: Boolean(r.active),
            warehouse: r.warehouse?.id ? { id: num(r.warehouse.id), ref: String(r.warehouse.ref ?? '') } : null,
            dateCreated: String(r.date_created ?? ''),
            shelves: ((r.shelves ?? []) as any[]).map((s) => ({
              id: num(s.id),
              ref: String(s.ref ?? ''),
              rackId: num(s.rack_id ?? r.id),
              capacity: s.capacity == null ? null : num(s.capacity),
              usedQty: num(s.used_qty),
              entries: num(s.entries),
            })),
            occupancy: {
              shelves: num(r.occupancy?.shelves),
              capacityTotal: r.occupancy?.capacity_total == null ? null : num(r.occupancy.capacity_total),
              usedTotal: num(r.occupancy?.used_total),
            },
          }),
        ),
        warehouses: ((d.warehouses ?? []) as any[]).map((w): RackWarehouse => ({ id: num(w.id), ref: String(w.ref ?? ''), location: String(w.location ?? '') })),
        canWrite: d.can_write !== false,
      }
    },
    staleTime: 30 * 1000,
  })
}

export interface Placement {
  id: number
  rack: { id: number; name: string }
  shelf: { id: number; ref: string }
  warehouse: { id: number; ref: string } | null
  product: { id: number; ref: string; label: string }
  qty: number
  lot: string
  valueAtCost: number
}
export interface PlacementFilters {
  page: number
  limit: number
  rack: string
  shelf: string
  warehouse: string
  lot: string
  product: string
}

export function usePlacements(f: PlacementFilters) {
  return useQuery({
    queryKey: [...KEY, 'placements', f],
    queryFn: async ({ signal }) => {
      const params: Record<string, string | number> = { page: f.page, limit: f.limit }
      for (const k of ['rack', 'shelf', 'warehouse', 'lot', 'product'] as const) if (f[k]) params[k] = f[k]
      const d = await fapiGet<any>(ASSIGN, params, signal)
      const pg = d.pagination ?? {}
      return {
        rows: ((d.items ?? []) as any[]).map(
          (x): Placement => ({
            id: num(x.id),
            rack: { id: num(x.rack?.id), name: String(x.rack?.name ?? '') },
            shelf: { id: num(x.shelf?.id), ref: String(x.shelf?.ref ?? '') },
            warehouse: x.warehouse?.id ? { id: num(x.warehouse.id), ref: String(x.warehouse.ref ?? '') } : null,
            product: { id: num(x.product?.id), ref: String(x.product?.ref ?? ''), label: String(x.product?.label ?? '') },
            qty: num(x.qty),
            lot: String(x.lot ?? ''),
            valueAtCost: num(x.value_at_cost),
          }),
        ),
        page: num(pg.page) || f.page,
        pages: num(pg.pages),
        total: num(pg.total),
        qtyOnPage: num(d.summary?.qty_on_page),
      }
    },
    placeholderData: keepPreviousData,
  })
}

export interface RackProductHit {
  id: number
  ref: string
  label: string
  lotTracked: boolean
}

/** assignments.php?action=product_search&term= (asked from 2 characters, as the live page does). */
export function useRackProductSearch(term: string) {
  return useQuery({
    queryKey: [...KEY, 'productSearch', term],
    queryFn: async ({ signal }) => {
      const d = await fapiGet<any>(ASSIGN, { action: 'product_search', term }, signal)
      return ((d.products ?? []) as any[]).slice(0, 8).map((p): RackProductHit => ({ id: num(p.id), ref: String(p.ref ?? ''), label: String(p.label ?? ''), lotTracked: Boolean(p.lot_tracked) }))
    },
    enabled: term.trim().length >= 2,
    staleTime: 60 * 1000,
  })
}

/** One write to racks.php / assignments.php: the body carries the action (as the live page sends it). */
export function useRackAction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ target, body }: { target: 'racks' | 'assignments'; body: Record<string, unknown> & { action: string } }) =>
      fapiPost<any>(target === 'racks' ? RACKS : ASSIGN, body, { action: body.action }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KEY })
    },
  })
}
