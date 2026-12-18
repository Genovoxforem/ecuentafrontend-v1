import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchVendorSummary } from '../vendors/vendors.queries'
import { useVendorInvoices } from '../vendorInvoices/vendorInvoices.queries'
import type { InvoicedPerMonth } from '../billing/billing.queries'
import { purchaseStatusRows, purchasedPerMonth, todaysPurchases } from './purchasesDashboard.data'

export interface PurchaseStatCounts {
  purchaseInvoices: number
  supplierProposals: number
  purchaseOrders: number
  vendors: number
  asycudaDeclarations: number
  automaticPurchases: number
}

export interface InvoiceStatusRow {
  status: string
  count: number
  amount: number
}

export interface TopProductRow {
  product: string
  count: number
}

export interface PurchasesSummary {
  stats: PurchaseStatCounts
  todaysPurchaseAmount: number
  todaysInvoiceCount: number
  // the "Unpaid supplier invoices" card: the Started total and its count
  unpaidAmount: number
  unpaidCount: number
  purchasedPerMonth: InvoicedPerMonth
  invoiceStatus: InvoiceStatusRow[]
  // null = the server gives no purchased quantities by product (no endpoint), as against [] = none were bought
  topProducts: TopProductRow[] | null
  topProductsYear: number
}

// Purchase invoices are real: fourn/facture/facture_ajax_list.php (see vendorInvoices.queries.ts), including its own
// 'automatic' filter, used here for automaticPurchases. The vendor count comes from the same hook's
// societe/api/societes.php?action=stats ("suppliers") — this dashboard used to wait on the full vendor list
// (societe/fapi/list.php?type=vendor), which 404s on some backends and so kept the whole page on its loading
// placeholders. Purchase orders and supplier proposals are optional here: if their endpoints are missing the
// cards show 0 and the rest of the page still renders. Today's figures, the status table and the monthly chart come from the vendor invoice
// list (see purchasesDashboard.data.ts); no endpoint returns purchased quantities by product, so that card says so.
// The dashboard only shows counts, so each one is read from the `summary` block of a one-row list call (the same block
// the full lists read their totals from) instead of downloading 100 rows of every list to count them. The vendor
// count is the vendor summary's own total.
async function fetchPurchaseCounts(queryClient: QueryClient) {
  type InvoiceSummary = { summary?: { count?: number; count_automatic?: number } }
  const [invoices, orders, proposals, vendors, asycuda] = await Promise.allSettled([
    fapiGet<InvoiceSummary>('/fourn/facture/fapi/list.php', { view: 'all', limit: 1 }),
    fapiGet<{ summary?: { count?: number } }>('/fourn/commande/fapi/list.php', { limit: 1 }),
    fapiGet<{ summary?: { total?: number } }>('/supplier_proposal/fapi/list.php', { limit: 1 }),
    fetchVendorSummary(queryClient),
    fapiGet<{ pagination?: { total?: number } }>('/custom/zra/fapi/zra_import.php', { limit: 1 }),
  ])
  // The invoice list is required; the rest show 0 when their endpoint is missing.
  if (invoices.status === 'rejected') throw invoices.reason
  // The "all" view's summary already carries count_automatic, so the automatic count no longer needs its own request;
  // only an older backend without that key falls back to the separate view=automatic call.
  const automaticCount = invoices.value.summary?.count_automatic
  const automatic =
    typeof automaticCount === 'number'
      ? automaticCount
      : Number((await fapiGet<InvoiceSummary>('/fourn/facture/fapi/list.php', { view: 'automatic', limit: 1 }).catch(() => null))?.summary?.count) || 0
  const vendorTotal = vendors.status === 'fulfilled' ? ((vendors.value as { total_vendors?: number; total?: number }).total_vendors ?? (vendors.value as { total?: number }).total) : 0
  return {
    purchaseInvoices: Number(invoices.value.summary?.count) || 0,
    automaticPurchases: automatic,
    purchaseOrders: orders.status === 'fulfilled' ? Number(orders.value.summary?.count) || 0 : 0,
    supplierProposals: proposals.status === 'fulfilled' ? Number(proposals.value.summary?.total) || 0 : 0,
    vendors: Number(vendorTotal) || 0,
    // the ASYCUDA import list's own total (the classic tile links to asycuda-list.php); the table is empty on newecuenta, so its counting rule is not confirmed
    asycudaDeclarations: asycuda.status === 'fulfilled' ? Number(asycuda.value.pagination?.total) || 0 : 0,
  }
}

// Top purchased products of one year: fourn/facture/fapi/stats.php?year= answers them in dashboard.top_products (the classic
// card reads index.php?action=get_top_products). The row is { product: { id, ref, label }, qty, amount_ht, invoices } (seen on a real row, 18 Dec 2026).
type FapiTopPurchased = { product?: { id?: number | string; ref?: string; label?: string }; qty?: number | string; invoices?: number | string }
export function usePurchaseTopProducts(year: number) {
  return useQuery({
    queryKey: ['purchases', 'top-products', year],
    queryFn: async (): Promise<Array<TopProductRow & { id?: number }>> => {
      const d = await fapiGet<{ dashboard?: { top_products?: FapiTopPurchased[] } }>('/fourn/facture/fapi/stats.php', { year })
      return (d.dashboard?.top_products ?? []).map((p) => ({
        product: p.product?.ref && p.product.label ? `${p.product.ref} - ${p.product.label}` : p.product?.label || p.product?.ref || '',
        count: Number(p.qty ?? 0),
        id: Number(p.product?.id) || undefined,
      }))
    },
    staleTime: 1000 * 60,
    placeholderData: (prev) => prev,
  })
}

// "Today's credit notes" / "Net expense today": fourn/facture/fapi/stats.php dashboard.today_credit_count / today_credit_amount (fapi round 15, 17 Dec 2026).
export function usePurchaseTodayCredits() {
  return useQuery({
    queryKey: ['purchases', 'today-credits'],
    queryFn: async () => {
      const d = await fapiGet<{ dashboard?: { today_credit_count?: number | string; today_credit_amount?: number | string } }>('/fourn/facture/fapi/stats.php', {})
      return { count: Number(d.dashboard?.today_credit_count) || 0, amount: Number(d.dashboard?.today_credit_amount) || 0 }
    },
    staleTime: 1000 * 60,
  })
}

export function usePurchasesSummary() {
  const queryClient = useQueryClient()
  const { data: counts, isLoading, isError, error } = useQuery({ queryKey: ['purchases', 'dashboard-counts'], queryFn: () => fetchPurchaseCounts(queryClient), staleTime: 1000 * 60 })
  // the vendor invoice list (every status), the one the Home dashboard and the Purchase Invoices page read; the status table, the monthly chart and today's figures come from it
  const invoices = useVendorInvoices('all', '', undefined, false)

  if (isLoading || invoices.isLoading) {
    return { data: undefined, isError: false, isLoading: true }
  }
  if (isError) {
    return { data: undefined, isError: true, isLoading: false, error }
  }
  if (invoices.isError) {
    return { data: undefined, isError: true, isLoading: false, error: invoices.error }
  }
  if (!counts || !invoices.data) {
    return { data: undefined, isError: true, isLoading: false, error: new Error('Purchases dashboard data unexpectedly missing.') }
  }

  const rows = invoices.data.items
  const today = new Date().toISOString().slice(0, 10)
  const invoiceStatus = purchaseStatusRows(rows)
  const todays = todaysPurchases(rows, today)
  const summary: PurchasesSummary = {
    stats: {
      purchaseInvoices: counts.purchaseInvoices,
      supplierProposals: counts.supplierProposals,
      purchaseOrders: counts.purchaseOrders,
      vendors: counts.vendors,
      asycudaDeclarations: counts.asycudaDeclarations,
      automaticPurchases: counts.automaticPurchases,
    },
    todaysPurchaseAmount: todays.amount,
    todaysInvoiceCount: todays.count,
    unpaidAmount: invoiceStatus[1].amount,
    unpaidCount: invoiceStatus[1].count,
    purchasedPerMonth: purchasedPerMonth(rows, Number(today.slice(0, 4))),
    invoiceStatus,
    topProducts: null,
    topProductsYear: Number(today.slice(0, 4)),
  }

  return { data: summary, isError: false, isLoading: false }
}
