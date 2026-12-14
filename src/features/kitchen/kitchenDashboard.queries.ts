import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The Kitchen dashboard (classic kitchen/dashboard.php) on key-authenticated kitchen/fapi/dashboard.php, which since 4 Dec 2026 also answers
// the classic page's other calls, replacing the session-only kitchen/dashboard_ajax.php:
//   (no action)                 the stats cards
//   action=get_tokens           the order cards of the day (status all | pending | completed)
//   action=get_invoice_details  one order and its kitchen lines (the "View" click)
//   POST action=delete_order    deletes a draft POS order (409 when it is not a draft)
// The backend compared the tab counts, token lists and details with the classic SQL / page on newecuenta (0 differences) and the delete on
// its whtest clone. No delete was sent from here.
const KITCHEN = '/kitchen/fapi/dashboard.php'

export interface KitchenDashboardStats {
  totalOrders: number
  active: number
  completed: number
  statusCounts: { all: number; pending: number; completed: number; unclosed: number }
}

// kitchen/fapi/dashboard.php?date=: its "pending" means any line unserved, while the classic cards count orders not
// yet completed (ordercomplete=0), so active / pending here is total minus completed to keep the card's meaning.
async function fetchStatsFapi(date: string): Promise<KitchenDashboardStats> {
  const d = await fapiGet<{ stats: { total_orders?: number; completed?: number }; status_counts?: { unclosed?: number } }>(KITCHEN, { date })
  const total = Number(d.stats?.total_orders) || 0
  const completed = Number(d.stats?.completed) || 0
  return { totalOrders: total, active: total - completed, completed, statusCounts: { all: total, pending: total - completed, completed, unclosed: Number(d.status_counts?.unclosed) || 0 } }
}

export function useKitchenDashboardStats(date: string) {
  return useQuery({
    queryKey: ['kitchenDashboard', 'stats', date],
    queryFn: () => fetchStatsFapi(date),
    refetchInterval: 30_000,
  })
}

// 'unclosed' = the classic "Unclosed Tables" tab (get_tokens status=unclosed, count in status_counts.unclosed; 12 Dec 2026). Its rows are read as
// the other tabs' rows: NOT VERIFIED, newecuenta had no unclosed table that day.
export type KitchenDashboardStatusFilter = 'all' | 'pending' | 'completed' | 'unclosed'

export interface KitchenDashboardToken {
  id: number
  ref: string
  tokenNo: string
  table: string
  totalItems: number
  amount: string
  timeElapsed: string
  customer: string
  completed: boolean
  isDraft: boolean
}

export function useKitchenDashboardTokens(status: KitchenDashboardStatusFilter, date: string) {
  return useQuery({
    queryKey: ['kitchenDashboard', 'tokens', status, date],
    queryFn: async (): Promise<KitchenDashboardToken[]> => {
      const d = await fapiGet<{
        items?: Array<{
          id: number
          ref: string
          tokenno: string
          table: string
          total_items: number
          amount: number | string
          time_elapsed: string
          customer: string
          ordercomplete: number
          fk_statut: number
        }>
      }>(KITCHEN, { action: 'get_tokens', status, date })
      return (d.items ?? []).map((t) => ({
        id: t.id,
        ref: t.ref,
        tokenNo: t.tokenno || t.ref,
        table: t.table && t.table !== 'N/A' ? t.table : '',
        totalItems: t.total_items,
        amount: Number(t.amount).toFixed(2),
        timeElapsed: t.time_elapsed,
        customer: t.customer || '',
        completed: t.ordercomplete === 1,
        isDraft: t.fk_statut === 0,
      }))
    },
    refetchInterval: 30_000,
  })
}

export interface KitchenDashboardOrderItem {
  id: number
  description: string
  productRef: string
  productLabel: string
  qty: number
  totalHt: number
  totalTtc: number
  kotstatus: string
}

export interface KitchenDashboardOrder {
  rowid: number
  ref: string
  tokenno: string
  datef: string // the order date, as the backend prints it (yyyy-mm-dd)
  total_ttc: number
  ordercomplete: number
  customer_name: string
}

export function useKitchenOrderDetails(orderId: number | null) {
  return useQuery({
    queryKey: ['kitchenDashboard', 'orderDetails', orderId],
    queryFn: async (): Promise<{ order: KitchenDashboardOrder | null; items: KitchenDashboardOrderItem[] }> => {
      // Live: numbers arrive as strings, and each line's id is `id` (not `rowid`).
      const data = await fapiGet<{
        order: KitchenDashboardOrder | null
        items: Array<{ id?: number | string; rowid?: number | string; description: string; product_ref: string; product_label: string; qty: number; total_ht: number; total_ttc: number; kotstatus: string }>
      }>(KITCHEN, { action: 'get_invoice_details', order_id: orderId ?? undefined })
      return {
        order: data.order,
        items: (data.items ?? []).map((i) => ({
          id: Number(i.id ?? i.rowid),
          description: i.description,
          productRef: i.product_ref,
          productLabel: i.product_label,
          qty: Number(i.qty),
          totalHt: Number(i.total_ht),
          totalTtc: Number(i.total_ttc),
          kotstatus: i.kotstatus,
        })),
      }
    },
    enabled: orderId != null,
  })
}

export function useDeleteDraftOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (orderId: number) => {
      return fapiPost<{ order_id: number; ref: string; deleted: boolean }>(KITCHEN, { order_id: orderId }, { action: 'delete_order' })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchenDashboard'] })
    },
  })
}
