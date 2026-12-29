import axios from 'axios'
import { fapi } from '../../api/axios'
import { AssetApiError } from '../fixedAsset/assetService'

// Client for the Layby (installment) backend on newecuenta: installment/fapi/plans.php, payments.php, receipts.php, reports.php, settings.php, wizard.php and
// invoice_pdf.php (fapi round of 18 Dec 2026, API #563-#569). They answer the same JSON as the session files installment/api/*.php the pages used before
// (the answers of plans / payments / receipts / reports / settings / wizard bootstrap were read on newecuenta with the API key on 18 Dec 2026), but sign in with the
// X-API-Key header like every other fapi, so the page no longer reads a CSRF token out of installment/dashboard.php.
//   - every answer is {success, data, message, errors}; a refusal is {success:false, message, errors:{field:[text]}} with a 4xx status;
//   - a write is a JSON POST whose body is the one the classic page's script sends, without the token.
//     NOT VERIFIED: no write was run on live (newecuenta is live; only reads were tested), so the write bodies follow the classic scripts only.
// A refusal is thrown as the Fixed Asset error class (AssetApiError) so the shared form dialog shows its field errors.
const BASE = '/installment/fapi/'
// The invoice wizard of the "New invoice" mode of Create (form-encoded POST) and, from fapi round 17 (21 Dec 2026), the key-authenticated lines endpoint
// (compta/facture/fapi/invoice_lines.php: actions addLine, updateLine, deleteLine, getLines - read on newecuenta by GET only; its write bodies follow the live create.js script, NOT run on live).
export const WIZARD_API = `${BASE}wizard.php`
export const LINES_API = '/compta/facture/fapi/invoice_lines.php'

export type Params = Record<string, string | number | boolean | null | undefined>

interface Envelope<T> {
  success?: boolean
  data?: T
  message?: string | null
  errors?: unknown
  error?: string
}

export interface InstallmentReply<T> {
  data: T
  message: string | null
}

function errorMap(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
}

function clean(params?: Params): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null && v !== '') out[k] = v
  return out
}

// Turns an axios answer / failure into the data or an AssetApiError carrying the server's message and field errors.
function refused(e: unknown): never {
  if (axios.isCancel(e) || (e instanceof DOMException && e.name === 'AbortError')) throw e
  if (axios.isAxiosError(e)) {
    const body = e.response?.data as Envelope<unknown> | undefined
    const status = e.response?.status ?? 0
    if (!e.response) throw new AssetApiError('Could not reach the server. Check the connection and try again.', 0)
    throw new AssetApiError(body?.message || body?.error || `Backend returned ${status}.`, status, errorMap(body?.errors))
  }
  throw e
}

function readReply<T>(body: Envelope<T> | undefined, status: number): InstallmentReply<T> {
  if (!body || typeof body !== 'object') throw new AssetApiError('The server did not answer with data. Reload the page to try again.', status)
  if (body.success === false) throw new AssetApiError(body.message || body.error || `Backend returned ${status}.`, status, errorMap(body.errors))
  return { data: body.data as T, message: body.message ?? null }
}

export async function installmentGet<T>(file: string, params?: Params, signal?: AbortSignal): Promise<T> {
  try {
    const res = await fapi.get<Envelope<T>>(`${BASE}${file}`, { params: clean(params), signal })
    return readReply<T>(res.data, res.status).data
  } catch (e) {
    return refused(e)
  }
}

export async function installmentPost<T>(file: string, body: Record<string, unknown>): Promise<InstallmentReply<T>> {
  try {
    const res = await fapi.post<Envelope<T>>(`${BASE}${file}`, body)
    return readReply<T>(res.data, res.status)
  } catch (e) {
    return refused(e)
  }
}

// Form-encoded POST to the invoice wizard (and the lines API); an answer with success:false is a refusal.
export async function invoiceApiPost<T>(url: string, params: Record<string, string | number | null | undefined>): Promise<T> {
  const b = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) b.set(k, String(v))
  try {
    const res = await fapi.post<Envelope<T>>(url, b)
    return readReply<T>(res.data, res.status).data
  } catch (e) {
    return refused(e)
  }
}

async function fetchFile(file: string, params: Params): Promise<{ blob: Blob; name: string | null }> {
  try {
    const res = await fapi.get<Blob>(`${BASE}${file}`, { params: clean(params), responseType: 'blob' })
    const blob = res.data
    if (blob.type.includes('json')) {
      // a JSON answer where a file was asked for: its own message, or (a PDF built in the browser) not a file at all
      const body = JSON.parse(await blob.text()) as Envelope<unknown>
      throw new AssetApiError(body.message || 'The server did not send a file.', res.status, errorMap(body.errors))
    }
    const name = /filename="?([^";]+)"?/.exec(String(res.headers?.['content-disposition'] ?? ''))?.[1] ?? null
    return { blob, name }
  } catch (e) {
    if (e instanceof AssetApiError) throw e
    if (axios.isAxiosError(e) && e.response?.data instanceof Blob) {
      const text = await e.response.data.text()
      let message = ''
      try {
        message = (JSON.parse(text) as Envelope<unknown>).message ?? ''
      } catch {
        /* not JSON */
      }
      throw new AssetApiError(message || `Backend returned ${e.response.status}.`, e.response.status)
    }
    return refused(e)
  }
}

// A file the backend builds (CSV / PDF), fetched with the key and saved - the page never navigates to a backend .php address.
export async function downloadInstallmentFile(file: string, params: Params, filename: string): Promise<void> {
  const { blob, name } = await fetchFile(file, params)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name ?? filename
  document.body.appendChild(a)
  a.click()
  setTimeout(() => {
    URL.revokeObjectURL(a.href)
    a.remove()
  }, 500)
}

export async function openInstallmentPdf(file: string, params: Params): Promise<void> {
  const { blob } = await fetchFile(file, params)
  window.open(URL.createObjectURL(blob), '_blank', 'noopener')
}
