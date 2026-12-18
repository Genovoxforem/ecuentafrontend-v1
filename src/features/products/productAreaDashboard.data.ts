import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { productAreaSummaryQuery } from './products.queries'

// The live Product area / Services area (product/index.php?type=0|1) is a dashboard. Its figures come from:
//   tiles          product/fapi/summary.php (useProductAreaSummary), OutOfStock included: since fapi round 14 its stock.out_of_stock
//                  is the live tile's count (7 on newecuenta, 12 Dec 2026; the old 104 is now stock.no_or_zero_stock). reassort.php
//                  now lists every product (stock 0 too), so counting its rows would no longer give the tile.
//   Top 10 chart   the stock rows with stock > 0, highest stock value first (reassort.php stock_value; 36638 / 25862 / 6969.76
//                  for 1044 / 1058 / 1083 on newecuenta, the live chart's figures)
//   Latest 15      product/fapi/list.php, type 0 or 1, sorted on the modification date, newest first (the live page's own call)
const REASSORT = '/product/stock/fapi/reassort.php'

// `code`, not `ref`: recharts spreads each row onto the bar's <path>, and a `ref` key there crashes React.
export interface StockValueBar {
  code: string
  value: number
}

// with_stock_only=1: only the rows with stock (17 of 117 on newecuenta, 18 Dec 2026: 18 KB instead of 117 KB, same top 10 1044 / 1058 / 1083 ...).
// reassort.php cannot sort on stock_value, so the top 10 is still picked here.
const stockOverviewQuery = {
  queryKey: ['products', 'area', 'stockOverview'],
  queryFn: async ({ signal }: { signal?: AbortSignal }) => {
      const d = await fapiGet<{ items?: any[] }>(REASSORT, { type: 0, page: 1, limit: 500, with_stock_only: 1 }, signal)
      const rows = (d.items ?? []).map((r) => ({ ref: String(r.ref ?? ''), stock: Number(r.stock_physique) || 0, value: Number(r.stock_value) || 0 }))
      const top: StockValueBar[] = rows
        .filter((r) => r.stock > 0)
        .sort((a, b) => b.value - a.value)
        .slice(0, 10)
        .map((r) => ({ code: r.ref, value: Math.round(r.value) }))
      return { top }
  },
  staleTime: 60 * 1000,
}

export function useProductStockOverview() {
  return useQuery(stockOverviewQuery)
}

export interface LatestProductRow {
  id: number
  ref: string
  label: string
  updated: string
  price: number | null
  priceIncTax: boolean
  toSell: boolean
  toBuy: boolean
}

export interface LatestQuery {
  type: 0 | 1
  page: number
  limit: number
  search: string
  sort: string
  dir: 'asc' | 'desc'
}

const latestQuery = (q: LatestQuery) => ({
  queryKey: ['products', 'area', 'latest', q],
  queryFn: async ({ signal }: { signal?: AbortSignal }) => {
      const d = await fapiGet<{ items?: any[]; pagination?: { total?: number; pages?: number; page?: number } }>(
        '/product/fapi/list.php',
        { page: q.page, limit: q.limit, search: q.search, sortfield: q.sort || 'updated', sortorder: q.dir.toUpperCase(), type: q.type },
        signal,
      )
      const rows: LatestProductRow[] = (d.items ?? []).map((r) => {
        const ttc = r.price_base_type === 'TTC'
        const v = ttc ? r.price_ttc : r.price
        return {
          id: Number(r.id) || 0,
          ref: String(r.ref ?? ''),
          label: String(r.label ?? ''),
          updated: String(r.date_update ?? ''),
          price: v === null || v === undefined || v === '' ? null : Number(v),
          priceIncTax: ttc,
          toSell: Boolean(Number(r.tosell)),
          toBuy: Boolean(Number(r.tobuy)),
        }
      })
      const total = Number(d.pagination?.total) || 0
      return { rows, total, page: q.page, pages: Math.max(1, Number(d.pagination?.pages) || Math.ceil(total / q.limit)) }
  },
  staleTime: 30 * 1000,
})

// The first page the Latest table asks for (see ProductArea's LatestTable state).
export const LATEST_FIRST_PAGE = (type: 0 | 1): LatestQuery => ({ type, page: 1, limit: 15, search: '', sort: 'updated', dir: 'desc' })

export function useLatestProducts(q: LatestQuery) {
  return useQuery({ ...latestQuery(q), placeholderData: keepPreviousData })
}

// Started when the pointer rests on the Product area / Services area menu link (app/routePrefetch.ts), so the page's figures are on
// their way (each call takes about 1 s on the server) before the click. Fresh data is not asked again (staleTime).
export function prefetchProductArea(queryClient: QueryClient, type: 0 | 1) {
  void queryClient.prefetchQuery(productAreaSummaryQuery)
  void queryClient.prefetchQuery(stockOverviewQuery)
  void queryClient.prefetchQuery(latestQuery(LATEST_FIRST_PAGE(type)))
}
