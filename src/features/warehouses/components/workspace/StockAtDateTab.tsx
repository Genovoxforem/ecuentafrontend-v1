import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../../shared/components/table/DataTable'
import { SearchableSelect } from '../../../../shared/components/forms/SearchableSelect'
import { getStockAtDate, type StockAtDateItem, type StockAtDateParams } from '../../../../api/products'
import { ROUTES } from '../../../../routes'
import { formatMoney, formatNumber } from '../../../../utils/format'
import { MultiSelectDropdown } from '../../../reports/components/ReportWidgets'
import { useProductOptions } from '../../../products/products.queries'
import { useStockAtDate } from '../../../products/productTools.queries'
import { useWarehousePickerOptions } from '../../warehouseExtras.queries'
import { CONTROL } from './controls'

type Mode = 'past' | 'future'

// Today or a day near it in local time (en-CA formats as YYYY-MM-DD): the live tab opens on yesterday, or a month ahead for the future.
const dayFrom = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}
const DEFAULT_DATE: Record<Mode, () => string> = { past: () => dayFrom(-1), future: () => dayFrom(30) }
const NONE = { warehouses: [] as string[], product: '', ref: '', label: '' }

// The live "Stock at date" tab: a past date (today's stock with later movements undone) or a future one (virtual stock).
export function StockAtDateTab() {
  const [mode, setMode] = useState<Mode>('past')
  const [date, setDate] = useState(DEFAULT_DATE.past)
  const [filters, setFilters] = useState(NONE)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 50, q: '', sort: 'p.ref', dir: 'asc' })
  const { data: products } = useProductOptions()
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const change = (patch: Partial<typeof NONE>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const params: StockAtDateParams | null = date
    ? {
        date,
        mode,
        product: Number(filters.product) || undefined,
        warehouse: filters.warehouses.join(',') || undefined,
        ref: filters.ref.trim() || undefined,
        label: filters.label.trim() || undefined,
        sortfield: query.sort || 'p.ref',
        sortorder: query.dir === 'desc' ? 'DESC' : 'ASC',
        page: query.page,
        limit: query.per,
      }
    : null
  const { data, isLoading, isFetching, error, refetch } = useStockAtDate(params)
  const future = mode === 'future'
  const stockHeader = future ? 'Virtual stock at date' : `Stock at ${date}`

  const link = (r: StockAtDateItem) => <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">{r.ref}</Link>
  const columns: DataColumn<StockAtDateItem>[] = [
    { key: 'ref', header: 'Ref', sort: 'p.ref', cell: link },
    { key: 'label', header: 'Label', sort: 'p.label' },
    { key: 'stock_at_date', header: stockHeader, num: true, cell: (r) => <span className={r.stock_at_date < 0 ? 'text-danger' : undefined}>{formatNumber(r.stock_at_date)}</span> },
    { key: 'pmp', header: 'PMP', num: true, cell: (r) => formatMoney(r.pmp) },
    { key: 'value_at_pmp', header: 'Value at PMP', num: true, cell: (r) => formatMoney(r.value_at_pmp || 0) },
    { key: 'current_stock', header: 'Current stock', num: true, cell: (r) => formatNumber(r.current_stock) },
    future
      ? { key: 'virtual_stock', header: 'Virtual stock (no limit)', num: true, cell: (r) => (r.virtual_stock === null ? '—' : formatNumber(r.virtual_stock)) }
      : { key: 'movements_since', header: 'Movements since', num: true, cell: (r) => (r.movements_since === null ? '—' : formatNumber(r.movements_since)) },
    { key: 'stock_limit', header: 'Stock limit', num: true, cell: (r) => formatNumber(r.stock_limit) },
    { key: 'desired_stock', header: 'Desired stock', num: true, cell: (r) => formatNumber(r.desired_stock) },
  ]

  function pickMode(next: Mode) {
    setMode(next)
    setDate(DEFAULT_DATE[next]())
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const modeButton = (key: Mode, text: string) => (
    <button type="button" aria-pressed={mode === key} onClick={() => pickMode(key)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${mode === key ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'}`}>
      {text}
    </button>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div data-banner-keep className="flex w-fit gap-1 rounded-lg border border-border bg-surface-alt p-1">
        {modeButton('past', 'Stock at a past date')}
        {modeButton('future', 'Virtual stock at a future date')}
      </div>
      {data?.basis && <p className="text-xs text-text-muted">{data.basis}</p>}
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : data?.items}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.pagination.page, pages: data.pagination.pages, filtered: data.pagination.total } : undefined}
        perPageOptions={[25, 50, 100]}
        getRowId={(r) => String(r.id)}
        emptyTitle="No product matches"
        emptyText="Change the date or the filters."
        canClear={JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => change(NONE)}
        footerRow={() =>
          data ? (
            <tr className="bg-surface-alt text-sm font-semibold text-text">
              <td className="px-4 py-2.5" colSpan={2}>Page total</td>
              <td className="px-4 py-2.5 text-right">{formatNumber(data.totals.page_stock_at_date)}</td>
              <td />
              <td className="px-4 py-2.5 text-right">{formatMoney(data.items.reduce((sum, r) => sum + r.value_at_pmp, 0))}</td>
              <td className="px-4 py-2.5 text-right">{formatNumber(data.totals.page_current_stock)}</td>
              <td colSpan={3} />
            </tr>
          ) : null
        }
        filters={
          <>
            <label className="flex items-center gap-1.5 text-xs text-text-muted">
              Date
              <input type="date" required value={date} onChange={(e) => { setDate(e.target.value); setQuery((q) => ({ ...q, page: 1 })) }} className={CONTROL} />
            </label>
            <MultiSelectDropdown label="Warehouses" allLabel="All warehouses" value={filters.warehouses} onChange={(v) => change({ warehouses: v })} options={warehouses.map((w) => ({ value: String(w.id), label: w.label }))} />
            <div className="w-56">
              <SearchableSelect value={filters.product} onChange={(v) => change({ product: v })} placeholder="All products" options={(products ?? []).map((p) => ({ value: String(p.id), label: `${p.ref} — ${p.label}` }))} />
            </div>
            <input aria-label="Ref" placeholder="Ref" value={filters.ref} onChange={(e) => change({ ref: e.target.value })} className={`${CONTROL} w-28`} />
            <input aria-label="Label" placeholder="Label" value={filters.label} onChange={(e) => change({ label: e.target.value })} className={`${CONTROL} w-28`} />
          </>
        }
        exportTitle={future ? 'Virtual stock at date' : 'Stock at date'}
        exportData={async () => {
          const all: StockAtDateItem[] = []
          let pages = 1
          for (let page = 1; params && page <= pages && page <= 50; page += 1) {
            const d = await getStockAtDate({ ...params, page, limit: 200 })
            pages = d.pagination.pages
            all.push(...d.items)
          }
          return {
            headers: ['Ref', 'Label', stockHeader, 'PMP', 'Value at PMP', 'Current stock', future ? 'Virtual stock (no limit)' : 'Movements since', 'Stock limit', 'Desired stock'],
            rows: all.map((r) => [r.ref, r.label, String(r.stock_at_date), String(r.pmp), String(r.value_at_pmp), String(r.current_stock), String((future ? r.virtual_stock : r.movements_since) ?? ''), String(r.stock_limit), String(r.desired_stock)]),
          }
        }}
      />
    </div>
  )
}
