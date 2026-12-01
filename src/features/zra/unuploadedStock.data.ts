import { fapiGet } from '../../api/fapiEnvelope'
import type { LegacyCell, LegacyFilter, LegacyTable } from '../generalLedger/legacyTable'

// Un-uploaded Stock Movements (ZRA) from product/stock/fapi/movement_listunuploaded.php (built by the backend 30 Nov 2026, "part 5/5"): the read-only list of the movements
// ZRA has not accepted (m.zrastatus IS NULL), with warehouse_id / product_id / batch / date_from / date_to filters and page / limit. The "Upload TO ZRA" write stays on the
// classic product/stock/zraallupdatestock.php (zraActions.queries.ts).
// Answers { items: [{ movement_id, product_id, product_ref, product_label, product_type, warehouse_id, warehouse_ref, warehouse_location, qty (signed), type_mouvement, datem,
// inventorycode, batch, lotid, eatby, sellby, price, author_id, author_login, author_name, zrastatus }], pagination: { page, limit, total, pages }, totals: { movements, qty }, filters, basis }.
// Compared on newecuenta on 30 Nov 2026 with the classic page (28 movements): the same 28 ids in the same order, the same signed quantities, type words, lots, inventory codes
// and warehouse. Differences, for the backend (written in the md):
//   - the classic table also has "Label of movement" ("Stock correction for product 1010", "Initial stock (copied from ...)") and "Origin" columns; the endpoint carries neither, so
//     the two columns are not drawn here (they are not invented);
//   - every classic row prints ZRA Status "Error" while the endpoint's `zrastatus` is null (the list is "zrastatus IS NULL"), so a null status is shown as "Error", as classic does;
//   - the date filter: `date_from=2026-11-26&date_to=2026-11-26` answers 0 rows although movement 57 is dated 2026-11-26 08:00:29 (the end day looks cut at midnight); the classic
//     page's own date filter answered 0 rows for every range tried, so it could not be compared and the date filter is not drawn here.

interface FapiUnuploadedMovement {
  movement_id: number
  product_id: number
  product_ref: string
  product_label: string
  warehouse_id: number
  warehouse_ref: string
  qty: number
  type_mouvement: number
  datem: string
  inventorycode?: string | null
  batch?: string | null
  zrastatus?: string | null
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

const HEADERS = ['REF', 'Date', 'Product ref.', 'Product label', 'Lot/Serial', 'Warehouse', 'Inv./Mov. code', 'Type of movement', 'Qty', 'ZRA Status']

export function mapUnuploadedMovements(d: FapiUnuploadedMovements, params: Record<string, string> = {}, warehouses: Array<{ value: string; label: string }> = []): LegacyTable {
  const text = (name: string): LegacyFilter => ({ name, kind: 'text', value: params[name] ?? '', options: [] })
  const select: LegacyFilter = { name: 'warehouse_id', kind: 'select', value: params.warehouse_id ?? '', options: [{ value: '', label: 'Select a warehouse' }, ...warehouses] }
  return {
    headers: HEADERS,
    filters: [null, null, null, null, text('batch'), select, null, null, null, null],
    rows: d.items.map((m) => [
      cell(m.movement_id, null, String(m.movement_id)),
      cell(usDateTime(m.datem)),
      cell(`${m.product_label} Ref: ${m.product_ref}`, `/product/stock/product.php?id=${m.product_id}`),
      cell(m.product_label),
      cell(m.batch),
      cell(m.warehouse_ref, `/product/stock/card.php?id=${m.warehouse_id}`),
      cell(m.inventorycode),
      cell(MOVEMENT_TYPES[m.type_mouvement] ?? String(m.type_mouvement)),
      cell(m.qty > 0 ? `+${m.qty}` : String(m.qty)),
      cell(m.zrastatus || 'Error'),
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
    }),
    loadWarehouses(),
  ])
  return mapUnuploadedMovements(d, p, warehouses)
}
