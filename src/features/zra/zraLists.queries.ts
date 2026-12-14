import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { rowFromFapi } from '../vendorInvoices/vendorInvoices.queries'
import type { LegacyTooltip } from '../../shared/legacyTooltip'
import type { AutomaticPurchaseRow } from './automaticPurchaseParser'
import { formatMoney } from '../../utils/format'
import { loadRemainingPages } from '../../api/paging'
import { matchesDue, matchesInvoiceTab } from './invoiceListFilters'

// There is no /api/zra/ on the active backend (it 404s entirely); each list
// below reads its own backend source — see each hook's own comment.

interface ListParams {
  page: number
  perPage: number
  search?: string
}

// custom/zra/fapi/purchases.php (ZRA-AP, 9 Dec 2026) — the "ZRA Purchases" page's source, replacing the classic custom/zra/getpurchases_ajax.php POST (HTML cells
// read by position): llx_zrapurchases WHERE purchasestatus='0' ("not yet actioned"). Answer {columns, items, total, filtered, pagination}; page / limit / search are
// accepted. Checked live on newecuenta, 9 Dec 2026: 200 with 0 rows, and the 5 column keys invoice_no, supplier_name, receipt_type_code, confirmation_date,
// total_amount. NOT VERIFIED: the row fields beyond those 5 (sale date, item count, TPIN, branch, payment type, remark, taxable / tax amount, id) are read under the
// names the classic cells print (snake_case) because no row exists to compare, and whether `search` filters; the old reader (automaticPurchaseParser.ts) is kept
// until a row has been compared.
export type { AutomaticPurchaseRow } from './automaticPurchaseParser'
interface FapiPurchaseRow {
  id?: number | string
  invoice_no?: string
  sale_date?: string
  item_count?: number | string
  supplier_name?: string
  supplier_tpin?: string
  supplier_branch?: string
  receipt_type_code?: string
  payment_type_code?: string
  confirmation_date?: string
  remark?: string
  total_amount?: number | string
  taxable_amount?: number | string
  tax_amount?: number | string
}
function toAutomaticPurchaseRow(r: FapiPurchaseRow): AutomaticPurchaseRow {
  return {
    id: r.id != null && r.id !== '' ? Number(r.id) : null,
    invoiceNo: r.invoice_no ?? '',
    saleDate: r.sale_date ?? '',
    itemCount: Number(r.item_count) || 0,
    supplierName: r.supplier_name ?? '',
    supplierTpin: r.supplier_tpin ?? '',
    supplierBranch: r.supplier_branch ?? '',
    receiptTypeCode: r.receipt_type_code ?? '',
    paymentTypeCode: r.payment_type_code ?? '',
    confirmationDate: r.confirmation_date ?? '',
    remark: r.remark ?? '',
    totalAmount: Number(r.total_amount) || 0,
    taxableAmount: Number(r.taxable_amount) || 0,
    taxAmount: Number(r.tax_amount) || 0,
  }
}
export function useAutomaticPurchaseList(params: ListParams) {
  return useQuery({
    queryKey: ['zra', 'purchases', params],
    queryFn: async () => {
      const d = await fapiGet<{ items?: FapiPurchaseRow[]; total?: number; filtered?: number; pagination?: { total?: number } }>('/custom/zra/fapi/purchases.php', {
        page: params.page,
        limit: params.perPage,
        search: params.search || undefined,
      })
      // `total` ignores the search; the pager needs the filtered count.
      return { items: (d.items ?? []).map(toAutomaticPurchaseRow), total: Number(d.filtered ?? d.pagination?.total ?? d.total) || 0 }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

// fourn/facture/fapi/list.php?status=zra_pending ("ZRA failed or not yet sent": the classic invtype=pending filter, zra_upload_error != '000' or empty).
// Rows go through the same mapper the Vendor Invoices list uses (vendorInvoices.queries.ts). Live check, 7 Dec 2026: the endpoint answers 200 on newecuenta and
// whtest with 0 rows (the classic filter also lists 0), so the row fields come from that shared mapper and were not compared with a live row.
export interface PendingPurchaseInvoiceRow {
  id: number | null
  ref: string
  refVendor: string | null
  invoiceDate: string
  dueDate: string | null
  thirdParty: string
  thirdPartyAlias: string | null
  paymentType: string | null
  amountExclTax: number
  vat: number
  amountInclTax: number
  status: string
  zraSucceeded: boolean
  zraStatusMessage: string
}
// The classic page (fourn/facture/js/pending-list.js, newecuenta 11 Dec 2026) adds status tabs, a "ZRA: all / Succeeded / Not succeeded" choice (Succeeded
// replaces the pending filter), a due-date choice, an invoice date range and four cards (Pending, Suppliers, Total TTC, Draft / Validated) over the filtered set.
// The fapi filters status, search and the date range; tabs and due dates are filtered here over every page (500 a page). NOT VERIFIED on a row: newecuenta has
// no vendor invoice at all (0 rows on the classic page and the fapi, 11 Dec 2026).
export interface PendingPurchaseParams extends ListParams {
  status?: string
  // the classic sortable columns: Ref, Invoice Date, Amount (incl. tax); none = the fapi order (Invoice Date ↓)
  sort?: 'ref' | 'date' | 'amount'
  dir?: 'asc' | 'desc'
  zra?: string
  due?: string
  from?: string
  to?: string
}

export interface PendingPurchaseKpis {
  count: number
  suppliers: number
  totalTtc: number
  draft: number
  validated: number
}

const tsOfDay = (d: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? '')
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() / 1000 : null
}

export function usePendingPurchasesList(params: PendingPurchaseParams) {
  return useQuery({
    queryKey: ['zra', 'pending-purchases', params],
    queryFn: async (): Promise<{ items: PendingPurchaseInvoiceRow[]; total: number; kpis: PendingPurchaseKpis }> => {
      const base = {
        view: 'all',
        status: params.zra === '6' ? 'zra_ok' : 'zra_pending',
        search: params.search || undefined,
        date_from: params.from || undefined,
        date_to: params.to || undefined,
        sort: 'date',
        direction: 'desc',
      }
      const first = await fapiGet<{ items?: unknown[]; pages?: number }>('/fourn/facture/fapi/list.php', { ...base, page: 1, limit: 500 })
      const rest = await loadRemainingPages(Number(first.pages) || 1, async (page) => (await fapiGet<{ items?: unknown[] }>('/fourn/facture/fapi/list.php', { ...base, page, limit: 500 })).items ?? [])
      const kept = [...(first.items ?? []), ...rest.flat()]
        .map(rowFromFapi)
        .filter((r) => matchesInvoiceTab(params.status ?? '', { status: r.statusCode, paid: r.paye, docType: null }) && matchesDue(params.due ?? '', tsOfDay(r.dueDate)))
      const items: PendingPurchaseInvoiceRow[] = kept.map((r) => ({
        id: r.id,
        ref: r.ref,
        refVendor: r.refSupplier,
        invoiceDate: r.invoiceDate ?? '',
        dueDate: r.dueDate || null,
        thirdParty: r.thirdPartyName ?? '',
        thirdPartyAlias: r.thirdPartySubtitle || null,
        paymentType: r.paymentTypeLabel,
        amountExclTax: r.amountHt,
        vat: r.amountVat,
        amountInclTax: r.amountTtc,
        status: r.statusLabel,
        zraSucceeded: /success/i.test(r.zraStatus ?? ''),
        zraStatusMessage: r.zraStatus ?? '',
      }))
      if (params.sort) {
        const key = (r: PendingPurchaseInvoiceRow): string | number => (params.sort === 'ref' ? r.ref : params.sort === 'amount' ? r.amountInclTax : r.invoiceDate)
        const sign = params.dir === 'asc' ? 1 : -1
        items.sort((x, y) => {
          const a = key(x)
          const b = key(y)
          return (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true })) * sign
        })
      }
      const kpis = {
        count: kept.length,
        suppliers: new Set(kept.map((r) => r.thirdPartyId ?? r.thirdPartyName)).size,
        totalTtc: Math.round(kept.reduce((sum, r) => sum + r.amountTtc, 0) * 100) / 100,
        draft: kept.filter((r) => r.statusCode === 0).length,
        validated: kept.filter((r) => r.statusCode === 1).length,
      }
      return { items: items.slice((params.page - 1) * params.perPage, params.page * params.perPage), total: items.length, kpis }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

export interface FapiSalesItem {
  id: number
  ref: string
  ref_client?: string | null
  type_label?: string | null
  customer?: {
    id?: number
    name?: string
    tpin?: string
  } | null
  total_ht?: number | string
  total_ttc?: number | string
  type?: number
  invoice_status?: number
  paid?: number
  due_date?: number | string | null
  city?: string | null
  payment_type?: string | null
  payment_terms?: string | null
  author?: string | null
  date?: string | number | null
  date_invoice?: string | number | null
  invoice_date?: string | number | null
  status_label?: string | null
  currency?: string | null
  // fapi round 14 (11 Dec 2026): the classic Invoice No and Balance due columns
  invoice_no?: string | null
  paid_amount?: number | string | null
  balance_due?: number | string | null
  zra?: {
    code?: string | number | null
    state?: string | null
    // the gateway's message ("It is succeeded", "Request parameter error: ...")
    status?: string | null
  } | null
}

export interface FapiSalesListResponse {
  items?: FapiSalesItem[]
  pagination?: {
    page?: number
    limit?: number
    total?: number
    pages?: number
  }
  totals?: unknown
}

function formatDateValue(val: number | string | null | undefined): string | null {
  if (val == null || val === '' || val === '-') return null
  if (typeof val === 'number') {
    const d = new Date(val < 1e11 ? val * 1000 : val)
    if (Number.isNaN(d.getTime())) return null
    const iso = d.toISOString().slice(0, 10)
    const [y, m, day] = iso.split('-')
    return `${m}/${day}/${y}`
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(val)
  if (isoMatch) return `${isoMatch[2]}/${isoMatch[3]}/${isoMatch[1]}`
  return val
}

function initialsOfName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? words[0]?.[1] ?? '')).toUpperCase()
}

// One row of the ZRA pending sales list (custom/zra/fapi/sales_list.php). The tooltip fields stay null: the JSON has no tooltip.
export interface PendingSalesRow {
  id: number | null
  ref: string
  // The second line under the ref ("ref: POS1-0"), empty when there is none.
  refNote: string
  refHref: string | null
  refTip: LegacyTooltip | null
  invoiceDate: string
  dueDate: string | null
  thirdParty: string
  thirdPartyHref: string | null
  thirdPartyInitials: string
  // From the third-party tooltip ("Customer Code: CU2412-00001"); the cell itself does not print it.
  thirdPartyCode: string
  thirdPartyTip: LegacyTooltip | null
  city: string | null
  paymentType: string | null
  paymentTerms: string | null
  amountExclTax: number
  vat: number
  amountInclTax: number
  // the classic "Invoice No" column ("-" when empty) and "Balance due" (the unpaid remainder; 957.00 for IN-V-26-0090 on newecuenta)
  invoiceNo: string
  balanceDue: number
  author: string
  authorHref: string | null
  authorInitials: string
  authorTip: LegacyTooltip | null
  status: string
  // "ZMW", from the status cell's "Currency: ZMW" line.
  currency: string
  zraSucceeded: boolean
  zraStatusMessage: string
  // the gateway's own message ("Request parameter error: ..."), which the classic list shows when hovering its "Error" badge
  zraDetail: string
  // The ref the status cell's own refresh button passes to fnupdatezrainvoice(ref), when the backend prints one.
  zraRefreshRef: string | null
  // The invoice's own state, for the status tabs and the due-date filter (invoiceListFilters.ts)
  invoiceStatus: number | null
  paidFlag: boolean
  docType: number | null
  dueTs: number | null
  // the invoice date as seconds, for sorting
  invoiceTs: number | null
}

export function fapiSalesToPendingRow(item: FapiSalesItem): PendingSalesRow {
  const ht = Number(item.total_ht) || 0
  const ttc = Number(item.total_ttc) || 0
  const vat = Math.round((ttc - ht) * 100) / 100
  const zraCode = item.zra?.code != null ? String(item.zra.code) : ''
  const zraState = item.zra?.state ?? ''
  const zraMessage = zraState ? (zraCode ? `${zraState} (${zraCode})` : zraState) : zraCode
  const zraSucceeded = zraState.toLowerCase() === 'success' || zraCode === '000'

  const status =
    item.status_label ||
    (item.paid === 1 || item.invoice_status === 2
      ? 'Paid'
      : item.invoice_status === 0
        ? 'Draft'
        : item.invoice_status === 1
          ? 'Not paid'
          : item.type_label || '')

  const invDate = formatDateValue(item.date ?? item.invoice_date ?? item.date_invoice) ?? ''

  return {
    id: item.id ?? null,
    ref: item.ref ?? '',
    refNote: item.ref_client ? `ref: ${item.ref_client}` : '',
    refHref: item.id ? `/compta/facture/card.php?id=${item.id}` : null,
    refTip: null,
    invoiceDate: invDate,
    dueDate: formatDateValue(item.due_date),
    thirdParty: item.customer?.name ?? '',
    thirdPartyHref: item.customer?.id ? `/societe/card.php?socid=${item.customer.id}` : null,
    thirdPartyInitials: initialsOfName(item.customer?.name ?? ''),
    thirdPartyCode: item.customer?.tpin ? `TPIN: ${item.customer.tpin}` : '',
    thirdPartyTip: null,
    city: item.city || null,
    paymentType: item.payment_type || null,
    paymentTerms: item.payment_terms || null,
    amountExclTax: ht,
    vat,
    amountInclTax: ttc,
    invoiceNo: item.invoice_no ?? '',
    balanceDue: Number(item.balance_due) || 0,
    author: item.author ?? '',
    authorHref: null,
    authorInitials: initialsOfName(item.author ?? ''),
    authorTip: null,
    status,
    currency: item.currency ?? 'ZMW',
    zraSucceeded,
    zraStatusMessage: zraMessage,
    zraDetail: [zraCode, item.zra?.status ?? ''].filter(Boolean).join(' - '),
    // the invoice id: core/fapi/quicklinks.php getzraresponseinvoice takes cisInvcNo = the invoice id (the classic quicklinks_ajax.php took the ref)
    zraRefreshRef: item.id != null ? String(item.id) : null,
    invoiceStatus: item.invoice_status ?? null,
    paidFlag: item.paid === 1,
    docType: item.type ?? null,
    invoiceTs: typeof item.date === 'number' ? (item.date < 1e11 ? item.date : Math.floor(item.date / 1000)) : null,
    dueTs: typeof item.due_date === 'number' ? (item.due_date < 1e11 ? item.due_date : Math.floor(item.due_date / 1000)) : null,
  }
}

// custom/zra/fapi/sales_list.php — JSON list of pending sales invoices (AN-172: carries due_date, city, payment_type, payment_terms and author).
// The only source since 21 Nov 2026: the classic compta/facture/invoice_ajax_list.php fallback and its HTML row parser were removed (the
// endpoint answered live that day, newest IN-V-26-0091 first; 69 pending rows on 18 Nov).
export type { PendingSalesRow as PendingSalesInvoiceRow }
// Status tab, due-date choice and invoice date range of the classic page. The fapi filters the date range itself (date_from / date_to, inclusive, the same
// invoices as the classic "datefilter") but takes no status or due-date filter.
export interface PendingSalesParams extends ListParams {
  status?: string
  // the classic sortable columns: Ref, Invoice Date, Amount (incl. tax); none = the fapi order, newest invoice first (the classic default, Invoice Date ↓)
  sort?: 'ref' | 'date' | 'amount'
  dir?: 'asc' | 'desc'
  due?: string
  from?: string
  to?: string
}

// The classic cards (Pending, Clients, Total TTC, Balance due) and the "Filtered totals" footer follow the filtered set. The fapi totals (count, total_ttc,
// balance_due, clients since fapi round 14) cover the server filters only, not the status tab or due-date choice, so every page of the set is read
// (500 a page; 94 pending invoices on newecuenta, 12 Dec 2026, the same 94 as the classic list, debit notes included), filtered and paged here.
export interface PendingSalesKpis {
  count: number
  clients: number
  totalTtc: number
  balanceDue: number
}

export function usePendingSalesList(params: PendingSalesParams) {
  return useQuery({
    queryKey: ['zra', 'pending-sales', params],
    queryFn: async (): Promise<{ items: PendingSalesRow[]; total: number; kpis: PendingSalesKpis }> => {
      // The same switch the classic handler takes (invtype=pending): without it the endpoint lists every sales invoice, the 39 already
      // uploaded to ZRA included (newecuenta, 18 Nov 2026: 128 rows; with it 69, none of them uploaded).
      const base = { search: params.search || undefined, invtype: 'pending', date_from: params.from || undefined, date_to: params.to || undefined }
      const first = await fapiGet<FapiSalesListResponse>('/custom/zra/fapi/sales_list.php', { ...base, page: 1, limit: 500 })
      const rest = await loadRemainingPages(Number(first.pagination?.pages) || 1, async (page) => (await fapiGet<FapiSalesListResponse>('/custom/zra/fapi/sales_list.php', { ...base, page, limit: 500 })).items ?? [])
      const kept = [...(first.items ?? []), ...rest.flat()]
        .map(fapiSalesToPendingRow)
        .filter((r) => matchesInvoiceTab(params.status ?? '', { status: r.invoiceStatus, paid: r.paidFlag, docType: r.docType }) && matchesDue(params.due ?? '', r.dueTs))
      if (params.sort) {
        const key = (r: PendingSalesRow): string | number => (params.sort === 'ref' ? r.ref : params.sort === 'amount' ? r.amountInclTax : (r.invoiceTs ?? 0))
        const sign = params.dir === 'asc' ? 1 : -1
        kept.sort((x, y) => {
          const a = key(x)
          const b = key(y)
          return (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true })) * sign
        })
      }
      const kpis = {
        count: kept.length,
        clients: new Set(kept.map((r) => r.thirdPartyHref ?? r.thirdParty)).size,
        totalTtc: Math.round(kept.reduce((sum, r) => sum + r.amountInclTax, 0) * 100) / 100,
        balanceDue: Math.round(kept.reduce((sum, r) => sum + r.balanceDue, 0) * 100) / 100,
      }
      return { items: kept.slice((params.page - 1) * params.perPage, params.page * params.perPage), total: kept.length, kpis }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

// product/fapi/list.php — the same rows the classic "Un-uploaded Products/services" page prints (classic: zracode != '000' or empty).
// The server filters: zrastatus=unupload (ZRA-UP, 9 Dec 2026; "unuploaded" and "not_uploaded" give the same rows) keeps the products whose ZRA code is not
// '000'. Live check, 9 Dec 2026: 116 products, total 115 with the filter = the 115 the classic page lists (the same count the browser-side filter kept on 7 Dec);
// zrastatus=uploaded gives the 1 other. Search and paging stay here (every page is read, 100 a page), since the list is small and the sort works on the page.
interface FapiProductListRow {
  id: number
  ref?: string
  label?: string
  barcode?: string
  price_ttc?: number | null
  default_vat_code?: string
  country?: { label?: string } | null
  zra?: { code?: string; status?: string } | null
  date_update?: string
}

export interface UnuploadedProductRow {
  id: number
  name: string
  ref: string
  productUrl: string | null
  vatCode: string
  price: number
  priceLabel: string
  country: string
  createdDate: string
  zraStatusMessage: string
  barcode: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "09/21/2026 06:49 AM" (the server's own text) -> "21 Sep 2026", the way the classic column prints it.
function productDay(value: string | undefined): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(value ?? '')
  return m ? `${m[2]} ${MONTHS[Number(m[1]) - 1] ?? m[1]} ${m[3]}` : (value ?? '')
}

function toUnuploadedRow(p: FapiProductListRow): UnuploadedProductRow {
  const price = Number(p.price_ttc) || 0
  return {
    id: p.id,
    name: p.label ?? '',
    ref: p.ref ?? '',
    productUrl: null,
    vatCode: p.default_vat_code ?? '',
    price,
    priceLabel: `ZMW ${formatMoney(price)} incl. VAT`,
    country: p.country?.label ?? '',
    createdDate: productDay(p.date_update),
    zraStatusMessage: p.zra?.status ?? '',
    barcode: p.barcode ?? '',
  }
}

async function allUnuploadedProducts(): Promise<UnuploadedProductRow[]> {
  const rows: FapiProductListRow[] = []
  for (let page = 1; ; page++) {
    const d = await fapiGet<{ items?: FapiProductListRow[]; pagination?: { pages?: number } }>('/product/fapi/list.php', { zrastatus: 'unupload', page, limit: 100 })
    rows.push(...(d.items ?? []))
    if (page >= (Number(d.pagination?.pages) || 1)) break
  }
  return rows.map(toUnuploadedRow)
}

export function useUnuploadedProductsList(params: ListParams) {
  return useQuery({
    queryKey: ['zra', 'unuploaded-products'],
    queryFn: allUnuploadedProducts,
    select: (all) => {
      const q = (params.search ?? '').toLowerCase()
      const hits = q ? all.filter((r) => `${r.ref} ${r.name} ${r.barcode}`.toLowerCase().includes(q)) : all
      const start = (params.page - 1) * params.perPage
      return { items: hits.slice(start, start + params.perPage), total: hits.length }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}
