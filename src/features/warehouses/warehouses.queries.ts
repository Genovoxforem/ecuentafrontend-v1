/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { useStockMovementsList } from './stockMovementsList.queries'

// product/stock/fapi/dashboard.php feeds both the summary tiles and the values column of the warehouse list. With
// staleTime 0 fetchQuery never answers from the cache: callers that ask while a request is in flight share it, and any
// later call fetches again.
export function fetchWarehouseDashboard(queryClient: QueryClient) {
  return queryClient.query({ queryKey: ['warehouses', 'dashboardRaw'], queryFn: () => fapiGet<any>('/product/stock/fapi/dashboard.php'), staleTime: 0 })
}

export interface WarehouseSummary {
  totalProductsInStock: number
  totalStockQuantity: number
  totalStockValue: number
  // Stock at cost (quantity x cost price): the "Total Stock Value" tile of the Warehouse Details list.
  totalStockCost: number
  warehousesActive: number
  warehousesTotal: number
  productsOutOfStock: number
  productsLowStock: number
  movementsToday: number
  // Inventories, shipments and receptions: the total and how many are draft / validated / closed ("Operations" tile and chart).
  // The dashboard gives inventories only a total and a draft count.
  inventories: { total: number; draft: number }
  shipments: { total: number; draft: number; validated: number; closed: number }
  receptions: { total: number; draft: number; validated: number; closed: number }
  // Per warehouse, from the same dashboard call: the "Stock value by warehouse" chart and the Warehouses table. The value is at the selling price,
  // like the Stock value tile (the classic table's Value column; 79,825.01 on newecuenta, the same as the tile).
  byWarehouse: Array<{ id: number; ref: string; location: string; open: boolean; products: number; qty: number; value: number }>
  // dashboard.php summary_cards (fapi round 14, 11 Dec 2026): the classic Warehouse Details tiles and their second lines, the same SQL as the
  // session-only get_stock_summary_dashboard.php (checked on newecuenta 12 Dec 2026: 1 warehouse, 17 products, 683 in stock, sales 34). Null when absent.
  cards: {
    warehouses: number
    monthActiveWarehouses: number
    products: number
    monthActiveProducts: number
    stock: number
    purchased: number
    monthPurchased: number
    stockValue: number
    sales: number
    monthSales: number
  } | null
  // Stock reservations (dashboard.php returns them since December 2026). Null when absent.
  reservations?: { active: number; reserved: number; released: number; consumed: number } | null
  // Set when the dashboard call failed, so the tiles show zeros with the reason.
  loadError?: string
}

const EMPTY: WarehouseSummary = {
  totalProductsInStock: 0,
  totalStockQuantity: 0,
  totalStockValue: 0,
  totalStockCost: 0,
  warehousesActive: 0,
  warehousesTotal: 0,
  productsOutOfStock: 0,
  productsLowStock: 0,
  movementsToday: 0,
  inventories: { total: 0, draft: 0 },
  shipments: { total: 0, draft: 0, validated: 0, closed: 0 },
  receptions: { total: 0, draft: 0, validated: 0, closed: 0 },
  byWarehouse: [],
  cards: null,
}

// product/stock/fapi/dashboard.php: every tile of the warehouse home in one call (stock counts and values,
// warehouses, today's movements, inventories, shipments, receptions). `value_at_sale` is what the classic page calls
// "stock value" (quantity x selling price); the cost-based figure is value_at_cost.
export function useWarehouseSummary() {
  const queryClient = useQueryClient()
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['warehouses', 'dashboardFapi'],
    queryFn: async (): Promise<WarehouseSummary> => {
      const d = await fetchWarehouseDashboard(queryClient)
      return {
        totalProductsInStock: Number(d.stock?.products_with_stock) || 0,
        totalStockQuantity: Number(d.stock?.total_qty) || 0,
        totalStockValue: Number(d.stock?.value_at_sale) || 0,
        totalStockCost: Number(d.stock?.value_at_cost) || 0,
        warehousesActive: Number(d.warehouses?.open) || 0,
        warehousesTotal: Number(d.warehouses?.total) || 0,
        productsOutOfStock: Number(d.stock?.out_of_stock) || 0,
        productsLowStock: Number(d.stock?.low_stock) || 0,
        movementsToday: Number(d.movements?.today) || 0,
        inventories: { total: Number(d.inventories?.total) || 0, draft: Number(d.inventories?.draft) || 0 },
        shipments: {
          total: Number(d.shipments?.total) || 0,
          draft: Number(d.shipments?.draft) || 0,
          validated: Number(d.shipments?.validated) || 0,
          closed: Number(d.shipments?.closed) || 0,
        },
        receptions: {
          total: Number(d.receptions?.total) || 0,
          draft: Number(d.receptions?.draft) || 0,
          validated: Number(d.receptions?.validated) || 0,
          closed: Number(d.receptions?.closed) || 0,
        },
        reservations: d.reservations
          ? {
              active: Number(d.reservations.active_count) || 0,
              reserved: Number(d.reservations.total_reserved) || 0,
              released: Number(d.reservations.released_count) || 0,
              consumed: Number(d.reservations.consumed_count) || 0,
            }
          : null,
        cards: d.summary_cards
          ? {
              warehouses: Number(d.summary_cards.total_warehouses) || 0,
              monthActiveWarehouses: Number(d.summary_cards.month_active_warehouses) || 0,
              products: Number(d.summary_cards.total_products) || 0,
              monthActiveProducts: Number(d.summary_cards.month_active_products) || 0,
              stock: Number(d.summary_cards.total_stock) || 0,
              purchased: Number(d.summary_cards.total_purchased) || 0,
              monthPurchased: Number(d.summary_cards.month_purchased) || 0,
              stockValue: Number(d.summary_cards.total_stock_value) || 0,
              sales: Number(d.summary_cards.total_sales) || 0,
              monthSales: Number(d.summary_cards.month_sales) || 0,
            }
          : null,
        byWarehouse: ((d.by_warehouse ?? []) as Array<Record<string, unknown>>).map((w) => ({
          id: Number(w.id),
          ref: String(w.ref ?? ''),
          location: String(w.location ?? ''),
          open: Boolean(w.is_open),
          products: Number(w.products) || 0,
          qty: Number(w.qty) || 0,
          value: Number(w.value_at_sale) || 0,
        })),
      }
    },
    staleTime: 1000 * 30,
    retry: false,
  })
  return { data: data ?? (isError ? { ...EMPTY, loadError: error instanceof Error ? error.message : 'Unknown error.' } : EMPTY), isError: false, isLoading }
}

// The latest real stock movements (newest first), for the Warehouse dashboard.
export function useRecentMovements(limit = 10) {
  const { data, isLoading, isError, error, refetch } = useStockMovementsList({ limit })
  return { movements: data?.movements.slice(0, limit) ?? [], isLoading, isError, error, refetch }
}
