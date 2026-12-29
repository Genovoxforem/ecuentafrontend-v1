import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { registerProductsWithZra } from '../../api/products'
import { saveBlob } from '../../utils/download'
import { fileName } from './debitNotes.data'
import { readUploadAnswer } from './productUpload.data'
import type { RunnerResult } from './components/ZraUploadRunner'

// ZRA > Un-Upload Products as the live page (product/unuploadedproducts.php + product/js/unuploaded-products.js, newecuenta 29 Dec 2026): an
// AcwsList over product/fapi/zra_unuploaded_list.php, which answers the API key with a GET (checked 29 Dec 2026), outside the {success, data} envelope:
//   ?status=&ptype=&category=&q=&datefilter=&sort=&dir=&page=&per= -> {page, per, total, filtered, pages, rows, totals {all, never, failed,
//   incomplete, count}};  ?format=csv|pdf with the same filters -> the file.
// status: '' all to upload, never = not uploaded, failed = ZRA refused, incomplete = missing data. ptype 0 products / 1 services. The rows carry
// the live cells as HTML; they are read into plain values here. Upload (one product per call, as live) goes through the app's key-authenticated
// product/fapi/zra.php?action=register_many with confirm (live still posts the classic product/ajax_products.php type=zraupload).
const API = '/product/fapi/zra_unuploaded_list.php'

export type UnuploadedStatus = '' | 'never' | 'failed' | 'incomplete'

export interface UnuploadedFilter {
  status: UnuploadedStatus
  ptype: string
  category: string
  q: string
  from: string
  to: string
}
export const EMPTY_UNUPLOADED_FILTER: UnuploadedFilter = { status: '', ptype: '', category: '', q: '', from: '', to: '' }

export interface UnuploadedRow {
  id: string
  ref: string
  label: string
  kind: string
  kindSub: string
  units: string
  unitsSub: string
  tax: string[]
  price: string
  priceSub: string
  date: string
  status: string
  tone: string
  // the ZRA message lines; warn = the "missing data" line (live: triangle icon)
  notes: Array<{ text: string; warn: boolean }>
  // "Upload" or "Retry" when the row can be sent, else ''
  sendLabel: string
}

export interface UnuploadedPage {
  rows: UnuploadedRow[]
  page: number
  pages: number
  filtered: number
  totals: { all: number; never: number; failed: number; incomplete: number }
}

type Raw = Record<string, unknown>
const str = (v: unknown) => (v == null ? '' : String(v))
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

function cell(html: unknown): { el: HTMLElement; main: string; subs: HTMLElement[] } {
  const el = document.createElement('div')
  el.innerHTML = str(html)
  const subs = Array.from(el.querySelectorAll<HTMLElement>('.ilsub'))
  subs.forEach((s) => s.remove())
  return { el, main: clean(el.textContent), subs }
}
const subText = (subs: HTMLElement[]) => subs.map((s) => clean(s.textContent)).filter(Boolean).join(' · ')

export function mapUnuploadedRow(r: Raw): UnuploadedRow {
  const product = cell(r.product)
  const kind = cell(r.kind)
  const units = cell(r.units)
  const price = cell(r.price)
  const status = cell(r.status)
  const badge = status.el.querySelector('.acws-badge')
  const taxEl = document.createElement('div')
  taxEl.innerHTML = str(r.vat)
  const tax = Array.from(taxEl.querySelectorAll('.acws-badge')).map((b) => clean(b.textContent)).filter(Boolean)
  const action = document.createElement('div')
  action.innerHTML = str(r.actions)
  const up = action.querySelector('[data-up]')
  return {
    id: str(r.id) || clean(up?.getAttribute('data-up')),
    ref: product.main,
    label: subText(product.subs),
    kind: kind.main,
    kindSub: subText(kind.subs),
    units: units.main,
    unitsSub: subText(units.subs),
    tax,
    price: price.main,
    priceSub: subText(price.subs),
    date: cell(r.date).main,
    status: clean(badge?.textContent) || status.main,
    tone: badge ? (Array.from(badge.classList).find((c) => c !== 'acws-badge') ?? '') : '',
    notes: status.subs.map((s) => ({ text: clean(s.textContent), warn: !!s.querySelector('.fa-triangle-exclamation') })).filter((n) => n.text),
    sendLabel: up ? clean(up.textContent) || 'Upload' : '',
  }
}

export function unuploadedParams(f: UnuploadedFilter, sort: { sort: string; dir: 'asc' | 'desc' }): Record<string, string> {
  const datefilter = f.from && f.to ? `${f.from} - ${f.to}` : f.from ? `${f.from} - 2100-12-31` : f.to ? `1900-01-01 - ${f.to}` : ''
  return { q: f.q.trim(), status: f.status, ptype: f.ptype, category: f.category, datefilter, sort: sort.sort, dir: sort.dir }
}

function refusal(d: Raw): string | null {
  if (d.success === false || d.ok === false) return str(d.message) || str(d.error) || 'Could not load the un-uploaded products'
  return null
}

export async function fetchUnuploaded(f: UnuploadedFilter, page: number, per: number, sort: { sort: string; dir: 'asc' | 'desc' }, signal?: AbortSignal): Promise<UnuploadedPage> {
  let d: Raw
  try {
    const res = await fapi.get(API, { params: { ...unuploadedParams(f, sort), format: 'rows', page, per }, signal, timeout: 60000 })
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
    rows: (Array.isArray(d.rows) ? (d.rows as Raw[]) : []).map(mapUnuploadedRow),
    page: num(d.page) || page,
    pages: Math.max(1, num(d.pages)),
    filtered: num(d.filtered),
    totals: { all: num(t.all), never: num(t.never), failed: num(t.failed), incomplete: num(t.incomplete) },
  }
}

export function useUnuploadedProducts(f: UnuploadedFilter, page: number, per: number, sort: { sort: string; dir: 'asc' | 'desc' }, enabled: boolean) {
  return useQuery({
    queryKey: ['zra', 'unuploaded-products', f, page, per, sort],
    queryFn: ({ signal }) => fetchUnuploaded(f, page, per, sort, signal),
    enabled,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export async function downloadUnuploaded(format: 'csv' | 'pdf', f: UnuploadedFilter, sort: { sort: string; dir: 'asc' | 'desc' }): Promise<void> {
  let res
  try {
    res = await fapi.get<Blob>(API, { params: { ...unuploadedParams(f, sort), format }, responseType: 'blob', timeout: 180000 })
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    throw new Error(`Export failed (HTTP ${status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `unuploaded-products.${format}`))
}

// One product to ZRA (the runner calls this once per row, never in parallel).
export async function uploadOneProduct(id: string): Promise<RunnerResult> {
  const out = readUploadAnswer(await registerProductsWithZra([Number(id)], true))
  if (out.kind !== 'sent') return { ok: false, code: '', msg: 'Nothing was sent.' }
  const line = out.lines[0]
  const ok = line ? line.accepted === true : out.accepted > 0
  return { ok, code: '', msg: line?.message ?? '' }
}
