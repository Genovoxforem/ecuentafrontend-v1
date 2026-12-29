import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { acwsBadge, acwsCell, acwsDateFilter, clean, downloadAcws, fetchAcwsPage, linkId, num, str, type AcwsRaw, type AcwsSort } from './acwsList.data'
import type { RunnerResult } from './components/ZraUploadRunner'

// ZRA > Unuploaded Stock List as the live "Stock Movements — ZRA Upload" page (product/stock/js/zra-movement-list.js, newecuenta 29 Dec 2026): an
// AcwsList over product/stock/fapi/zra_movement_list.php (key GET checked 29 Dec 2026):
//   ?status=pending|failed|uploaded|''&warehouse=&mtype=&q=&inventorycode=&user=&datefilter=&sort=&dir=&page=&per= -> rows + totals {pending,
//   failed, uploaded, all, count} + canSend.
// Upload: POST {action: 'upload', ids: [id]}, one movement per call as live -> {success, data: {rows: [{status: sent|skipped|..., reason, zra:
// {result_code, result_msg}}]}} (the endpoint runs product/stock/fapi/zraallupdatestock.php). Not run on newecuenta: a real upload reaches ZRA.
const API = '/product/stock/fapi/zra_movement_list.php'

export type MovementStatus = 'pending' | 'failed' | 'uploaded' | ''

export interface MovementFilter {
  status: MovementStatus
  warehouse: string
  mtype: string
  q: string
  inventorycode: string
  user: string
  from: string
  to: string
}
export const EMPTY_MOVEMENT_FILTER: MovementFilter = { status: 'pending', warehouse: '', mtype: '', q: '', inventorycode: '', user: '', from: '', to: '' }

// live: the movement type select
export const MOVEMENT_TYPES: Array<[string, string]> = [
  ['0', 'Increase (correction/transfer)'],
  ['1', 'Decrease (correction/transfer)'],
  ['2', 'Decrease'],
  ['3', 'Increase'],
]

export interface MovementRow {
  id: string
  ref: string
  date: string
  productId: string
  product: string
  productLabel: string
  warehouseId: string
  warehouse: string
  user: string
  type: string
  typeTone: string
  typeSubs: string[]
  qty: string
  qtySub: string
  status: string
  tone: string
  statusSubs: string[]
  // "Upload" / "Retry" when it can be sent; else the reason badge (e.g. "No ZRA item code") and its title
  sendLabel: string
  blocked: string
  blockedTitle: string
  selectable: boolean
}

export interface MovementPage {
  rows: MovementRow[]
  page: number
  pages: number
  filtered: number
  totals: { pending: number; failed: number; uploaded: number; all: number }
  canSend: boolean
}

export function mapMovementRow(r: AcwsRaw): MovementRow {
  const ref = acwsCell(r.ref)
  const product = acwsCell(r.product)
  const wh = acwsCell(r.warehouse)
  const type = acwsCell(r.movement)
  const qty = acwsCell(r.qty)
  const status = acwsCell(r.status)
  const sb = acwsBadge(status.el)
  const tb = acwsBadge(type.el)
  const act = document.createElement('div')
  act.innerHTML = str(r.actions)
  const up = act.querySelector('[data-up]')
  const reason = act.querySelector('.acws-badge')
  const sel = document.createElement('div')
  sel.innerHTML = str(r.sel)
  return {
    id: str(r.id) || clean(up?.getAttribute('data-up')),
    ref: ref.main,
    date: ref.subs.join(' · '),
    productId: linkId(product.el, /[?&]product=(\d+)/),
    product: product.main,
    productLabel: product.subs.join(' · '),
    warehouseId: linkId(wh.el, /warehouses\/(\d+)/),
    warehouse: wh.main,
    user: wh.subs.join(' · '),
    type: tb?.text ?? type.main,
    typeTone: tb?.tone ?? '',
    typeSubs: type.subs,
    qty: qty.main,
    qtySub: qty.subs.join(' · '),
    status: sb?.text ?? status.main,
    tone: sb?.tone ?? '',
    statusSubs: status.subs,
    sendLabel: up ? clean(up.textContent) || 'Upload' : '',
    blocked: up ? '' : clean(reason?.textContent),
    blockedTitle: up ? '' : clean(reason?.getAttribute('title')),
    selectable: !!sel.querySelector('input[type=checkbox]'),
  }
}

export function movementParams(f: MovementFilter, sort: AcwsSort): Record<string, string> {
  return {
    q: f.q.trim(),
    status: f.status,
    warehouse: f.warehouse,
    mtype: f.mtype,
    inventorycode: f.inventorycode.trim(),
    user: f.user.trim(),
    datefilter: acwsDateFilter(f.from, f.to),
    sort: sort.sort,
    dir: sort.dir,
  }
}

export async function fetchMovements(f: MovementFilter, page: number, per: number, sort: AcwsSort, signal?: AbortSignal): Promise<MovementPage> {
  const d = await fetchAcwsPage(API, movementParams(f, sort), page, per, 'the stock movements', signal)
  const t = d.totals
  return {
    rows: d.rows.map(mapMovementRow),
    page: d.page,
    pages: d.pages,
    filtered: d.filtered,
    totals: { pending: num(t.pending), failed: num(t.failed), uploaded: num(t.uploaded), all: num(t.all) },
    canSend: d.raw.canSend === true,
  }
}

export function useZraMovements(f: MovementFilter, page: number, per: number, sort: AcwsSort, enabled: boolean) {
  return useQuery({
    queryKey: ['zra', 'movement-list', f, page, per, sort],
    queryFn: ({ signal }) => fetchMovements(f, page, per, sort, signal),
    enabled,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: false,
  })
}

export const downloadMovements = (format: 'csv' | 'pdf', f: MovementFilter, sort: AcwsSort) => downloadAcws(API, movementParams(f, sort), format, 'zra-stock-movements')

// One movement to ZRA (the runner calls this once per movement, never in parallel); the live answer rules.
export async function uploadOneMovement(id: string): Promise<RunnerResult> {
  let j: AcwsRaw
  try {
    j = ((await fapi.post(API, { action: 'upload', ids: [Number(id)] }, { timeout: 120000 })).data ?? {}) as AcwsRaw
  } catch (e) {
    const data = ((e as { response?: { data?: unknown } }).response?.data ?? {}) as AcwsRaw
    return { ok: false, code: 'HTTP', msg: str(data.message) || (e instanceof Error ? e.message : 'Refused') }
  }
  if (!j.success) return { ok: false, code: 'HTTP', msg: str(j.message) || 'Refused' }
  const rows = ((j.data as AcwsRaw | undefined)?.rows ?? []) as AcwsRaw[]
  const row = rows[0] ?? {}
  const z = (row.zra ?? {}) as AcwsRaw
  if (row.status === 'skipped') return { ok: true, code: '', msg: str(row.reason) || 'Already accepted' }
  return { ok: row.status === 'sent', code: str(z.result_code), msg: str(z.result_msg) || str(row.reason) }
}
