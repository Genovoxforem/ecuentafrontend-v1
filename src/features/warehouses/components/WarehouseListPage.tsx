import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Columns3, Plus, SlidersHorizontal } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { ROUTES } from '../../../routes'
import { useWarehouseList, type WarehouseListRow } from '../warehouseExtras.queries'
import { formatMoney, formatNumber } from '../../../utils/format'

// The Warehouses tab of the live Warehouse Workspace (product/stock/workspace/index.php#/warehouses,
// asset.php?f=stockws-warehouses.js, newecuenta 29 Dec 2026): "Search all fields", the status filter, "Filters" (a panel of
// Ref / Location / Address / Zip / Town / Phone / Parent warehouse, applied with Search), "Columns" (a picker kept in this
// browser; default Ref, Short name of location, Parent warehouse, Town, Products, Physical stock, the two values, Status), a
// totals row, View / Edit and "+ New warehouse". Rows from product/stock/fapi/warehouses.php, the figures from dashboard.php
// by_warehouse. The key list has no country, fax, created / modified dates or tags, so those live columns and filters are
// left out; mass delete is not built.
const BTN = 'rounded-md border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-hover'
const TOOL = 'inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm text-text hover:bg-surface-hover'
const INPUT = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const zmw = (v: number) => `ZMW ${formatMoney(v)}`
const total = (list: WarehouseListRow[], key: 'products' | 'qty' | 'inputStockValue' | 'valueForSell') => list.reduce((s, w) => s + (w[key] ?? 0), 0)

type ColKey = 'ref' | 'shortName' | 'parentRef' | 'address' | 'zip' | 'town' | 'phone' | 'products' | 'qty' | 'inputStockValue' | 'valueForSell' | 'statusLabel'
// live LCOLS, in its order, without the columns the key list does not answer (Country, Fax, Created, Modified)
const COLS: { k: ColKey; l: string; num?: boolean }[] = [
  { k: 'ref', l: 'Ref' },
  { k: 'shortName', l: 'Short name of location' },
  { k: 'parentRef', l: 'Parent warehouse' },
  { k: 'address', l: 'Address' },
  { k: 'zip', l: 'Zip' },
  { k: 'town', l: 'Town' },
  { k: 'phone', l: 'Phone' },
  { k: 'products', l: 'Products', num: true },
  { k: 'qty', l: 'Physical stock', num: true },
  { k: 'inputStockValue', l: 'Estimated stock value', num: true },
  { k: 'valueForSell', l: 'Estimated value (sale)', num: true },
  { k: 'statusLabel', l: 'Status' },
]
const DEFAULT_VISIBLE: ColKey[] = ['ref', 'shortName', 'parentRef', 'town', 'products', 'qty', 'inputStockValue', 'valueForSell', 'statusLabel']
const STORE = 'ecWhCols'
function readVisible(): ColKey[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? 'null')
    if (Array.isArray(v) && v.length) return COLS.map((c) => c.k).filter((k) => v.includes(k))
  } catch {
    /* default */
  }
  return DEFAULT_VISIBLE
}

interface PanelFilters {
  ref: string
  lieu: string
  address: string
  zip: string
  town: string
  phone: string
  parent: string
}
const NO_FILTERS: PanelFilters = { ref: '', lieu: '', address: '', zip: '', town: '', phone: '', parent: '' }
const has = (v: string | undefined, f: string) => !f || (v ?? '').toLowerCase().includes(f.trim().toLowerCase())

function ColumnPicker({ visible, onApply, onClose }: { visible: ColKey[]; onApply: (v: ColKey[]) => void; onClose: () => void }) {
  const [on, setOn] = useState<ColKey[]>(visible)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="wh-cols-t" className="w-full max-w-lg rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="wh-cols-t" className="border-b border-border p-4 text-base font-semibold text-text!">Visible columns</h2>
        <div className="grid grid-cols-2 gap-2 p-4 text-sm text-text">
          {COLS.map((c) => (
            <label key={c.k} className="flex items-center gap-1.5">
              <input type="checkbox" checked={on.includes(c.k)} onChange={(e) => setOn((o) => (e.target.checked ? [...o, c.k] : o.filter((x) => x !== c.k)))} /> {c.l}
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2 border-t border-border p-4">
          <button type="button" onClick={onClose} className={TOOL}>Cancel</button>
          <button
            type="button"
            onClick={() => {
              const next = COLS.map((c) => c.k).filter((k) => k === 'ref' || on.includes(k)) // Ref always stays
              try {
                localStorage.setItem(STORE, JSON.stringify(next))
              } catch {
                /* ignore */
              }
              onApply(next)
              onClose()
            }}
            className="inline-flex items-center rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  )
}

export function WarehouseListPage() {
  const { warehouses, isLoading, isError, error, refetch } = useWarehouseList()
  const [status, setStatus] = useState('')
  const [showMore, setShowMore] = useState(false)
  const [draft, setDraft] = useState<PanelFilters>(NO_FILTERS)
  const [applied, setApplied] = useState<PanelFilters>(NO_FILTERS)
  const [visible, setVisible] = useState<ColKey[]>(readVisible)
  const [picking, setPicking] = useState(false)
  const parents = useMemo(() => warehouses.filter((w) => warehouses.some((x) => x.parentId === w.id)), [warehouses])
  const rows = warehouses.filter(
    (w) =>
      (!status || w.statusLabel === status) &&
      has(w.ref, applied.ref) &&
      has(w.shortName, applied.lieu) &&
      has(w.address, applied.address) &&
      has(w.zip, applied.zip) &&
      has(w.town, applied.town) &&
      has(w.phone, applied.phone) &&
      (!applied.parent || (applied.parent === 'none' ? !w.parentId : String(w.parentId) === applied.parent)),
  )
  const filtered = status !== '' || Object.values(applied).some(Boolean)

  const columns = useMemo<DataColumn<WarehouseListRow>[]>(() => {
    const all: Record<ColKey, DataColumn<WarehouseListRow>> = {
      ref: {
        key: 'ref',
        header: 'Ref',
        sort: true,
        cell: (w) => (
          <Link to={ROUTES.warehouseDetail.replace(':id', String(w.id))} className="font-semibold text-brand hover:underline">
            {w.ref}
          </Link>
        ),
      },
      shortName: { key: 'shortName', header: 'Short name of location', sort: true },
      parentRef: {
        key: 'parentRef',
        header: 'Parent warehouse',
        sort: true,
        cell: (w) =>
          w.parentId ? (
            <Link to={ROUTES.warehouseDetail.replace(':id', String(w.parentId))} className="text-brand hover:underline">
              {w.parentRef}
            </Link>
          ) : (
            ''
          ),
      },
      address: { key: 'address', header: 'Address' },
      zip: { key: 'zip', header: 'Zip', sort: true },
      town: { key: 'town', header: 'Town', sort: true },
      phone: { key: 'phone', header: 'Phone', sort: true },
      products: { key: 'products', header: 'Products', sort: true, num: true, cell: (w) => formatNumber(w.products ?? 0) },
      qty: { key: 'qty', header: 'Physical stock', sort: true, num: true, cell: (w) => formatNumber(w.qty ?? 0) },
      inputStockValue: { key: 'inputStockValue', header: 'Estimated stock value', sort: true, num: true, cell: (w) => zmw(w.inputStockValue) },
      valueForSell: { key: 'valueForSell', header: 'Estimated value (sale)', sort: true, num: true, cell: (w) => zmw(w.valueForSell) },
      statusLabel: {
        key: 'statusLabel',
        header: 'Status',
        sort: true,
        fit: true,
        cell: (w) => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${w.statusLabel === 'Open' ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{w.statusLabel}</span>,
      },
    }
    return [
      ...visible.map((k) => all[k]),
      {
        key: 'actions',
        header: '',
        fit: true,
        cell: (w) => (
          <div className="flex gap-2">
            <Link to={ROUTES.warehouseDetail.replace(':id', String(w.id))} className={BTN}>View</Link>
            <Link to={`${ROUTES.warehouseDetail.replace(':id', String(w.id))}?edit=1`} className={BTN}>Edit</Link>
          </div>
        ),
      },
    ]
  }, [visible])

  const shown = COLS.filter((c) => visible.includes(c.k))
  const cellText = (w: WarehouseListRow, k: ColKey): string => {
    if (k === 'products' || k === 'qty') return String(w[k] ?? 0)
    if (k === 'inputStockValue' || k === 'valueForSell') return formatMoney(w[k])
    return String(w[k] ?? '')
  }
  const field = (k: keyof PanelFilters, label: string) => (
    <div>
      <label htmlFor={`whf-${k}`} className="mb-1 block text-xs font-medium text-text-muted">{label}</label>
      <input id={`whf-${k}`} value={draft[k]} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} onKeyDown={(e) => e.key === 'Enter' && setApplied(draft)} className={INPUT} />
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {showMore && (
        <div id="wh-filters" className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-4">
          {field('ref', 'Ref')}
          {field('lieu', 'Location')}
          {field('address', 'Address')}
          {field('zip', 'Zip')}
          {field('town', 'Town')}
          {field('phone', 'Phone')}
          <div>
            <label htmlFor="whf-parent" className="mb-1 block text-xs font-medium text-text-muted">Parent warehouse</label>
            <select id="whf-parent" value={draft.parent} onChange={(e) => setDraft((d) => ({ ...d, parent: e.target.value }))} className={INPUT}>
              <option value="">— Any —</option>
              <option value="none">(no parent)</option>
              {parents.map((w) => (
                <option key={w.id} value={w.id}>{w.ref}</option>
              ))}
            </select>
          </div>
        </div>
      )}
      <DataTable
        mode="client"
        columns={columns}
        rows={isLoading ? undefined : rows}
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        getRowId={(w) => String(w.id)}
        perPageOptions={[15, 25, 50, 100]}
        searchPlaceholder="Search all fields…"
        searchMatch={(w, q) => [w.ref, w.shortName, w.parentRef, w.address, w.zip, w.town, w.phone, w.statusLabel].join(' ').toLowerCase().includes(q.toLowerCase())}
        resetKey={`${status}|${JSON.stringify(applied)}`}
        canClear={filtered}
        onClear={() => {
          setStatus('')
          setDraft(NO_FILTERS)
          setApplied(NO_FILTERS)
        }}
        filters={
          <>
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text">
              <option value="">— Any status —</option>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
            </select>
            <button type="button" aria-expanded={showMore} aria-controls="wh-filters" onClick={() => setShowMore((s) => !s)} className={TOOL}>
              <SlidersHorizontal size={14} /> Filters
            </button>
            <button type="button" onClick={() => setApplied(draft)} className={TOOL}>
              Search
            </button>
            <button type="button" onClick={() => setPicking(true)} className={TOOL}>
              <Columns3 size={14} /> Columns
            </button>
          </>
        }
        actions={
          <Link to={ROUTES.warehouseCreate} data-keep-visible className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
            <Plus size={14} /> New warehouse
          </Link>
        }
        emptyTitle="No warehouses match"
        emptyText="Adjust filters or create a new warehouse."
        exportTitle="Warehouses"
        exportData={(list) => ({ headers: shown.map((c) => c.l), rows: list.map((w) => shown.map((c) => cellText(w, c.k))) })}
        footerRow={(list) => (
          <tr className="border-t border-border bg-surface-hover/50 font-semibold text-text">
            {shown.map((c, i) => (
              <td key={c.k} className={`px-4 py-3 ${c.num ? 'text-right tabular-nums' : ''}`}>
                {c.k === 'products' || c.k === 'qty'
                  ? formatNumber(total(list, c.k))
                  : c.k === 'inputStockValue' || c.k === 'valueForSell'
                    ? zmw(total(list, c.k))
                    : i === 0
                      ? `Total (${list.length})`
                      : ''}
              </td>
            ))}
            <td />
          </tr>
        )}
      />
      {picking && <ColumnPicker visible={visible} onApply={setVisible} onClose={() => setPicking(false)} />}
    </div>
  )
}
