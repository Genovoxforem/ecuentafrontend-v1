import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { NOT_SIGNED_IN_MESSAGE, parseLegacyJson } from '../../shared/legacyHtmlFetch'
import { classicFetch } from './debitNotes.data'

// ZRA Item Details (custom/zra/selectItems.php) and RRP Item Details (custom/zra/selectrrpItems.php). Since 30 Nov 2026 both classic pages are shells (window.ACWS, acws-list.js,
// custom/zra/js/select-items.js and selectrrp-items.js): the page no longer embeds the gateway answer as `var jsonData`, so reading its HTML found nothing and the app showed "No items
// found" while the server page listed 1,881 items and 717 RRP items. The rows come from the page's own data call, <page>?format=rows&page&per&q&sort&dir (classic session; checked live on
// newecuenta, 30 Nov 2026: GET works, about 1.5 s because every call asks the ZRA gateway). It answers { ok, page, per, pages, total, filtered, rows, totals: { count }, zra: { code, msg } }
// with plain values (no HTML): items { name, code, cls, type, origin, pkg, qtyunit, batch, price, safety, vat, ipl, tl, excise }, RRP { tpin, manufacturer, code, cls, name, origin, pkg,
// qtyunit, rrp }. sort: name, code, price (items) and manufacturer, code, name, rrp (RRP). format=csv and format=pdf give every row. Items `q`: see the note in the md (the answer's
// `filtered` stays the total for a name search, and a code-like q is the gateway's item-code lookup).

export type ZraItemsKind = 'items' | 'rrp'
const PATH: Record<ZraItemsKind, string> = { items: '/custom/zra/selectItems.php', rrp: '/custom/zra/selectrrpItems.php' }
const LABEL: Record<ZraItemsKind, string> = { items: 'ZRA item details', rrp: 'ZRA RRP item details' }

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
  ok?: boolean
  error?: string
  page?: number
  pages?: number
  filtered?: number
  total?: number
  rows?: Array<Record<string, unknown>>
  totals?: { count?: number }
  zra?: { code?: string; msg?: string } | null
}

const params = (query: ZraItemsQuery, format: string) => new URLSearchParams({ format, page: String(query.page), per: String(query.per), q: query.q, sort: query.sort, dir: query.dir })

export async function fetchZraItems(kind: ZraItemsKind, query: ZraItemsQuery): Promise<ZraItemsPage> {
  const res = await classicFetch(`${PATH[kind]}?${params(query, 'rows')}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } }, LABEL[kind][0].toUpperCase() + LABEL[kind].slice(1))
  if (!res.ok) throw new Error(`Legacy backend returned ${res.status}.`)
  let data: RawList
  try {
    data = await parseLegacyJson<RawList>(res)
  } catch (e) {
    if (e instanceof Error && e.message === NOT_SIGNED_IN_MESSAGE) throw e
    throw new Error('The list sent back something other than its data. Reload the page to try again.')
  }
  if (data.ok === false) throw new Error(data.error || 'The ZRA server could not be read.')
  const rows = (data.rows ?? []).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v == null ? '' : String(v)])))
  const code = data.zra?.code ?? ''
  return {
    rows,
    page: data.page ?? query.page,
    pages: Math.max(1, data.pages ?? 1),
    filtered: data.filtered ?? rows.length,
    total: data.total ?? rows.length,
    count: Number(data.totals?.count ?? data.total ?? rows.length),
    // "000" is the gateway's success code; anything else is its own message
    gateway: code && code !== '000' ? { code, message: data.zra?.msg ?? '' } : null,
  }
}

export function useZraItems(kind: ZraItemsKind, query: ZraItemsQuery) {
  return useQuery({ queryKey: ['zra', 'gatewayItems', kind, query], queryFn: () => fetchZraItems(kind, query), staleTime: 1000 * 30, placeholderData: keepPreviousData })
}

// PDF / CSV: the same call with format=pdf|csv and the same search and sort, no page or page size (every row).
export async function downloadZraItems(kind: ZraItemsKind, format: 'pdf' | 'csv', query: ZraItemsQuery): Promise<void> {
  const p = params(query, format)
  p.delete('page')
  p.delete('per')
  const res = await classicFetch(`${PATH[kind]}?${p}`, { credentials: 'same-origin' }, LABEL[kind][0].toUpperCase() + LABEL[kind].slice(1))
  if (!res.ok) throw new Error(`Export failed (HTTP ${res.status})`)
  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1]?.replace(/[/:*?"<>|]+/g, '-') ?? `${kind === 'items' ? 'zra-items' : 'zra-rrp-items'}.${format}`
  const blob = await res.blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 4000)
}
