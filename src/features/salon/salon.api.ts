// The Salon & Spa workspace's own backend (custom/salon/app.php is a single-page app that talks to custom/salon/api/index.php?action=<name>).
// Observed on newecuenta (GET only, 25 Nov 2026): the API does NOT take the app's X-API-Key (401 token_missing / token_invalid with the login's key,
// JWT or token as Authorization bearer). app.php prints a per-session token in `window.SALON = {"token":…,"base":…,"user":…}` and the page sends it as
// `Authorization: Bearer <token>` next to the legacy PHP session cookie. This client does the same, through the same-origin proxy (/custom/*), the way the
// Hotel Suite does (hotelApi.ts). The token is read once from app.php and read again once when the API says it is missing or invalid.
import { looksLikeLegacyLoginPageText, NOT_SIGNED_IN_MESSAGE } from '../../shared/legacyHtmlFetch'

const APP_PAGE = '/custom/salon/app.php?mainmenu=salon&leftmenu=salon_workspace'
const API = '/custom/salon/api/index.php'

export class SalonApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'SalonApiError'
    this.status = status
    this.code = code
  }
}

type Params = Record<string, string | number | undefined>

let tokenRead: Promise<string> | null = null

async function fetchToken(): Promise<string> {
  let html: string
  try {
    html = await (await fetch(APP_PAGE, { credentials: 'include' })).text()
  } catch {
    throw new SalonApiError(0, 'offline', 'Could not reach the salon service.')
  }
  if (looksLikeLegacyLoginPageText(html)) throw new SalonApiError(401, 'not_signed_in', NOT_SIGNED_IN_MESSAGE)
  const m = /window\.SALON\s*=\s*(\{[^\n]*?\});/.exec(html)
  let token = ''
  if (m) {
    try {
      token = String((JSON.parse(m[1]) as { token?: unknown }).token ?? '')
    } catch {
      /* the object is read below as a failure */
    }
  }
  if (!token) throw new SalonApiError(0, 'no_token', 'The salon page did not give a session token. Sign in again to open its session.')
  return token
}

function readToken(force = false): Promise<string> {
  if (!force && tokenRead) return tokenRead
  const p = fetchToken()
  tokenRead = p
  p.catch(() => {
    if (tokenRead === p) tokenRead = null
  })
  return p
}

function query(params: Params): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  return q.toString()
}

async function request<T>(action: string, params: Params, retried: boolean): Promise<T> {
  const token = await readToken(retried)
  let res: Response
  try {
    res = await fetch(`${API}?${query({ action, ...params })}`, { credentials: 'include', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  } catch {
    throw new SalonApiError(0, 'offline', 'Could not reach the salon service.')
  }
  const text = await res.text()
  let body: Record<string, unknown>
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    // The login page comes back when there is no legacy session cookie.
    throw new SalonApiError(res.status, 'not_json', looksLikeLegacyLoginPageText(text) ? NOT_SIGNED_IN_MESSAGE : 'The salon service did not answer with data.')
  }
  const code = String(body.error ?? '')
  if (res.status === 401 && (code === 'token_missing' || code === 'token_invalid') && !retried) return request<T>(action, params, true)
  if (!res.ok || body.ok === false || body.error) throw new SalonApiError(res.status, code || `http_${res.status}`, String(body.message ?? body.error ?? `Request failed (${res.status})`))
  return body as T
}

export const salonGet = <T>(action: string, params: Params = {}) => request<T>(action, params, false)
