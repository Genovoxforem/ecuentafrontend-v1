import { useQuery, useMutation } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

export interface ZraSyncStat {
  succeededAmount: number
  unsyncedAmount: number
  totalAmount: number
}

export type ZraSyncStatus = 'poor' | 'fair' | 'good' | 'complete'

export interface ZraSyncDetailRow {
  category: string
  totalCount: number | null
  succeeded: number | null
  unsynced: number | null
  succeededAmount: number | null
  unsyncedAmount: number | null
  // true when the three columns are amounts (the VAT Amount row), false when they are counts
  money?: boolean
  status: ZraSyncStatus
}

export interface ZraSummary {
  salesInvoices: ZraSyncStat
  creditNotes: ZraSyncStat
  income: ZraSyncStat
  vatAmount: ZraSyncStat
  purchaseAmount: { amount: number; count: number; complete: boolean }
  details: ZraSyncDetailRow[]
}

// custom/zra/fapi/dashboard.php?year=X (built by the backend 26 Nov 2026 from zra_filter_api.php, the classic year-filter call of zraindex.php): key
// authenticated JSON, so it also works from the deployed origin, where the classic call has no session cookie. Checked live on newecuenta, 26 Nov 2026,
// against zra_filter_api.php for no year and for 2026: the same buckets and figures (112 sales invoices, 23 credit notes, 116 stock items, VAT 30,507.6234).
//
// The response has no separate "income" bucket — the classic page's own
// "Income" stat card is labelled "Combined Total" and is sales_invoices +
// credit_notes added together (per the stat-card markup: matching
// icon/wording to a plain sum, not a distinct raw field).
interface RawZraBucket {
  total: number
  succeeded: number
  unsynced: number
  finish_amount: number
  process_amount: number
  sync_rate: number
}
interface RawZraStockBucket {
  total: number
  succeeded: number
  unsynced: number
  sync_rate: number
}
interface RawZraFilterData {
  sales_invoices: RawZraBucket
  credit_notes: RawZraBucket
  stock_items: RawZraStockBucket
  vat_amount: { finish_tax: number; process_tax: number; total_tax: number }
  purchase_amount: { count: number; amount: number }
}

// Thresholds classify the succeeded/total ratio, matching the legacy
// dashboard's own badge splits (zraindex.php's sync_rate values: 25% ->
// Poor, 75% -> Fair, 89.83% -> Good) — separate from the live VSDC gateway
// probe (useVsdcStatus below), which is a connectivity check, not a
// derived ratio.
function rateToStatus(succeeded: number, total: number): ZraSyncStatus {
  if (total <= 0) return 'complete'
  const rate = (succeeded / total) * 100
  if (rate > 80) return 'good'
  if (rate > 50) return 'fair'
  return 'poor'
}

function vatStatus(succeeded: number, total: number): ZraSyncStatus {
  const rate = total > 0 ? (succeeded / total) * 100 : 0
  return rate > 80 ? 'good' : rate > 50 ? 'fair' : 'poor'
}

function toSyncStat(bucket: RawZraBucket): ZraSyncStat {
  return {
    succeededAmount: bucket.finish_amount,
    unsyncedAmount: bucket.process_amount,
    totalAmount: bucket.finish_amount + bucket.process_amount,
  }
}

export function useZraSummary(year?: number) {
  return useQuery({
    queryKey: ['zra', 'summary', year ?? 'all'],
    queryFn: async (): Promise<ZraSummary> => {
      const { sales_invoices, credit_notes, stock_items, vat_amount, purchase_amount } = await fapiGet<RawZraFilterData>('/custom/zra/fapi/dashboard.php', { year })

      const salesInvoices = toSyncStat(sales_invoices)
      const creditNotes = toSyncStat(credit_notes)

      return {
        salesInvoices,
        creditNotes,
        income: {
          succeededAmount: sales_invoices.finish_amount + credit_notes.finish_amount,
          unsyncedAmount: sales_invoices.process_amount + credit_notes.process_amount,
          totalAmount: salesInvoices.totalAmount + creditNotes.totalAmount,
        },
        vatAmount: { succeededAmount: vat_amount.finish_tax, unsyncedAmount: vat_amount.process_tax, totalAmount: vat_amount.total_tax },
        purchaseAmount: { amount: purchase_amount.amount, count: purchase_amount.count, complete: true },
        details: [
          {
            category: 'Sales Invoices',
            totalCount: sales_invoices.total,
            succeeded: sales_invoices.succeeded,
            unsynced: sales_invoices.unsynced,
            succeededAmount: sales_invoices.finish_amount,
            unsyncedAmount: sales_invoices.process_amount,
            status: rateToStatus(sales_invoices.succeeded, sales_invoices.total),
          },
          {
            category: 'Credit Notes',
            totalCount: credit_notes.total,
            succeeded: credit_notes.succeeded,
            unsynced: credit_notes.unsynced,
            succeededAmount: credit_notes.finish_amount,
            unsyncedAmount: credit_notes.process_amount,
            status: rateToStatus(credit_notes.succeeded, credit_notes.total),
          },
          {
            category: 'Stock Items',
            totalCount: stock_items.total,
            succeeded: stock_items.succeeded,
            unsynced: stock_items.unsynced,
            succeededAmount: null,
            unsyncedAmount: null,
            status: rateToStatus(stock_items.succeeded, stock_items.total),
          },
          // zraindex.php updateVATRow: the three columns are amounts (total = succeeded + unsynced tax) and the badge uses the succeeded share of that total
          // (0 when the total is 0, so Poor), unlike the other rows, which use the server's sync_rate.
          {
            category: 'VAT Amount',
            totalCount: vat_amount.finish_tax + vat_amount.process_tax,
            succeeded: vat_amount.finish_tax,
            unsynced: vat_amount.process_tax,
            succeededAmount: vat_amount.finish_tax,
            unsyncedAmount: vat_amount.process_tax,
            money: true,
            status: vatStatus(vat_amount.finish_tax, vat_amount.finish_tax + vat_amount.process_tax),
          },
          {
            category: 'Purchase Amount',
            totalCount: purchase_amount.count,
            succeeded: purchase_amount.count,
            unsynced: 0,
            succeededAmount: purchase_amount.amount,
            unsyncedAmount: 0,
            status: 'complete',
          },
        ],
      }
    },
    staleTime: 1000 * 60,
  })
}

// POST core/fapi/quicklinks.php?action=getzraresponse — the ZRA dashboard's own "Server Synchronization Status" check: the backend asks the ZRA gateway for
// the branch sync status. Key authenticated, so it also works from the deployed origin (the classic POST /quicklinks_ajax.php needs the session cookie).
// Checked live on newecuenta, 26 Nov 2026 against the classic call: {code "000", message "It is succeeded", status "000 - It is succeeded"} = the classic
// text "000 - It is succeeded" (a GET answers 405: it must be a POST). That is the only status the backend's dashboard shows (the old /api/zra/vsdc-status/
// with its API probe and VSDC banner is not on this backend).
export interface ZraServerStatus {
  code: string | null
  message: string
  ok: boolean
  responseTimeMs: number
}
export function useZraServerStatus() {
  return useQuery({
    queryKey: ['zra', 'server-status'],
    queryFn: async (): Promise<ZraServerStatus> => {
      const start = performance.now()
      const d = await fapiPost<{ code?: string | null; message?: string; status?: string }>('/core/fapi/quicklinks.php', {}, { action: 'getzraresponse' })
      const code = d.code ?? null
      return { code, message: d.message ?? d.status ?? '', ok: code === '000', responseTimeMs: Math.round(performance.now() - start) }
    },
    staleTime: 1000 * 30,
    retry: false,
  })
}

// ZRA receipt lookups on key-authenticated custom/zra/fapi (4 Dec 2026), replacing the classic pages whose answer was scraped from HTML or
// from the JSON embedded in the page. Each POST sends the classic request to the ZRA gateway (a read at ZRA, nothing is stored) and answers
// 503 with the reason when the VSDC (ZRA_App_url) refuses a connect: nothing was sent. The success rows follow the column keys the GET of
// each endpoint lists (read live on newecuenta, 4 Dec 2026); a real ZRA answer was not seen (the first real call is the owner's live test).
type ZraRow = Record<string, string | number | null | undefined>
const zs = (v: unknown) => (v == null ? '' : String(v))
const zn = (v: unknown) => (v == null || v === '' ? null : Number(v))

// custom/zra/fapi/saleszralistajax.php (API #510): ZRA's receipt of one invoice, {cisInvcNo} (the invoice ref) -> receipt {invoice_number,
// receipt_number, receipt_date, internal_data, receipt_signature, sdc_id, mrc_number, qr_code_url}, null where the classic prints N/A.
export interface SalesInvoiceLookup {
  found: boolean
  invoiceNumber?: string
  receiptNumber?: string
  receiptDate?: string
  internalData?: string
  receiptSignature?: string
  sdcId?: string
  mrcNumber?: string
  qrCodeUrl?: string
}
export function mapSalesReceipt(r: ZraRow | null | undefined): SalesInvoiceLookup {
  if (!r || !r.receipt_number) return { found: false }
  return {
    found: true,
    invoiceNumber: zs(r.invoice_number),
    receiptNumber: zs(r.receipt_number),
    receiptDate: zs(r.receipt_date),
    internalData: zs(r.internal_data),
    receiptSignature: zs(r.receipt_signature),
    sdcId: zs(r.sdc_id),
    mrcNumber: zs(r.mrc_number),
    qrCodeUrl: r.qr_code_url ? zs(r.qr_code_url) : undefined,
  }
}
export function useSalesInvoiceLookup() {
  return useMutation({
    retry: false,
    mutationFn: async (cisInvcNo: string): Promise<SalesInvoiceLookup> =>
      mapSalesReceipt((await fapiPost<{ receipt?: ZraRow | null }>('/custom/zra/fapi/saleszralistajax.php', { cisInvcNo })).receipt),
  })
}

// custom/zra/fapi/customer.php (API #507): POST {tpin} -> items with the 8 accordion fields (tpin, branch_id, customer_no, name, customer_tpin,
// telephone, email, address). Any ZRA result code answers 200 with zra {code, message}.
export interface ZraCustomerRecord {
  tpin: string
  branchId: string
  customerNo: string
  taxpayerName: string
  customerTpin: string
  phone: string
  email: string
  address: string
}
export function mapZraCustomer(r: ZraRow): ZraCustomerRecord {
  return {
    tpin: zs(r.tpin),
    branchId: zs(r.branch_id),
    customerNo: zs(r.customer_no),
    taxpayerName: zs(r.name),
    customerTpin: zs(r.customer_tpin),
    phone: zs(r.telephone),
    email: zs(r.email),
    address: zs(r.address),
  }
}
export function useZraCustomerLookup() {
  return useMutation({
    retry: false,
    mutationFn: async (tpin: string): Promise<ZraCustomerRecord[]> =>
      ((await fapiPost<{ items?: ZraRow[] }>('/custom/zra/fapi/customer.php', { tpin })).items ?? []).map(mapZraCustomer),
  })
}

// ZRA Item Details and RRP Item Details are read through their own data calls (zraItems.data.ts); the old readers of the embedded gateway answer were removed on 30 Nov 2026.

// custom/zra/fapi/rvat_agent.php (API #508): POST {last_req_dt} (default the ZRA_lastReqDt setting) -> the 10 classic columns, in the classic
// table order.
export interface ZraPrincipal {
  id: string
  tpin: string
  tin: string
  name: string
  address: string
  email: string
  telephone: string
  registerDate: string
  modifyDate: string
  accountNo: string
}
interface ZraGatewayAnswer {
  zra?: { code?: string | null; message?: string | null } | null
  items?: ZraRow[]
}
export function useZraPrincipals(lastReqDt?: string) {
  return useQuery({
    queryKey: ['zra', 'principals', lastReqDt ?? ''],
    queryFn: async (): Promise<{ resultCode: string | null; resultMessage: string | null; items: ZraPrincipal[] }> => {
      const d = await fapiPost<ZraGatewayAnswer>('/custom/zra/fapi/rvat_agent.php', lastReqDt ? { last_req_dt: lastReqDt } : {})
      return {
        resultCode: d.zra?.code ?? null,
        resultMessage: d.zra?.message ?? null,
        items: (d.items ?? []).map((r) => ({
          id: zs(r.id),
          tpin: zs(r.tpin),
          tin: zs(r.tin),
          name: zs(r.name),
          address: zs(r.address),
          email: zs(r.email),
          telephone: zs(r.telephone),
          registerDate: zs(r.register_date),
          modifyDate: zs(r.modify_date),
          accountNo: zs(r.account_no),
        })),
      }
    },
    staleTime: 1000 * 30,
    retry: false,
  })
}

// custom/zra/fapi/stocklist.php (API #509): POST (no body) -> one row per item code as the classic page groups them (S No, quantity and
// supply amount summed), details = the "View More" rows. The units, price and VAT category of a row are its first detail's.
export interface ZraStockMovementDetail {
  sno: number
  sarNo: string
  occurrenceDate: string
  itemSeq: number | null
  itemCode: string
  itemClassCode: string
  itemName: string
  packageUnit: string
  package: number | null
  quantityUnit: string
  quantity: number | null
  price: number | null
  supplyAmount: number | null
  totalDiscountAmount: number | null
  taxableAmount: number | null
  vat: string
  vatAmount: number | null
  totalAmount: number | null
}
export interface ZraStockListItem {
  sno: number
  itemCode: string
  itemClassCode: string
  itemName: string
  packageUnit: string
  quantityUnit: string
  quantity: number
  price: number | null
  supplyAmount: number
  vat: string
  details: ZraStockMovementDetail[]
}
export function mapZraStockRow(r: ZraRow & { details?: ZraRow[] }): ZraStockListItem {
  const details = (r.details ?? []).map((x, i) => ({
    sno: Number(x.sno) || i + 1,
    sarNo: zs(x.sar_no),
    occurrenceDate: zs(x.occurrence_date),
    itemSeq: zn(x.item_seq),
    itemCode: zs(x.item_code),
    itemClassCode: zs(x.item_class_code),
    itemName: zs(x.item_name),
    packageUnit: zs(x.pkg_unit_code),
    package: zn(x.pkg),
    quantityUnit: zs(x.qty_unit_code),
    quantity: zn(x.qty),
    price: zn(x.price),
    supplyAmount: zn(x.supply_amount),
    totalDiscountAmount: zn(x.total_discount_amount),
    taxableAmount: zn(x.taxable_amount),
    vat: zs(x.vat_category_code),
    vatAmount: zn(x.vat_amount),
    totalAmount: zn(x.total_amount),
  }))
  const first = details[0]
  return {
    sno: Number(r.sno) || 0,
    itemCode: zs(r.item_code),
    itemClassCode: zs(r.item_class_code),
    itemName: zs(r.item_name),
    packageUnit: first?.packageUnit ?? '',
    quantityUnit: first?.quantityUnit ?? '',
    quantity: Number(r.qty) || 0,
    price: first?.price ?? null,
    supplyAmount: Number(r.supply_amount) || 0,
    vat: first?.vat ?? '',
    details,
  }
}
export function useZraStockList() {
  return useQuery({
    queryKey: ['zra', 'stock-list'],
    queryFn: async (): Promise<{ resultCode: string | null; resultMessage: string | null; items: ZraStockListItem[] }> => {
      const d = await fapiPost<{ zra?: { code?: string | null; message?: string | null } | null; items?: Array<ZraRow & { details?: ZraRow[] }> }>('/custom/zra/fapi/stocklist.php', {})
      return { resultCode: d.zra?.code ?? null, resultMessage: d.zra?.message ?? null, items: (d.items ?? []).map(mapZraStockRow) }
    },
    staleTime: 1000 * 30,
    retry: false,
  })
}

// The dashboard's "ZRA Monitor" tab is an iframe onto the ZRA server monitor, whose address is the setting ZRA_App_url (https://zra.vxmserver.com on newecuenta, the
// same address the classic custom/zra/zraindex.php prints in its monitor iframe, checked 30 Nov 2026). Read through admin/fapi/consts.php with the key, so it also works from
// the deployed origin: the classic page needs the session cookie, so from there the tab answered "Failed to fetch", and the newer classic page no longer carries the
// iframe.zra-analysis-frame class the old reader looked for. Only fetched once the tab is opened.
export function useZraMonitorUrl(enabled: boolean) {
  return useQuery({
    queryKey: ['zra', 'monitor-url'],
    queryFn: async (): Promise<string | null> => {
      const d = await fapiGet<{ items?: Array<{ name: string; value: string | null }> }>('/admin/fapi/consts.php', { search_name: 'ZRA_App_url', limit: 10 })
      return d.items?.find((c) => c.name === 'ZRA_App_url')?.value?.trim() || null
    },
    enabled,
    staleTime: 1000 * 60 * 10,
  })
}
