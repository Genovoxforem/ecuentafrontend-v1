import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// commande/fapi/list.php answers every call with its pagination block, so a one-row page is enough to count the sales orders
// (entity isolation and the sales-rep restriction are applied by the backend, as on the Sales Orders list itself). The dashboards
// used to read this count from GET /api/dashboard/; on newecuenta (6 Nov 2026, no orders) both answered 0, so a difference between
// the two on real orders has not been checked.
export async function fetchSalesOrdersTotal(): Promise<number> {
  const d = await fapiGet<{ pagination: { total: number } }>('/commande/fapi/list.php', { limit: 1 })
  return Number(d.pagination.total) || 0
}

// The Home dashboard's "Sales Order" series needs the date of each order (the classic chart counts the orders per hour / day / month by the order date,
// date_commande: checked on newecuenta 9 Dec 2026, the one order is dated 2026-11-26 and the classic month and year series show it on 26 Nov / in Nov).
// One call of up to 500 orders: the count is the page's pagination.total, the dates are the rows'.
export async function fetchSalesOrderDates(signal?: AbortSignal): Promise<{ total: number; dates: string[] }> {
  const d = await fapiGet<{ items?: Array<{ date_commande?: string | null }>; pagination?: { total?: number } }>('/commande/fapi/list.php', { limit: 500 }, signal)
  const dates = (d.items ?? []).map((o) => String(o.date_commande ?? '').slice(0, 10)).filter(Boolean)
  return { total: Number(d.pagination?.total) || dates.length, dates }
}

export function useSalesOrderDates() {
  return useQuery({ queryKey: ['salesOrders', 'dates'], queryFn: ({ signal }) => fetchSalesOrderDates(signal), staleTime: 1000 * 60 })
}

export function useSalesOrdersTotal() {
  return useQuery({ queryKey: ['salesOrders', 'total'], queryFn: fetchSalesOrdersTotal, staleTime: 1000 * 60 })
}
