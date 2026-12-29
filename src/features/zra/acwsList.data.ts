import { fapi } from '../../api/axios'
import { saveBlob } from '../../utils/download'
import { fileName } from './debitNotes.data'

// The live ZRA lists (newecuenta 29 Dec 2026) are AcwsList pages (accountancy/workspace/assets/acws-list.js) over a fapi file that answers the API
// key with a GET, outside the {success, data} envelope:
//   ?format=rows&<filters>&datefilter=from - to&sort=&dir=&page=&per= -> {page, per, total, filtered, pages, rows, totals}
//   ?format=csv|pdf with the same filters -> the file.
// The row cells come as HTML (main value, then `.ilsub` lines, status as `.acws-badge <tone>`); they are read into plain values here.

export type AcwsRaw = Record<string, unknown>
export type AcwsSort = { sort: string; dir: 'asc' | 'desc' }

export const str = (v: unknown) => (v == null ? '' : String(v))
export const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
export const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

export interface AcwsCell {
  el: HTMLElement
  main: string
  subs: string[]
}

// One HTML cell: its text without the `.ilsub` lines, and those lines.
export function acwsCell(html: unknown): AcwsCell {
  const el = document.createElement('div')
  el.innerHTML = str(html)
  const subEls = Array.from(el.querySelectorAll<HTMLElement>('.ilsub'))
  subEls.forEach((s) => s.remove())
  return { el, main: clean(el.textContent), subs: subEls.map((s) => clean(s.textContent)).filter(Boolean) }
}

// The first `.acws-badge` of a cell: its text and tone (ok / bad / warn / info / neutral).
export function acwsBadge(el: ParentNode): { text: string; tone: string } | null {
  const b = el.querySelector('.acws-badge')
  if (!b) return null
  return { text: clean(b.textContent), tone: Array.from(b.classList).find((c) => c !== 'acws-badge') ?? '' }
}

// The id in an app-side link of a cell, e.g. "?id=12" or "#/warehouses/1".
export function linkId(el: ParentNode, pattern: RegExp): string {
  for (const a of Array.from(el.querySelectorAll('a[href]'))) {
    const m = (a.getAttribute('href') ?? '').match(pattern)
    if (m) return m[1]
  }
  return ''
}

export function acwsDateFilter(from: string, to: string): string {
  return from && to ? `${from} - ${to}` : from ? `${from} - 2100-12-31` : to ? `1900-01-01 - ${to}` : ''
}

function refusal(d: AcwsRaw, what: string): string | null {
  if (d.success === false || d.ok === false) return str(d.message) || str(d.error) || `Could not load ${what}`
  return null
}

export interface AcwsPage {
  rows: AcwsRaw[]
  page: number
  pages: number
  filtered: number
  totals: AcwsRaw
  raw: AcwsRaw
}

export async function fetchAcwsPage(api: string, params: Record<string, string>, page: number, per: number, what: string, signal?: AbortSignal): Promise<AcwsPage> {
  let d: AcwsRaw
  try {
    const res = await fapi.get(api, { params: { ...params, format: 'rows', page, per }, signal, timeout: 60000 })
    d = (res.data ?? {}) as AcwsRaw
  } catch (e) {
    const resp = (e as { response?: { status?: number; data?: unknown } }).response
    if (resp?.status) throw new Error(refusal((resp.data ?? {}) as AcwsRaw, what) ?? `Backend returned ${resp.status}.`)
    throw e
  }
  const why = refusal(d, what)
  if (why) throw new Error(why)
  return {
    rows: Array.isArray(d.rows) ? (d.rows as AcwsRaw[]) : [],
    page: num(d.page) || page,
    pages: Math.max(1, num(d.pages)),
    filtered: num(d.filtered),
    totals: (d.totals ?? {}) as AcwsRaw,
    raw: d,
  }
}

export async function downloadAcws(api: string, params: Record<string, string>, format: 'csv' | 'pdf', fallback: string): Promise<void> {
  let res
  try {
    res = await fapi.get<Blob>(api, { params: { ...params, format }, responseType: 'blob', timeout: 180000 })
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    throw new Error(`Export failed (HTTP ${status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `${fallback}.${format}`))
}
