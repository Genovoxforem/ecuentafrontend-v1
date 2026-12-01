import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import { num, usDate } from './reportFormat'

// Key-authenticated replacement for the session-only Customer Report AJAX endpoint.
//   ?action=getdata&thirdparty_type=customer|vendor&datefilter=MM/DD/YYYY - MM/DD/YYYY[&socid=N]
//     -> { items: [{ socid, name, code_client, contract_count, proposal_count, proposal_amount, order_count, order_amount, invoice_count, invoice_amount,
//                    last_invoice_date, total_due, total_vat, expense_count, expense_amount, product_count, ... }], pagination }
//   ?action=getdetails&type=contracts|proposals|orders|invoices|expenses|products&socid=N&datefilter=...
//     -> { items: [{ id, ref, date, amount, sales_by, status, tax }], count, totals }

const URL = '/custom/reports/fapi/monthly_customer_report.php'
const PAGE_LIMIT = 200

export type ThirdPartyKind = 'customer' | 'vendor'
export type DetailKind = 'contracts' | 'proposals' | 'orders' | 'invoices' | 'expenses' | 'products'

export interface CustomerReportRow {
  rowid: number | string
  id?: number | string
  socid?: number | string
  name: string
  code_client: string | null
  contract_count: number
  proposal_count: number
  proposal_amount: number
  order_count: number
  order_amount: number
  invoice_count: number
  invoice_amount: number
  invoice_date: string | null
  total_due: number
  total_vat: number
  expense_count: number
  expense_amount: number
  product_count: number
}

export interface CustomerDetailRow {
  id: number | string
  ref: string
  date: string
  amount: number
  sales_by: string | null
  status: string
  tax: number
}

interface CustomerReportPage<T> {
  items: T[]
  pagination: { pages: number }
}

interface CustomerDetailResponse {
  items: CustomerDetailRow[]
  pagination?: { pages: number }
}

type CustomerReportApiRow = Omit<CustomerReportRow, 'rowid' | 'invoice_date'> & {
  rowid?: number | string
  socid?: number | string
  invoice_date?: string | null
  last_invoice_date?: string | null
}

const datefilter = (start: string, end: string) => `${usDate(start)} - ${usDate(end)}`

function normalizeCustomerReportRow(row: CustomerReportApiRow): CustomerReportRow {
  const rowid = row.rowid ?? row.socid ?? row.id
  if (rowid === undefined || rowid === null) {
    throw new Error('Customer report row is missing its third-party ID.')
  }
  return {
    ...row,
    rowid,
    invoice_date: row.invoice_date ?? row.last_invoice_date ?? null,
  }
}

export async function loadCustomerReport(start: string, end: string, kind: ThirdPartyKind, signal?: AbortSignal): Promise<CustomerReportRow[]> {
  const read = (page: number) =>
    fapiGet<CustomerReportPage<CustomerReportApiRow>>(URL, {
      action: 'getdata',
      thirdparty_type: kind,
      datefilter: datefilter(start, end),
      page,
      limit: PAGE_LIMIT,
    }, signal)
  const first = await read(1)
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await read(page)).items)
  return [...first.items, ...rest.flat()].map(normalizeCustomerReportRow)
}

export async function loadCustomerDetails(socid: number | string, type: DetailKind, start: string, end: string, signal?: AbortSignal): Promise<CustomerDetailRow[]> {
  const read = (page: number) =>
    fapiGet<CustomerDetailResponse>(URL, {
      action: 'getdetails',
      type,
      socid: String(socid),
      datefilter: datefilter(start, end),
      page,
      limit: PAGE_LIMIT,
    }, signal)
  const first = await read(1)
  if (!Array.isArray(first.items)) {
    throw new Error('Customer report details response is missing its items list.')
  }
  if (!first.pagination) return first.items
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await read(page)).items)
  return [...first.items, ...rest.flat()]
}

export function useCustomerReport(start: string, end: string, kind: ThirdPartyKind) {
  return useQuery({ queryKey: ['reports', 'monthlyCustomer', start, end, kind], queryFn: ({ signal }) => loadCustomerReport(start, end, kind, signal), staleTime: 60_000, retry: false })
}

export function useCustomerDetails(socid: number | string | null, type: DetailKind, start: string, end: string) {
  return useQuery({
    queryKey: ['reports', 'monthlyCustomer', 'details', socid, type, start, end],
    queryFn: ({ signal }) => {
      if (socid === null) throw new Error('Select a customer or vendor before loading details.')
      return loadCustomerDetails(socid, type, start, end, signal)
    },
    enabled: socid !== null,
    staleTime: 60_000,
    retry: false,
  })
}

export interface CustomerReportTotals {
  proposalAmount: number
  proposalCount: number
  contractCount: number
  orderAmount: number
  orderCount: number
  salesAmount: number
  salesCount: number
  dueAmount: number
  vatAmount: number
  expenseAmount: number
  expenseCount: number
}

// The five summary cards of the classic page: plain sums over the rows it shows.
export function customerReportTotals(rows: CustomerReportRow[]): CustomerReportTotals {
  const t: CustomerReportTotals = { proposalAmount: 0, proposalCount: 0, contractCount: 0, orderAmount: 0, orderCount: 0, salesAmount: 0, salesCount: 0, dueAmount: 0, vatAmount: 0, expenseAmount: 0, expenseCount: 0 }
  for (const r of rows) {
    t.proposalAmount += num(r.proposal_amount)
    t.proposalCount += Math.trunc(num(r.proposal_count))
    t.contractCount += Math.trunc(num(r.contract_count))
    t.orderAmount += num(r.order_amount)
    t.orderCount += Math.trunc(num(r.order_count))
    t.salesAmount += num(r.invoice_amount)
    t.salesCount += Math.trunc(num(r.invoice_count))
    t.dueAmount += num(r.total_due)
    t.vatAmount += num(r.total_vat)
    t.expenseAmount += num(r.expense_amount)
    t.expenseCount += Math.trunc(num(r.expense_count))
  }
  return t
}
