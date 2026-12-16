import axios from 'axios'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadAllAccounts } from '../generalLedger/accountList.data'

// Client for the Fixed Asset backend, the key-authenticated files asset/fapi/assets.php, depreciation.php, reports.php, setup.php and dashboard.php
// (FA-1, 9 Dec 2026: the twins of the session-only asset/api/* files the pages used from 11 Nov to 8 Dec), and the ledger account list its forms use
// (accountancy/workspace/fapi/accounts.php since 4 Dec 2026). Shapes read on newecuenta from the page scripts of the asset pages (asset/js/list.js, new.js,
// run.js, reports.js, setup.js, view.js):
//   - every answer is {success, data, message, errors}; a refused request is {success:false, message, errors:{field:[text]}} with a 4xx status
//     (422 for a field error, 409 when the disposal needs the depreciation caught up first, carried in errors.due);
//   - the calls carry the app's X-API-Key like every other fapi call, so there is no classic session, no token read from window.ACWS and no CSRF header;
//   - a read is a GET with ?action=...; a write is a JSON POST whose body carries the action (as the classic file took it).
// Checked live on newecuenta, 9 Dec 2026 (GET only): 17 reads (options, list x2, get x2, supplier_lines, dashboard, depreciation preview, 5 reports, 4 setup
// lists) answer the same JSON from asset/fapi as from asset/api, key by key. NOT RUN on the live server: the writes (save, put_in_service, post, move, dispose,
// delete, reverse, policy / claim / setup writes, depreciation post), so the key-authenticated write path is not verified yet.
const BASE = '/asset/fapi/'
const ACCOUNTS_URL = '/accountancy/workspace/fapi/accounts.php'

export type Params = Record<string, string | number | null | undefined>

export class AssetApiError extends Error {
  status: number
  // Same name the other clients give an HTTP status so the query client does not retry a refused (4xx) request.
  httpStatus: number
  errors: Record<string, unknown>
  constructor(message: string, status: number, errors: Record<string, unknown> = {}) {
    super(message)
    this.name = 'AssetApiError'
    this.status = status
    this.httpStatus = status
    this.errors = errors
  }
}

interface Envelope<T> {
  success?: boolean
  data?: T
  message?: string | null
  errors?: unknown
}

export interface AssetReply<T> {
  data: T
  message: string | null
}

function cleanParams(params?: Params): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null && v !== '') out[k] = v
  return out
}

function fieldErrors(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
}

// The text of one field error: a string, or a list of strings.
export function errorText(value: unknown): string {
  const list = Array.isArray(value) ? value : [value]
  return list.filter((v): v is string => typeof v === 'string').join(' ')
}

// One answer of the key-authenticated asset files: the envelope's data, or an AssetApiError carrying the status, the message and the field errors.
function readReply<T>(status: number, body: unknown): AssetReply<T> {
  const env = body && typeof body === 'object' ? (body as Envelope<T>) : null
  const ok = status >= 200 && status < 300
  if (!env) throw new AssetApiError(ok ? 'The server did not answer with data. Reload the page to try again.' : `Backend returned ${status}.`, status)
  if (!ok || env.success === false) throw new AssetApiError(env.message || `Backend returned ${status}.`, status, fieldErrors(env.errors))
  return { data: env.data as T, message: env.message ?? null }
}

async function call<T>(run: () => Promise<{ status: number; data: unknown }>): Promise<AssetReply<T>> {
  try {
    const res = await run()
    return readReply<T>(res.status, res.data)
  } catch (e) {
    if (e instanceof AssetApiError || axios.isCancel(e)) throw e
    // A refused (4xx) answer the fapi instance rejected: read it the same way as an accepted one.
    if (axios.isAxiosError(e) && e.response) return readReply<T>(e.response.status, e.response.data)
    throw new AssetApiError('Could not reach the server. Check the connection and try again.', 0)
  }
}

export async function assetGetUrl<T>(url: string, params?: Params, signal?: AbortSignal): Promise<T> {
  return (await call<T>(() => fapi.get(url, { params: cleanParams(params), signal, headers: { Accept: 'application/json' } }))).data
}

export const assetGet = <T>(file: string, params?: Params, signal?: AbortSignal) => assetGetUrl<T>(`${BASE}${file}`, params, signal)

// ---- writes ---------------------------------------------------------------------------------------------------------
export const assetPost = <T>(file: string, body: Record<string, unknown>, params?: Params) =>
  call<T>(() => fapi.post(`${BASE}${file}`, body, { params: cleanParams(params), headers: { Accept: 'application/json', 'Content-Type': 'application/json' } }))

// ---- ledger accounts --------------------------------------------------------------------------------------------------
export interface LedgerAccount {
  number: string
  label: string
}

// The account pickers' list: accountancy/workspace/fapi/accounts.php?all=1 (API #532, 4 Dec 2026), the key-authenticated copy of the classic
// workspace list (active accounts of the CHARTOFACCOUNTS chart, account-number order; 7 parameter sets compared live on newecuenta: identical).
// accountancy/fapi/coa.php (every active account) stays the fallback; the session-only accountancy/workspace/api/accounts.php is no longer called.
export async function fetchLedgerAccounts(): Promise<LedgerAccount[]> {
  try {
    const d = await fapiGet<{ accounts?: Array<{ number?: string | number; label?: string }> }>(ACCOUNTS_URL, { all: 1 })
    return (d.accounts ?? []).map((a) => ({ number: String(a.number ?? ''), label: String(a.label ?? '') })).filter((a) => a.number)
  } catch {
    // fall back to coa.php below
  }
  const rows = await loadAllAccounts()
  return rows.filter((a) => a.active !== 0 && a.account_number).map((a) => ({ number: String(a.account_number), label: String(a.label ?? '') }))
}
