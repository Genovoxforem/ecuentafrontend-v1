import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchLegacyText, NOT_SIGNED_IN_MESSAGE, parseLegacyJson } from '../../shared/legacyHtmlFetch'
import { classicFetch, fragment, readDebitNotePageToken } from './debitNotes.data'

// Un-uploaded Customers/Vendors (societe/unuploadedcustomer.php). Like Debit Notes, the classic page is a shell that draws its list in the browser (window.ACWS, acws-list.js,
// societe/js/unuploaded-list.js): its data call is societe/api/list.php?format=rows&zrastatus=unupload&page&per&q&datefilter&sort&dir, a classic-session call (no key-authenticated
// route exists). Checked live on newecuenta on 30 Nov 2026 (4 third parties: 3 customers, 1 vendor): it answers { ok, page, per, pages, total, filtered, rows: [{ rowid, cust_name,
// currency_country, tpin, contact, cust_type, date, zrastatus, ... }], totals: { count, customers, vendors } } with the cells as small HTML fragments. GET works as well as the page's
// POST. `q` searches name, TPIN, e-mail and phone; `datefilter` is "YYYY-MM-DD - YYYY-MM-DD" (the page sends "from - 2100-12-31" or "1900-01-01 - to" for one end); sort cust_name, tpin,
// cust_type or date. The page also draws the All / Draft / Validated / Paid / Unpaid / Abandoned buttons of the invoice list, but `search_status` changes nothing here (4 rows for each),
// so they are not drawn. The Upload button posts { action: 'bulk_sync', ids, token } as JSON to societe/api/zra.php, answered { synced, total, results: [{ ok, message }] }
// (the page's own script); the token is window.ACWS.token of the page. Never test-run: it submits to the live ZRA gateway.

export const UNUPLOADED_CUSTOMERS_PAGE = '/societe/unuploadedcustomer.php'
const LIST = '/societe/api/list.php'
const ZRA = '/societe/api/zra.php'

export const UNUPLOADED_PER_PAGE = [15, 25, 50, 100]
export type UnuploadedSort = 'cust_name' | 'tpin' | 'cust_type' | 'date'

export interface UnuploadedQuery {
  page: number // from 1
  per: number
  q: string
  from: string // YYYY-MM-DD or ''
  to: string
  sort: UnuploadedSort
  dir: 'asc' | 'desc'
}

export interface UnuploadedRow {
  id: string
  name: string
  code: string
  initials: string
  country: string
  currency: string
  tpin: string
  phone: string
  // "P C" (prospect / customer) or "V" (vendor), as the classic page prints the letters
  nature: string[]
  isVendorOnly: boolean
  createdBy: string
  createdById: string
  createdOn: string
  zra: string
  zraNote: string
}

export interface UnuploadedPage {
  rows: UnuploadedRow[]
  page: number
  pages: number
  filtered: number
  totals: { count: number; customers: number; vendors: number }
}

interface RawRow {
  rowid: string | number
  cust_name?: string
  currency_country?: string
  tpin?: string
  contact?: string | null
  cust_type?: string
  date?: string
  zrastatus?: string
}

interface RawList {
  ok?: boolean
  error?: string
  page?: number
  pages?: number
  filtered?: number
  total?: number
  rows?: RawRow[]
  totals?: { count?: number; customers?: number; vendors?: number }
}

const body = (html: unknown) => new DOMParser().parseFromString(`<body>${String(html ?? '')}</body>`, 'text/html').body
const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

// One third party of the list, from the page's own cells.
export function mapUnuploadedRow(r: RawRow): UnuploadedRow {
  const name = body(r.cust_name)
  const country = body(r.currency_country)
  const created = body(r.date)
  const nature = Array.from(body(r.cust_type).querySelectorAll('a')).map((a) => clean(a.textContent))
  const zra = body(r.zrastatus)
  const tip = zra.querySelector('[data-geo]')?.getAttribute('data-geo') ?? ''
  const phone = clean(r.contact)
  return {
    id: String(r.rowid),
    name: clean(name.querySelector('.text-truncate')?.textContent ?? name.querySelector('a')?.textContent),
    code: clean(name.querySelector('small')?.textContent).replace(/^code:\s*/i, ''),
    initials: clean(name.querySelector('.avatar')?.textContent),
    country: clean(country.querySelector('span:not(.badge)')?.textContent),
    currency: clean(country.querySelector('.badge')?.textContent),
    tpin: clean(r.tpin),
    phone: phone === 'null' ? '' : phone,
    nature,
    isVendorOnly: nature.length > 0 && nature.every((n) => n === 'V'),
    createdBy: clean(created.querySelector('a.classfortooltip')?.textContent),
    createdById: new URLSearchParams((created.querySelector('a.classfortooltip')?.getAttribute('href') ?? '').split('?')[1] ?? '').get('id') ?? '',
    createdOn: clean(created.querySelector('small')?.textContent).replace(/^On\s*:\s*/i, ''),
    zra: fragment(r.zrastatus).text,
    zraNote: clean(new DOMParser().parseFromString(`<body>${tip}</body>`, 'text/html').body.textContent),
  }
}

// The page's own "Created from / Created to" rule: an open end becomes 1900-01-01 or 2100-12-31.
export function dateFilter(from: string, to: string): string {
  if (from && to) return `${from} - ${to}`
  if (from) return `${from} - 2100-12-31`
  if (to) return `1900-01-01 - ${to}`
  return ''
}

function listParams(query: UnuploadedQuery, format: string): URLSearchParams {
  return new URLSearchParams({ format, zrastatus: 'unupload', page: String(query.page), per: String(query.per), q: query.q, datefilter: dateFilter(query.from, query.to), sort: query.sort, dir: query.dir })
}

export async function fetchUnuploaded(query: UnuploadedQuery): Promise<UnuploadedPage> {
  const res = await classicFetch(`${LIST}?${listParams(query, 'rows')}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } }, 'Un-uploaded customers/vendors')
  if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
  let data: RawList
  try {
    data = await parseLegacyJson<RawList>(res)
  } catch (e) {
    if (e instanceof Error && e.message === NOT_SIGNED_IN_MESSAGE) throw e
    throw new Error('The list sent back something other than its data. Reload the page to try again.')
  }
  if (data.ok === false) throw new Error(data.error || 'The un-uploaded customers/vendors could not be read.')
  const rows = (data.rows ?? []).map(mapUnuploadedRow)
  return {
    rows,
    page: data.page ?? query.page,
    pages: Math.max(1, data.pages ?? 1),
    filtered: data.filtered ?? rows.length,
    totals: { count: Number(data.totals?.count ?? rows.length), customers: Number(data.totals?.customers ?? 0), vendors: Number(data.totals?.vendors ?? 0) },
  }
}

export function useUnuploaded(query: UnuploadedQuery) {
  return useQuery({ queryKey: ['zra', 'unuploadedCustomers', query], queryFn: () => fetchUnuploaded(query), staleTime: 0, placeholderData: keepPreviousData })
}

// PDF / CSV: the same call with format=pdf|csv and the same filters, no page or page size (the classic script sends none).
export async function downloadUnuploaded(format: 'pdf' | 'csv', query: UnuploadedQuery): Promise<void> {
  const params = listParams(query, format)
  params.delete('page')
  params.delete('per')
  const res = await classicFetch(`${LIST}?${params}`, { credentials: 'same-origin' }, 'Un-uploaded customers/vendors')
  if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`)
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1]?.replace(/[\/:*?"<>|]+/g, '-') ?? `un-uploaded-customers.${format}`
  const blob = await res.blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}

export interface UnuploadedUploadResult {
  synced: number
  total: number
  failures: string[]
}

interface RawUpload {
  synced?: number
  total?: number
  error?: string
  message?: string
  results?: Array<{ ok?: boolean; message?: string }>
}

async function pageToken(): Promise<string> {
  const html = await fetchLegacyText(UNUPLOADED_CUSTOMERS_PAGE).catch((e) => {
    throw e instanceof TypeError ? new Error('The classic login session is not available from this address.') : e
  })
  const token = readDebitNotePageToken(html)
  if (!token) throw new Error('Could not read the backend session token — sign out and back in, then retry.')
  return token
}

// "Upload Customer/vendor": the page's own request. Never run by a test against the live server (it submits to the ZRA gateway).
async function uploadUnuploaded(ids: string[]): Promise<UnuploadedUploadResult> {
  const token = await pageToken()
  const res = await fetch(ZRA, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({ action: 'bulk_sync', ids: ids.map(Number), token }),
  })
  let data: RawUpload
  try {
    data = await parseLegacyJson<RawUpload>(res)
  } catch (e) {
    if (e instanceof Error && e.message === NOT_SIGNED_IN_MESSAGE) throw e
    throw new Error(res.ok ? 'The backend did not answer the upload request.' : `Legacy backend returned ${res.status}.`)
  }
  if (data.error) throw new Error(data.error)
  const results = data.results ?? []
  return {
    synced: data.synced ?? results.filter((r) => r.ok).length,
    total: data.total ?? ids.length,
    failures: results.filter((r) => !r.ok).map((r) => r.message ?? 'Failed'),
  }
}

export function useUploadUnuploaded() {
  const queryClient = useQueryClient()
  return useMutation({
    retry: false, // never re-submit to the ZRA gateway automatically
    mutationFn: (ids: string[]) => uploadUnuploaded(ids),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['zra', 'unuploadedCustomers'] })
    },
  })
}
