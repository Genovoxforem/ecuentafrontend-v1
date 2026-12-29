import { fapi } from '../api/axios'
import { isCrossOriginDeployment, resolveBackendUrl } from '../api/backends'
import { waitForLegacySession } from '../features/auth/legacySession'
import { looksLikeLegacyLoginPageText } from './legacyHtmlFetch'

// Files kept by the server (the PDFs the cards list, attached files, receipts) are served by classic pages such as /document.php, which need the
// classic PHP session; the app signs in with its API key only, so without that session the server answers its sign-in page instead of the file
// (checked on newecuenta 28 Dec 2026: /document.php?modulepart=facture&file=IN-V-26-0109/IN-V-26-0109.pdf answered text/html, the sign-in page;
// after the classic sign-in the same GET answered application/pdf, 11,382 bytes, the stored file). The file is therefore fetched first: a file
// comes back as it is, the sign-in page as ClassicSignInNeeded so the page can ask for the password once (LegacyReconnectForm) and fetch again.
// Key-authenticated streams (…/fapi/…?action=download) go with the API key.

export class ClassicSignInNeeded extends Error {
  constructor() {
    super('The server asks to sign in again before it sends this file.')
    this.name = 'ClassicSignInNeeded'
  }
}

/** The same-origin path of a server URL: the backend origin and the dev document root (<root>/htdocs) are dropped. */
export function backendPath(url: string): string {
  let path = url
  if (/^https?:\/\//i.test(path)) {
    const u = new URL(path)
    path = `${u.pathname}${u.search}${u.hash}`
  }
  path = path.replace(/^\/[^/]+\/htdocs(?=\/|$)/, '')
  return path.startsWith('/') ? path : `/${path}`
}

const isKeyStream = (path: string) => /\/fapi\//.test(path)

// filename="IN-V-26-0109.pdf" / filename*=UTF-8''…
function fileNameOf(disposition: string | null | undefined, path: string): string {
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(disposition ?? '')
  if (star) return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''))
  const plain = /filename="?([^";]+)"?/i.exec(disposition ?? '')
  if (plain) return plain[1].trim()
  const q = new URLSearchParams(path.split('?')[1] ?? '')
  const file = q.get('file') ?? q.get('name') ?? ''
  return file.split('/').pop() || 'document'
}

export interface BackendFile {
  blob: Blob
  name: string
}

// An invoice's own PDF (/document.php?modulepart=facture&file=<REF>/<REF>.pdf, invoices and credit notes) also comes with the API key, so it needs
// no password: compta/facture/fapi/merge_pdfs.php (API #676) answers the stored PDF of the invoices it is given as one file (application/pdf);
// with one invoice that is the invoice's PDF (checked on newecuenta 28 Dec 2026: IN-V-26-0114, id 180, the stored 1-page freight invoice). It only
// reads the stored file (no generate_missing / skip_missing is sent). The invoice id comes from the list search (list.php?search=<REF>&type=all).
// Any other file, or a failure here, goes the classic way below.
function invoicePdfRef(path: string): string | null {
  if (!/^\/document\.php\?/.test(path)) return null
  const q = new URLSearchParams(path.split('?')[1] ?? '')
  if (q.get('modulepart') !== 'facture') return null
  const m = /^([^/]+)\/([^/]+)\.pdf$/i.exec(q.get('file') ?? '')
  return m && m[1] === m[2] ? m[1] : null
}

async function invoiceIdByRef(ref: string): Promise<number | null> {
  const res = await fapi.get<{ data?: { items?: Array<{ id: number; ref: string }> } }>('/compta/facture/fapi/list.php', { params: { search: ref, type: 'all', limit: 20 } })
  return res.data?.data?.items?.find((i) => i.ref === ref)?.id ?? null
}

/** The invoice PDF through the API key, or null when the file is not an invoice's own PDF or the key route cannot send it. */
export async function fetchInvoicePdfByKey(url: string, invoiceId?: number): Promise<BackendFile | null> {
  const ref = invoicePdfRef(backendPath(url))
  if (!ref) return null
  try {
    const id = invoiceId ?? (await invoiceIdByRef(ref))
    if (!id) return null
    const res = await fapi.post<Blob>('/compta/facture/fapi/merge_pdfs.php', { invoice_ids: [id] }, { responseType: 'blob', timeout: 60000 })
    const blob = res.data
    if (!(blob instanceof Blob) || !/pdf/i.test(blob.type || String(res.headers?.['content-type'] ?? ''))) return null
    return { blob: blob.type ? blob : new Blob([blob], { type: 'application/pdf' }), name: `${ref}.pdf` }
  } catch {
    return null
  }
}

/** Fetches a file the server keeps. Throws ClassicSignInNeeded when the server answers its sign-in page. */
export async function fetchBackendFile(url: string): Promise<BackendFile> {
  const path = backendPath(url)
  const invoicePdf = await fetchInvoicePdfByKey(path)
  if (invoicePdf) return invoicePdf
  if (isKeyStream(path)) {
    const res = await fapi.get<Blob>(path, { responseType: 'blob', timeout: 60000 })
    const blob = res.data
    if (/text\/html/i.test(blob.type) && looksLikeLegacyLoginPageText(await blob.text())) throw new ClassicSignInNeeded()
    return { blob, name: fileNameOf(res.headers['content-disposition'] as string | undefined, path) }
  }
  await waitForLegacySession()
  const res = await fetch(resolveBackendUrl(path), { credentials: isCrossOriginDeployment() ? 'include' : 'same-origin' })
  const blob = await res.blob()
  if (/text\/html/i.test(res.headers.get('content-type') ?? '') && looksLikeLegacyLoginPageText(await blob.text())) throw new ClassicSignInNeeded()
  if (!res.ok) throw new Error(`The server could not send the file (${res.status}).`)
  return { blob, name: fileNameOf(res.headers.get('content-disposition'), path) }
}

/** Opens a fetched file in a new tab (a window opened during the click, so the browser does not block it), or saves it. */
export function showBackendFile(file: BackendFile, how: 'open' | 'download', target?: Window | null) {
  const url = URL.createObjectURL(file.blob)
  if (how === 'open') {
    if (target && !target.closed) target.location.href = url
    else if (!window.open(url, '_blank')) how = 'download'
  }
  if (how === 'download') {
    target?.close()
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
  // the opened tab keeps its own copy once loaded
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}

/** Whether a server answer is the classic sign-in page (for pages loaded into a frame). */
export async function classicPageNeedsSignIn(url: string): Promise<boolean> {
  await waitForLegacySession()
  const res = await fetch(resolveBackendUrl(backendPath(url)), { credentials: isCrossOriginDeployment() ? 'include' : 'same-origin' })
  if (!/text\/html/i.test(res.headers.get('content-type') ?? '')) return false
  return looksLikeLegacyLoginPageText(await res.text())
}
