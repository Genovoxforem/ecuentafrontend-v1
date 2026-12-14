import { useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { loadRemainingPages } from '../../api/paging'

export interface OrderRow {
  id: number
  ref: string
  refCustomer: string
  projectRef: string
  thirdParty: string
  socid: number | null
  city: string
  zipCode: string
  orderDate: string
  plannedDelivery: string
  amountExclTax: number
  // total_ttc: what the classic list's "Total TTC" card adds up
  amountInclTax: number
  author: string
  // the login the classic list prints in its Author column, and the user it links to
  authorLogin: string
  authorId: number | null
  shippable: boolean
  billed: boolean
  status: string
  // fk_statut of the order (0 draft, 1 validated, 2 shipment in process, 3 delivered, -1 canceled): what the status tabs filter on
  statusCode: number | null
}

export interface SalesOrdersSummary {
  totalOrders: number
  ordersThisMonth: number
  totalOrderAmount: number
  validatedCount: number
  draftCount: number
  orders: OrderRow[]
}

interface FapiOrderRow {
  id: number
  ref: string
  ref_client: string
  fk_soc: number
  third_party_name: string
  third_party_town: string
  third_party_zip: string
  date_commande: string | null
  date_delivery: string | null
  total_ht: number
  total_ttc?: number
  fk_user_author?: number | null
  status_label: string
  fk_statut?: number | null
  billed: number | null
  author_login: string
  author_firstname: string
  author_lastname: string
  project_ref: string | null
}

// ISO "YYYY-MM-DD[ hh:mm:ss]" → the "MM/DD/YYYY" display format the legacy
// DataTables column carried (the ordersThisMonth filter below keys on it).
function toDisplayDate(iso: string | null): string {
  if (!iso) return ''
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? `${m[2]}/${m[3]}/${m[1]}` : iso
}

// commande/fapi/list.php — the pure-JSON order list (entity-isolated,
// commande.lire + sales-rep restrictions applied server-side). Replaces the
// DataTables endpoint salesoredr_ajax_list.php, whose JSON cells were HTML
// fragments needing client-side parsing.
// commande/fapi/list.php?action=summary: the filtered count, the order value and the per-status counts without downloading the rows. total_ttc is the
// value of the orders including tax, billed_ttc / unbilled_ttc split it by invoicing, and by_status counts each order status. The status filter is
// not applied to it; search / dates / third party / type and the sales-representative visibility are.
export interface OrderListTotals {
  count: number
  totals: { total_ttc: number; billed_ttc: number; unbilled_ttc: number }
  by_status: { draft: number; validated: number; process: number; closed: number; cancelled: number }
}

export async function fetchOrderListTotals(signal?: AbortSignal): Promise<OrderListTotals> {
  const res = await fapi.get<{ success: boolean; data: OrderListTotals }>('/commande/fapi/list.php', { params: { action: 'summary' }, signal })
  return res.data.data
}

// The cards fall back to the figures worked out from the rows when this fails, so no retry loop.
export function useSalesOrderTotals() {
  return useQuery({ queryKey: ['salesOrders', 'summary', 'totals'], queryFn: ({ signal }) => fetchOrderListTotals(signal), staleTime: 1000 * 30, retry: false })
}

// The ids commande/fapi/list.php returns for one status code. The classic list's "Processed" (4) and "To bill" (-3) tabs are not a single order status,
// so the server applies them: on newecuenta (10 Dec 2026) list.php?status=4 / -3 returned the same orders as the classic
// salesoredr_ajax_list.php?search_status=4 / -3.
export function useOrderIdsForStatus(status: string, enabled: boolean) {
  return useQuery({
    queryKey: ['salesOrders', 'ids', status],
    enabled,
    staleTime: 1000 * 30,
    queryFn: async ({ signal }) => {
      const page = (p: number) => fapi.get<{ success: boolean; data: { items: FapiOrderRow[]; pagination: { pages: number } } }>('/commande/fapi/list.php', { params: { status, limit: 500, page: p }, signal })
      const first = await page(1)
      const rest = await loadRemainingPages(first.data.data.pagination.pages, async (p) => (await page(p)).data.data.items ?? [])
      return new Set((first.data.data.items ?? []).concat(...rest).map((o) => o.id))
    },
  })
}

export function useSalesOrdersSummary() {
  return useQuery({
    queryKey: ['salesOrders', 'summary'],
    queryFn: async ({ signal }): Promise<SalesOrdersSummary> => {
      // The UI does its own client-side search/pagination over the full
      // array — pull up to the endpoint's max page size, then follow pages.
      const first = await fapi.get<{ success: boolean; data: { items: FapiOrderRow[]; pagination: { total: number; pages: number } } }>(
        '/commande/fapi/list.php?limit=500&sort=date_commande&direction=desc',
        { signal },
      )
      const { total, pages } = first.data.data.pagination
      // The remaining pages load a few at a time and are joined in page order, so the list keeps its date sort.
      const rest = await loadRemainingPages(pages, async (p) => {
        const next = await fapi.get<{ success: boolean; data: { items: FapiOrderRow[] } }>(`/commande/fapi/list.php?limit=500&page=${p}&sort=date_commande&direction=desc`, { signal })
        return next.data.data.items ?? []
      })
      const items = (first.data.data.items ?? []).concat(...rest)

      const orders: OrderRow[] = items.map((o) => ({
        id: o.id,
        ref: o.ref,
        refCustomer: o.ref_client ?? '',
        projectRef: o.project_ref ?? '',
        thirdParty: o.third_party_name ?? '',
        socid: o.fk_soc || null,
        city: o.third_party_town ?? '',
        zipCode: o.third_party_zip ?? '',
        orderDate: toDisplayDate(o.date_commande),
        plannedDelivery: toDisplayDate(o.date_delivery),
        amountExclTax: Number(o.total_ht) || 0,
        amountInclTax: Number(o.total_ttc) || 0,
        author: (o.author_firstname || o.author_lastname) ? `${o.author_firstname} ${o.author_lastname}`.trim() : o.author_login,
        authorLogin: o.author_login ?? '',
        authorId: o.fk_user_author || null,
        // The legacy shippable calculation is gated on an undefined variable
        // on this deployment and never runs — fixed false, not fabricated.
        shippable: false,
        billed: o.billed === 1,
        status: o.status_label,
        statusCode: o.fk_statut ?? null,
      }))

      const now = new Date()
      const ordersThisMonth = orders.filter((o) => {
        const m = o.orderDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
        if (!m) return false
        return Number(m[1]) - 1 === now.getMonth() && Number(m[3]) === now.getFullYear()
      }).length

      return {
        totalOrders: total,
        ordersThisMonth,
        totalOrderAmount: orders.reduce((sum, o) => sum + o.amountExclTax, 0),
        validatedCount: orders.filter((o) => o.status === 'Validated').length,
        draftCount: orders.filter((o) => o.status === 'Draft').length,
        orders,
      }
    },
    staleTime: 1000 * 30,
  })
}
