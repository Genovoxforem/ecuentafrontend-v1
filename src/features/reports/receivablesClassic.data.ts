import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { ROUTES } from '../../routes'
import { fmt } from './reportFormat'

// Shared pieces of the Receivables reports. Credit Note Aging, Proposal List and Sales Order Details read fapi since 3 Dec 2026 (fapiTable below);
// the classic-page table readers were removed on 7 Dec 2026 (nothing read a classic report page any more).

export interface ClassicOption {
  value: string
  label: string
}

export interface ClassicTable {
  headers: string[]
  rows: string[][]
  // The React page each cell of a row links to (null = plain text): the classic link of the cell, resolved to a page this app has (never a backend URL).
  links?: Array<Array<string | null>>
  // Total rows (a tr of th cells under the header, or tr.liste_total), cells aligned with the headers.
  footers: string[][]
}

// Options of a classic select without its blank / "all" entries (the select adds its own blank option).
export function choices(options: ClassicOption[] | undefined, skip: string[] = ['']): ClassicOption[] {
  return (options ?? []).filter((o) => !skip.includes(o.value) && o.label !== '')
}

// ---- fapi report tables (API #453-#456, 3 Dec 2026) ----------------------------------------------------------------------------------------------
// Credit Note Aging, Proposal List, Sales Order Details (and the Payables Purchase Order List) read key-authenticated fapi that answer
// {period, currency, filters, columns[{key,label}], items[{...}], totals{count, <column key>: sum}, pagination (200 a page), options}: the classic columns
// in the classic order. The cells are printed as text: amounts with two decimals, booleans Yes / No, linked documents (invoices, shipments, receptions)
// as their refs; the ref and third-party cells link to the React pages. The total row puts each total under its column.

export interface TablePage {
  table: ClassicTable
  options: Record<string, ClassicOption[]>
}

export interface FapiReportTable {
  columns: Array<{ key: string; label: string }>
  items: Array<Record<string, unknown>>
  totals?: Record<string, unknown> | null
  pagination?: { page: number; limit: number; total: number; pages: number } | null
  options?: Record<string, Array<{ id?: number | string; value?: number | string; label: string }>>
}

const MONEY_KEY = /^(total_|amount|paid|remain|ship_charges|price)/

function fapiCell(key: string, v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? String((x as { ref?: unknown }).ref ?? (x as { label?: unknown }).label ?? '') : String(x))).filter(Boolean).join(', ')
  if (typeof v === 'number') return MONEY_KEY.test(key) ? fmt(v) : String(v)
  return String(v)
}

export type RowLinker = (key: string, item: Record<string, unknown>) => string | null

export function fapiTable(d: FapiReportTable, link: RowLinker = () => null): ClassicTable {
  const keys = d.columns.map((c) => c.key)
  const rows = d.items.map((it) => keys.map((k) => fapiCell(k, it[k])))
  const links = d.items.map((it) => keys.map((k) => link(k, it)))
  const footers: string[][] = []
  if (d.totals && d.items.length > 0) {
    const t = d.totals
    footers.push(keys.map((k, i) => (i === 0 ? 'Total' : k in t ? fapiCell(k, t[k]) : '')))
  }
  return { headers: d.columns.map((c) => c.label), rows, links, footers }
}

export function fapiOptions(list: Array<{ id?: number | string; value?: number | string; label: string }> | undefined): ClassicOption[] {
  return (list ?? []).map((o) => ({ value: String(o.id ?? o.value ?? ''), label: o.label }))
}

// Every page of a fapi report table (200 rows a page, up to 20 pages), joined.
export async function loadFapiReport<T extends FapiReportTable>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
  const first = await fapiGet<T>(path, { ...params, page: 1 })
  const pages = Math.min(first.pagination?.pages ?? 1, 20)
  for (let page = 2; page <= pages; page++) first.items.push(...(await fapiGet<T>(path, { ...params, page })).items)
  return first
}

const idOf = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v))

// The ref cell to the document's React page, the third-party cell to the customer's.
export function docLinker(route: string): RowLinker {
  return (key, it) => {
    if (key === 'ref' && idOf(it.id)) return route.replace(':id', String(it.id))
    if (key === 'third_party' && idOf(it.socid)) return ROUTES.customerDetail.replace(':id', String(it.socid))
    return null
  }
}

function fapiReportQuery<T>(key: string, path: string, params: Record<string, string | number | undefined>, map: (d: FapiReportTable) => T) {
  return {
    queryKey: ['reports', 'fapiTable', key, params],
    queryFn: async () => map(await loadFapiReport(path, params)),
    staleTime: 30_000,
    placeholderData: <P,>(prev: P) => prev,
  }
}

// ---- Credit Note Aging Report: compta/resultat/fapi/creditnote_agingreport.php (API #453; the classic page was deleted, 404 since 25 Nov) ---------------

export function useCreditNoteAging(start: string, end: string) {
  return useQuery(
    fapiReportQuery('creditNoteAging', '/compta/resultat/fapi/creditnote_agingreport.php', { date_from: start, date_to: end }, (d): TablePage => ({
      table: fapiTable(d, docLinker(ROUTES.invoiceDetail)),
      options: {},
    })),
  )
}

// ---- Combined Commission Report (and detailed): read from compta/resultat/fapi/commissionreport.php and commission_det_report.php, see commissionReports.data.ts ----------------

export type CommissionBlock =
  | { kind: 'title'; text: string }
  | { kind: 'section'; text: string }
  | { kind: 'header'; cells: string[] }
  | { kind: 'row'; cells: string[] }
  | { kind: 'total'; cells: string[] }
  | { kind: 'grand'; cells: string[] }

// ---- Due Customers: read from compta/facture/fapi/customerduelist.php, see dueCustomers.data.ts ------------------------------------------------------------------

// ---- Customer Report: read from compta/resultat/fapi/customer_report.php, see partyReports.data.ts ------------------------------------------------------------------

// ---- Customer aging: read from compta/resultat/fapi/aging_summary.php and aging_details.php, see agingReports.data.ts ------------------------------------------------

// ---- Proposal List and Sales Order List --------------------------------------------------------------------------------------------------------------

export interface ListingFilters {
  start: string
  end: string
  salesRep: string
  user: string
  productCategory: string
  customerCategory: string
}

export interface ListingPage extends TablePage {
  options: { salesReps: ClassicOption[]; users: ClassicOption[]; productCategories: ClassicOption[]; customerCategories: ClassicOption[] } & Record<string, ClassicOption[]>
}

// The filters as the fapi takes them (an "all" choice is left out).
export function listingFapiParams(f: ListingFilters): Record<string, string | undefined> {
  const pick = (v: string, all: string[]) => (all.includes(v) ? undefined : v)
  return {
    date_from: f.start,
    date_to: f.end,
    sales_rep: pick(f.salesRep, ['', '0']),
    user: pick(f.user, ['', '-1']),
    product_category: pick(f.productCategory, ['', '0', '-1']),
    customer_category: pick(f.customerCategory, ['', '0']),
  }
}

function listingPage(d: FapiReportTable, route: string): ListingPage {
  const o = d.options ?? {}
  return {
    table: fapiTable(d, docLinker(route)),
    options: { salesReps: fapiOptions(o.sales_reps), users: fapiOptions(o.users), productCategories: fapiOptions(o.product_categories), customerCategories: fapiOptions(o.customer_categories) },
  }
}

// Proposal List: comm/propal/fapi/proposalreport.php (API #454). Sales Order Details: commande/fapi/listreport.php (API #455).
export function useProposalList(f: ListingFilters) {
  return useQuery(fapiReportQuery('proposalList', '/comm/propal/fapi/proposalreport.php', listingFapiParams(f), (d) => listingPage(d, ROUTES.quotationDetail)))
}

export function useSalesOrderListClassic(f: ListingFilters) {
  return useQuery(fapiReportQuery('salesOrderList', '/commande/fapi/listreport.php', listingFapiParams(f), (d) => listingPage(d, ROUTES.orderDetail)))
}
