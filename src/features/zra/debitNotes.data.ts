import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { saveBlob } from '../../utils/download'

// Debit Notes (classic custom/zra/debitnote_list.php) on key-authenticated custom/zra/fapi (4 Dec 2026):
//   GET  custom/zra/fapi/debitnote_list.php (API #511) the rows with plain values (id, ref, date, customer, source_ref, reason, total_ttc,
//        status / status_label, zra_state / zra_label / zra_message, selectable), totals {count, total_ttc, synced, total} and pagination; same
//        SQL, filters (q; search_status "" / 0 / 1 / 2 / pending / synced / failed), sort (ref / date / amount / customer) as the classic. The
//        backend compared 19 filter / sort / page sets and the CSV with the classic page on newecuenta: equal. format=csv = the classic CSV.
//   POST custom/zra/fapi/debitnote.php     (API #512) "Upload selected to ZRA": {action: 'sync', ids} -> {synced, total, results [{id, ref, ok,
//        code, message}]}; 503 when ZRA is not reachable (nothing sent). Never run on newecuenta (a real ZRA submission).
// format=pdf (since 5 Dec 2026): the list's own filters and sort, every page, the classic renderer; starts with %PDF- and is named Debit_Notes_YYYY-MM-DD.pdf.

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

interface FapiDebitNote {
  id: number
  ref: string
  date?: string | null
  customer?: string | null
  source_ref?: string | null
  reason?: string | null
  total_ttc?: number | string | null
  status?: number | null
  status_label?: string | null
  zra_state?: string | null
  zra_label?: string | null
  zra_message?: string | null
  selectable?: boolean
}

interface FapiDebitNoteList {
  items?: FapiDebitNote[]
  totals?: { count?: number; total_ttc?: number | string; synced?: number; total?: number }
  pagination?: { page?: number; pages?: number; total?: number }
}

// "2026-10-31" -> "10/31/2026" and 45 -> "45.00": the classic cells.
const usDay = (v: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '')
  return m ? `${m[2]}/${m[3]}/${m[1]}` : (v ?? '')
}
const money = (v: unknown) => Number(v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Badge colours as the classic cells (seen live: Validated = info, Synced = success, Failed = danger). Draft, Closed and Pending were not seen on
// a classic row (none exists on newecuenta): neutral / neutral / warning are this app's choice.
const STATUS_TONE: Record<number, BadgeTone> = { 0: 'neutral', 1: 'info', 2: 'neutral' }
const ZRA_TONE: Record<string, BadgeTone> = { synced: 'success', failed: 'danger', pending: 'warning' }

export function mapDebitNote(r: FapiDebitNote): DebitNoteRow {
  return {
    id: String(r.id),
    selectable: !!r.selectable,
    ref: r.ref,
    invoiceId: String(r.id),
    date: usDay(r.date),
    customer: r.customer ?? '',
    source: r.source_ref ?? '',
    reason: r.reason ?? '',
    amount: money(r.total_ttc),
    status: { text: r.status_label ?? '', tone: STATUS_TONE[Number(r.status)] ?? 'neutral' },
    zra: { text: r.zra_label ?? '', tone: ZRA_TONE[r.zra_state ?? ''] ?? 'neutral' },
    message: r.zra_message ?? '',
  }
}

const LIST = '/custom/zra/fapi/debitnote_list.php'

function listParams(query: DebitNoteQuery): Record<string, string | number> {
  const p: Record<string, string | number> = { page: query.page, limit: query.per, sort: query.sort, dir: query.dir }
  if (query.q) p.q = query.q
  if (query.status) p.search_status = query.status
  return p
}

export async function fetchDebitNotes(query: DebitNoteQuery, signal?: AbortSignal): Promise<DebitNotePage> {
  const d = await fapiGet<FapiDebitNoteList>(LIST, listParams(query), signal)
  const rows = (d.items ?? []).map(mapDebitNote)
  return {
    rows,
    page: d.pagination?.page ?? query.page,
    pages: Math.max(1, d.pagination?.pages ?? 1),
    filtered: d.pagination?.total ?? rows.length,
    total: d.totals?.total ?? rows.length,
    totals: { count: Number(d.totals?.count ?? rows.length), synced: Number(d.totals?.synced ?? 0), ttc: Number(d.totals?.total_ttc ?? 0) },
  }
}

export function useDebitNotes(query: DebitNoteQuery) {
  return useQuery({ queryKey: ['zra', 'debitNotes', query], queryFn: ({ signal }) => fetchDebitNotes(query, signal), staleTime: 0, placeholderData: keepPreviousData })
}

// The PDF / CSV buttons: every matching debit note (the search, segment and sort, no page). CSV = custom/zra/fapi/debitnote_list.php?format=csv
// (the classic CSV, with the key); PDF = the same call with format=pdf (since 5 Dec 2026: starts with %PDF-, named Debit_Notes_YYYY-MM-DD.pdf; the
// classic file had a byte-order mark and slashes in its name, BUG-149). A name with unsafe characters is still made a valid file name.
export const fileName = (disposition: string | null | undefined, fallback: string) => /filename="?([^";]+)"?/.exec(disposition ?? '')?.[1]?.replace(/[/:*?"<>|]+/g, '-') ?? fallback

export async function downloadDebitNotes(format: 'pdf' | 'csv', query: DebitNoteQuery): Promise<void> {
  const params = listParams(query)
  delete params.page
  delete params.limit
  let res
  try {
    res = await fapi.get<Blob>(LIST, { params: { ...params, format }, responseType: 'blob', timeout: 120000 })
  } catch (e) {
    throw new Error(`Export failed (HTTP ${(e as { response?: { status?: number } }).response?.status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `debit-notes.${format}`))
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

async function syncDebitNotes(ids: string[]): Promise<DebitNoteSyncResult> {
  const d = await fapiPost<{ synced?: number; total?: number; results?: { id?: string | number; ok?: boolean; code?: string; message?: string }[] }>('/custom/zra/fapi/debitnote.php', {
    action: 'sync',
    ids: ids.map(Number),
  })
  const results = (d.results ?? []).map((r) => ({ id: String(r.id ?? ''), ok: !!r.ok, code: r.code ?? '', message: r.message ?? '' }))
  return { synced: d.synced ?? results.filter((r) => r.ok).length, total: d.total ?? results.length, results }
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

