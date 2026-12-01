import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isCrossOriginDeployment } from '../../api/backends'
import { fetchLegacyText, NOT_SIGNED_IN_MESSAGE, parseLegacyJson } from '../../shared/legacyHtmlFetch'

// Debit Notes (custom/zra/debitnote_list.php). Since 30 Nov 2026 the classic page is a shell that draws its list in the browser (window.ACWS, acws-list.js,
// custom/zra/js/debitnote-list.js): the page itself holds no table, so reading its HTML printed "The list on this backend page was not recognised". The rows come
// from the page's own data call, debitnote_list.php?format=rows&page&per&q&search_status&sort&dir (checked live on newecuenta, 30 Nov 2026: GET works as well as the
// page's POST; 5 debit notes; search_status "" all, 0 draft, 1 validated, 2 closed, pending, synced, failed; q searches ref, customer, source and ZRA message; sort ref,
// date, customer, amount; page / per page). It answers { ok, page, per, pages, total, filtered, rows: [{ rowid, selectable, ref, date, customer, source, reason, ttc, status,
// zra, zra_msg }], totals: { count, synced, ttc, total } } with the ref, status and ZRA cells as small HTML fragments. The "Upload selected to ZRA" button is its own script:
// POST debitnote_ajax.php with action=sync, the page's own token (window.ACWS.token) and ids[0..n], answered with { ok, error?, results: [{ id, ok, code, message }], synced,
// total }. Still a classic-session call: no key-authenticated (fapi) route exists for debit notes (checked 11 and 30 Nov 2026).

export const DEBIT_NOTES_PATH = '/custom/zra/debitnote_list.php'

// The segments of the classic page (its All / Draft / Validated / Closed / Pending ZRA / Synced / Failed buttons).
export const DEBIT_NOTE_SEGMENTS = [
  { value: '', label: 'All' },
  { value: '0', label: 'Draft' },
  { value: '1', label: 'Validated' },
  { value: '2', label: 'Closed' },
  { value: 'pending', label: 'Pending ZRA' },
  { value: 'synced', label: 'Synced' },
  { value: 'failed', label: 'Failed' },
]
export const DEBIT_NOTE_PER_PAGE = [15, 25, 50, 100]

export type DebitNoteSort = 'ref' | 'date' | 'customer' | 'amount'

export interface DebitNoteQuery {
  page: number // from 1
  per: number
  q: string
  status: string
  sort: DebitNoteSort
  dir: 'asc' | 'desc'
}

export type BadgeTone = 'info' | 'success' | 'danger' | 'warning' | 'neutral'

export interface DebitNoteRow {
  id: string
  // false once the gateway accepted the debit note: it has no tick box
  selectable: boolean
  ref: string
  invoiceId: string
  date: string
  customer: string
  source: string
  reason: string
  amount: string
  status: { text: string; tone: BadgeTone }
  zra: { text: string; tone: BadgeTone }
  message: string
}

export interface DebitNotePage {
  rows: DebitNoteRow[]
  page: number
  pages: number
  filtered: number
  total: number
  totals: { count: number; synced: number; ttc: number }
}

interface RawDebitNoteRow {
  rowid: number | string
  selectable?: number | boolean
  ref: string
  date: string
  customer: string
  source: string
  reason: string
  ttc: string
  status: string
  zra: string
  zra_msg: string
}

interface RawDebitNoteList {
  ok?: boolean
  error?: string
  page?: number
  pages?: number
  filtered?: number
  total?: number
  rows?: RawDebitNoteRow[]
  totals?: { count?: number; synced?: number; ttc?: string | number }
}

// A cell comes as an HTML fragment (a link, a badge): its text, its first link and the colour class of its badge.
export function fragment(html: unknown): { text: string; href: string | null; tone: BadgeTone } {
  const doc = new DOMParser().parseFromString(`<body>${String(html ?? '')}</body>`, 'text/html')
  const cls = doc.body.querySelector('[class*="theme-"]')?.className ?? ''
  const tone: BadgeTone = /theme-success/.test(cls) ? 'success' : /theme-danger/.test(cls) ? 'danger' : /theme-warning/.test(cls) ? 'warning' : /theme-info/.test(cls) ? 'info' : 'neutral'
  return { text: (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim(), href: doc.body.querySelector('a[href]')?.getAttribute('href') ?? null, tone }
}

const queryParam = (href: string | null, name: string) => new URLSearchParams((href ?? '').split('?')[1] ?? '').get(name) ?? ''

// The three calls below read the classic page with the classic login session. From another address than the backend's (the deployed site) the browser blocks them
// and says only "Failed to fetch": say what is going on instead.
export async function classicFetch(url: string, init: RequestInit, what = 'Debit notes'): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (e) {
    if (e instanceof TypeError) {
      throw new Error(
        isCrossOriginDeployment()
          ? `${what} are read from the classic backend page, which needs the classic login session. That session is not available from this address, so the list cannot be shown here yet.`
          : 'The backend could not be reached.',
      )
    }
    throw e
  }
}

function listParams(query: DebitNoteQuery, format: string): URLSearchParams {
  return new URLSearchParams({ format, page: String(query.page), per: String(query.per), q: query.q, search_status: query.status, sort: query.sort, dir: query.dir })
}

export async function fetchDebitNotes(query: DebitNoteQuery): Promise<DebitNotePage> {
  const res = await classicFetch(`${DEBIT_NOTES_PATH}?${listParams(query, 'rows')}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } })
  if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
  let data: RawDebitNoteList
  try {
    data = await parseLegacyJson<RawDebitNoteList>(res)
  } catch (e) {
    if (e instanceof Error && e.message === NOT_SIGNED_IN_MESSAGE) throw e
    throw new Error('The debit notes list sent back something other than its data. Reload the page to try again.')
  }
  if (!data.ok) throw new Error(data.error || 'The debit notes list could not be read.')
  const rows = (data.rows ?? []).map((r): DebitNoteRow => {
    const ref = fragment(r.ref)
    return {
      id: String(r.rowid),
      selectable: !!r.selectable,
      ref: ref.text,
      invoiceId: queryParam(ref.href, 'facid') || queryParam(ref.href, 'id'),
      date: fragment(r.date).text,
      customer: fragment(r.customer).text,
      source: fragment(r.source).text,
      reason: fragment(r.reason).text,
      amount: fragment(r.ttc).text,
      status: { text: fragment(r.status).text, tone: fragment(r.status).tone },
      zra: { text: fragment(r.zra).text, tone: fragment(r.zra).tone },
      message: fragment(r.zra_msg).text,
    }
  })
  return {
    rows,
    page: data.page ?? query.page,
    pages: Math.max(1, data.pages ?? 1),
    filtered: data.filtered ?? rows.length,
    total: data.total ?? rows.length,
    totals: { count: Number(data.totals?.count ?? rows.length), synced: Number(data.totals?.synced ?? 0), ttc: Number(data.totals?.ttc ?? 0) },
  }
}

export function useDebitNotes(query: DebitNoteQuery) {
  return useQuery({ queryKey: ['zra', 'debitNotes', query], queryFn: () => fetchDebitNotes(query), staleTime: 0, placeholderData: keepPreviousData })
}

// The PDF / CSV buttons of the classic page: the same call with format=pdf|csv and the same filters (search, status segment, sort), answered as a file with every matching
// debit note: the classic script sends no page or page size (checked live 30 Nov 2026: with or without them the CSV holds all 5 rows, 4 for the Failed segment). The PDF's
// name comes with slashes ("Debit_Notes_11/30/2026.pdf"), which a file name cannot hold, and the PDF body starts with a UTF-8 byte-order mark ahead of "%PDF-" (viewers accept it).
export async function downloadDebitNotes(format: 'pdf' | 'csv', query: DebitNoteQuery): Promise<void> {
  const params = listParams(query, format)
  params.delete('page')
  params.delete('per')
  const res = await classicFetch(`${DEBIT_NOTES_PATH}?${params}`, { credentials: 'same-origin' })
  if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`)
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1]?.replace(/[\/:*?"<>|]+/g, '-') ?? `debit-notes.${format}`
  const blob = await res.blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}

export interface DebitNoteSyncOutcome {
  id: string
  ok: boolean
  code: string
  message: string
}
export interface DebitNoteSyncResult {
  synced: number
  total: number
  results: DebitNoteSyncOutcome[]
}

interface RawSyncResponse {
  ok?: boolean
  error?: string
  synced?: number
  total?: number
  results?: { id?: string | number; ok?: boolean; code?: string; message?: string }[]
}

// The page's own token: the classic script posts window.ACWS.token (the page's "meta anti-csrf" token is another one).
export function readDebitNotePageToken(html: string): string {
  const acws = html.match(/window\.ACWS\s*=\s*(\{[^;]*\});/)
  if (acws) {
    try {
      const token = (JSON.parse(acws[1]) as { token?: string }).token
      if (token) return token
    } catch {
      /* fall through to the meta / hidden input below */
    }
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return doc.querySelector<HTMLMetaElement>('meta[name="anti-csrf-currenttoken"]')?.content ?? doc.querySelector<HTMLInputElement>('input[name="token"]')?.value ?? ''
}

async function listPageToken(): Promise<string> {
  const token = readDebitNotePageToken(await fetchLegacyText(DEBIT_NOTES_PATH).catch((e) => { throw e instanceof TypeError ? new Error('The classic login session is not available from this address.') : e }))
  if (!token) throw new Error('Could not read the backend session token — sign out and back in, then retry.')
  return token
}

async function syncDebitNotes(ids: string[]): Promise<DebitNoteSyncResult> {
  const token = await listPageToken()
  const body = new URLSearchParams({ action: 'sync', token })
  ids.forEach((id, i) => body.set(`ids[${i}]`, id))
  const res = await fetch('/custom/zra/debitnote_ajax.php', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
    body,
  })
  let data: RawSyncResponse
  try {
    data = await parseLegacyJson<RawSyncResponse>(res)
  } catch (e) {
    if (e instanceof Error && e.message === NOT_SIGNED_IN_MESSAGE) throw e
    throw new Error(res.ok ? 'The backend did not answer the upload request.' : `Legacy backend returned ${res.status}.`)
  }
  if (!data.ok) throw new Error(data.error || 'Upload failed')
  const results = (data.results ?? []).map((r) => ({ id: String(r.id ?? ''), ok: !!r.ok, code: r.code ?? '', message: r.message ?? '' }))
  return { synced: data.synced ?? results.filter((r) => r.ok).length, total: data.total ?? results.length, results }
}

export function useSyncDebitNotes() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false, // an upload is a real submission to the ZRA gateway
    mutationFn: (ids: string[]) => syncDebitNotes(ids),
    // Each row's ZRA Status / ZRA Message change with the upload.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['zra', 'debitNotes'] })
    },
  })
}

