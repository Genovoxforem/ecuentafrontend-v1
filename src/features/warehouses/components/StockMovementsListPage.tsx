import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeftRight, CloudUpload, LoaderCircle, Plus } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import { formatMoney, formatNumber } from '../../../utils/format'
import { useLotTrackingEnabled } from '../moduleSwitch.data'
import { useBulkUpdateZraStatus } from '../stockMovementsList.queries'
import { fetchAllMovements, useWorkspaceMovements, type MovementFigures, type MovementFilters, type WorkspaceMovement } from '../movementsWorkspace.data'

// The Movements tab of the live Warehouse Workspace: nine figures, the filters, and the movements (the current month unless "All dates").
// The row tick boxes with "Update to ZRA" come from the classic full list (movement_list.php); the workspace tab itself has none.
const CONTROL = 'h-[32px] rounded-md border border-input-border bg-input-bg px-2 text-sm text-text'
const BUTTON = 'inline-flex h-[32px] items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover'

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const monthFilters = (): MovementFilters => {
  const now = new Date()
  return { from: day(new Date(now.getFullYear(), now.getMonth(), 1)), to: day(new Date(now.getFullYear(), now.getMonth() + 1, 0)), all: false, warehouse: '', product: '', type: '', user: '', code: '', lot: '' }
}
const when = (iso: string) => iso.replace('T', ' ').slice(0, 16)
const originText = (m: WorkspaceMovement) => m.origin_ref || (m.origin_type ? `${m.origin_type} #${m.origin_id}` : '')

function Figures({ period, today }: { period?: MovementFigures; today?: MovementFigures }) {
  const tiles: Array<[string, keyof MovementFigures, string?]> = [
    ['Movements', 'movements'],
    ['Qty in', 'qty_in', 'text-success'],
    ['Qty out', 'qty_out', 'text-warning-fg'],
    ['Net', 'net'],
    ['Sale / use', 'sale_use_qty'],
    ['Sold', 'sold_qty'],
    ['Purchased', 'purchase_qty'],
    ['Lots used', 'lot_used_count'],
    ['Corrections', 'correction_count'],
  ]
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2">
      {tiles.map(([label, key, tone]) => (
        <div key={key} role="group" aria-label={label} className="rounded-lg border border-border bg-surface-alt px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{label}</p>
          <p className={`text-lg font-bold tabular-nums ${tone ?? 'text-text'}`}>{period ? formatNumber(period[key]) : '…'}</p>
          <p className="text-[11px] text-text-muted">
            {key === 'net' ? `${period?.products ?? 0} product(s)` : `today ${formatNumber(today?.[key] ?? 0)}`}
          </p>
        </div>
      ))}
    </div>
  )
}

export function StockMovementsListPage() {
  // ?warehouse= / ?product= come from "View stock movements" buttons elsewhere.
  const [params] = useSearchParams()
  const [filters, setFilters] = useState<MovementFilters>(() => ({ ...monthFilters(), warehouse: params.get('warehouse') ?? '', product: params.get('product') ?? '' }))
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 50, q: '', sort: 'date', dir: 'desc' })
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const { data, isLoading, isFetching, error, refetch } = useWorkspaceMovements(filters, query)
  const bulkZra = useBulkUpdateZraStatus()
  const confirm = useConfirm()
  const lotModule = useLotTrackingEnabled().data
  const options = data?.filter_options
  const showLots = lotModule !== false && data?.columns?.lots !== false
  const showZra = data?.columns?.zra !== false
  const rows = data?.items

  const change = (patch: Partial<MovementFilters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
    setSelected(new Set())
  }
  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  async function sendToZra() {
    const ids = [...selected]
    const ok = await confirm({ title: 'Update to ZRA?', message: `Update ${ids.length} movement(s) to ZRA?`, variant: 'default', confirmLabel: 'Update' })
    if (!ok) return
    bulkZra.mutate(ids.map((rowid) => ({ rowid, inventoryCode: null })), { onSuccess: () => setSelected(new Set()) })
  }

  const columns = useMemo(() => {
    const all = (rows ?? []).map((m) => m.id)
    const list: Array<DataColumn<WorkspaceMovement> | false> = [
      showZra && {
        key: 'pick',
        header: <input type="checkbox" aria-label="Select all" checked={all.length > 0 && all.every((id) => selected.has(id))} onChange={(e) => setSelected(e.target.checked ? new Set(all) : new Set())} />,
        fit: true,
        cell: (m) => <input type="checkbox" aria-label={`Select movement ${m.id}`} checked={selected.has(m.id)} onChange={() => toggle(m.id)} />,
      },
      { key: 'id', header: 'ID', sort: 'id', fit: true },
      { key: 'date', header: 'Date', sort: 'date', cell: (m) => when(m.date) },
      {
        key: 'product',
        header: 'Product',
        sort: 'product',
        cell: (m) => (
          <Link to={ROUTES.productDetail.replace(':id', String(m.product_id))} className="block text-brand hover:underline">
            <span className="block font-semibold">{m.product_ref}</span>
            <small className="text-text-muted">{m.product_label}</small>
          </Link>
        ),
      },
      showLots && {
        key: 'lot',
        header: 'Lot / serial',
        cell: (m) => (m.batch ? <><span className="block">{m.batch}</span>{m.eatby && <small className="text-text-muted">eat-by {m.eatby}</small>}</> : m.tobatch ? 'no lot' : ''),
      },
      {
        key: 'warehouse',
        header: 'Warehouse',
        sort: 'warehouse',
        cell: (m) => (
          <Link to={ROUTES.warehouseDetail.replace(':id', String(m.warehouse_id))} className="block text-brand hover:underline">
            <span className="block">{m.warehouse_ref}</span>
            <small className="text-text-muted">{m.entity_label}</small>
          </Link>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        cell: (m) => (
          <span className="whitespace-nowrap">
            <span className={`mr-1.5 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${m.qty >= 0 ? 'bg-success-bg text-success-fg' : 'bg-warning-bg text-warning-fg'}`}>{m.qty >= 0 ? 'In' : 'Out'}</span>
            <span className="text-xs">{m.type_label}</span>
          </span>
        ),
      },
      { key: 'label', header: 'Label · code', cell: (m) => <><span className="block">{m.label}</span>{m.inventory_code && <small className="text-text-muted">{m.inventory_code}</small>}</> },
      {
        key: 'origin',
        header: 'Origin',
        cell: (m) => (
          <>
            {m.origin_type === 'facture' && m.origin_id ? (
              <Link to={ROUTES.invoiceDetail.replace(':id', String(m.origin_id))} className="block text-brand hover:underline">{originText(m)}</Link>
            ) : (
              <span className="block">{originText(m)}</span>
            )}
            {m.thirdparty_name && <small className="text-text-muted">{m.thirdparty_name}</small>}
          </>
        ),
      },
      { key: 'user', header: 'User', cell: (m) => m.user_name || m.user_login },
      {
        key: 'qty',
        header: 'Qty',
        sort: 'qty',
        num: true,
        cell: (m) => (
          <>
            <span className={`block font-semibold ${m.qty < 0 ? 'text-danger' : 'text-success'}`}>{formatNumber(m.qty)}</span>
            {m.uom?.transaction_unit?.label && <small className="text-text-muted">{formatNumber(m.uom.transaction_qty ?? 0)} {m.uom.transaction_unit.label}</small>}
          </>
        ),
      },
      { key: 'unit_price', header: 'Unit price', num: true, cell: (m) => (m.unit_price == null ? '' : formatMoney(m.unit_price)) },
      { key: 'value', header: 'Value', num: true, cell: (m) => (m.value == null ? '' : formatMoney(m.value)) },
      showZra && {
        key: 'zra',
        header: 'ZRA',
        cell: (m) =>
          m.zra_status ? (
            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${m.zra_sent_ok ? 'bg-success-bg text-success-fg' : 'bg-warning-bg text-warning-fg'}`}>{m.zra_sent_ok ? 'Sent' : m.zra_status}</span>
          ) : (
            ''
          ),
      },
    ]
    return list.filter(Boolean) as DataColumn<WorkspaceMovement>[]
  }, [rows, selected, showLots, showZra])

  const pick = (label: string, value: string, key: 'warehouse' | 'product' | 'type' | 'user', entries: Array<[string, string]>) => (
    <select aria-label={label} value={value} onChange={(e) => change({ [key]: e.target.value })} className={`${CONTROL} max-w-40`}>
      {entries.map(([v, text]) => (
        <option key={v} value={v}>{text}</option>
      ))}
    </select>
  )
  const linked = [filters.warehouse && `warehouse=${filters.warehouse}`, filters.product && `product=${filters.product}`].filter(Boolean).join('&')

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Figures period={data?.stats.period} today={data?.stats.today} />
      {bulkZra.isError && <p className="text-xs text-danger">{bulkZra.error instanceof Error ? bulkZra.error.message : 'Could not update ZRA status.'}</p>}
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : rows}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={(next) => {
          setQuery(next)
          setSelected(new Set())
        }}
        pageInfo={data ? { page: data.pagination.page, pages: data.pagination.pages, filtered: data.pagination.total } : undefined}
        perPageOptions={[25, 50, 100, 200]}
        searchPlaceholder="Label, code, product, lot…"
        getRowId={(m) => String(m.id)}
        emptyTitle="No movements match"
        emptyText={filters.all ? 'Adjust the filters.' : 'Showing the chosen period — tick "All dates" to widen.'}
        canClear={JSON.stringify(filters) !== JSON.stringify(monthFilters())}
        onClear={() => change(monthFilters())}
        filters={
          <>
            <label className="flex items-center gap-1.5 text-xs text-text-muted">From<input type="date" value={filters.from} disabled={filters.all} onChange={(e) => change({ from: e.target.value })} className={CONTROL} /></label>
            <label className="flex items-center gap-1.5 text-xs text-text-muted">To<input type="date" value={filters.to} disabled={filters.all} onChange={(e) => change({ to: e.target.value })} className={CONTROL} /></label>
            <label className="flex items-center gap-1.5 text-xs text-text-muted"><input type="checkbox" checked={filters.all} onChange={(e) => change({ all: e.target.checked })} />All dates</label>
            {pick('Warehouse', filters.warehouse, 'warehouse', [['', 'All warehouses'], ...(options?.warehouses ?? []).map((w): [string, string] => [String(w.id), w.location ? `${w.ref} - ${w.location}` : w.ref])])}
            {pick('Product', filters.product, 'product', [['', 'All products'], ...(options?.products ?? []).map((p): [string, string] => [String(p.id), `${p.ref} - ${p.label}`])])}
            {pick('Type', filters.type, 'type', [['', 'All types'], ['in', 'All inputs'], ['out', 'All outputs'], ...(data?.movement_types ?? []).map((t, i): [string, string] => [String(i), t.label])])}
            {pick('User', filters.user, 'user', [['', 'All users'], ...(options?.users ?? []).map((u): [string, string] => [String(u.id), u.name])])}
            <input aria-label="Inventory code" placeholder="Inventory code" list="movement-codes" value={filters.code} onChange={(e) => change({ code: e.target.value })} className={`${CONTROL} w-36`} />
            <datalist id="movement-codes">{(options?.inventory_codes ?? []).map((c) => <option key={c} value={c} />)}</datalist>
            {showLots && (
              <>
                <input aria-label="Lot / serial" placeholder="Lot / serial" list="movement-lots" value={filters.lot} onChange={(e) => change({ lot: e.target.value })} className={`${CONTROL} w-32`} />
                <datalist id="movement-lots">{(options?.lots ?? []).map((c) => <option key={c} value={c} />)}</datalist>
              </>
            )}
          </>
        }
        actions={
          <>
            {selected.size > 0 && (
              <button type="button" disabled={bulkZra.isPending} onClick={() => void sendToZra()} className={BUTTON}>
                {bulkZra.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <CloudUpload size={14} />} Update {selected.size} to ZRA
              </button>
            )}
            <Link to={`${ROUTES.stockCorrection}${linked ? `?${linked}` : ''}`} className={BUTTON}><Plus size={14} /> Correct stock</Link>
            <Link to={`${ROUTES.stockTransfer}${linked ? `?${linked}` : ''}`} className={BUTTON}><ArrowLeftRight size={14} /> Transfer</Link>
          </>
        }
        exportTitle="Stock movements"
        exportData={async () => {
          const items = await fetchAllMovements(filters, query)
          return {
            headers: ['ID', 'Date', 'Product ref', 'Product', 'Lot / serial', 'Warehouse', 'Type', 'Label', 'Inventory code', 'Origin', 'User', 'Qty', 'Unit price', 'Value', 'ZRA'],
            rows: items.map((m) => [
              String(m.id), when(m.date), m.product_ref, m.product_label, m.batch ?? '', m.warehouse_ref, m.type_label, m.label, m.inventory_code ?? '', originText(m), m.user_name || m.user_login,
              String(m.qty), m.unit_price == null ? '' : String(m.unit_price), m.value == null ? '' : String(m.value), m.zra_status ?? '',
            ]),
          }
        }}
      />
    </div>
  )
}
