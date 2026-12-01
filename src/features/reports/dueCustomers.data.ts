import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import { ROUTES } from '../../routes'
import type { ClassicOption, TablePage } from './receivablesClassic.data'

// Due Customers of Reports > Receivables, read from compta/facture/fapi/customerduelist.php (built by the backend 26 Nov 2026 from the classic
// compta/facture/customerduelist.php; the classic page is no longer read). Checked live on newecuenta, 26 Nov 2026, GET only, against the classic page for the same
// filters: 2026 gives the same 2 customers (PW Test Customer 28 invoices, 165,532.00 / 124,932.00 / 172,700.00; Walking 52, 49,976.79 / 46,775.00 / 3,007.0629), November the
// same 2 rows (Walking 3 invoices, YTD 288.7931), Third-party (socid=1), Created by (userid=1: Walking 47, 2,999.3471; userid=2: 4, 5.9916; userid=5: none) and Third-party
// type (typent_id=0, 2) the same rows. The totals of the answer are not shown: the classic page prints no total row.
// DIFFERENCE: the Status filter (object_status = 0, 1, 2, 1,2) makes the classic page print NO row at all, while the endpoint filters the invoice count and the YTD sales by
// that status (e.g. Not paid: PW Test Customer 17 invoices, 107,700.00). The page shows what the endpoint answers. Not verified: the Tag/category filter (no customer tag exists
// on newecuenta, the endpoint's parameter for it is unknown: the select is offered disabled, as the classic page shows it with no tag), the supplier mode (no supplier exists).

interface FapiDueCustomer {
  socid: number
  thirdparty: string
  date: string
  invoice_count: number
  invoice_amount: number
  balance_due: number
  ytd_sales: number
}

interface FapiDueCustomers {
  items: FapiDueCustomer[]
  pagination: { pages: number }
}

export interface DueCustomersFilters {
  start: string
  end: string
  customer: string
  type: string
  user: string
  status: string
}

// The classic Status select (customerduelist.php, object_status).
export const DUE_STATUS_OPTIONS: ClassicOption[] = [
  { value: '0', label: 'Draft (needs to be validated)' },
  { value: '1', label: 'Not paid' },
  { value: '2', label: 'Paid' },
  { value: '1,2', label: 'Not paid / Paid' },
  { value: '3', label: 'Abandoned' },
]

const money = (n: number, min: number, max: number) => n.toLocaleString('en-US', { minimumFractionDigits: min, maximumFractionDigits: max })

export async function loadDueCustomers(f: DueCustomersFilters): Promise<TablePage> {
  const ask = (page: number) =>
    fapiGet<FapiDueCustomers>('/compta/facture/fapi/customerduelist.php', {
      mode: 'customer',
      date_from: f.start,
      date_to: f.end,
      socid: f.customer && f.customer !== '-1' ? f.customer : undefined,
      typent_id: f.type || undefined,
      userid: f.user && f.user !== '-1' ? f.user : undefined,
      object_status: f.status || undefined,
      page,
      limit: 200,
    })
  const first = await ask(1)
  const more = await loadRemainingPages(first.pagination.pages, async (page) => (await ask(page)).items)
  const items = [...first.items, ...more.flat()]
  return {
    table: {
      headers: ['Invoice Date', 'Customer Name', 'Number Of Invoices', 'Invoice Amount', 'Balance Due', 'YTD Sales'],
      rows: items.map((c) => [c.date, c.thirdparty, String(c.invoice_count), money(c.invoice_amount, 2, 2), money(c.balance_due, 2, 2), money(c.ytd_sales, 2, 4)]),
      // the classic customer name opens that customer's invoice list (list.php?socid=)
      links: items.map((c) => [null, `${ROUTES.invoiceList}?customerId=${c.socid}`, null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

export function useDueCustomers(f: DueCustomersFilters) {
  return useQuery({ queryKey: ['reports', 'dueCustomers', f], queryFn: () => loadDueCustomers(f), staleTime: 30_000, placeholderData: (prev) => prev })
}
