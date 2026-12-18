import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../../shared/components/table/DataTable'
import { ROUTES } from '../../../../routes'
import { formatNumber } from '../../../../utils/format'
import { everyRow, fetchStockByLot, useStockByLot, type StockByLotRow } from '../../workspaceStock.data'
import { KpiStrip } from './KpiStrip'
import { CHECK, CONTROL } from './controls'

const NONE = { ref: '', batch: '', warehouse: '', type: '0', expiry: '0', belowAlert: false }
const optional = (v: number | null) => (v === null ? '—' : formatNumber(v))

export function StockByLotTab() {
  const [filters, setFilters] = useState(NONE)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'p.ref', dir: 'asc' })
  const change = (patch: Partial<typeof NONE>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const params = {
    search_all: query.q,
    ref: filters.ref,
    batch: filters.batch,
    warehouse: filters.warehouse,
    type: filters.type,
    expiry: filters.expiry !== '0' ? filters.expiry : '',
    toolowstock: filters.belowAlert ? 1 : '',
    sortfield: query.sort || 'p.ref',
    sortorder: query.dir === 'desc' ? 'DESC' : 'ASC',
    page: query.page,
    limit: query.per,
  }
  const { data, isLoading, isFetching, error, refetch } = useStockByLot(params)

  const columns: DataColumn<StockByLotRow>[] = [
    {
      key: 'product',
      header: 'Product',
      sort: 'p.ref',
      cell: (r) => (
        <Link to={ROUTES.productDetail.replace(':id', String(r.productId))} className="block text-brand hover:underline">
          <span className="font-semibold">{r.ref}</span>
          <small className="block text-text-muted">{r.label}</small>
        </Link>
      ),
    },
    { key: 'warehouse', header: 'Warehouse', sort: 'e.ref', cell: (r) => <Link to={ROUTES.warehouseDetail.replace(':id', String(r.warehouseId))} className="text-brand hover:underline">{r.warehouse}</Link> },
    { key: 'batch', header: 'Lot / serial', sort: 'pb.batch', cell: (r) => (r.lotId ? <Link to={ROUTES.productLotSerialDetail.replace(':id', String(r.lotId))} className="text-brand hover:underline">{r.batch}</Link> : r.batch) },
    { key: 'eatby', header: 'Eat-by', sort: 'pl.eatby' },
    { key: 'sellby', header: 'Sell-by', sort: 'pl.sellby' },
    { key: 'stock', header: 'Stock', sort: 'stock_physique', num: true, cell: (r) => <span className={r.stock < 0 ? 'text-danger' : undefined}>{formatNumber(r.stock)}</span> },
    { key: 'stockIn', header: 'In', num: true, cell: (r) => optional(r.stockIn) },
    { key: 'stockOut', header: 'Out', num: true, cell: (r) => optional(r.stockOut) },
    { key: 'status', header: 'Status', fit: true, cell: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.expired ? 'bg-danger-bg text-danger-fg' : 'bg-success-bg text-success-fg'}`}>{r.expired ? 'Expired' : 'OK'}</span> },
  ]

  const text = (label: string, key: 'ref' | 'batch' | 'warehouse') => (
    <input aria-label={label} placeholder={label} value={filters[key]} onChange={(e) => change({ [key]: e.target.value })} className={`${CONTROL} w-32`} />
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {data && (
        <KpiStrip
          tiles={[
            { label: 'Lot rows', value: formatNumber(data.total), note: 'product × warehouse × lot' },
            { label: 'Units (page)', value: formatNumber(data.units) },
            { label: 'Expired lots (page)', value: data.expiredLots, note: 'eat-by passed', warn: data.expiredLots > 0 },
          ]}
        />
      )}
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
        searchPlaceholder="Ref, label…"
        getRowId={(r) => r.key}
        emptyTitle="No lots match"
        emptyText="Adjust the filters."
        canClear={JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => change(NONE)}
        filters={
          <>
            {text('Product ref', 'ref')}
            {text('Lot / serial', 'batch')}
            {text('Warehouse ref', 'warehouse')}
            <select aria-label="Type" value={filters.type} onChange={(e) => change({ type: e.target.value })} className={CONTROL}>
              <option value="0">Products</option>
              <option value="1">Services</option>
            </select>
            <select aria-label="Sell-by" value={filters.expiry} onChange={(e) => change({ expiry: e.target.value })} className={CONTROL}>
              <option value="0">Sell-by: all</option>
              <option value="-1">Already passed</option>
              <option value="7">Within 7 days</option>
              <option value="30">Within 30 days</option>
              <option value="90">Within 90 days</option>
            </select>
            <label className={CHECK}><input type="checkbox" checked={filters.belowAlert} onChange={(e) => change({ belowAlert: e.target.checked })} />Below alert only</label>
          </>
        }
        exportTitle="Stock by lot"
        exportData={async () => {
          const all = await everyRow((page) => fetchStockByLot({ ...params, page, limit: 200 }))
          return {
            headers: ['Product ref', 'Product', 'Warehouse', 'Lot / serial', 'Eat-by', 'Sell-by', 'Stock', 'In', 'Out', 'Status'],
            rows: all.map((r) => [r.ref, r.label, r.warehouse, r.batch, r.eatby, r.sellby, String(r.stock), String(r.stockIn ?? ''), String(r.stockOut ?? ''), r.expired ? 'Expired' : 'OK']),
          }
        }}
      />
    </div>
  )
}
