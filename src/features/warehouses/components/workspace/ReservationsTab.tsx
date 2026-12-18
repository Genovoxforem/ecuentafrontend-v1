import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../../shared/components/table/DataTable'
import { SearchableSelect } from '../../../../shared/components/forms/SearchableSelect'
import { ROUTES } from '../../../../routes'
import { formatNumber } from '../../../../utils/format'
import { useProductOptions } from '../../../products/products.queries'
import { useWarehousePickerOptions } from '../../warehouseExtras.queries'
import { everyRow, fetchReservations, useReservations, type ReservationRow } from '../../workspaceStock.data'
import { KpiStrip } from './KpiStrip'
import { CONTROL } from './controls'

// The live tab opens on "Reserved" (status 0); the others are Released (1) and Consumed (2), "All" sends nothing.
const NONE = { product: '', warehouse: '', status: '0' }
const BADGE: Record<number, string> = { 0: 'bg-info-bg text-info-fg', 1: 'bg-surface-hover text-text-muted', 2: 'bg-success-bg text-success-fg' }

// The live "Reservations" tab: stock held for an order. Data: product/stock/fapi/reservations.php (page is 0-based; the three figures follow the
// filter, as live: with Reserved selected, Released and Consumed show 0).
export function ReservationsTab() {
  const [filters, setFilters] = useState(NONE)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 50, q: '', sort: 'date', dir: 'desc' })
  const { data: products } = useProductOptions()
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const change = (patch: Partial<typeof NONE>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const base = { product: filters.product, warehouse: filters.warehouse, status: filters.status, search: query.q, sort: query.sort || 'date', dir: query.dir === 'asc' ? 'asc' : 'desc' }
  const { data, isLoading, isFetching, error, refetch } = useReservations({ ...base, page: query.page - 1, limit: query.per })

  const columns: DataColumn<ReservationRow>[] = [
    { key: 'id', header: 'ID', sort: 'id', value: (r) => r.id },
    { key: 'date', header: 'Date', sort: 'date' },
    {
      key: 'product',
      header: 'Product',
      cell: (r) => (
        <Link to={ROUTES.productDetail.replace(':id', String(r.productId))} className="block text-brand hover:underline">
          <span className="font-semibold">{r.productRef}</span>
          <small className="block text-text-muted">{r.productLabel}</small>
        </Link>
      ),
    },
    { key: 'warehouse', header: 'Warehouse', cell: (r) => <Link to={ROUTES.warehouseDetail.replace(':id', String(r.warehouseId))} className="text-brand hover:underline">{r.warehouse}</Link> },
    { key: 'qty', header: 'Qty', num: true, cell: (r) => formatNumber(r.qty) },
    {
      key: 'origin',
      header: 'Origin',
      // a customer order opens its React page; the server's own link is a classic .php address and is not used
      cell: (r) => (r.originType === 'commande' && r.originId ? <Link to={ROUTES.orderDetail.replace(':id', String(r.originId))} className="text-brand hover:underline">{r.origin}</Link> : r.origin),
    },
    { key: 'status', header: 'Status', fit: true, cell: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[r.status] ?? 'bg-surface-hover text-text-muted'}`}>{r.statusLabel}</span> },
    { key: 'auto', header: 'Auto release (days)', num: true, cell: (r) => r.autoReleaseDays || '—' },
    // live: a "Release" button per row and "Release selected" (writes); the key API only says can_release, it documents no release action
    { key: 'actions', header: 'Actions', fit: true, cell: () => <button type="button" disabled title="Not available in the API" className="rounded-md border border-border px-2 py-1 text-xs font-medium text-text disabled:opacity-50">Release</button> },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {data && (
        <KpiStrip
          tiles={[
            { label: 'Active reservations', value: formatNumber(data.reserved), note: `qty ${formatNumber(data.reservedQty)}` },
            { label: 'Released', value: formatNumber(data.released) },
            { label: 'Consumed', value: formatNumber(data.consumed) },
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
        perPageOptions={[25, 50, 100, 250]}
        searchPlaceholder="Product, warehouse, origin…"
        getRowId={(r) => String(r.id)}
        emptyTitle="No reservation matches"
        emptyText="Change the filters."
        canClear={JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => change(NONE)}
        filters={
          <>
            <div className="w-56">
              <SearchableSelect value={filters.product} onChange={(v) => change({ product: v })} placeholder="— select —" options={(products ?? []).map((p) => ({ value: String(p.id), label: `${p.ref} — ${p.label}` }))} />
            </div>
            <select aria-label="Warehouse" value={filters.warehouse} onChange={(e) => change({ warehouse: e.target.value })} className={`${CONTROL} max-w-44`}>
              <option value="">— All warehouses —</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
            <select aria-label="Status" value={filters.status} onChange={(e) => change({ status: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              <option value="0">Reserved</option>
              <option value="1">Released</option>
              <option value="2">Consumed</option>
            </select>
          </>
        }
        exportTitle="Reservations"
        exportData={async () => {
          const all = await everyRow((page) => fetchReservations({ ...base, page: page - 1, limit: 200 }))
          return {
            headers: ['ID', 'Date', 'Product', 'Warehouse', 'Qty', 'Origin', 'Status', 'Auto release (days)'],
            rows: all.map((r) => [String(r.id), r.date, `${r.productRef} ${r.productLabel}`, r.warehouse, String(r.qty), r.origin, r.statusLabel, r.autoReleaseDays]),
          }
        }}
      />
    </div>
  )
}
