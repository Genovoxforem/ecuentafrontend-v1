import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiPost } from '../../api/fapiEnvelope'
import { saveBlob } from '../../utils/download'
import { fileName } from './debitNotes.data'

// ZRA > Sales > Invoice Details = the live "ZRA Sales List" (custom/zra/saleszralist.php + custom/zra/js/zra-sales-list.js, read on newecuenta
// 29 Dec 2026): an AcwsList over custom/zra/fapi/zra_sales_ws.php. It answers the API key with a GET (checked 29 Dec 2026), outside the usual
// {success, data} envelope:
//   ?status=&q=&customer=&type=&datefilter=&sort=&dir=&page=&per=  -> {page, per, total, filtered, pages, rows, totals {uploaded, failed, pending,
//   all, count, amount, amount_fmt}};  ?format=csv|pdf with the same filters -> the file.
// status: '' all, uploaded = accepted by ZRA, failed = sent and refused, pending = not sent. datefilter is "from - to" (an open end becomes
// 1900-01-01 / 2100-12-31, as live). The rows carry the live table cells as HTML; they are read into plain values here.
// The receipt dialog is POST custom/zra/fapi/saleszralistajax.php {id} | {cisInvcNo} (asks ZRA /trnsSales/selectInvoice, nothing is changed) and
// "Resubmit" is the Pending Sales send, POST compta/facture/fapi/zra_sync.php {ids: [id]} (useSyncPendingSalesToZra).
const API = '/custom/zra/fapi/zra_sales_ws.php'

export type ZraSalesStatus = '' | 'uploaded' | 'failed' | 'pending'

export interface ZraSalesFilter {
  status: ZraSalesStatus
  q: string
  customer: string
  type: string
  from: string
  to: string
}

export const EMPTY_ZRA_SALES_FILTER: ZraSalesFilter = { status: '', q: '', customer: '', type: '', from: '', to: '' }

// the live Type select, same values and wording
export const ZRA_SALES_TYPES: Array<[string, string]> = [
  ['0', 'Standard'],
  ['2', 'Credit note'],
  ['3', 'Deposit'],
  ['8', 'Debit note'],
  ['1', 'Replacement'],
  ['9', 'Commercial Invoice'],
  ['10', 'Provisional Invoice'],
  ['11', 'Final Invoice'],
  ['12', 'Final Credit Note'],
  ['13', 'Final Debit Note'],
]

export interface ZraSalesRow {
  id: string
  ref: string
  // "12/28/2026 · Credit note"
  refSub: string
  customer: string
  // "TPIN 1000000000"
  customerSub: string
  amount: string
  status: string
  // ok | bad | warn | info (live acws-badge tone)
  tone: string
  // the ZRA message or "Receipt 401"
  statusSub: string
  canReceipt: boolean
  canResubmit: boolean
}

export interface ZraSalesTotals {
  uploaded: number
  failed: number
  pending: number
  all: number
  amountFmt: string
}

export interface ZraSalesPage {
  rows: ZraSalesRow[]
  page: number
  pages: number
  filtered: number
  totals: ZraSalesTotals
}

type Raw = Record<string, unknown>
const str = (v: unknown) => (v == null ? '' : String(v))
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

// One HTML cell: the element, its main text and its second line (.ilsub), entities decoded.
function cell(html: unknown): { el: HTMLElement; main: string; sub: string } {
  const el = document.createElement('div')
  el.innerHTML = str(html)
  const subs = Array.from(el.querySelectorAll('.ilsub'))
  const sub = subs.map((s) => (s.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ')
  subs.forEach((s) => s.remove())
  return { el, main: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), sub }
}

export function mapZraSalesRow(r: Raw): ZraSalesRow {
  const inv = cell(r.invoice)
  const href = inv.el.querySelector('a')?.getAttribute('href') ?? ''
  const cust = cell(r.customer)
  const zra = cell(r.zra)
  const badge = zra.el.querySelector('.acws-badge')
  const action = str(r.action)
  return {
    id: /[?&]facid=(\d+)/.exec(href)?.[1] ?? /data-receipt="(\d+)"/.exec(action)?.[1] ?? '',
    ref: inv.main,
    refSub: inv.sub,
    customer: cust.main,
    customerSub: cust.sub,
    amount: cell(r.amount).main,
    status: (badge?.textContent ?? zra.main).trim(),
    tone: badge ? (Array.from(badge.classList).find((c) => c !== 'acws-badge') ?? '') : '',
    statusSub: zra.sub,
    canReceipt: /data-receipt=/.test(action),
    canResubmit: /data-resubmit=/.test(action),
  }
}

// live baseParams(): q, status, the filter-bar keys, datefilter, sort, dir (empty values are sent as live sends them)
export function zraSalesParams(f: ZraSalesFilter, sort: { sort: string; dir: 'asc' | 'desc' }): Record<string, string> {
  const datefilter = f.from && f.to ? `${f.from} - ${f.to}` : f.from ? `${f.from} - 2100-12-31` : f.to ? `1900-01-01 - ${f.to}` : ''
  return { q: f.q.trim(), status: f.status, customer: f.customer.trim(), type: f.type, datefilter, sort: sort.sort, dir: sort.dir }
}

function refusal(d: Raw): string | null {
  if (d.success === false || d.ok === false) return str(d.message) || str(d.error) || 'Could not load the ZRA sales list'
  return null
}

export async function fetchZraSales(f: ZraSalesFilter, page: number, per: number, sort: { sort: string; dir: 'asc' | 'desc' }, signal?: AbortSignal): Promise<ZraSalesPage> {
  let d: Raw
  try {
    const res = await fapi.get(API, { params: { ...zraSalesParams(f, sort), page, per }, signal, timeout: 60000 })
    d = (res.data ?? {}) as Raw
  } catch (e) {
    const resp = (e as { response?: { status?: number; data?: unknown } }).response
    if (resp?.status) throw new Error(refusal((resp.data ?? {}) as Raw) ?? `Backend returned ${resp.status}.`)
    throw e
  }
  const why = refusal(d)
  if (why) throw new Error(why)
  const t = (d.totals ?? {}) as Raw
  return {
    rows: (Array.isArray(d.rows) ? (d.rows as Raw[]) : []).map(mapZraSalesRow),
    page: num(d.page) || page,
    pages: Math.max(1, num(d.pages)),
    filtered: num(d.filtered),
    totals: { uploaded: num(t.uploaded), failed: num(t.failed), pending: num(t.pending), all: num(t.all), amountFmt: str(t.amount_fmt) },
  }
}

export function useZraSales(f: ZraSalesFilter, page: number, per: number, sort: { sort: string; dir: 'asc' | 'desc' }, enabled: boolean) {
  return useQuery({
    queryKey: ['zra', 'sales-list', f, page, per, sort],
    queryFn: ({ signal }) => fetchZraSales(f, page, per, sort, signal),
    enabled,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

// CSV / PDF: every row of the same filters and sort (live exportFile: GET ?format=csv|pdf).
export async function downloadZraSales(format: 'csv' | 'pdf', f: ZraSalesFilter, sort: { sort: string; dir: 'asc' | 'desc' }): Promise<void> {
  let res
  try {
    res = await fapi.get<Blob>(API, { params: { ...zraSalesParams(f, sort), format }, responseType: 'blob', timeout: 180000 })
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    throw new Error(`Export failed (HTTP ${status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `zra-sales-list.${format}`))
}

// The ZRA receipt (live ZraPages.receipt): the fields come with their labels from the server, in its order; the QR code URL is a link.
export interface ZraReceipt {
  title: string
  zra: { ok: boolean; code: string; message: string } | null
  fields: Array<{ label: string; value: string }>
  qrUrl: string
  invoice: { id: string; ref: string } | null
}

export function mapZraReceipt(d: Raw | null | undefined, label: string): ZraReceipt {
  const data = (d ?? {}) as Raw
  const rc = (data.receipt ?? {}) as Raw
  const fields = (Array.isArray(data.fields) ? (data.fields as Raw[]) : [])
    .filter((f) => str(f.key) !== 'qr_code_url')
    .map((f) => ({ label: str(f.label), value: str(rc[str(f.key)]) }))
  const z = data.zra as Raw | undefined
  const inv = data.invoice as Raw | undefined
  return {
    title: str(data.cisInvcNo) || label,
    zra: z ? { ok: z.ok === true, code: str(z.code), message: str(z.message) } : null,
    fields,
    qrUrl: str(rc.qr_code_url),
    invoice: inv && inv.id != null ? { id: str(inv.id), ref: str(inv.ref) } : null,
  }
}

export function useZraReceipt() {
  return useMutation({
    retry: false,
    mutationFn: async ({ body, label }: { body: { id: number } | { cisInvcNo: string }; label: string }): Promise<ZraReceipt> => {
      const d = await fapiPost<Raw | null>('/custom/zra/fapi/saleszralistajax.php', body, undefined, 60000)
      if (!d) throw new Error('ZRA did not answer')
      return mapZraReceipt(d, label)
    },
  })
}
