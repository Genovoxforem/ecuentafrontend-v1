import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../../shared/components/table/DataTable'
import { ROUTES } from '../../../../routes'
import { formatNumber } from '../../../../utils/format'
import { useWarehousePickerOptions } from '../../warehouseExtras.queries'
import { everyRow, fetchLots, useLotsList, type LotListRow } from '../../workspaceStock.data'
import { CONTROL, ROW_LINK } from './controls'

const NONE = { product: '', batch: '', warehouse: '', expired: '', with_stock: '', eatby_from: '', eatby_to: '', sellby_from: '', sellby_to: '' }
const DATES: [keyof typeof NONE, string][] = [['eatby_from', 'Eat-by from'], ['eatby_to', 'Eat-by to'], ['sellby_from', 'Sell-by from'], ['sellby_to', 'Sell-by to']]

export function LotsTab() {
  const [filters, setFilters] = useState(NONE)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'batch', dir: 'asc' })
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const change = (patch: Partial<typeof NONE>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const params = { ...filters, search_all: query.q, sort: query.sort || 'batch', dir: query.dir === 'desc' ? 'DESC' : 'ASC', page: query.page, limit: query.per }
  const { data, isLoading, isFetching, error, refetch } = useLotsList(params)

  const columns: DataColumn<LotListRow>[] = [
    { key: 'batch', header: 'Lot / serial', sort: 'batch', cell: (r) => <Link to={ROUTES.productLotSerialDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">{r.batch}</Link> },
    {
      key: 'product',
      header: 'Product',
      sort: 'product',
      cell: (r) => (
        <Link to={ROUTES.productDetail.replace(':id', String(r.productId))} className="block text-brand hover:underline">
          <span className="font-semibold">{r.productRef}</span>
          <small className="block text-text-muted">{r.productLabel}</small>
        </Link>
      ),
    },
    { key: 'eatby', header: 'Eat-by', sort: 'eatby', cell: (r) => (r.eatby ? <span className={r.expired ? 'text-warning-fg' : undefined}>{r.eatby}</span> : '—') },
    { key: 'sellby', header: 'Sell-by', sort: 'sellby', cell: (r) => r.sellby || '—' },
    { key: 'created', header: 'Created', sort: 'datec' },
    { key: 'qty', header: 'Qty in stock', sort: 'qty', num: true, cell: (r) => formatNumber(r.qty) },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (r) => (
        <span className="flex gap-1">
          <Link to={ROUTES.productLotSerialDetail.replace(':id', String(r.id))} className={ROW_LINK}>View</Link>
          <Link to={`${ROUTES.stockMovementsList}?product=${r.productId}&batch=${encodeURIComponent(r.batch)}`} className={ROW_LINK}>Movements</Link>
        </span>
      ),
    },
  ]

  const text = (label: string, key: 'product' | 'batch') => (
    <input aria-label={label} placeholder={label} value={filters[key]} onChange={(e) => change({ [key]: e.target.value })} className={`${CONTROL} w-32`} />
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : data?.rows}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
        perPageOptions={[25, 50, 100]}
        searchPlaceholder="Lot, product ref or label…"
        getRowId={(r) => String(r.id)}
        emptyTitle="No lots match"
        emptyText="Adjust the filters or create a new lot."
        canClear={JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => change(NONE)}
        filters={
          <>
            {text('Product', 'product')}
            {text('Lot / serial', 'batch')}
            <select aria-label="Warehouse (has stock in)" value={filters.warehouse} onChange={(e) => change({ warehouse: e.target.value })} className={`${CONTROL} max-w-44`}>
              <option value="">— All warehouses —</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
            <select aria-label="Expiry" value={filters.expired} onChange={(e) => change({ expired: e.target.value })} className={CONTROL}>
              <option value="">Expiry: all</option>
              <option value="1">Expired (eat-by passed)</option>
              <option value="0">Not expired</option>
            </select>
            <select aria-label="Stock" value={filters.with_stock} onChange={(e) => change({ with_stock: e.target.value })} className={CONTROL}>
              <option value="">Stock: all</option>
              <option value="1">With stock</option>
              <option value="0">Without stock</option>
            </select>
            {DATES.map(([key, label]) => (
              <label key={key} className="flex items-center gap-1.5 text-xs text-text-muted">
                {label}
                <input type="date" value={filters[key]} onChange={(e) => change({ [key]: e.target.value })} className={CONTROL} />
              </label>
            ))}
          </>
        }
        actions={
          <Link to={ROUTES.productLotSerialDetail.replace(':id', 'new')} data-keep-visible className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
            <Plus size={14} /> New lot
          </Link>
        }
        exportTitle="Lots and serial numbers"
        exportData={async () => {
          const all = await everyRow((page) => fetchLots({ ...params, page, limit: 200 }))
          return {
            headers: ['Lot / serial', 'Product ref', 'Product', 'Eat-by', 'Sell-by', 'Created', 'Qty in stock'],
            rows: all.map((r) => [r.batch, r.productRef, r.productLabel, r.eatby, r.sellby, r.created, String(r.qty)]),
          }
        }}
      />
    </div>
  )
}
