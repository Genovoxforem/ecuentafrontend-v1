import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchAllPages } from '../../api/fapiRow'
import { formatMoney } from '../../utils/format'
import { ROUTES } from '../../routes'
import type { ClassicOption, ClassicTable } from './receivablesClassic.data'

// Profit Per Product (Reports > Products) from compta/resultat/fapi/profitper_product.php (AN-203, built by the backend 30 Nov 2026). The classic form
// compta/resultat/profitper_product.php (product select, "View Details") is no longer posted. Per required `id` (or `ref`) the endpoint answers
// { product: { id, ref, label }, items: [{ customer, socid, invoice_id, invoice_ref, invoice_date, sold, unit_price_avg, cost_price, selling_price, profit }],
//   totals: { invoices, sold, cost, selling, profit } }.
// Checked on newecuenta on 30 Nov 2026 against the classic page's own form post for product 2 (t001 "Beer"): all 72 rows are equal, cell for cell and in the same order,
// and the sums agree (sold 100, selling 46,541.85, profit 46,541.85).
// The classic table has an odd last row ("Total", then "0(Avg Price)" only); the totals row here is the endpoint's totals, aligned with the columns.

export const PROFIT_PER_PRODUCT_HEADERS = ['Vendor ID', 'Invoice Id', 'Invoice Date', 'Sold', 'Unit price(Avg price)', 'Cost price', 'Selling price', 'Profit($) (selling price - cost price)']

interface FapiProfitItem {
  customer: string
  socid?: number | null
  invoice_id?: number | null
  invoice_ref: string
  invoice_date: string
  sold: number
  unit_price_avg: number
  cost_price: number
  selling_price: number
  profit: number
}

interface FapiProfitPerProduct {
  product?: { id: number; ref: string; label: string }
  items: FapiProfitItem[]
  totals?: { invoices?: number; sold: number; cost: number; selling: number; profit: number }
}

interface FapiProductOption {
  id: number
  ref: string
  label: string
}

export function profitPerProductTable(a: FapiProfitPerProduct): ClassicTable {
  const items = a.items ?? []
  return {
    headers: PROFIT_PER_PRODUCT_HEADERS,
    rows: items.map((i) => [i.customer, i.invoice_ref, i.invoice_date, String(i.sold), formatMoney(i.unit_price_avg), formatMoney(i.cost_price), formatMoney(i.selling_price), formatMoney(i.profit)]),
    links: items.map((i) => [
      i.socid ? ROUTES.customerDetail.replace(':id', String(i.socid)) : null,
      i.invoice_id ? ROUTES.invoiceDetail.replace(':id', String(i.invoice_id)) : null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]),
    footers: a.totals && items.length > 0 ? [['Total', '', '', String(a.totals.sold), '', formatMoney(a.totals.cost), formatMoney(a.totals.selling), formatMoney(a.totals.profit)]] : [],
  }
}

// The classic select lists the products (not the services) by "ref - label".
export function useProfitProducts(enabled = true) {
  return useQuery({
    queryKey: ['reports', 'profitPerProduct', 'products'],
    queryFn: async (): Promise<ClassicOption[]> => {
      const rows = await fetchAllPages<FapiProductOption>((page) => fapiGet('/product/fapi/list.php', { type: 0, limit: 100, page }))
      return rows.map((p) => ({ value: String(p.id), label: p.label ? `${p.ref} - ${p.label}` : p.ref }))
    },
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useProfitPerProduct(id: string) {
  return useQuery({
    queryKey: ['reports', 'profitPerProduct', id],
    queryFn: async () => profitPerProductTable(await fapiGet<FapiProfitPerProduct>('/compta/resultat/fapi/profitper_product.php', { id: Number(id) })),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}

// ---- Profit per Service (compta/resultat/fapi/profitper_service.php, AN-203, built by the backend 30 Nov 2026) -----------------------------------------------------
// Same query with fk_product_type = 1; answers { product: { id, ref, label, is_service }, items: [{ customer, socid, invoice_id, invoice_ref, invoice_date, sold, unit_cost,
// cost_price, selling_price, profit }], totals: { invoices, sold, cost, profit }, currency, basis }. Checked on newecuenta on 30 Nov 2026 for PW-SVC-INST (id 549) against the
// classic page's own form post: the 24 rows are equal in invoice, order, sold, unit price, selling price and profit. Differences, all on the backend side (written in the md):
//   - the classic date cell carries the time ("2026-11-10 13:14:20"), the endpoint has the date only;
//   - the classic cost cell is blank, the endpoint has 0;
//   - `totals.cost` (164,720) is the classic table's SELLING total (classic prints cost 0.00, selling 164,720.00, profit 164,720.00) and there is no `selling`: the footer takes
//     the selling total from `selling` when it exists, otherwise from `cost` (the only figure that equals the classic selling total), and leaves the cost total blank.
export const PROFIT_PER_SERVICE_HEADERS = ['Vendor ID', 'Service Id', 'Invoice Date', 'Sold', 'Unit price', 'Cost price', 'Selling price', 'Profit($) (selling price - cost price)']

interface FapiProfitServiceItem extends Omit<FapiProfitItem, 'unit_price_avg'> {
  unit_cost: number
}

interface FapiProfitPerService {
  items: FapiProfitServiceItem[]
  totals?: { invoices?: number; sold: number; cost?: number; selling?: number; profit: number }
}

export function profitPerServiceTable(a: FapiProfitPerService): ClassicTable {
  const items = a.items ?? []
  const selling = a.totals?.selling ?? a.totals?.cost ?? 0
  return {
    headers: PROFIT_PER_SERVICE_HEADERS,
    rows: items.map((i) => [i.customer, i.invoice_ref, i.invoice_date, String(i.sold), formatMoney(i.unit_cost), formatMoney(i.cost_price), formatMoney(i.selling_price), formatMoney(i.profit)]),
    links: items.map((i) => [
      i.socid ? ROUTES.customerDetail.replace(':id', String(i.socid)) : null,
      i.invoice_id ? ROUTES.invoiceDetail.replace(':id', String(i.invoice_id)) : null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]),
    footers: a.totals && items.length > 0 ? [['Total Profit', '', '', String(a.totals.sold), '', '', formatMoney(selling), formatMoney(a.totals.profit)]] : [],
  }
}

export function useProfitServices(enabled = true) {
  return useQuery({
    queryKey: ['reports', 'profitPerService', 'services'],
    queryFn: async (): Promise<ClassicOption[]> => {
      const rows = await fetchAllPages<FapiProductOption>((page) => fapiGet('/product/fapi/list.php', { type: 1, limit: 100, page }))
      return rows.map((p) => ({ value: String(p.id), label: p.label ? `${p.ref} - ${p.label}` : p.ref }))
    },
    enabled,
    staleTime: 5 * 60_000,
  })
}

export function useProfitPerService(id: string) {
  return useQuery({
    queryKey: ['reports', 'profitPerService', id],
    queryFn: async () => profitPerServiceTable(await fapiGet<FapiProfitPerService>('/compta/resultat/fapi/profitper_service.php', { id: Number(id) })),
    enabled: Boolean(id),
    staleTime: 30_000,
  })
}
