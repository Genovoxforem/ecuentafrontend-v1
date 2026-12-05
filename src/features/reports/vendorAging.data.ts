import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { formatMoney } from '../../utils/format'
import { ROUTES } from '../../routes'
import type { TablePage } from './receivablesClassic.data'

// Vendor Credit Note Aging and Vendor Refund History (Reports > Payables) from compta/resultat/fapi/vendorcreditagereport.php and vendorrefund_history.php (built by the
// backend 30 Nov 2026). Their classic pages compta/resultat/vendorcreditagereport.php and vendorrefund_history.php answer 404 on newecuenta, so both pages showed "This data is
// not available". Both take date_from / date_to (YYYY-MM-DD; without them the current fiscal year) and answer (checked live on newecuenta, 30 Nov 2026: 401 without the key, 200
// with 0 items: the instance holds no supplier invoice or credit note, so no row has been seen):
//   vendorcreditagereport  { period, items: [{ invoice_id, ref, vendor, total_ttc, date, payment_term_days, due_date, days, paid, balance, aging_bucket }], buckets: { "0-30", "31-60",
//                            "61-90", "91-180", "180+" }, totals, currency }: the unpaid supplier invoices, each with the bucket of its days to the due date and the bucket sums.
//   vendorrefund_history   the shape of vendor_creditnote (see vendorCreditNotes.data.ts): the supplier credit notes with what was paid on them.
// The columns are the classic pages' (read on 11 Nov 2026). Aging: No | Ref | Customer | (a hidden Due Date) | 30Days | 30Days | 60Days | 60Days | 180+ Days: the five bucket columns are
// taken in the endpoint's bucket order, the invoice balance sitting in its own bucket's column, and the last row carries the bucket sums. Not verified on real rows. Refund history:
// No | Ref | Customer | Credit Note | Invoice Date | Credit Note Date | Total Amount | Refund Amount | Status; the endpoint's items have no status field, so the Status column is not
// drawn (it is the backend's to add), and Refund Amount is the paid amount. Real classic row (172.16.5.10, 30 Nov 2026): 1 | SI2501-0069 | Pick n Pay | SA2501-0001 | 2025-01-30 |
// 2025-01-02 | 112.39 | -112.39 | paid: the Total Amount is printed positive beside a NEGATIVE Refund Amount, so the total is shown without its sign and the paid amount as the
// endpoint gives it (a credit note's payments are negative); the period filters the SOURCE invoice date (2025-01-30), not the credit note date.

export const AGING_BUCKETS = ['0-30', '31-60', '61-90', '91-180', '180+'] as const
export const AGING_HEADERS = ['No', 'Ref', 'Customer', '30Days', '30Days', '60Days', '60Days', '180+ Days']
export const REFUND_HEADERS = ['No', 'Ref', 'Customer', 'Credit Note', 'Invoice Date', 'Credit Note Date', 'Total Amount', 'Refund Amount']

interface FapiAgingItem {
  invoice_id: number
  ref: string
  vendor: string
  balance: number
  aging_bucket: string
}

interface FapiAging {
  items: FapiAgingItem[]
  buckets?: Record<string, number>
}

interface FapiRefundItem {
  vendor_id: number
  vendor: string
  source_invoice_id: number
  source_invoice_ref: string
  source_invoice_date: string
  credit_id: number
  credit_ref: string
  credit_date: string
  credit_total_ttc: number
  paid: number
}

export function agingPage(d: FapiAging): TablePage {
  const items = d.items ?? []
  return {
    table: {
      headers: AGING_HEADERS,
      rows: items.map((i, n) => [String(n + 1), i.ref, i.vendor, ...AGING_BUCKETS.map((b) => (i.aging_bucket === b ? formatMoney(i.balance) : ''))]),
      links: items.map((i) => [null, ROUTES.vendorInvoiceDetail.replace(':id', String(i.invoice_id)), null, null, null, null, null, null]),
      footers: items.length > 0 ? [['Total', '', '', ...AGING_BUCKETS.map((b) => formatMoney(d.buckets?.[b] ?? 0))]] : [],
    },
    options: {},
  }
}

export function refundHistoryPage(items: FapiRefundItem[]): TablePage {
  return {
    table: {
      headers: REFUND_HEADERS,
      rows: items.map((c, n) => [String(n + 1), c.source_invoice_ref, c.vendor, c.credit_ref, c.source_invoice_date, c.credit_date, formatMoney(Math.abs(c.credit_total_ttc)), formatMoney(c.paid)]),
      links: items.map((c) => [
        null,
        ROUTES.vendorInvoiceDetail.replace(':id', String(c.source_invoice_id)),
        ROUTES.customerDetail.replace(':id', String(c.vendor_id)),
        ROUTES.vendorInvoiceDetail.replace(':id', String(c.credit_id)),
        null,
        null,
        null,
        null,
      ]),
      footers: [],
    },
    options: {},
  }
}

export function useVendorCreditAging(start: string, end: string, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'vendorCreditAging', start, end],
    queryFn: async (): Promise<TablePage> => agingPage(await fapiGet<FapiAging>('/compta/resultat/fapi/vendorcreditagereport.php', { date_from: start, date_to: end })),
    enabled,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

export function useVendorRefundHistory(start: string, end: string, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'vendorRefundHistory', start, end],
    queryFn: async (): Promise<TablePage> => {
      const d = await fapiGet<{ items: FapiRefundItem[] }>('/compta/resultat/fapi/vendorrefund_history.php', { date_from: start, date_to: end })
      return refundHistoryPage(d.items ?? [])
    },
    enabled,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}
