import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The live Warehouse Details list's "Product list" button opens, under the row, four movement figures
// (product/stock/fapi/movements.php?action=stats&warehouse=&period=all) and the products held in the warehouse
// (product/stock/fapi/warehouse.php?action=products: id, ref, label, qty, pmp, price, cost_value, sale_value, the
// totals qty / cost / sale; search_all, sortfield product|qty|pmp|cost|price|sale, sortorder, page + limit).

export interface WarehouseProductLine {
  id: number
  ref: string
  label: string
  qty: number
  pmp: number
  price: number
  costValue: number
  saleValue: number
}

export function useWarehouseProductLines(id: number, p: { page: number; limit: number; search: string; sortfield: string; sortorder: 'ASC' | 'DESC' }) {
  return useQuery({
    queryKey: ['warehouses', 'productLines', id, p],
    queryFn: async ({ signal }) => {
      const d = await fapiGet<any>('/product/stock/fapi/warehouse.php', { action: 'products', id, page: p.page, limit: p.limit, search_all: p.search, sortfield: p.sortfield, sortorder: p.sortorder }, signal)
      const pg = d.pagination ?? {}
      const t = d.totals ?? {}
      return {
        rows: ((d.items ?? []) as any[]).map(
          (x): WarehouseProductLine => ({
            id: Number(x.id),
            ref: String(x.ref ?? ''),
            label: String(x.label ?? ''),
            qty: Number(x.qty) || 0,
            pmp: Number(x.pmp) || 0,
            price: Number(x.price) || 0,
            costValue: Number(x.cost_value) || 0,
            saleValue: Number(x.sale_value) || 0,
          }),
        ),
        totals: { qty: Number(t.qty) || 0, cost: Number(t.cost) || 0, sale: Number(t.sale) || 0 },
        page: Number(pg.page) || p.page,
        pages: Number(pg.pages) || 0,
        total: Number(pg.total) || 0,
      }
    },
    placeholderData: keepPreviousData,
  })
}

export interface WarehouseMovementFigures {
  saleUse: [number, number]
  sold: [number, number]
  purchase: [number, number]
  correction: [number, number]
}

/** [all time, today] pairs from movements.php?action=stats (stats.period and stats.today). */
export function useWarehouseMovementFigures(warehouseId: number) {
  return useQuery({
    queryKey: ['warehouses', 'movementFigures', warehouseId],
    queryFn: async ({ signal }): Promise<WarehouseMovementFigures> => {
      const d = await fapiGet<any>('/product/stock/fapi/movements.php', { action: 'stats', warehouse: warehouseId, period: 'all' }, signal)
      const all = d.stats?.period ?? {}
      const today = d.stats?.today ?? {}
      const pair = (k: string): [number, number] => [Number(all[k]) || 0, Number(today[k]) || 0]
      return { saleUse: pair('sale_use_qty'), sold: pair('sold_qty'), purchase: pair('purchase_qty'), correction: pair('correction_count') }
    },
  })
}
