import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle, ShoppingCart } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { sortPageRows } from '../../../shared/autoSort'
import { ROUTES } from '../../../routes'
import { formatNumber } from '../../../utils/format'
import { useVendorsSummary } from '../../vendors/vendors.queries'
import { useWarehousePickerOptions } from '../warehouseExtras.queries'
import { fetchShortages, useCreateReplenishmentOrders, useShortages, type ShortageFilters, type ShortageRow } from '../replenishment.queries'

// The "Replenishment" tab of the live Warehouse Workspace (product/stock/workspace/index.php#/replenish). "Preview orders" is switched off:
// a dry run of the order creation is not confirmed on the API the app uses, and an ignored flag would create real orders.
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text'
const NO_FILTERS: ShortageFilters = { ref: '', label: '', type: '', warehouse: '', supplier: '', mode: '', belowAlertOnly: false, includeWithoutDesired: false }

interface Pick {
  on: boolean
  qty: string
  priceId: number
}

const startPick = (r: ShortageRow): Pick => ({ on: false, qty: String(r.toOrder), priceId: r.vendorOptions.find((o) => o.selected)?.id ?? r.vendorOptions[0]?.id ?? 0 })

export function ReplenishmentPage() {
  const [filters, setFilters] = useState<ShortageFilters>(NO_FILTERS)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'p.ref', dir: 'asc' })
  const [picks, setPicks] = useState<Record<number, Pick>>({})
  const request = { page: query.page, limit: query.per, search: query.q, dir: query.sort === 'p.ref' ? query.dir : ('asc' as const) }
  const { data, isLoading, isFetching, error, refetch } = useShortages(filters, request)
  const vendors = useVendorsSummary()
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const create = useCreateReplenishmentOrders()
  const confirm = useConfirm()

  const change = (patch: Partial<ShortageFilters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const pickOf = (r: ShortageRow) => picks[r.id] ?? startPick(r)
  const patch = (r: ShortageRow, next: Partial<Pick>) => setPicks((all) => ({ ...all, [r.id]: { ...(all[r.id] ?? startPick(r)), ...next } }))
  const lines = Object.values(picks)
    .filter((p) => p.on && Number(p.qty) > 0 && p.priceId > 0)
    .map((p) => ({ vendorPriceId: p.priceId, qty: Number(p.qty) }))

  async function createOrders() {
    if (lines.length === 0) return
    const ok = await confirm({ title: 'Create supplier orders?', message: `Create draft supplier orders for ${lines.length} line(s)? One order per supplier; an open replenishment draft is reused.`, variant: 'default', confirmLabel: 'Create orders' })
    if (ok) create.mutate(lines, { onSuccess: () => setPicks({}) })
  }

  const columns: DataColumn<ShortageRow>[] = [
    {
      key: 'pick',
      header: '',
      fit: true,
      cell: (r) => (
        <input type="checkbox" aria-label={`Select ${r.ref}`} checked={pickOf(r).on} disabled={r.vendorOptions.length === 0} title={r.vendorOptions.length ? undefined : 'No supplier price'} onChange={(e) => patch(r, { on: e.target.checked })} />
      ),
    },
    {
      key: 'product',
      header: 'Product',
      sort: 'p.ref',
      cell: (r) => (
        <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="block text-brand hover:underline">
          <span className="font-semibold">{r.ref}</span>
          {r.belowAlert && <span className="ml-2 rounded-full bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">below alert</span>}
          <small className="block text-text-muted">{r.label}</small>
        </Link>
      ),
    },
    {
      key: 'physicalStock',
      sort: true,
      header: 'Physical stock',
      num: true,
      cell: (r) => (
        <>
          <span className={r.physicalStock < 0 ? 'text-danger' : undefined}>{formatNumber(r.physicalStock)}</span>
          {r.warehouseStock !== null && <small className="block text-text-muted">wh: {formatNumber(r.warehouseStock)}</small>}
        </>
      ),
    },
    ...(data?.useVirtualStock ? [{ key: 'virtualStock', header: 'Virtual stock', sort: true, num: true, cell: (r: ShortageRow) => <span className={r.virtualStock < 0 ? 'text-danger' : undefined}>{formatNumber(r.virtualStock)}</span> }] : []),
    { key: 'desiredStock', header: 'Desired', sort: true, num: true, cell: (r) => formatNumber(r.desiredStock) },
    { key: 'alertStock', header: 'Alert', sort: true, num: true, cell: (r) => (r.alertStock === null ? '—' : formatNumber(r.alertStock)) },
    { key: 'toOrder', header: 'To order', sort: true, num: true, cell: (r) => <b>{formatNumber(r.toOrder)}</b> },
    {
      key: 'qty',
      header: 'Qty to buy',
      num: true,
      cell: (r) => (
        <input type="number" min={0} step="any" aria-label={`Quantity to buy for ${r.ref}`} value={pickOf(r).qty} className={`${CONTROL} w-24 text-right`}
          onChange={(e) => patch(r, { qty: e.target.value, ...(Number(e.target.value) > 0 && r.vendorOptions.length ? { on: true } : {}) })} />
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier / price',
      cell: (r) =>
        r.vendorOptions.length ? (
          <select aria-label={`Supplier for ${r.ref}`} value={pickOf(r).priceId} onChange={(e) => patch(r, { priceId: Number(e.target.value) })} className={`${CONTROL} max-w-60`}>
            {r.vendorOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        ) : (
          <span className="text-text-muted">No supplier price</span>
        ),
    },
  ]

  const text = (label: string, key: 'ref' | 'label') => <input aria-label={label} placeholder={label} value={filters[key]} onChange={(e) => change({ [key]: e.target.value })} className={`${CONTROL} w-32`} />

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {data?.note && <p className="text-sm text-text-muted">{data.note}</p>}
      {create.isError && <p role="alert" className="text-sm font-medium text-danger">{(create.error as Error).message}</p>}
      {create.isSuccess && <p role="status" className="text-sm font-medium text-success">Supplier orders created — see Replenish orders.</p>}
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : query.sort === 'p.ref' ? data?.rows : sortPageRows(data?.rows, query.sort, query.dir)}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
        perPageOptions={[25, 50, 100]}
        searchPlaceholder="Ref, label, barcode…"
        getRowId={(r) => String(r.id)}
        emptyTitle="Nothing to replenish"
        emptyText="No product is below its desired or alert stock with these filters."
        canClear={JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)}
        onClear={() => {
          change(NO_FILTERS)
          setPicks({})
        }}
        filters={
          <>
            {text('Product ref', 'ref')}
            {text('Label', 'label')}
            <select aria-label="Product type" value={filters.type} onChange={(e) => change({ type: e.target.value })} className={CONTROL}>
              <option value="">All types</option>
              <option value="0">Products</option>
              <option value="1">Services</option>
            </select>
            <select aria-label="Warehouse (per-warehouse levels)" value={filters.warehouse} onChange={(e) => change({ warehouse: e.target.value })} className={`${CONTROL} max-w-44`}>
              <option value="">All warehouses</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
            <select aria-label="Supplier" value={filters.supplier} onChange={(e) => change({ supplier: e.target.value })} className={`${CONTROL} max-w-44`}>
              <option value="">All suppliers</option>
              {vendors.data?.vendors.map((v) => (v.id == null ? null : <option key={v.id} value={v.id}>{v.name}</option>))}
            </select>
            <select aria-label="Stock basis" value={filters.mode} onChange={(e) => change({ mode: e.target.value as ShortageFilters['mode'] })} className={CONTROL}>
              <option value="">Instance default</option>
              <option value="virtual">Virtual stock</option>
              <option value="physical">Physical stock</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-text-muted"><input type="checkbox" checked={filters.belowAlertOnly} onChange={(e) => change({ belowAlertOnly: e.target.checked })} />Only below alert level</label>
            <label className="flex items-center gap-1.5 text-xs text-text-muted"><input type="checkbox" checked={filters.includeWithoutDesired} onChange={(e) => change({ includeWithoutDesired: e.target.checked })} />Include products without desired stock</label>
          </>
        }
        actions={
          data && !data.canOrder ? (
            <span className="text-sm text-text-muted">No right to create supplier orders</span>
          ) : (
            <>
              <button type="button" disabled title="Not available in the API" className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text disabled:opacity-50">Preview orders</button>
              <button type="button" disabled={lines.length === 0 || create.isPending} onClick={() => void createOrders()} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
                {create.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <ShoppingCart size={14} />} Create supplier orders
              </button>
            </>
          )
        }
        exportTitle="Replenishment"
        exportData={async () => {
          const all: ShortageRow[] = []
          let pages = 1
          for (let page = 1; page <= pages && page <= 50; page += 1) {
            const d = await fetchShortages(filters, { page, limit: 100, search: query.q, dir: query.dir })
            pages = d.pages
            all.push(...d.rows)
          }
          return {
            headers: ['Ref', 'Label', 'Physical stock', 'Virtual stock', 'Desired stock', 'Alert level', 'Below alert', 'To order', 'Best supplier price'],
            rows: all.map((r) => [r.ref, r.label, String(r.physicalStock), String(r.virtualStock), String(r.desiredStock), r.alertStock === null ? '' : String(r.alertStock), r.belowAlert ? 'Yes' : '', String(r.toOrder), r.vendorOptions[0]?.label ?? '']),
          }
        }}
      />
    </div>
  )
}
