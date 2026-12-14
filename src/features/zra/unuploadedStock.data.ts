import { fapiGet } from '../../api/fapiEnvelope'
import type { LegacyCell, LegacyFilter, LegacyTable } from '../generalLedger/legacyTable'
import { classicDateTime } from './unuploadedCustomers.data'

// Un-uploaded Stock Movements (ZRA) from product/stock/fapi/movement_listunuploaded.php (API #445), with warehouse, batch, date, product-ref, product-label and movement-label
// filters. The "Upload TO ZRA" write stays on the classic product/stock/zraallupdatestock.php (zraActions.queries.ts).
// Answers include the classic movement label, nullable origin {type,id,ref}, and display-ready zra_status_label in addition to the signed stock movement fields.

interface FapiUnuploadedMovement {
  movement_id: number
  product_id: number
  product_ref: string
  product_label: string
  label: string | null
  origin: { type: string | null; id: number | null; ref: string | null } | null
  warehouse_id: number
  warehouse_ref: string
  qty: number
  type_mouvement: number
  datem: string
  // fapi round 14: the same time as ISO with its offset ("2026-11-26T08:00:29+00:00"), which the classic list shows in the user's zone
  datem_iso?: string | null
  inventorycode?: string | null
  batch?: string | null
  zrastatus?: string | null
  zra_status_label: string
}

export interface FapiUnuploadedMovements {
  items: FapiUnuploadedMovement[]
  pagination?: { page: number; limit: number; total: number; pages: number }
  totals?: { movements: number; qty: number }
}

// The words of the classic "Type of movement" column (and of its filter list, in this order).
export const MOVEMENT_TYPES: Record<number, string> = {
  0: 'Increase by correction/transfer',
  1: 'Decrease by correction/transfer',
  2: 'Stock decrease',
  3: 'Stock increase',
}

const cell = (text: string | number | null | undefined, href: string | null = null, checkId: string | null = null): LegacyCell => ({ text: text == null ? '' : String(text), href, checkId })

// "2026-11-26 08:00:29" as the classic list prints it: "11/26/2026 08:00 AM".
export function usDateTime(iso: string | null | undefined): string {
  const m = (iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/)
  if (!m) return ''
  const [, y, mo, d, h, mi] = m
  if (h === undefined) return `${mo}/${d}/${y}`
  const hour = Number(h)
  return `${mo}/${d}/${y} ${String(hour % 12 || 12).padStart(2, '0')}:${mi} ${hour < 12 ? 'AM' : 'PM'}`
}

const HEADERS = ['REF', 'Date', 'Product ref.', 'Product label', 'Lot/Serial', 'Warehouse', 'Inv./Mov. code', 'Label of movement', 'Type of movement', 'Origin', 'Qty', 'ZRA Status']

export function mapUnuploadedMovements(d: FapiUnuploadedMovements, params: Record<string, string> = {}, warehouses: Array<{ value: string; label: string }> = []): LegacyTable {
  const text = (name: string): LegacyFilter => ({ name, kind: 'text', value: params[name] ?? '', options: [] })
  const select: LegacyFilter = { name: 'warehouse_id', kind: 'select', value: params.warehouse_id ?? '', options: [{ value: '', label: 'Select a warehouse' }, ...warehouses] }
  const originText = (origin: FapiUnuploadedMovement['origin']) => {
    if (!origin) return ''
    return [origin.type, origin.ref ?? (origin.id === null ? '' : String(origin.id))].filter(Boolean).join(' ')
  }
  return {
    headers: HEADERS,
    filters: [null, null, text('product_ref'), text('product_label'), text('batch'), select, null, text('label'), null, null, null, null],
    rows: d.items.map((m) => [
      cell(m.movement_id, null, String(m.movement_id)),
      // in the user's zone, as the classic list (datem_iso carries the offset; an older answer without it keeps the server's wall time)
      cell(m.datem_iso ? classicDateTime(m.datem_iso) : usDateTime(m.datem)),
      cell(`${m.product_label} Ref: ${m.product_ref}`, `/product/stock/product.php?id=${m.product_id}`),
      cell(m.product_label),
      cell(m.batch),
      cell(m.warehouse_ref, `/product/stock/card.php?id=${m.warehouse_id}`),
      cell(m.inventorycode),
      cell(m.label),
      cell(MOVEMENT_TYPES[m.type_mouvement] ?? String(m.type_mouvement)),
      cell(originText(m.origin)),
      cell(m.qty > 0 ? `+${m.qty}` : String(m.qty)),
      cell(m.zra_status_label || m.zrastatus || 'Error'),
    ]),
    totals: [],
    fields: {},
  }
}

let warehouseOptions: Promise<Array<{ value: string; label: string }>> | null = null
const loadWarehouses = () => {
  warehouseOptions ??= fapiGet<{ items: Array<{ id: number; ref: string }> }>('/product/stock/fapi/warehouses.php', { limit: 200 })
    .then((d) => d.items.map((w) => ({ value: String(w.id), label: w.ref })))
    .catch(() => {
      warehouseOptions = null
      return []
    })
  return warehouseOptions
}

export async function loadUnuploadedMovements(p: Record<string, string>): Promise<LegacyTable> {
  const [d, warehouses] = await Promise.all([
    fapiGet<FapiUnuploadedMovements>('/product/stock/fapi/movement_listunuploaded.php', {
      page: Number(p.page ?? 0) + 1,
      limit: Number(p.limit ?? 25),
      warehouse_id: p.warehouse_id ? Number(p.warehouse_id) : undefined,
      batch: p.batch || undefined,
      date_from: p.date_from || undefined,
      date_to: p.date_to || undefined,
      product_ref: p.product_ref || undefined,
      product_label: p.product_label || undefined,
      label: p.label || undefined,
    }),
    loadWarehouses(),
  ])
  return mapUnuploadedMovements(d, p, warehouses)
}
