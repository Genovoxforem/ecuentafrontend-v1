import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fileName } from './debitNotes.data'
import { saveBlob } from '../../utils/download'

// ZRA Item Details, ZRA RRP Item Details and ZRA Stock List on custom/zra/fapi/zra_vsdc_list.php, the API the live pages use since their redesign
// (custom/zra/selectItems.php, selectrrpItems.php and stocklist.php + custom/zra/js/zra-vsdc-list.js, read on newecuenta 28 Dec 2026). It answers the key
// with a GET (checked 28 Dec 2026), not inside the usual {success, data} envelope:
//   format=meta  -> {ok, zra, count, facets {vat, type, origin}}; refresh=1 asks ZRA again (the answer is kept 10 minutes)
//   format=rows  -> {page, per, pages, total, filtered, rows, totals {all, linked, unlinked, count[, qty, supply, records]}, zra}
//   format=detail&code= (stock) -> {ok, item, details[]}: every stock record of the item ("View more")
//   format=csv|pdf -> the file, with the same filters
// Filters as live: kind, q, link (''|linked|unlinked = All / In eCuenta / Not in eCuenta), sort, dir; items vat, type, origin, cls, since;
// RRP manufacturer, origin, since; stock vat and datefilter "from - to". Every call is a read of ZRA (selectItems / selectRrpItems /
// selectStockItems), nothing is sent to ZRA.
// The rows carry the live table cells as HTML; they are read into plain values here, and the eCuenta product link becomes the React product page.
const API = '/custom/zra/fapi/zra_vsdc_list.php'

export type VsdcKind = 'items' | 'rrp' | 'stock'
export type VsdcLink = '' | 'linked' | 'unlinked'

export interface VsdcGateway {
  code: string
  msg: string
  error: string
  fetchedAt: string
  cached: boolean
  endpoint: string
}

export interface VsdcMeta {
  zra: VsdcGateway | null
  count: number
  facets: { vat: string[]; type: string[]; origin: string[] }
}

export interface VsdcBadge {
  text: string
  tone: string
  title: string
}

export interface VsdcRow {
  code: string
  name: string
  cls: string
  // items: "Type 2" + "Origin ZM"; RRP: "Origin ZM" + "BG / BX"
  kind: string
  kindSub: string
  // items: "BG / GRM" + "No batch · safety 0"
  units: string
  unitsSub: string
  price: string
  tax: VsdcBadge[]
  // RRP
  manufacturer: string
  manufacturerSub: string
  rrp: string
  // stock
  sno: string
  qty: string
  supply: string
  vat: VsdcBadge[]
  records: string
  recordsSub: string
  canDetail: boolean
  // the eCuenta product with this ZRA item code, or the live note ("Not in eCuenta")
  product: { id: string; ref: string; label: string } | null
  productNote: string
}

export interface VsdcTotals {
  all: number
  linked: number
  unlinked: number
  count: number
  qty: number
  supply: number
  records: number
}

export interface VsdcPage {
  rows: VsdcRow[]
  page: number
  per: number
  pages: number
  total: number
  filtered: number
  totals: VsdcTotals
  zra: VsdcGateway | null
}

export interface VsdcFilter {
  q: string
  link: VsdcLink
  vat: string
  type: string
  origin: string
  cls: string
  since: string
  manufacturer: string
  from: string
  to: string
}

export const EMPTY_VSDC_FILTER: VsdcFilter = { q: '', link: '', vat: '', type: '', origin: '', cls: '', since: '', manufacturer: '', from: '', to: '' }

export interface VsdcDetail {
  item: Record<string, unknown>
  details: Array<Record<string, unknown>>
}

type Raw = Record<string, unknown>

const str = (v: unknown) => (v == null ? '' : String(v))
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

// The answer is read as it comes; a {success, data} envelope (if the backend adds one later) is unwrapped.
function body(data: unknown): Raw {
  const d = (data ?? {}) as Raw
  if (d.data && typeof d.data === 'object' && !('rows' in d) && !('zra' in d) && !('item' in d)) return d.data as Raw
  return d
}

function refused(d: Raw): string | null {
  if (d.success === false || d.ok === false) return str(d.message) || str(d.error) || 'Could not load the ZRA list'
  return null
}

function gateway(z: unknown): VsdcGateway | null {
  if (!z || typeof z !== 'object') return null
  const g = z as Raw
  return { code: str(g.code), msg: str(g.msg), error: str(g.error), fetchedAt: str(g.fetched_at), cached: g.cached === true, endpoint: str(g.endpoint) }
}

// One HTML cell: its main text and its second line (.ilsub), entities decoded.
function cell(html: unknown): { el: HTMLElement; main: string; sub: string } {
  const el = document.createElement('div')
  el.innerHTML = str(html)
  const subs = Array.from(el.querySelectorAll('.ilsub'))
  const sub = subs.map((s) => (s.textContent ?? '').trim()).filter(Boolean).join(' · ')
  subs.forEach((s) => s.remove())
  return { el, main: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), sub }
}

function badges(html: unknown): VsdcBadge[] {
  const { el } = cell(html)
  return Array.from(el.querySelectorAll('.acws-badge')).map((b) => ({
    text: (b.textContent ?? '').trim(),
    tone: Array.from(b.classList).find((c) => c !== 'acws-badge') ?? '',
    title: b.getAttribute('title') ?? '',
  }))
}

function product(html: unknown): { product: VsdcRow['product']; productNote: string } {
  const { el, main, sub } = cell(html)
  const a = el.querySelector('a')
  const id = /[?&]id=(\d+)/.exec(a?.getAttribute('href') ?? '')?.[1]
  if (a && id) return { product: { id, ref: (a.textContent ?? '').trim(), label: sub }, productNote: '' }
  return { product: null, productNote: main }
}

export function mapVsdcRow(r: Raw): VsdcRow {
  const kind = cell(r.kind)
  const units = cell(r.units)
  const manufacturer = cell(r.manufacturer)
  const records = cell(r.records)
  return {
    code: str(r.raw_code) || cell(r.code).main,
    name: cell(r.name).main,
    cls: cell(r.cls).main,
    kind: kind.main,
    kindSub: kind.sub,
    units: units.main,
    unitsSub: units.sub,
    price: cell(r.price).main,
    tax: badges(r.tax),
    manufacturer: manufacturer.main,
    manufacturerSub: manufacturer.sub,
    rrp: cell(r.rrp).main,
    sno: str(r.sno),
    qty: cell(r.qty).main,
    supply: cell(r.supply).main,
    vat: badges(r.vat),
    records: records.main,
    recordsSub: records.sub,
    canDetail: /data-detail=/.test(str(r.actions)),
    ...product(r.product),
  }
}

// The filters a page sends (live baseParams): only the ones its kind has, empty ones left out.
export function vsdcParams(kind: VsdcKind, f: VsdcFilter, sort?: { sort: string; dir: 'asc' | 'desc' }): Record<string, string> {
  const p: Record<string, string> = { kind }
  const put = (k: string, v: string) => {
    if (v.trim() !== '') p[k] = v.trim()
  }
  put('q', f.q)
  put('link', f.link)
  if (kind === 'items') {
    put('vat', f.vat)
    put('type', f.type)
    put('origin', f.origin)
    put('cls', f.cls)
    put('since', f.since)
  } else if (kind === 'rrp') {
    put('manufacturer', f.manufacturer)
    put('origin', f.origin)
    put('since', f.since)
  } else {
    put('vat', f.vat)
    // live dateFilter(): "from - to", an open end becomes 2100-12-31 / 1900-01-01
    if (f.from || f.to) p.datefilter = `${f.from || '1900-01-01'} - ${f.to || '2100-12-31'}`
  }
  if (sort?.sort) {
    p.sort = sort.sort
    p.dir = sort.dir
  }
  return p
}

async function get(params: Record<string, string | number>, signal?: AbortSignal): Promise<Raw> {
  try {
    const res = await fapi.get(API, { params, signal, timeout: 120000 })
    const d = body(res.data)
    const why = refused(d)
    if (why) throw new Error(why)
    return d
  } catch (e) {
    const status = (e as { response?: { status?: number; data?: unknown } }).response?.status
    if (status) {
      const d = body((e as { response?: { data?: unknown } }).response?.data)
      throw Object.assign(new Error(refused(d) ?? (status === 503 ? 'The ZRA server cannot be reached.' : `Backend returned ${status}.`)), { httpStatus: status })
    }
    throw e
  }
}

export async function fetchVsdcMeta(kind: VsdcKind, refresh = false, since = '', signal?: AbortSignal): Promise<VsdcMeta> {
  const d = await get({ kind, format: 'meta', ...(refresh ? { refresh: 1 } : {}), ...(since ? { since } : {}) }, signal)
  const f = (d.facets ?? {}) as Raw
  const list = (v: unknown) => (Array.isArray(v) ? v.map(str) : [])
  return { zra: gateway(d.zra), count: num(d.count), facets: { vat: list(f.vat), type: list(f.type), origin: list(f.origin) } }
}

export async function fetchVsdcRows(kind: VsdcKind, f: VsdcFilter, page: number, per: number, sort: { sort: string; dir: 'asc' | 'desc' }, signal?: AbortSignal): Promise<VsdcPage> {
  const d = await get({ ...vsdcParams(kind, f, sort), format: 'rows', page, per }, signal)
  const rows = (Array.isArray(d.rows) ? d.rows : []) as Raw[]
  const t = (d.totals ?? {}) as Raw
  return {
    rows: rows.map(mapVsdcRow),
    page: num(d.page) || page,
    per: num(d.per) || per,
    pages: Math.max(1, num(d.pages)),
    total: num(d.total),
    filtered: num(d.filtered),
    totals: { all: num(t.all), linked: num(t.linked), unlinked: num(t.unlinked), count: num(t.count), qty: num(t.qty), supply: num(t.supply), records: num(t.records) },
    zra: gateway(d.zra),
  }
}

export async function fetchVsdcDetail(code: string): Promise<VsdcDetail> {
  const d = await get({ kind: 'stock', format: 'detail', code })
  return { item: (d.item ?? {}) as Record<string, unknown>, details: (Array.isArray(d.details) ? d.details : []) as Array<Record<string, unknown>> }
}

const FILE_NAME: Record<VsdcKind, string> = { items: 'zra-items', rrp: 'zra-rrp-items', stock: 'zra-stock-list' }

// CSV / PDF: the same filters and sort, every row (live exportFile: GET ?format=csv|pdf).
export async function downloadVsdc(kind: VsdcKind, format: 'csv' | 'pdf', f: VsdcFilter, sort: { sort: string; dir: 'asc' | 'desc' }): Promise<void> {
  let res
  try {
    res = await fapi.get<Blob>(API, { params: { ...vsdcParams(kind, f, sort), format }, responseType: 'blob', timeout: 180000 })
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    throw new Error(`Export failed (HTTP ${status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `${FILE_NAME[kind]}.${format}`))
}

export function useVsdcMeta(kind: VsdcKind) {
  return useQuery({ queryKey: ['zra', 'vsdc', kind, 'meta'], queryFn: ({ signal }) => fetchVsdcMeta(kind, false, '', signal), staleTime: 1000 * 60 * 5, retry: false })
}

export function useVsdcRows(kind: VsdcKind, f: VsdcFilter, page: number, per: number, sort: { sort: string; dir: 'asc' | 'desc' }, enabled: boolean) {
  return useQuery({
    queryKey: ['zra', 'vsdc', kind, 'rows', f, page, per, sort],
    queryFn: ({ signal }) => fetchVsdcRows(kind, f, page, per, sort, signal),
    enabled,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: false,
  })
}
