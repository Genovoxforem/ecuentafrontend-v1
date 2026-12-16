import type { VendorInvoiceRow } from '../vendorInvoices/vendorInvoices.queries'
import { invoicedPerMonth, type InvoicedPerMonth, type InvoiceStatusRow } from '../billing/billing.queries'

// What the Purchases dashboard draws, worked out from the vendor invoice list (fourn/facture/fapi/list.php, view=all) the way the Sales dashboard
// works out its status table and monthly chart from the customer invoice list. Checked live on newecuenta on 9 Dec 2026 against the classic
// page, but that entity has no vendor invoices, so only the all-zero case is confirmed; the rules below are not yet confirmed on real rows.
type Row = Pick<VendorInvoiceRow, 'statusCode' | 'amountTtc' | 'invoiceDate'>

const round = (n: number) => Math.round(n * 100) / 100

// The classic page names the four statuses Draft / Started / Paid / Closed (list.php?statut=0..3).
const STATUS_NAMES = ['Draft', 'Started', 'Paid', 'Closed']

export function purchaseStatusRows(rows: Row[]): InvoiceStatusRow[] {
  const buckets = STATUS_NAMES.map(() => ({ count: 0, amount: 0 }))
  for (const r of rows) {
    const b = buckets[r.statusCode] ?? buckets[3]
    b.count += 1
    b.amount += r.amountTtc
  }
  return STATUS_NAMES.map((status, i) => ({ status, count: buckets[i].count, amount: round(buckets[i].amount) }))
}

// "Purchased per month": the classic empty text says "Validated and paid supplier invoices of 2025 and 2026", so the started (validated, unpaid) and paid ones.
export function purchasedPerMonth(rows: Row[], year: number): InvoicedPerMonth {
  return invoicedPerMonth(
    rows.filter((r) => (r.statusCode === 1 || r.statusCode === 2) && r.invoiceDate).map((r) => ({ month: String(r.invoiceDate).slice(0, 7), amount: r.amountTtc })),
    year,
  )
}

// "Today's purchases": the validated documents dated today.
export function todaysPurchases(rows: Row[], today: string): { amount: number; count: number } {
  const todays = rows.filter((r) => r.statusCode !== 0 && r.invoiceDate === today)
  return { amount: round(todays.reduce((sum, r) => sum + r.amountTtc, 0)), count: todays.length }
}
