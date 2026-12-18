import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// "Best selling products" and "Profit per product" of the Reports Center, as the redesigned live pages (compta/resultat/best_product.php and
// profitper_product.php, 16 Dec 2026). Live lists every sold product on one page; the JSON has no such list for the profit, so the rows are joined from:
//   compta/resultat/fapi/best_product.php      one row per sold product: qty_sold, total_ht, total_ttc, stock, invoice_count (= the invoice LINES: live prints
//                                              "73 Uncosted Line(S)" for Beer whose invoice_count is 73)
//   compta/resultat/fapi/profitper_product.php one call per product (?id=): one row per invoice (invoice ref / date / customer / qty / selling / cost / profit)
//                                              and totals.invoices (the invoice count live prints) and totals.cost.
// Checked against live on 16 Dec 2026 (11 products): Beer 72 invoices / qty 101 / selling 46,536.85 / avg 460.76; total 92 invoices (distinct over all
// products) / 129 / 50,033.35; revenue excl. tax 45,063.23; every cost 0.00.
// Not in the JSON: the period / category / customer / sales rep / status filters of both live pages (best_product.php takes none), the unit price,
// unit cost and status of an invoice line (profitper_product.php groups per invoice), and amounts excl. tax per invoice (its selling is incl. tax).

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
  docs: ProductSaleDoc[]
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
  items: Array<{ customer: string; socid: number; invoice_id: number; invoice_ref: string; invoice_date: string; sold: number; cost_price: number; selling_price: number; profit: number }>
  totals: { invoices: number; cost: number }
}

const n = (v: unknown) => Number(v) || 0

export async function loadProductSales(): Promise<ProductSales> {
  const best = await fapiGet<FapiBest>('/compta/resultat/fapi/best_product.php', {})
  const products: ProductSale[] = []
  // a few products at a time: one profitper_product.php call per sold product
  for (let i = 0; i < best.items.length; i += 6) {
    const chunk = best.items.slice(i, i + 6)
    const answers = await Promise.all(chunk.map((p) => fapiGet<FapiProfit>('/compta/resultat/fapi/profitper_product.php', { id: p.product_id })))
    chunk.forEach((p, k) => {
      const d = answers[k]
      products.push({
        id: p.product_id,
        ref: p.ref,
        label: p.label,
        stock: p.stock,
        qty: n(p.qty_sold),
        lines: n(p.invoice_count),
        invoices: n(d.totals.invoices),
        ht: n(p.total_ht),
        ttc: n(p.total_ttc),
        cost: n(d.totals.cost),
        docs: d.items.map((it) => ({
          invoiceId: n(it.invoice_id),
          invoiceRef: it.invoice_ref,
          date: it.invoice_date,
          customer: it.customer,
          customerId: n(it.socid),
          qty: n(it.sold),
          selling: n(it.selling_price),
          cost: n(it.cost_price),
          profit: n(it.profit),
        })),
      })
    })
  }
  const invoiceCount = new Set(products.flatMap((p) => p.docs.map((d) => d.invoiceId))).size
  return { products, invoiceCount, currency: best.currency ?? 'ZMW' }
}

export function useProductSales() {
  return useQuery({ queryKey: ['reports', 'productSales'], queryFn: loadProductSales, staleTime: 60_000 })
}

// The live star rating of a rank (16 Dec 2026, 11 products: 5 5 5 4 4 3 3 2 2 1 1).
export const stars = (index: number, count: number) => Math.max(1, Math.ceil((5 * (count - index)) / Math.max(count, 1)))
