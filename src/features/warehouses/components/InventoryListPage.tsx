import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Search } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { DateRangeFilter, NO_DATE_RANGE, rangeBounds, type DateRangeValue } from '../../../shared/components/table/DateRangeFilter'
import { sortPageRows } from '../../../shared/autoSort'
import { ROUTES } from '../../../routes'
import { shortDay, useInventories, useInventoryWarehouses, type InventoryRow } from '../inventoryList.data'

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const PER_PAGE = [10, 25, 50, 100]
// The live list's status choices (the filter is drawn before the answer arrives, so they are fixed here as the page has them).
const STATUS_OPTIONS = [
  { value: '0', label: 'Draft' },
  { value: '1', label: 'Validated (started)' },
  { value: '2', label: 'Closed (recorded)' },
  { value: '9', label: 'Cancelled' },
]
const STATUS_TONE: Record<number, string> = {
  0: 'bg-gray-500/15 text-text-muted',
  1: 'bg-amber-500/15 text-amber-600',
  2: 'bg-emerald-500/15 text-emerald-600',
  9: 'bg-red-500/15 text-red-600',
}

interface Draft {
  search: string
  status: string
  warehouse: string
  range: DateRangeValue
}
const EMPTY: Draft = { search: '', status: '', warehouse: '', range: NO_DATE_RANGE }
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// The live Inventories list (product/inventory/list.php): the status counts line, the filters Search / Status /
// Warehouse / Value date with Apply, Reset and Refresh, and the columns Ref, Label, Warehouse, Product, Value date,
// Created, Lines, Status. Rows, counts and filtering come from product/inventory/fapi/list.php (inventoryList.data.ts).
export function InventoryListPage() {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 't.date_creation', dir: 'desc' })
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [applied, setApplied] = useState<Draft>(EMPTY)
  const bounds = rangeBounds(applied.range)
  const { data, isLoading, isFetching, error, refetch } = useInventories({
    page: query.page,
    limit: query.per,
    // The line count is not a column the server can sort, so it is ordered within the page below.
    sortfield: query.sort && query.sort !== 'lineCount' ? query.sort : 't.date_creation',
    sortorder: query.dir === 'asc' ? 'ASC' : 'DESC',
    search_all: applied.search.trim(),
    status: applied.status,
    warehouse: applied.warehouse,
    date_inventory_start: bounds ? iso(bounds.from) : '',
    date_inventory_end: bounds ? iso(bounds.to) : '',
  })
  const { data: warehouses = [] } = useInventoryWarehouses()

  const columns = useMemo<DataColumn<InventoryRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: 't.ref',
        cell: (r) => (
          <Link to={ROUTES.inventoryDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">
            {r.ref}
          </Link>
        ),
      },
      { key: 'title', header: 'Label', sort: 't.title', cell: (r) => r.title },
      {
        key: 'warehouse',
        header: 'Warehouse',
        sort: 't.fk_warehouse',
        cell: (r) =>
          r.warehouse ? (
            <Link to={ROUTES.warehouseDetail.replace(':id', String(r.warehouse.id))} className="text-brand hover:underline">
              {r.warehouse.ref}
              {r.warehouse.label ? ` · ${r.warehouse.label}` : ''}
            </Link>
          ) : null,
      },
      {
        key: 'product',
        header: 'Product',
        sort: 't.fk_product',
        cell: (r) =>
          r.product ? (
            <>
              <Link to={ROUTES.productDetail.replace(':id', String(r.product.id))} className="text-brand hover:underline">
                {r.product.ref}
              </Link>
              {r.product.label ? ` - ${r.product.label}` : ''}
            </>
          ) : null,
      },
      { key: 'dateInventory', header: 'Value date', sort: 't.date_inventory', cell: (r) => shortDay(r.dateInventory) },
      { key: 'dateCreation', header: 'Created', sort: 't.date_creation', cell: (r) => shortDay(r.dateCreation) },
      { key: 'lineCount', header: 'Lines', sort: true, num: true, cell: (r) => r.lineCount.toLocaleString('en-US') },
      {
        key: 'status',
        header: 'Status',
        sort: 't.status',
        fit: true,
        cell: (r) => <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_TONE[r.status] ?? STATUS_TONE[0]}`}>{r.statusLabel}</span>,
      },
    ],
    [],
  )

  const apply = (next: Draft) => {
    setApplied(next)
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const s = data?.byStatus

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <p className="text-xs text-text-muted">Stock counts, adjustments and validation.</p>
      <form
        className="flex flex-wrap items-end gap-2"
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          apply(draft)
        }}
      >
        <label className="flex w-64 flex-col gap-1 text-xs text-text-muted">
          Search
          <input value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} placeholder="Reference, label…" className={CONTROL} />
        </label>
        <label className="flex w-48 flex-col gap-1 text-xs text-text-muted">
          Status
          <select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })} className={CONTROL}>
            <option value="">All</option>
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex w-56 flex-col gap-1 text-xs text-text-muted">
          Warehouse
          <select value={draft.warehouse} onChange={(e) => setDraft({ ...draft, warehouse: e.target.value })} className={CONTROL}>
            <option value="">All</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.ref}
                {w.label ? ` · ${w.label}` : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-1 text-xs text-text-muted">
          Value date
          <DateRangeFilter value={draft.range} onChange={(range) => setDraft({ ...draft, range })} placeholder="Any date" hint="Filter on the inventory value date" />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
            <Search size={14} /> Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(EMPTY)
              apply(EMPTY)
            }}
            className="rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover"
          >
            Reset
          </button>
          <button type="button" aria-label="Refresh" title="Refresh" onClick={() => void refetch()} className="rounded-md border border-border px-2.5 py-1.5 text-text hover:bg-surface-hover">
            <RefreshCw size={14} />
          </button>
        </div>
      </form>
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : query.sort === 'lineCount' ? sortPageRows(data?.rows, 'lineCount', query.dir) : data?.rows}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
        perPageOptions={PER_PAGE}
        leading={s ? <span className="text-sm text-text-muted">{`Draft ${s.draft} · In progress ${s.validated} · Recorded ${s.recorded} · Cancelled ${s.cancelled}`}</span> : undefined}
        emptyTitle="No inventories found."
      />
    </div>
  )
}
