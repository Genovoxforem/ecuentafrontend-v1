import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// Kitchen and Beverage orders: kitchen/fapi/orders.php (JSON). "Kitchen order tracking" is not its own table: it is the POS invoices (llx_facture with
// pos_source) whose lines carry a kotstatus. kind=beverage lists the orders with a line in the TAKEPOS_SUPPLEMENTS_CATEGORY (and its subcategories, the source
// the classic order_ajax_list.php btype=supplement used), kind=kitchen the orders with a non-supplement line (AN-167, 17 Nov 2026; live on newecuenta: 20 orders =
// 11 beverage + 9 kitchen). The classic order_ajax_list.php is no longer read. Each item also carries lines[] (id, product_id, product_ref, label, qty, kot_status,
// is_service, beverage); the list screens do not show the lines yet.
//
// The City and Payment Type filters of the classic Order Management page are answered by the endpoint since fapi round 15 (17 Dec 2026): city= and payment_type=
// narrow the list (checked 18 Dec 2026: payment_type=zzzz -> 0, payment_type=Cash -> 10 of 11).

// One line of an order (kitchen/fapi/orders.php lines[]): kot_status is the kitchen status of the line, beverage says it is in the supplements category.
export interface KitchenOrderLine {
  id: number
  productId?: number
  productRef: string
  label: string
  qty: number
  kotStatus: string
  isService: boolean
  beverage: boolean
}

export interface KitchenOrderRow {
  id: number
  ref: string
  date: string
  customer: string
  city: string
  tokenNo: string
  paymentType: string
  totalHt: string
  author: string
  status: string
  table: string
  completed: boolean
  totalItems: number
  pendingItems: number
  completedItems: number
  preparingItems: number
  lines?: KitchenOrderLine[]
}
// The Order Status filter comes from kitchen/fapi/form_options.php (key-authenticated JSON, 6 Nov 2026); the classic Order Management page
// (kitchen/ordermanagement.php, ?type=supplement for beverages) is the fallback for a backend without it. Read on newecuenta and compared with the classic
// page: both give the same six statuses (pending, received, preparing, ready_to_serve, served, cancelled) but the API lists them as Pending, Preparing,
// Ready To Serve, Served, Cancelled, Received (the classic page: Pending, Received, Preparing, Ready_to_serve, Served, Cancelled - its last-but-two label is a raw
// key), and its answer is the same for the Beverage page. The endpoint also gives floors (1-4), tables (134), waiters (3) and kotstatus_in_use, which the
// classic filter row does not have, so they are not used. The page title and the "Completed Status" (Yes / No) select are not in the answer: they are the
// classic page's own words ("Kitchen Order Management" / "Beverage Order Management", "Select Order Status", "Completed Status", Yes = 1, No = 0).
export interface KitchenFilterOptions {
  title: string
  orderStatus: { value: string; label: string }[] // first entry is the "All statuses" choice
  completed: { value: string; label: string }[] // first entry is the "All" choice
}

const KITCHEN_TITLES = { kitchen: 'Kitchen Order Management', beverage: 'Beverage Order Management' } as const

// kitchen/ordermanagement.php (live, 12 Dec 2026): Order status 'All statuses | Pending | Received | Preparing | Ready to serve | Served | Cancelled',
// Completed 'All | Yes | No'. form_options.php gives the same six values in another order and as 'Ready To Serve', so the values come from the
// API and the order / wording from the classic select; a value the classic select does not have keeps the API label, at the end.
const CLASSIC_STATUS_ORDER: Array<[string, string]> = [
  ['pending', 'Pending'],
  ['received', 'Received'],
  ['preparing', 'Preparing'],
  ['ready_to_serve', 'Ready to serve'],
  ['served', 'Served'],
  ['cancelled', 'Cancelled'],
]

export function kitchenOptionsFromFapi(d: { order_statuses?: Array<{ value: string; label: string }> }, kind: 'kitchen' | 'beverage'): KitchenFilterOptions {
  const statuses = d.order_statuses ?? []
  if (statuses.length === 0) throw new Error('The order filters were not found in the backend answer.')
  return {
    title: KITCHEN_TITLES[kind],
    orderStatus: [
      { value: '', label: 'All statuses' },
      ...CLASSIC_STATUS_ORDER.filter(([v]) => statuses.some((x) => x.value === v)).map(([value, label]) => ({ value, label })),
      ...statuses.filter((x) => !CLASSIC_STATUS_ORDER.some(([v]) => v === x.value)).map((x) => ({ value: x.value, label: x.label })),
    ],
    completed: [
      { value: '', label: 'All' },
      { value: '1', label: 'Yes' },
      { value: '0', label: 'No' },
    ],
  }
}

export function useKitchenFilterOptions(kind: 'kitchen' | 'beverage') {
  return useQuery({
    queryKey: ['kitchen', 'filterOptions', kind],
    // kitchen/fapi/form_options.php (the classic page is no longer read for the filter options)
    queryFn: async (): Promise<KitchenFilterOptions> => kitchenOptionsFromFapi(await fapiGet<{ order_statuses?: Array<{ value: string; label: string }> }>('/kitchen/fapi/form_options.php'), kind),
    staleTime: 10 * 60_000,
  })
}

export interface KitchenOrdersFilters {
  date: string
  token: string
  thirdParty: string
  city: string
  paymentType: string
  orderStatus: string
  completed: string
}

// kitchen/fapi/orders.php: the kitchen queue as JSON (POS invoices with a kitchen status derived from each line's
// kotstatus). Items carry payment_type (c_paiement label) and city (customer town) since 17 Nov 2026 (AN-167, 6cccd1a0); the kind filter and lines[] since
// the next push (da93b511).
interface FapiKitchenOrder {
  id: number
  ref?: string
  token?: string
  table?: { label?: string; floor?: string } | null
  party?: { name?: string; town?: string } | null
  waiter?: string
  items?: { total?: number; served?: number; preparing?: number; pending?: number }
  order_complete?: number
  invoice_status?: number
  paid?: number
  total_ht?: number
  date?: number
  payment_type?: string
  city?: string
  lines?: Array<{ id: number; product_id?: number; product_ref?: string; label?: string; qty?: number; kot_status?: string; is_service?: boolean; beverage?: boolean }>
}

const INVOICE_STATUS = ['Draft', 'Not paid', 'Paid', 'Abandoned']
const pad2 = (n: number) => String(n).padStart(2, '0')

async function fetchKitchenOrdersPage(kind: 'kitchen' | 'beverage', filters: KitchenOrdersFilters, page: number, perPage: number): Promise<{ items: KitchenOrderRow[]; total: number }> {
  const d = await fapiGet<{ items?: FapiKitchenOrder[]; pagination?: { total?: number } }>('/kitchen/fapi/orders.php', {
    page,
    limit: perPage,
    kind,
    date: filters.date || undefined,
    token: filters.token || undefined,
    search: filters.thirdParty || undefined,
    city: filters.city || undefined,
    payment_type: filters.paymentType || undefined,
    order_status: filters.orderStatus || undefined,
    completed: filters.completed || undefined,
  })
  const items = (d.items ?? []).map((o): KitchenOrderRow => {
    const day = o.date ? new Date(o.date * 1000) : null
    return {
      id: o.id,
      ref: o.ref ?? '',
      date: day ? `${pad2(day.getUTCMonth() + 1)}/${pad2(day.getUTCDate())}/${day.getUTCFullYear()}` : '',
      customer: o.party?.name ?? '',
      city: o.city || o.party?.town || '',
      tokenNo: o.token ?? '',
      paymentType: o.payment_type ?? '',
      totalHt: String(o.total_ht ?? ''),
      author: o.waiter ?? '',
      status: o.paid ? 'Paid' : (INVOICE_STATUS[o.invoice_status ?? -1] ?? ''),
      table: [o.table?.floor, o.table?.label].filter(Boolean).join(' '),
      completed: o.order_complete === 1,
      totalItems: o.items?.total ?? 0,
      pendingItems: o.items?.pending ?? 0,
      completedItems: o.items?.served ?? 0,
      preparingItems: o.items?.preparing ?? 0,
      lines: (o.lines ?? []).map((l): KitchenOrderLine => ({
        id: l.id,
        productId: l.product_id,
        productRef: l.product_ref ?? '',
        label: l.label ?? '',
        qty: l.qty ?? 0,
        kotStatus: l.kot_status ?? '',
        isService: Boolean(l.is_service),
        beverage: Boolean(l.beverage),
      })),
    }
  })
  return { items, total: Number(d.pagination?.total) || 0 }
}

// orders.php gives at most 200 rows a page (limit 250, 500 or 1000 answers limit 200: read on newecuenta 18 Dec 2026). The live list offers 250 / 500 / All, so a page above
// 200 rows (perPage 250 / 500, or -1 for All) is read as several server pages and cut to the rows asked for.
const SERVER_PAGE_MAX = 200
async function fetchKitchenOrdersFapi(kind: 'kitchen' | 'beverage', filters: KitchenOrdersFilters, page: number, perPage: number): Promise<{ items: KitchenOrderRow[]; total: number }> {
  if (perPage > 0 && perPage <= SERVER_PAGE_MAX) return fetchKitchenOrdersPage(kind, filters, page, perPage)
  const first = await fetchKitchenOrdersPage(kind, filters, 1, SERVER_PAGE_MAX)
  const total = first.total
  const start = perPage < 0 ? 0 : (page - 1) * perPage
  const end = perPage < 0 ? total : Math.min(total, start + perPage)
  const lastServerPage = Math.ceil(end / SERVER_PAGE_MAX)
  const rest = await Promise.all(Array.from({ length: Math.max(lastServerPage - 1, 0) }, (_, i) => fetchKitchenOrdersPage(kind, filters, i + 2, SERVER_PAGE_MAX)))
  const all = [...first.items, ...rest.flatMap((r) => r.items)]
  return { items: all.slice(start, end), total }
}

export function useKitchenOrders(kind: 'kitchen' | 'beverage', filters: KitchenOrdersFilters, page: number, perPage: number) {
  return useQuery({
    queryKey: ['kitchen', 'orders', kind, filters, page, perPage],
    queryFn: () => fetchKitchenOrdersFapi(kind, filters, page, perPage),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  })
}

// kitchen/fapi/order_status.php?action=complete (13 Nov 2026, #392; replaces the raw-SQL kitchen/order_status_change.php): sets facture.ordercomplete
// through the ORM with a paid-invoice guard (an unpaid order is refused with 409 and a message, as the old handler refused it). The body needs order_id
// (422 "order_id is required" read live); the name of the Yes/No field is not in the answers seen, so the value goes under both `complete` and
// `order_complete`, the names the endpoint and the old handler use. Set / restore on a real order was reported by the backend (not run from this app).
// The same file's ?action=set_status (line_id + status: pending, received, preparing, ready_to_serve, served) has no control on these screens.
export function useSetKitchenOrderComplete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ orderId, complete }: { orderId: number; complete: boolean }) =>
      fapiPost('/kitchen/fapi/order_status.php', { order_id: orderId, complete: complete ? 1 : 0, order_complete: complete ? 1 : 0 }, { action: 'complete' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['kitchen', 'orders'] })
    },
  })
}
