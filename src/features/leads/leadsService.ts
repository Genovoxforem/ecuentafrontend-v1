import { looksLikeLegacyLoginPageText, NOT_SIGNED_IN_MESSAGE } from '../../shared/legacyHtmlFetch'
import { fapiGet } from '../../api/fapiEnvelope'
import { AssetApiError } from '../fixedAsset/assetService'

// Client for the Lead Management backend on newecuenta (leads/leads_ajax.php, deals_ajax.php, activities_ajax.php, settings_ajax.php; the
// customer picker reads societe/fapi since 4 Dec 2026, see lookupCustomers). Read 3 Dec 2026 from the classic page's own scripts (leads/js/*.js + accountancy/workspace/assets/
// acws-core.js / acws-list.js) and checked live:
//   - a read is a GET with ?action=...; the two lists are a form-encoded POST to ?format=rows (page, per, q, filters, datefilter "from - to",
//     sort, dir) and their CSV export is a GET ?format=csv with the same parameters;
//   - a write is a JSON POST whose body carries `token` (+ X-CSRF-Token header); the token is window.ACWS.token printed in leads/index.php;
//   - every answer is {success, data, message, errors}, EXCEPT leads_ajax.php?format=rows which answers the list object bare
//     ({rows, page, pages, filtered, totals ...}); deals_ajax.php?format=rows answers it inside the envelope;
//   - a refusal is {success:false, message, errors:{field:[text]}}; a 409 with data.can_force is a calendar clash the user may override;
//   - these endpoints answer the classic PHP SESSION COOKIE only (the app's X-API-Key, DOLAPIKEY and Bearer all get the login page, checked).
// A refusal is thrown as the Fixed Asset error class so the form dialogs show its field errors; LeadsApiError adds the 409 data.
const BASE = '/leads/'
const TOKEN_PAGE = '/leads/index.php'

export type LeadsFile = 'leads_ajax.php' | 'deals_ajax.php' | 'activities_ajax.php' | 'settings_ajax.php'
export type Params = Record<string, string | number | boolean | null | undefined>

interface Envelope<T> {
  success?: boolean
  data?: T
  message?: string | null
  errors?: unknown
}

export interface LeadsReply<T> {
  data: T
  message: string | null
}

export class LeadsApiError extends AssetApiError {
  data: unknown
  constructor(message: string, status: number, errors: Record<string, unknown> = {}, data: unknown = null) {
    super(message, status, errors)
    this.name = 'LeadsApiError'
    this.data = data
  }
}

export function query(params?: Params): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T
  } catch {
    // a dev backend prints PHP notices ahead of the JSON; the answer still parses from its first `{"`
    const start = text.indexOf('{"')
    if (start < 0) return null
    try {
      return JSON.parse(text.slice(start)) as T
    } catch {
      return null
    }
  }
}

// window.ACWS of leads/index.php: {"token", "currency", "rights":{export, read, write, delete, convert, assign, import, settings, readall},
// "userId", "isAdmin", "urls":{...}}. The token is needed for every write; the rights decide which buttons the classic page shows.
export interface LeadsConfig {
  token: string
  currency: string
  userId: number
  isAdmin: boolean
  rights: Record<string, boolean>
}

let configRead: Promise<LeadsConfig> | null = null

function sessionLost(): LeadsApiError {
  configRead = null
  return new LeadsApiError(NOT_SIGNED_IN_MESSAGE, 401)
}

function errorMap(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
}

async function readText(res: Response): Promise<string> {
  const text = await res.text()
  if (looksLikeLegacyLoginPageText(text)) throw sessionLost()
  return text
}

async function readReply<T>(res: Response): Promise<LeadsReply<T>> {
  const body = parseJson<Envelope<T>>(await readText(res))
  if (!body) throw new LeadsApiError(res.ok ? 'The server did not answer with data. Reload the page to try again.' : `Backend returned ${res.status}.`, res.status)
  if (!res.ok || body.success === false) throw new LeadsApiError(body.message || `Backend returned ${res.status}.`, res.status, errorMap(body.errors), body.data ?? null)
  return { data: body.data as T, message: body.message ?? null }
}

async function fetchChecked(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { credentials: 'same-origin', ...init })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new LeadsApiError('Could not reach the server. Check the connection and try again.', 0)
  }
}

export async function leadsGet<T>(file: LeadsFile, params?: Params, signal?: AbortSignal): Promise<T> {
  const res = await fetchChecked(`${BASE}${file}${query(params)}`, { headers: { Accept: 'application/json' }, signal })
  return (await readReply<T>(res)).data
}

// The list contract of acws-list.js: POST ?format=rows, form-encoded. The leads list answers bare, the deals list inside the envelope.
export async function leadsRows<T>(file: LeadsFile, params: Params, signal?: AbortSignal): Promise<T> {
  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) body.set(k, v === undefined || v === null ? '' : String(v))
  const res = await fetchChecked(`${BASE}${file}?format=rows`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal,
  })
  const j = parseJson<Envelope<T> & Record<string, unknown>>(await readText(res))
  if (!j) throw new LeadsApiError(`The list did not load (HTTP ${res.status}).`, res.status)
  if (j.success === false) throw new LeadsApiError(j.message || `Backend returned ${res.status}.`, res.status, errorMap(j.errors))
  if (j.success === true && j.data && typeof j.data === 'object') return j.data as T
  return j as unknown as T
}

export function parseLeadsConfig(html: string): LeadsConfig | null {
  const m = /window\.ACWS\s*=\s*(\{.*?\});\s*<\/script>/s.exec(html)
  const raw = m ? parseJson<Record<string, unknown>>(m[1]) : null
  const token = typeof raw?.token === 'string' ? raw.token : /name="anti-csrf-newtoken"\s+content="([^"]+)"/.exec(html)?.[1]
  if (!token) return null
  const rights = raw?.rights && typeof raw.rights === 'object' ? (raw.rights as Record<string, boolean>) : {}
  return {
    token,
    currency: typeof raw?.currency === 'string' ? raw.currency : '',
    userId: Number(raw?.userId) || 0,
    isAdmin: raw?.isAdmin === true,
    rights,
  }
}

async function fetchConfig(): Promise<LeadsConfig> {
  const res = await fetchChecked(TOKEN_PAGE, { headers: { Accept: 'text/html' } })
  const cfg = parseLeadsConfig(await readText(res))
  if (!cfg) throw new LeadsApiError('The lead page did not give a security token. Sign in again to open its session.', 0)
  return cfg
}

export function readLeadsConfig(force = false): Promise<LeadsConfig> {
  if (!force && configRead) return configRead
  const p = fetchConfig()
  configRead = p
  p.catch(() => {
    if (configRead === p) configRead = null
  })
  return p
}

const readToken = async (force: boolean) => (await readLeadsConfig(force)).token

// For tests: forget the kept page settings.
export function resetLeadsToken() {
  configRead = null
}

async function send<T>(file: LeadsFile, body: Record<string, unknown>, retried: boolean): Promise<LeadsReply<T>> {
  const token = await readToken(retried)
  const res = await fetchChecked(`${BASE}${file}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify({ ...body, token }),
  })
  if (res.status === 403 && !retried) return send<T>(file, body, true)
  return readReply<T>(res)
}

export const leadsPost = <T>(file: LeadsFile, body: Record<string, unknown>) => send<T>(file, body, false)

// CSV import: multipart POST of action=import, skipdupes, csvfile and the token (leads-common.js openImportDialog).
export async function leadsImport<T>(file: File, skipDupes: boolean): Promise<LeadsReply<T>> {
  const token = await readToken(false)
  const fd = new FormData()
  fd.append('action', 'import')
  fd.append('skipdupes', skipDupes ? '1' : '0')
  fd.append('csvfile', file)
  fd.append('token', token)
  const res = await fetchChecked(`${BASE}leads_ajax.php`, { method: 'POST', headers: { Accept: 'application/json' }, body: fd })
  return readReply<T>(res)
}

// The list's "⬇ CSV" button: GET ?format=csv with the list's own parameters; the file name comes from Content-Disposition.
export async function downloadLeadsCsv(file: LeadsFile, params: Params): Promise<void> {
  const res = await fetchChecked(`${BASE}${file}?format=csv&${query(params).slice(1)}`, { headers: { Accept: 'text/csv,*/*' } })
  const blob = await res.blob()
  if (!res.ok || blob.type.includes('html') || blob.type.includes('json')) {
    const text = await blob.text()
    if (looksLikeLegacyLoginPageText(text)) throw sessionLost()
    throw new LeadsApiError(parseJson<Envelope<unknown>>(text)?.message || `Export failed (HTTP ${res.status}).`, res.status)
  }
  const m = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') || '')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = m?.[1] ?? 'export.csv'
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    URL.revokeObjectURL(a.href)
    a.remove()
  }, 4000)
}

// ---- customer search (the forms' "Customer" picker) -----------------------------------------------------------------------------------
// societe/fapi/search.php?q= with the API key (4 Dec 2026, S-1 of Sales_Fapi_Creation_04Dec2026.md); it replaces the session-only
// societe/api/lookup.php. Compared live on newecuenta on 4 Dec 2026: the same customers for a search by code, TPIN, e-mail, phone and name.
// An empty search lists the customers, as the classic lookup does; search.php answers none for q="", so they come from
// societe/fapi/list.php?type=customer (the same rows in the same order). The label is the classic lookup's `text`: "<customer code> - <name>".
export interface CustomerHit {
  id: number
  text: string
  name: string
  email: string
  phone: string
  code_client: string
}

interface FapiCustomer {
  id: number
  name: string
  code_client?: string | null
  email?: string | null
  phone?: string | null
}

export async function lookupCustomers(q: string, signal?: AbortSignal): Promise<CustomerHit[]> {
  const term = q.trim()
  const d = term
    ? await fapiGet<{ items?: FapiCustomer[] }>('/societe/fapi/search.php', { q: term, type: 'customer', limit: 20 }, signal)
    : await fapiGet<{ items?: FapiCustomer[] }>('/societe/fapi/list.php', { type: 'customer', limit: 20 }, signal)
  return (d.items ?? []).map((c) => ({
    id: c.id,
    text: c.code_client ? `${c.code_client} - ${c.name}` : c.name,
    name: c.name,
    email: c.email ?? '',
    phone: c.phone ?? '',
    code_client: c.code_client ?? '',
  }))
}
