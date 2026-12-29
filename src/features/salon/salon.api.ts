// The Salon & Spa workspace's backend. Since 22 Dec 2026 the backend has a key-authenticated copy of the Salon API: custom/salon/fapi/index.php?action=<name>
// (#670; the same action registry, rights and handlers as the session API custom/salon/api/index.php, only the sign-in differs). It takes the same
// X-API-Key as every other fapi, so no classic session cookie and no page token (window.SALON in app.php) is needed any more: the screens work right after
// sign-in and after a reload. Answers keep the Salon format ({"ok":true,...} or {"error","message"}), not the fapi envelope. GET reads; writes are POST and
// are wired one screen at a time with salonPost below (Expense types first). Checked on newecuenta, 22 Dec 2026 (GET only): no key -> 401 api_key_missing; with the key boot, bookingList, invoiceList, dashboard,
// purchaseList, bankAccounts, clientGroups and staffList answer; a right the user card lacks answers 403 forbidden with its message.
import { getStoredToken } from '../../api/axios'
import { resolveBackendUrl } from '../../api/backends'

const API = '/custom/salon/fapi/index.php'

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

function query(params: Params): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
  return q.toString()
}

export async function salonGet<T>(action: string, params: Params = {}): Promise<T> {
  const key = getStoredToken()
  if (!key) throw new SalonApiError(401, 'api_key_missing', 'Sign in again to open the salon.')
  let res: Response
  try {
    res = await fetch(resolveBackendUrl(`${API}?${query({ action, ...params })}`), { headers: { 'X-API-Key': key, Accept: 'application/json' } })
  } catch {
    throw new SalonApiError(0, 'offline', 'Could not reach the salon service.')
  }
  const text = await res.text()
  let body: Record<string, unknown>
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    throw new SalonApiError(res.status, 'not_json', 'The salon service did not answer with data.')
  }
  const code = String(body.error ?? '')
  if (!res.ok || body.ok === false || body.error) throw new SalonApiError(res.status, code || `http_${res.status}`, String(body.message ?? body.error ?? `Request failed (${res.status})`))
  return body as T
}

// A write: POST, form-encoded like the classic screens, with an idempotency key so a repeated click is not saved twice.
// A user who must enter a staff PIN first (error staff_pin_required) gets the server's message; the PIN box is not built.
export async function salonPost<T>(action: string, params: Params = {}): Promise<T> {
  const key = getStoredToken()
  if (!key) throw new SalonApiError(401, 'api_key_missing', 'Sign in again to open the salon.')
  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, String(v))
  const uid = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now() + Math.random())
  let res: Response
  try {
    res = await fetch(resolveBackendUrl(`${API}?${query({ action })}`), {
      method: 'POST',
      headers: { 'X-API-Key': key, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'X-Idempotency-Key': `${action}:${uid}` },
      body: body.toString(),
    })
  } catch {
    throw new SalonApiError(0, 'offline', 'Could not reach the salon service.')
  }
  const text = await res.text()
  let out: Record<string, unknown>
  try {
    out = text ? JSON.parse(text) : {}
  } catch {
    throw new SalonApiError(res.status, 'not_json', 'The salon service did not answer with data.')
  }
  const code = String(out.error ?? '')
  if (!res.ok || out.ok === false || out.error) {
    const err = new SalonApiError(res.status, code || `http_${res.status}`, String(out.message ?? out.error ?? `Request failed (${res.status})`))
    ;(err as SalonApiError & { field?: string; data?: unknown }).field = typeof out.field === 'string' ? out.field : ''
    // Extra details of the refusal (for example the rows an attendance save refused) are kept for the screen.
    ;(err as SalonApiError & { data?: unknown }).data = out.data ?? out
    throw err
  }
  return out as T
}

// A write that sends a file (the company logo): multipart, same key and idempotency header as salonPost.
export async function salonUpload<T>(action: string, form: FormData): Promise<T> {
  const key = getStoredToken()
  if (!key) throw new SalonApiError(401, 'api_key_missing', 'Sign in again to open the salon.')
  const uid = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now() + Math.random())
  let res: Response
  try {
    res = await fetch(resolveBackendUrl(`${API}?${query({ action })}`), { method: 'POST', headers: { 'X-API-Key': key, Accept: 'application/json', 'X-Idempotency-Key': `${action}:${uid}` }, body: form })
  } catch {
    throw new SalonApiError(0, 'offline', 'Could not reach the salon service.')
  }
  const text = await res.text()
  let out: Record<string, unknown>
  try {
    out = text ? JSON.parse(text) : {}
  } catch {
    throw new SalonApiError(res.status, 'not_json', 'The salon service did not answer with data.')
  }
  if (!res.ok || out.ok === false || out.error) throw new SalonApiError(res.status, String(out.error ?? `http_${res.status}`), String(out.message ?? out.error ?? 'Upload failed'))
  return out as T
}
