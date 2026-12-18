import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../../shared/components/table/DataTable'
import { ROUTES } from '../../../../routes'
import { formatMoney, formatNumber } from '../../../../utils/format'
import { useWarehousePickerOptions } from '../../warehouseExtras.queries'
import { everyRow, fetchStockList, useStockList, type StockListRow } from '../../workspaceStock.data'
import { KpiStrip } from './KpiStrip'
import { CHECK, CONTROL, ROW_LINK } from './controls'

const NONE = { ref: '', label: '', barcode: '', warehouse: '', type: '0', tosell: '', tobuy: '', belowAlert: false, virtual: true, withStockOnly: false }
const optional = (v: number | null) => (v === null ? '—' : formatNumber(v))

export function StockListTab() {
  const [filters, setFilters] = useState(NONE)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'p.ref', dir: 'asc' })
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const change = (patch: Partial<typeof NONE>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const params = {
    search_all: query.q,
    ref: filters.ref,
    label: filters.label,
    barcode: filters.barcode,
    warehouse: filters.warehouse,
    type: filters.type,
    tosell: filters.tosell,
    tobuy: filters.tobuy,
    toolowstock: filters.belowAlert ? 1 : '',
    virtual: filters.virtual ? 1 : 0,
    with_stock_only: filters.withStockOnly ? 1 : '',
    sortfield: query.sort || 'p.ref',
    sortorder: query.dir === 'desc' ? 'DESC' : 'ASC',
    page: query.page,
    limit: query.per,
  }
  const { data, isLoading, isFetching, error, refetch } = useStockList(params)

  const columns: DataColumn<StockListRow>[] = [
    {
      key: 'product',
      header: 'Product',
      sort: 'p.ref',
      cell: (r) => (
        <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="block text-brand hover:underline">
          <span className="font-semibold">{r.ref}</span>
          <small className="block text-text-muted">{r.label}</small>
        </Link>
      ),
    },
    { key: 'barcode', header: 'Barcode', sort: 'p.barcode' },
    { key: 'unit', header: 'Unit' },
    { key: 'physical', header: 'Physical', sort: 'stock_physique', num: true, cell: (r) => <span className={r.physical < 0 ? 'text-danger' : undefined}>{formatNumber(r.physical)}</span> },
    { key: 'virtual', header: 'Virtual', num: true, cell: (r) => optional(r.virtual) },
    { key: 'alert', header: 'Alert', sort: 'p.seuil_stock_alerte', num: true, cell: (r) => optional(r.alert) },
    { key: 'desired', header: 'Desired', sort: 'p.desiredstock', num: true, cell: (r) => optional(r.desired) },
    { key: 'toOrder', header: 'To order', num: true, cell: (r) => (r.toOrder > 0 ? <b>{formatNumber(r.toOrder)}</b> : '0') },
    { key: 'pmp', header: 'PMP', num: true, cell: (r) => formatMoney(r.pmp) },
    { key: 'value', header: 'Value', num: true, cell: (r) => formatMoney(r.value) },
    {
      key: 'status',
      header: 'Status',
      fit: true,
      cell: (r) => (
        <span className="flex gap-1">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.belowAlert ? 'bg-warning-bg text-warning-fg' : 'bg-success-bg text-success-fg'}`}>{r.belowAlert ? 'Below alert' : 'OK'}</span>
          {!r.toSell && <span className="rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium text-text-muted">not on sale</span>}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (r) => (
        <span className="flex gap-1">
          <Link to={`${ROUTES.stockMovementReport}?product=${r.id}`} className={ROW_LINK}>Card</Link>
          <Link to={`${ROUTES.stockMovementsList}?product=${r.id}`} className={ROW_LINK}>Moves</Link>
        </span>
      ),
    },
  ]

  const text = (label: string, key: 'ref' | 'label' | 'barcode') => (
    <input aria-label={label} placeholder={label} value={filters[key]} onChange={(e) => change({ [key]: e.target.value })} className={`${CONTROL} w-28`} />
  )
  const check = (label: string, key: 'belowAlert' | 'virtual' | 'withStockOnly') => (
    <label className={CHECK}><input type="checkbox" checked={filters[key]} onChange={(e) => change({ [key]: e.target.checked })} />{label}</label>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {data && (
        <KpiStrip
          tiles={[
            { label: 'Products', value: formatNumber(data.total), note: 'matching the filters' },
            { label: 'Units (page)', value: formatNumber(data.units) },
            { label: 'Value at PMP (page)', value: formatMoney(data.stockValue) },
            { label: 'Below alert (page)', value: data.belowAlert, warn: data.belowAlert > 0 },
            { label: 'To order (page)', value: data.toOrder, note: 'rows under desired stock' },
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
        searchPlaceholder="Ref, label, description…"
        getRowId={(r) => String(r.id)}
        emptyTitle="No products match"
        emptyText="Adjust the filters."
        canClear={JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => change(NONE)}
        filters={
          <>
            {text('Ref', 'ref')}
            {text('Label', 'label')}
            {text('Barcode', 'barcode')}
            <select aria-label="Warehouse" title="Products with stock in this warehouse" value={filters.warehouse} onChange={(e) => change({ warehouse: e.target.value })} className={`${CONTROL} max-w-44`}>
              <option value="">— All warehouses —</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
            <select aria-label="Type" value={filters.type} onChange={(e) => change({ type: e.target.value })} className={CONTROL}>
              <option value="0">Products</option>
              <option value="1">Services</option>
            </select>
            <select aria-label="To sell" value={filters.tosell} onChange={(e) => change({ tosell: e.target.value })} className={CONTROL}>
              <option value="">To sell: all</option>
              <option value="1">On sale</option>
              <option value="0">Not on sale</option>
            </select>
            <select aria-label="To buy" value={filters.tobuy} onChange={(e) => change({ tobuy: e.target.value })} className={CONTROL}>
              <option value="">To buy: all</option>
              <option value="1">Purchasable</option>
              <option value="0">Not purchasable</option>
            </select>
            {check('Below alert only', 'belowAlert')}
            {check('Virtual stock', 'virtual')}
            {check('With a stock row only', 'withStockOnly')}
          </>
        }
        exportTitle="Stock list"
        exportData={async () => {
          const all = await everyRow((page) => fetchStockList({ ...params, page, limit: 200 }))
          return {
            headers: ['Ref', 'Label', 'Barcode', 'Unit', 'Physical stock', 'Virtual stock', 'Alert level', 'Desired stock', 'To order', 'PMP', 'Stock value', 'Sell price', 'Below alert', 'To sell', 'To buy', 'ZRA status'],
            rows: all.map((r) => [r.ref, r.label, r.barcode, r.unit, String(r.physical), String(r.virtual ?? ''), String(r.alert ?? ''), String(r.desired ?? ''), String(r.toOrder), String(r.pmp), String(r.value), String(r.price), r.belowAlert ? 'yes' : '', r.toSell ? 'yes' : 'no', r.toBuy ? 'yes' : 'no', r.zraStatus]),
          }
        }}
      />
    </div>
  )
}
