import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import { ROUTES } from '../../routes'
import type { ClassicOption, TablePage } from './receivablesClassic.data'

// Aging Summary and Aging Details of Reports > Receivables, read from compta/resultat/fapi/aging_summary.php and aging_details.php (built by the backend 25 Nov 2026
// from the classic aging_summary.php / aging_details.php queries; the classic pages are no longer read). Checked live on newecuenta, 26 Nov 2026, GET only, against the
// classic pages for the same filters:
//   Summary: 75 / 75 invoices (01/01/2020 - today), 58 / 58 for user_cret=1, 17 / 17 for user_cret=30, 17 / 17 for November and 57 / 57 for October; every row equal (customer,
//   transaction, date, age, amount, balance) and the totals 171,707.00 / 124,926.90, 46,775.00 / 46,708.90 and 124,932.00 / 78,218.00 equal. The endpoint answers ordered by
//   customer name, the classic page by invoice id: the rows are sorted by invoice id here and numbered like the classic "No" column.
//   Details: the same 2 customers and buckets with Convert to Base ticked (Walking 164.80) and unticked (Walking 166.80), for the default period, a month and a customer.
// The endpoint has `convert_to_base` default 1 where the classic page opens unticked: the page always sends it. The classic Details page prints no total row, so none is shown.
// The chosen customer is sent as socid (the parameter the 28 Nov changelog names) and as user_cret (the one checked live on 26 Nov).
// The customer select is the customer list (customer_report.php): the classic select adds the customer type / code / TPIN to each name, the page shows the name.

interface FapiAgingInvoice {
  invoice_id: number
  ref: string
  socid: number
  customer: string
  date: string
  age_days: number
  total_ttc: number
  balance: number
}

interface FapiAgingSummary {
  items: FapiAgingInvoice[]
  totals: { count: number; total_amount: number; total_balance: number }
  pagination: { page: number; limit: number; total: number; pages: number }
}

interface FapiAgingDetails {
  items: Array<{ socid: number; customer: string; currency: string; d120plus: number; d90: number; d60: number; d30: number; current: number; total_due: number }>
}

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const LIMIT = 200

export async function loadAgingSummary(start: string, end: string, customer: string): Promise<TablePage> {
  const ask = (page: number) => fapiGet<FapiAgingSummary>('/compta/resultat/fapi/aging_summary.php', { date_from: start, date_to: end, user_cret: customer || undefined, socid: customer || undefined, limit: LIMIT, page })
  const first = await ask(1)
  const more = await loadRemainingPages(first.pagination.pages, async (page) => (await ask(page)).items)
  const items = [...first.items, ...more.flat()].sort((a, b) => a.invoice_id - b.invoice_id)
  return {
    table: {
      headers: ['No', 'Customer Name', 'Transaction', 'Date', 'Age(Days)', 'Amount', 'Balance Due'],
      rows: items.map((x, i) => [String(i + 1), x.customer, x.ref, x.date, `${x.age_days} d`, money(x.total_ttc), money(x.balance)]),
      links: items.map((x) => [null, null, ROUTES.invoiceDetail.replace(':id', String(x.invoice_id)), null, null, null, null]),
      footers: [['Total', '', '', '', '', money(first.totals.total_amount), money(first.totals.total_balance)]],
    },
    options: {},
  }
}

export async function loadAgingDetails(start: string, end: string, customer: string, convertToBase: boolean): Promise<TablePage> {
  const d = await fapiGet<FapiAgingDetails>('/compta/resultat/fapi/aging_details.php', { date_from: start, date_to: end, user_cret: customer || undefined, socid: customer || undefined, convert_to_base: convertToBase ? 1 : 0 })
  const cur = (n: number, c: string) => `${money(n)} ${c}`
  return {
    table: {
      headers: ['Name', '120+ Days', '90 Days', '60 Days', '30 Days', 'Current', 'Total Due'],
      rows: d.items.map((x) => [`${x.customer} (${x.currency})`, cur(x.d120plus, x.currency), cur(x.d90, x.currency), cur(x.d60, x.currency), cur(x.d30, x.currency), cur(x.current, x.currency), cur(x.total_due, x.currency)]),
      links: d.items.map(() => [null, null, null, null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

export function useAgingSummary(start: string, end: string, customer: string) {
  return useQuery({ queryKey: ['reports', 'aging', 'summary', start, end, customer], queryFn: () => loadAgingSummary(start, end, customer), staleTime: 30_000, placeholderData: (prev) => prev })
}

export function useAgingDetails(start: string, end: string, customer: string, convertToBase: boolean) {
  return useQuery({ queryKey: ['reports', 'aging', 'details', start, end, customer, convertToBase], queryFn: () => loadAgingDetails(start, end, customer, convertToBase), staleTime: 30_000, placeholderData: (prev) => prev })
}

// The customers of the "Customer" select (value = customer id, which the endpoints take as user_cret).
export function useAgingCustomers() {
  return useQuery({
    queryKey: ['reports', 'aging', 'customers'],
    queryFn: async (): Promise<ClassicOption[]> => {
      const d = await fapiGet<{ items: Array<{ socid: number; name: string }> }>('/compta/resultat/fapi/customer_report.php', {})
      return d.items.map((c) => ({ value: String(c.socid), label: c.name }))
    },
    staleTime: 10 * 60_000,
  })
}
