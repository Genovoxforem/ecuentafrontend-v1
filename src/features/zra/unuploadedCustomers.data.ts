import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// ZRA > Un-uploaded Customers / Vendors (classic societe/unuploadedcustomer.php) on key-authenticated fapi since 4 Dec 2026 (Sales S-3 / S-4):
//   GET  societe/fapi/unuploaded.php?page&limit&q&date_from&date_to&sort&dir[&format=csv]   (API #490; replaces societe/api/list.php?format=rows
//        &zrastatus=unupload) -> {items, pagination, totals {count, customers, vendors}, columns, ...}: plain values instead of the classic HTML
//        cells. The backend compared 24 filter sets with the classic list (rows, order, every decoded cell, totals) and 4 CSV exports (byte-equal).
//        format=pdf answers 501 (the classic PDF builder writes temp files on the server) with its message, which the page shows.
//   POST societe/fapi/zra_sync.php {ids}   (API #491; replaces societe/api/zra.php bulk_sync + page token) -> {synced, total, results: [{id, name,
//        ok, code, message}]}; 503 with `reachability` when ZRA refuses a connect (nothing sent). Never test-run: it submits to the live ZRA gateway.
// Checked live on newecuenta 4 Dec 2026 (GET): 3 third parties (2 customers, 1 vendor), the same as the classic list.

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

export interface FapiUnuploadedItem {
  id: number
  name: string
  code_client?: string | null
  code_fournisseur?: string | null
  nature?: Array<{ key: string; label: string; short: string }>
  tpin?: string | null
  currency?: string | null
  country?: string | null
  phone?: string | null
  datetime_creation?: string | null
  created_by?: string | null
  created_by_id?: number | null
  zra_status_label?: string | null
  zra_status_note?: string | null
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

// "2026-09-16T16:04:24+00:00" -> "09/16/2026 04:04 PM": the classic list prints the stored time as it is (16:04 -> 04:04 PM, checked 4 Dec 2026).
// A time with an offset ("2026-12-04T10:47:11+00:00", UTC) is shown in the user's own time zone, as the classic page does: CU2612-00003 prints
// "12/04/2026 04:17 PM" there for a browser on UTC+05:30 (newecuenta, 11 Dec 2026). A time without an offset is printed as it is.
export function classicDateTime(iso: string | null | undefined): string {
  const text = iso ?? ''
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(text)
  if (!m) return ''
  let [y, mo, d, h, mi] = [m[1], m[2], m[3], Number(m[4]), m[5]]
  if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(text)) {
    const t = new Date(text)
    if (!Number.isNaN(t.getTime())) {
      const two = (n: number) => String(n).padStart(2, '0')
      ;[y, mo, d, h, mi] = [String(t.getFullYear()), two(t.getMonth() + 1), two(t.getDate()), t.getHours(), two(t.getMinutes())]
    }
  }
  return `${mo}/${d}/${y} ${String(h % 12 || 12).padStart(2, '0')}:${mi} ${h < 12 ? 'AM' : 'PM'}`
}

export function mapUnuploadedRow(r: FapiUnuploadedItem): UnuploadedRow {
  const nature = (r.nature ?? []).map((n) => n.short)
  return {
    id: String(r.id),
    name: r.name,
    code: r.code_client || r.code_fournisseur || '',
    initials: initialsOf(r.name),
    country: r.country ?? '',
    currency: r.currency ?? '',
    tpin: r.tpin ?? '',
    phone: r.phone ?? '',
    nature,
    isVendorOnly: nature.length > 0 && nature.every((n) => n === 'V'),
    createdBy: r.created_by ?? '',
    createdById: r.created_by_id != null ? String(r.created_by_id) : '',
    createdOn: classicDateTime(r.datetime_creation),
    zra: r.zra_status_label ?? '',
    zraNote: r.zra_status_note ?? '',
  }
}

function listParams(query: UnuploadedQuery): Record<string, string | number | undefined> {
  return {
    page: query.page,
    limit: query.per,
    q: query.q || undefined,
    date_from: query.from || undefined,
    date_to: query.to || undefined,
    sort: query.sort,
    dir: query.dir,
  }
}

const PATH = '/societe/fapi/unuploaded.php'

export async function fetchUnuploaded(query: UnuploadedQuery): Promise<UnuploadedPage> {
  const d = await fapiGet<{ items: FapiUnuploadedItem[]; pagination?: { page: number; pages: number; total: number }; totals?: { count: number; customers: number; vendors: number } }>(PATH, listParams(query))
  const rows = (d.items ?? []).map(mapUnuploadedRow)
  return {
    rows,
    page: d.pagination?.page ?? query.page,
    pages: Math.max(1, d.pagination?.pages ?? 1),
    filtered: d.pagination?.total ?? rows.length,
    totals: { count: Number(d.totals?.count ?? rows.length), customers: Number(d.totals?.customers ?? 0), vendors: Number(d.totals?.vendors ?? 0) },
  }
}

export function useUnuploaded(query: UnuploadedQuery) {
  return useQuery({ queryKey: ['zra', 'unuploadedCustomers', query], queryFn: () => fetchUnuploaded(query), staleTime: 0, placeholderData: keepPreviousData })
}

// PDF / CSV: the same filters, no page or page size (the classic script sends none). The PDF is refused with 501 and the backend's message.
export async function downloadUnuploaded(format: 'pdf' | 'csv', query: UnuploadedQuery): Promise<void> {
  const params = { ...listParams(query), page: undefined, limit: undefined, format }
  let res
  try {
    res = await fapi.get<Blob>(PATH, { params, responseType: 'blob', timeout: 120000 })
  } catch (e) {
    const data = (e as { response?: { data?: unknown; status?: number } }).response?.data
    let message = ''
    if (data instanceof Blob) {
      try {
        message = (JSON.parse(await data.text()) as { message?: string }).message ?? ''
      } catch {
        /* not JSON */
      }
    }
    throw new Error(message || `Export failed (HTTP ${(e as { response?: { status?: number } }).response?.status ?? '?'})`)
  }
  const name = /filename="?([^";]+)"?/.exec(String(res.headers?.['content-disposition'] ?? ''))?.[1]?.replace(/[\/:*?"<>|]+/g, '-') ?? `un-uploaded-customers.${format}`
  const link = document.createElement('a')
  link.href = URL.createObjectURL(res.data)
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

// "Upload Customer/vendor". Never run by a test against the live server (it submits to the ZRA gateway).
async function uploadUnuploaded(ids: string[]): Promise<UnuploadedUploadResult> {
  const d = await fapiPost<{ synced?: number; total?: number; results?: Array<{ ok?: boolean; name?: string; message?: string }> }>('/societe/fapi/zra_sync.php', { ids: ids.map(Number) })
  const results = d?.results ?? []
  return {
    synced: d?.synced ?? results.filter((r) => r.ok).length,
    total: d?.total ?? ids.length,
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
