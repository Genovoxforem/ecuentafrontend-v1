import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchAllPages } from '../../api/fapiRow'

// "Best selling products" and "Profit per product" of the Reports Center, as the redesigned live pages (compta/resultat/best_product.php and
// profitper_product.php, 16 Dec 2026). Live lists every sold product on one page; the JSON has no such list for the profit, so the rows are joined from:
//   compta/resultat/fapi/best_product.php      one row per sold product: qty_sold, total_ht, total_ttc, stock, invoice_count (= the invoice LINES: live prints
//                                              "73 Uncosted Line(S)" for Beer whose invoice_count is 73)
//   compta/resultat/fapi/profitper_product.php one call per product (?id=): one row per invoice (invoice ref / date / customer / qty / selling / cost / profit)
//                                              and totals.invoices (the invoice count live prints) and totals.cost.
// Checked against live on 16 Dec 2026 (11 products): Beer 72 invoices / qty 101 / selling 46,536.85 / avg 460.76; total 92 invoices (distinct over all
// products) / 129 / 50,033.35; revenue excl. tax 45,063.23; every cost 0.00.
// Not in the JSON: the period / category / customer / sales rep / status filters of both live pages (best_product.php takes none), and amounts excl.
// tax per invoice (its selling is incl. tax). Round 20 (BUG-245): each invoice row of ?id= carries lines_detail[] {line_id, qty, unit_price, unit_cost,
// selling, cost, profit, status}, the rows of the live Lines dialog (read 28 Dec 2026: product 2, 81 invoices, 82 lines).
// BUG-262 (round 20): the page took 11-16 s because it made one profitper_product.php call per product. Now two calls fill the list: best_product.php
// (every product) and profitper_product.php without an id (one row per product with invoices, cost and uncosted lines; 14 products on newecuenta,
// 28 Dec 2026). The per-invoice rows are read only when a product is opened (useProductSaleDocs, ?id=).

export interface ProductSaleLine {
  lineId: number
  qty: number
  unitPrice: number
  unitCost: number
  selling: number
  cost: number
  profit: number
  status: string
}

export interface ProductSaleDoc {
  invoiceId: number
  invoiceRef: string
  date: string
  customer: string
  customerId: number
  qty: number
  selling: number
  cost: number
  profit: number
  lines: ProductSaleLine[]
}

export interface ProductSale {
  id: number
  ref: string
  label: string
  stock: number | null
  qty: number
  lines: number
  invoices: number
  ht: number
  ttc: number
  cost: number
}

export interface ProductSales {
  products: ProductSale[]
  // distinct invoices over all products (live's total row)
  invoiceCount: number
  currency: string
}

interface FapiBest {
  items: Array<{ product_id: number; ref: string; label: string; invoice_count: number; qty_sold: number; total_ht: number; total_ttc: number; stock: number | null }>
  currency?: string
}

interface FapiProfit {
  items: Array<{
    customer: string
    socid: number
    invoice_id: number
    invoice_ref: string
    invoice_date: string
    sold: number
    cost_price: number
    selling_price: number
    profit: number
    lines_detail?: Array<{ line_id: number; qty: number; unit_price: number; unit_cost: number; selling: number; cost: number; profit: number; status: string }>
  }>
  totals: { invoices: number; cost: number }
}

// profitper_product.php without an id: one row per sold product
interface FapiProfitList {
  items: Array<{ id: number; invoices: number; cost: number; uncosted?: number }>
  totals?: { invoices?: number }
}

const n = (v: unknown) => Number(v) || 0

export async function loadProductSales(): Promise<ProductSales> {
  let currency = ''
  const [bestItems, profit] = await Promise.all([
    fetchAllPages<FapiBest['items'][number]>(async (page) => {
      const d = await fapiGet<FapiBest & { pagination?: { pages?: number } }>('/compta/resultat/fapi/best_product.php', { page, limit: 200 })
      currency ||= d.currency ?? ''
      return d
    }),
    fapiGet<FapiProfitList>('/compta/resultat/fapi/profitper_product.php', { limit: 500 }),
  ])
  const byId = new Map(profit.items.map((r) => [n(r.id), r]))
  const products: ProductSale[] = bestItems.map((p) => {
    const d = byId.get(n(p.product_id))
    return {
      id: p.product_id,
      ref: p.ref,
      label: p.label,
      stock: p.stock,
      qty: n(p.qty_sold),
      // the uncosted lines live prints ("82 Uncosted Line(S)"): profitper_product.php's own count, else the invoice lines of best_product.php
      lines: d?.uncosted != null ? n(d.uncosted) : n(p.invoice_count),
      invoices: n(d?.invoices),
      ht: n(p.total_ht),
      ttc: n(p.total_ttc),
      cost: n(d?.cost),
    }
  })
  // distinct invoices over all products (live's total row)
  return { products, invoiceCount: n(profit.totals?.invoices), currency: currency || 'ZMW' }
}

export function useProductSales() {
  return useQuery({ queryKey: ['reports', 'productSales'], queryFn: loadProductSales, staleTime: 60_000 })
}

// The invoices of one product (profitper_product.php?id=), read when the product is opened.
export function useProductSaleDocs(id: number | null) {
  return useQuery({
    queryKey: ['reports', 'productSales', 'docs', id],
    queryFn: async (): Promise<ProductSaleDoc[]> => {
      const d = await fapiGet<FapiProfit>('/compta/resultat/fapi/profitper_product.php', { id: id ?? undefined })
      return d.items.map((it) => ({
        invoiceId: n(it.invoice_id),
        invoiceRef: it.invoice_ref,
        date: it.invoice_date,
        customer: it.customer,
        customerId: n(it.socid),
        qty: n(it.sold),
        selling: n(it.selling_price),
        cost: n(it.cost_price),
        profit: n(it.profit),
        lines: (it.lines_detail ?? []).map((l) => ({
          lineId: n(l.line_id),
          qty: n(l.qty),
          unitPrice: n(l.unit_price),
          unitCost: n(l.unit_cost),
          selling: n(l.selling),
          cost: n(l.cost),
          profit: n(l.profit),
          status: l.status ?? '',
        })),
      }))
    },
    enabled: id != null,
    staleTime: 60_000,
  })
}

// The live star rating of a rank (16 Dec 2026, 11 products: 5 5 5 4 4 3 3 2 2 1 1).
export const stars = (index: number, count: number) => Math.max(1, Math.ceil((5 * (count - index)) / Math.max(count, 1)))
