import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { sortPageRows } from '../../../shared/autoSort'
import { ROUTES } from '../../../routes'
import { formatMoney } from '../../../utils/format'
import { useReplenishmentOrders, type OrderFilters, type ReplenishmentOrderRow } from '../replenishment.queries'

// The "Replenish orders" tab of the live Warehouse Workspace (#/replenishorders): the open purchase orders, with the page's totals.
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text'
const NO_FILTERS: OrderFilters = { ref: '', supplier: '', status: '', onlyReplenishment: '' }
const STATUS = ['Draft', 'Validated', 'Approved', 'Ordered', 'Partly received', 'Received']

export function ReplenishmentOrdersPage() {
  const [filters, setFilters] = useState<OrderFilters>(NO_FILTERS)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: '', dir: 'desc' })
  const { data, isLoading, isFetching, error, refetch } = useReplenishmentOrders(filters, { page: query.page, limit: query.per })
  const change = (patch: Partial<OrderFilters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }

  const columns: DataColumn<ReplenishmentOrderRow>[] = [
    {
      key: 'ref',
      header: 'Ref',
      sort: true,
      cell: (o) => (
        <>
          <Link to={ROUTES.purchaseOrderDetail.replace(':id', String(o.id))} className="font-semibold text-brand hover:underline">{o.ref}</Link>
          {o.fromReplenishment && <span className="ml-2 rounded-full bg-info-bg px-2 py-0.5 text-xs text-info-fg">replenishment</span>}
        </>
      ),
    },
    { key: 'company', header: 'Supplier', sort: true },
    { key: 'orderCreation', header: 'Created', sort: true },
    { key: 'author', header: 'Author', sort: true },
    { key: 'totalExclTax', header: 'Total excl. tax', sort: true, num: true, cell: (o) => formatMoney(o.totalExclTax) },
    { key: 'totalInclTax', header: 'Total incl. tax', sort: true, num: true, cell: (o) => formatMoney(o.totalInclTax) },
    { key: 'statusCode', header: 'Status', sort: true, fit: true, cell: (o) => o.statusLabel || (o.statusCode === null ? '' : (STATUS[o.statusCode] ?? String(o.statusCode))) },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {data?.basis && <p className="text-sm text-text-muted">{data.basis}</p>}
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : sortPageRows(data?.rows, query.sort, query.dir)}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
        perPageOptions={[25, 50, 100]}
        getRowId={(o) => String(o.id)}
        emptyTitle="No open purchase orders"
        canClear={JSON.stringify(filters) !== JSON.stringify(NO_FILTERS)}
        onClear={() => change(NO_FILTERS)}
        filters={
          <>
            <input aria-label="Order ref" placeholder="Order ref" value={filters.ref} onChange={(e) => change({ ref: e.target.value })} className={`${CONTROL} w-36`} />
            <input aria-label="Supplier" placeholder="Supplier" value={filters.supplier} onChange={(e) => change({ supplier: e.target.value })} className={`${CONTROL} w-40`} />
            <select aria-label="Status" value={filters.status} onChange={(e) => change({ status: e.target.value })} className={CONTROL}>
              <option value="">All open</option>
              {STATUS.map((label, i) => <option key={label} value={String(i)}>{label}</option>)}
            </select>
            <select aria-label="Source" value={filters.onlyReplenishment} onChange={(e) => change({ onlyReplenishment: e.target.value })} className={CONTROL}>
              <option value="">All open purchase orders</option>
              <option value="1">Raised by replenishment only</option>
            </select>
          </>
        }
        exportTitle="Replenishment orders"
        exportData={(list) => ({
          headers: ['Ref', 'Supplier', 'Created', 'Author', 'Total excl. tax', 'Total incl. tax', 'Status', 'From replenishment'],
          rows: list.map((o) => [o.ref, o.company, o.orderCreation, o.author, String(o.totalExclTax), String(o.totalInclTax), o.statusLabel, o.fromReplenishment ? 'Yes' : '']),
        })}
        footerRow={(list) =>
          list.length ? (
            <tr className="border-t border-border font-semibold text-text">
              <td className="px-4 py-2" colSpan={4}>Page total</td>
              <td className="px-4 py-2 text-right tabular-nums">{formatMoney(list.reduce((s, o) => s + o.totalExclTax, 0))}</td>
              <td className="px-4 py-2 text-right tabular-nums">{formatMoney(list.reduce((s, o) => s + o.totalInclTax, 0))}</td>
              <td />
            </tr>
          ) : null
        }
      />
    </div>
  )
}
