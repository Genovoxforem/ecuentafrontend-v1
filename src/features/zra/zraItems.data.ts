import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet } from '../../api/fapiEnvelope'
import { fileName } from './debitNotes.data'
import { saveBlob } from '../../utils/download'

// ZRA Item Details and RRP Item Details on custom/zra/fapi/items.php (API #540, 5 Dec 2026), which replaces the classic custom/zra/selectItems.php and
// selectrrpItems.php (session). One file, type=items|rrp, format=rows|csv|pdf, q, sort, dir, page, per (1-200). Like the classic pages it asks the ZRA
// gateway on every call (about 1.5 s); when the gateway cannot be reached it answers 503 and nothing is sent or written. The rows keep the classic keys
// with plain values (numbers as numbers, null for empty): items { name, code, cls, type, origin, pkg, qtyunit, batch, price, safety, vat, ipl, tl, excise },
// RRP { tpin, manufacturer, code, cls, name, origin, pkg, qtyunit, rrp }. Sort: name, code, price (items) / manufacturer, code, name, rrp (RRP).
// q now always filters (item code or name, and class code; RRP also the manufacturer): filtered is the number of matches, total every item ZRA returned
// (BUG-152: the classic page ignored q, q=zzzzqqq listed all 1,898). Compared with the classic pages by the backend on newecuenta: the same 1,898 items
// and 728 RRP items, page 1 equal, the CSV byte-identical. csv / pdf give every row. A ZRA result code other than 000 answers 200 with that code and no rows.

export type ZraItemsKind = 'items' | 'rrp'
const LABEL: Record<ZraItemsKind, string> = { items: 'ZRA item details', rrp: 'ZRA RRP item details' }
const ITEMS = '/custom/zra/fapi/items.php'

export const ZRA_ITEMS_PER_PAGE = [15, 25, 50, 100]

export interface ZraItemsQuery {
  page: number // from 1
  per: number
  q: string
  sort: string
  dir: 'asc' | 'desc'
}

export type ZraItemsRow = Record<string, string>

export interface ZraItemsPage {
  rows: ZraItemsRow[]
  page: number
  pages: number
  filtered: number
  total: number
  count: number
  gateway: { code: string; message: string } | null
}

interface RawList {
  page?: number
  pages?: number
  filtered?: number
  total?: number
  rows?: Array<Record<string, unknown>>
  totals?: { count?: number }
  zra?: { code?: string; msg?: string } | null
}

// No sort = the order ZRA returns, which is the classic page's order (0011C013AA, 02300GS08407, ... checked live 11 Dec 2026). An unknown sort ("date")
// is refused: "Invalid parameters — sort: One of name, code, price", so sort is sent only once a column is chosen.
const listParams = (kind: ZraItemsKind, query: ZraItemsQuery, format: string) => ({ type: kind, format, q: query.q, ...(query.sort ? { sort: query.sort, dir: query.dir } : {}) })

export async function fetchZraItems(kind: ZraItemsKind, query: ZraItemsQuery, signal?: AbortSignal): Promise<ZraItemsPage> {
  const data = await fapiGet<RawList>(ITEMS, { ...listParams(kind, query, 'rows'), page: query.page, per: query.per }, signal)
  // the screen shows text: a number prints as it is, null as empty
  const rows = (data.rows ?? []).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)])))
  const code = data.zra?.code ?? ''
  return {
    rows,
    page: data.page ?? query.page,
    pages: Math.max(1, data.pages ?? 1),
    filtered: data.filtered ?? rows.length,
    total: data.total ?? rows.length,
    count: Number(data.totals?.count ?? data.filtered ?? rows.length),
    // "000" is the gateway's success code; anything else is its own message
    gateway: code && code !== '000' ? { code, message: data.zra?.msg ?? '' } : null,
  }
}

export function useZraItems(kind: ZraItemsKind, query: ZraItemsQuery) {
  return useQuery({ queryKey: ['zra', 'gatewayItems', kind, query], queryFn: ({ signal }) => fetchZraItems(kind, query, signal), staleTime: 1000 * 30, placeholderData: keepPreviousData })
}

// PDF / CSV: the same call with format=pdf|csv and the same search and sort, no page or page size (every row). The CSV is byte-identical to the classic
// one; the PDF is the classic PDF with nothing before %PDF- and named <Title>_YYYY-MM-DD.pdf.
export async function downloadZraItems(kind: ZraItemsKind, format: 'pdf' | 'csv', query: ZraItemsQuery): Promise<void> {
  let res
  try {
    res = await fapi.get<Blob>(ITEMS, { params: listParams(kind, query, format), responseType: 'blob', timeout: 180000 })
  } catch (e) {
    const status = (e as { response?: { status?: number } }).response?.status
    const what = LABEL[kind][0].toUpperCase() + LABEL[kind].slice(1)
    throw new Error(status === 503 ? `${what} could not be exported: the ZRA server cannot be reached.` : `Export failed (HTTP ${status ?? '?'})`)
  }
  saveBlob(res.data, fileName(String(res.headers?.['content-disposition'] ?? ''), `${kind === 'items' ? 'zra-items' : 'zra-rrp-items'}.${format}`))
}
