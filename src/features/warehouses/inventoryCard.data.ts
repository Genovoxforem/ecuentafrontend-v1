import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// One inventory count as the live card shows it (product/inventory/list.php#/card/<id>, product/inventory/js/card.js,
// newecuenta 29 Dec 2026). It reads product/inventory/fapi/list.php?id= and changes through card.php (validate, record,
// update, savelines, addline, deleteline, assignlots, setdraft, cancel, clone, delete) and scan.php. The field names are
// the ones card.js reads; the answer has no published sample.

const LIST = '/product/inventory/fapi/list.php'
const CARD = '/product/inventory/fapi/card.php'
const SCAN = '/product/inventory/fapi/scan.php'
const OPTIONS = '/product/inventory/fapi/options.php'

export interface CardUser {
  name: string
}
export interface CardLine {
  id: number
  fkWarehouse: number
  warehouse: { id: number; ref: string }
  fkProduct: number
  product: { id: number; ref: string; label: string; barcode: string }
  batch: string
  lot: { id: number; eatby: string; sellby: string } | null
  usesLots: boolean
  qtyView: number | null
  expected: number
  expectedValuation: number
  pmpRealEffective: number | null
  pmpExpectedEffective: number
  movementId: number
}
export interface CardAction {
  allowed: boolean
  subWarehouseQuestion: boolean
}
export interface InventoryCardData {
  inventory: {
    id: number
    ref: string
    title: string
    status: number
    fkWarehouse: number
    warehouse: { id: number; ref: string; label: string } | null
    product: { id: number; ref: string; label: string } | null
    categories: { id: number; label: string }[]
    dateInventory: string
    dateCreation: string
    author: CardUser | null
    dateValidation: string
    validator: CardUser | null
    dateModification: string
    modifiedBy: CardUser | null
  }
  actions: Record<string, CardAction>
  lines: CardLine[]
  lineCount: number
  currency: string
  prevId: number
  nextId: number
  linked: { type: string; id: number }[]
}
export interface InventoryFlags {
  productbatch: boolean
  barcode: boolean
  manageRealPmp: boolean
  // live page config has eatby / sellby; list.php flags do not carry them, so the lot date fields stay hidden
  eatby: boolean
  sellby: boolean
}

const n = (v: unknown) => Number(v) || 0
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const user = (u: any): CardUser | null => (u ? { name: s(u.name || u.login) } : null)

export function mapCard(d: any): InventoryCardData {
  const v = d?.inventory ?? {}
  const acts: Record<string, CardAction> = {}
  for (const [k, a] of Object.entries((d?.actions ?? {}) as Record<string, any>)) acts[k] = { allowed: Boolean(a?.allowed), subWarehouseQuestion: Boolean(a?.sub_warehouse_question) }
  return {
    inventory: {
      id: n(v.id),
      ref: s(v.ref),
      title: s(v.title),
      status: n(v.status),
      fkWarehouse: n(v.fk_warehouse),
      warehouse: v.warehouse ? { id: n(v.warehouse.id), ref: s(v.warehouse.ref), label: s(v.warehouse.label) } : null,
      product: v.product && v.product.id ? { id: n(v.product.id), ref: s(v.product.ref), label: s(v.product.label) } : null,
      categories: ((v.categories ?? []) as any[]).map((c) => ({ id: n(c.id), label: s(c.label) })),
      dateInventory: s(v.date_inventory),
      dateCreation: s(v.date_creation),
      author: user(v.author),
      dateValidation: s(v.date_validation),
      validator: user(v.validator),
      dateModification: s(v.date_modification),
      modifiedBy: user(v.modified_by),
    },
    actions: acts,
    lines: ((d?.lines ?? []) as any[]).map(
      (l): CardLine => ({
        id: n(l.id),
        fkWarehouse: n(l.fk_warehouse),
        warehouse: { id: n(l.warehouse?.id ?? l.fk_warehouse), ref: s(l.warehouse?.ref) },
        fkProduct: n(l.fk_product),
        product: { id: n(l.product?.id ?? l.fk_product), ref: s(l.product?.ref), label: s(l.product?.label), barcode: s(l.product?.barcode) },
        batch: s(l.batch),
        lot: l.lot ? { id: n(l.lot.id), eatby: s(l.lot.eatby), sellby: s(l.lot.sellby) } : null,
        usesLots: Boolean(l.uses_lots),
        qtyView: l.qty_view === null || l.qty_view === undefined || l.qty_view === '' ? null : Number(l.qty_view),
        expected: n(l.expected),
        expectedValuation: n(l.expected_valuation),
        pmpRealEffective: l.pmp_real_effective === null || l.pmp_real_effective === undefined || l.pmp_real_effective === '' ? null : Number(l.pmp_real_effective),
        pmpExpectedEffective: n(l.pmp_expected_effective),
        movementId: n(l.movement?.id),
      }),
    ),
    lineCount: n(d?.line_count),
    currency: s(d?.currency),
    prevId: n(d?.prev_id),
    nextId: n(d?.next_id),
    linked: ((d?.linked_objects ?? []) as any[]).map((x) => {
      const o = x?.source?.type === 'inventory' ? x.target : x.source
      return { type: s(o?.type), id: n(o?.id) }
    }),
  }
}

export const cardKey = (id: number) => ['warehouses', 'inventoryCard', id] as const

/** list.php?id=: the count with its lines, actions, neighbours and linked objects. */
export function useInventoryCard(id: number) {
  return useQuery({
    queryKey: cardKey(id),
    queryFn: async ({ signal }) => mapCard(await fapiGet<any>(LIST, { id }, signal)),
    enabled: id > 0,
    staleTime: 0,
    retry: false,
  })
}

/** The switches of the inventory pages: list.php answers them next to the rows (productbatch, barcode, real cost). */
export function useInventoryFlags() {
  return useQuery({
    queryKey: ['warehouses', 'inventoryFlags'],
    queryFn: async ({ signal }): Promise<InventoryFlags> => {
      const d = await fapiGet<any>(LIST, { limit: 1 }, signal)
      const f = d?.flags ?? {}
      return { productbatch: Boolean(f.productbatch), barcode: Boolean(f.barcode), manageRealPmp: Boolean(f.manage_real_pmp), eatby: Boolean(f.eatby), sellby: Boolean(f.sellby) }
    },
    staleTime: 10 * 60 * 1000,
  })
}

export async function fetchCard(id: number) {
  return mapCard(await fapiGet<any>(LIST, { id }))
}

/** card.php {action, id, …}: most actions answer the whole count again. */
export async function postCard(action: string, id: number, data?: Record<string, unknown>, timeoutMs = 120000) {
  return fapiPost<any>(CARD, { action, id, ...(data ?? {}) }, undefined, timeoutMs)
}

export interface SaveRow {
  id: number
  qty_view: number | null
  pmp_real?: number | ''
}
export async function saveLines(id: number, lines: SaveRow[]) {
  return fapiPost<any>(CARD, { action: 'savelines', id, lines, brief: true }, undefined, 60000)
}

export interface ScanResult {
  status: string
  code: string
  message: string
  lineId: number
  qtyView: number | null
  productId: number
  warehouseId: number
}
export async function scanCodes(body: Record<string, unknown>) {
  const d = await fapiPost<any>(SCAN, body, undefined, 60000)
  return {
    changed: n(d?.changed),
    scanned: n(d?.scanned),
    results: ((d?.results ?? []) as any[]).map(
      (r): ScanResult => ({
        status: s(r.status),
        code: s(r.code),
        message: s(r.message),
        lineId: n(r.line_id),
        qtyView: r.qty_view === null || r.qty_view === undefined ? null : Number(r.qty_view),
        productId: n(r.product_id),
        warehouseId: n(r.warehouse_id),
      }),
    ),
  }
}

export interface KnownLot {
  batch: string
  qty: number
  eatby: string
}
/** options.php?batches=1: the lots a product has, for the suggestions of a lot field. */
export async function fetchKnownLots(product: number, warehouse: number | string): Promise<KnownLot[]> {
  try {
    const d = await fapiGet<any>(OPTIONS, { batches: 1, product, warehouse: warehouse || '' })
    return ((d?.batches ?? []) as any[]).map((b) => ({ batch: s(b.batch), qty: n(b.qty), eatby: s(b.eatby) }))
  } catch {
    return []
  }
}

export interface PickedProduct {
  id: number
  ref: string
  label: string
  barcode: string
  usesLots: boolean
}
/** options.php?products=1&id=: one product, with uses_lots. */
export async function fetchProductOption(id: number): Promise<PickedProduct | null> {
  const d = await fapiGet<any>(OPTIONS, { products: 1, id })
  const p = (d?.products ?? [])[0]
  return p ? { id: n(p.id), ref: s(p.ref), label: s(p.label), barcode: s(p.barcode), usesLots: Boolean(p.uses_lots) } : null
}

export function useSetCard(id: number) {
  const qc = useQueryClient()
  return (d: InventoryCardData) => {
    qc.setQueryData(cardKey(id), d)
    void qc.invalidateQueries({ queryKey: ['warehouses', 'inventoryList'] })
  }
}

/* ---------- the figures of card.js: what was typed wins over what is saved ---------- */
export interface LineEdit {
  qty?: string
  pmp?: string
}
export type LineEdits = Record<number, LineEdit>

export function parseQty(text: string): number | null {
  const t = String(text).trim().replace(',', '.')
  return t === '' ? null : Number(t)
}
export function validQty(text: string): boolean {
  const v = parseQty(text)
  return v === null || (Number.isFinite(v) && v >= 0)
}
export const round6 = (x: number) => Math.round(x * 1e6) / 1e6
/** The counted quantity: what was typed, else what is saved; null = not counted */
export function countedOf(l: CardLine, edits: LineEdits): number | null {
  const e = edits[l.id]
  return e && e.qty !== undefined && validQty(e.qty) ? parseQty(e.qty) : l.qtyView
}
export function costOf(l: CardLine, edits: LineEdits): number {
  const e = edits[l.id]
  return e && e.pmp !== undefined && validQty(e.pmp) ? parseQty(e.pmp) || 0 : l.pmpRealEffective || 0
}
export function diffOf(l: CardLine, edits: LineEdits): number | null {
  const c = countedOf(l, edits)
  return c === null ? null : round6(c - (l.expected || 0))
}
export const noLot = (l: CardLine) => l.usesLots && !l.batch
/** Stock without a lot that still has to be given one */
export function lotMissing(l: CardLine, edits: LineEdits): boolean {
  if (!noLot(l)) return false
  const c = countedOf(l, edits)
  return c === null ? l.expected > 0 : c > 0
}
export function lineName(l: CardLine): string {
  return l.product.ref + (l.batch ? ' lot ' + l.batch : noLot(l) ? ' without lot' : '')
}
export function countSums(lines: CardLine[], edits: LineEdits) {
  const t = { lines: lines.length, done: 0, diff: 0, up: 0, down: 0, value: 0, lots: 0, nolot: 0 }
  for (const l of lines) {
    const x = diffOf(l, edits)
    if (x !== null) t.done++
    if (x) {
      t.diff++
      if (x > 0) t.up += x
      else t.down += x
      t.value += x * (l.pmpExpectedEffective || 0)
    }
    if (l.batch) t.lots++
    if (lotMissing(l, edits)) t.nolot++
  }
  return t
}
