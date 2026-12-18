import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw, Eye, Plus } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import {
  useKitchenOrders,
  useKitchenFilterOptions,
  useSetKitchenOrderComplete,
  type KitchenOrderRow,
  type KitchenOrdersFilters,
} from '../kitchen.queries'

// the live order lists offer 15 / 25 / 50 / 100 / 250 / 500 / All (BUG-224); All is -1 for the shared DataTable
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100, 250, 500, -1]
// Today in the user's own calendar: the classic list opens on the day's orders (Invoice date = today), not on every order.
const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const startFilters = (): KitchenOrdersFilters => ({ date: localToday(), token: '', thirdParty: '', city: '', paymentType: '', orderStatus: '', completed: '' })

const inputCls = 'h-9 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'

type SortKey = 'ref' | 'date' | 'customer' | 'city' | 'table' | 'tokenNo' | 'paymentType' | 'totalHt' | 'totalItems' | 'author' | 'status' | 'completed'

function sortValue(o: KitchenOrderRow, key: SortKey): string | number {
  switch (key) {
    case 'ref':
      return o.ref
    case 'date':
      return o.date
    case 'customer':
      return o.customer
    case 'city':
      return o.city
    case 'table':
      return o.table
    case 'tokenNo':
      return o.tokenNo
    case 'paymentType':
      return o.paymentType
    case 'totalHt':
      return o.totalHt
    case 'totalItems':
      return o.totalItems
    case 'author':
      return o.author
    case 'status':
      return o.status
    case 'completed':
      return o.completed ? 1 : 0
  }
}

// Real editable Yes/No control backed by kitchen/fapi/order_status.php's
// order_complete branch (see kitchen.queries.ts) — the backend itself
// re-checks the invoice is paid before allowing completion and rejects
// with a real message otherwise, surfaced here inline rather than silently
// reverting.
function CompletedCell({ row }: { row: KitchenOrderRow }) {
  const setComplete = useSetKitchenOrderComplete()
  const [localError, setLocalError] = useState('')

  function handleChange(value: string) {
    setLocalError('')
    setComplete.mutate(
      { orderId: row.id, complete: value === '1' },
      { onError: (err) => setLocalError(err instanceof Error ? err.message : 'Could not update.') },
    )
  }

  return (
    <div className="min-w-[90px]">
      <select
        value={row.completed ? '1' : '0'}
        disabled={setComplete.isPending}
        onChange={(e) => handleChange(e.target.value)}
        className={`${inputCls} h-8 py-0 ${row.completed ? 'text-success-fg' : 'text-warning-fg'}`}
      >
        <option value="1">Yes</option>
        <option value="0">No</option>
      </select>
      {localError && <p className="text-sm text-danger-fg mt-1 max-w-[160px]">{localError}</p>}
    </div>
  )
}

// Read from kitchen/fapi/orders.php (kind = kitchen | beverage), see kitchen.queries.ts. This mirrors the classic "Kitchen Order Management" screen
// (kitchen/ordermanagement.php, ?type=supplement for beverages): a Filters box with a label above each field, then the shared list table.
// The server filters and pages; the sort works on the rows of the shown page (orders.php has no sort parameter).
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="text-sm font-medium text-text">
      <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{label}</span>
      {children}
    </label>
  )
}

export function KitchenOrdersList({ kind }: { kind: 'kitchen' | 'beverage' }) {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 15, q: '', sort: '', dir: 'asc' })
  const [draftFilters, setDraftFilters] = useState<KitchenOrdersFilters>(startFilters)
  const [filters, setFilters] = useState<KitchenOrdersFilters>(startFilters)

  const { data, isLoading, isError, error, refetch, isFetching } = useKitchenOrders(kind, filters, query.page, query.per)
  const { data: filterOptions } = useKitchenFilterOptions(kind)
  const total = data?.total ?? 0
  const rows = useMemo(() => {
    const list = [...(data?.items ?? [])]
    if (!query.sort) return list
    const k = query.sort as SortKey
    const sign = query.dir === 'asc' ? 1 : -1
    return list.sort((a, b) => {
      const x = sortValue(a, k)
      const y = sortValue(b, k)
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sign
    })
  }, [data, query.sort, query.dir])

  function updateDraft<K extends keyof KitchenOrdersFilters>(key: K, value: KitchenOrdersFilters[K]) {
    setDraftFilters((f) => ({ ...f, [key]: value }))
  }

  function handleSearch() {
    setQuery((q) => ({ ...q, page: 1 }))
    setFilters(draftFilters)
  }

  const columns: DataColumn<KitchenOrderRow>[] = [
    { key: 'ref', header: 'Ref', sort: 'ref', cell: (o) => <span className="text-text!">{o.ref}</span> },
    { key: 'date', header: 'Invoice Date', sort: 'date', cell: (o) => <span className="whitespace-nowrap">{o.date}</span> },
    { key: 'tokenNo', header: 'Token No', sort: 'tokenNo', cell: (o) => o.tokenNo || '—' },
    { key: 'table', header: 'Table', sort: 'table', cell: (o) => o.table || '—' },
    { key: 'customer', header: 'Third-Party', sort: 'customer', cell: (o) => o.customer },
    { key: 'city', header: 'City', sort: 'city', cell: (o) => o.city || '—' },
    { key: 'paymentType', header: 'Payment Type', sort: 'paymentType', cell: (o) => o.paymentType || '—' },
    { key: 'totalHt', header: 'Amount (Excl. Tax)', sort: 'totalHt', num: true, cell: (o) => <span className="text-text!">{o.totalHt}</span> },
    { key: 'author', header: 'Author', sort: 'author', cell: (o) => o.author },
    { key: 'status', header: 'Status', sort: 'status', cell: (o) => <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-neutral-bg text-neutral-fg">{o.status}</span> },
    {
      key: 'totalItems',
      header: 'Order Status',
      sort: 'totalItems',
      cell: (o) =>
        o.totalItems > 0 ? (
          <span className="flex items-center gap-1.5" title={`Total: ${o.totalItems} · Pending: ${o.pendingItems} · Preparing: ${o.preparingItems} · Completed: ${o.completedItems}`}>
            <span className="text-text!">{o.totalItems}</span>
            <span className="text-warning-fg">({o.pendingItems})</span>
          </span>
        ) : (
          '—'
        ),
    },
    { key: 'completed', header: 'Completed', sort: 'completed', cell: (o) => <CompletedCell row={o} /> },
    {
      key: 'action',
      header: 'Action',
      fit: true,
      cell: () => (
        <button
          type="button"
          disabled
          title="No JSON detail API exists for this on the current backend — the real endpoint only returns an HTML fragment and mutates data as a side effect of viewing it, so this isn't wired here. Use the Legacy view for full order details."
          className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-neutral-bg text-neutral-fg cursor-not-allowed opacity-60"
        >
          <Eye size={12} /> View
        </button>
      ),
    },
  ]

  const filterBox = (
    <div className="mb-3 w-full">
      <p className="mb-1 text-sm font-semibold text-text">Filters</p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Invoice date">
          <input type="date" value={draftFilters.date} onChange={(e) => updateDraft('date', e.target.value)} className={inputCls} title="Search Invoice Date" />
        </Field>
        <Field label="Token no">
          <input type="text" value={draftFilters.token} onChange={(e) => updateDraft('token', e.target.value)} placeholder="Search token" className={`${inputCls} w-36`} />
        </Field>
        <Field label="Third party">
          <input type="text" value={draftFilters.thirdParty} onChange={(e) => updateDraft('thirdParty', e.target.value)} placeholder="Search third-party" className={`${inputCls} w-40`} />
        </Field>
        <Field label="City">
          <input type="text" value={draftFilters.city} onChange={(e) => updateDraft('city', e.target.value)} placeholder="Search city" className={`${inputCls} w-36`} />
        </Field>
        <Field label="Payment type">
          <input type="text" value={draftFilters.paymentType} onChange={(e) => updateDraft('paymentType', e.target.value)} placeholder="Search payment type" className={`${inputCls} w-40`} />
        </Field>
        <Field label="Order status">
          <select value={draftFilters.orderStatus} onChange={(e) => updateDraft('orderStatus', e.target.value)} className={`${inputCls} appearance-none`} aria-label="Order status">
            {(filterOptions?.orderStatus ?? [{ value: '', label: 'All statuses' }]).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Completed">
          <select value={draftFilters.completed} onChange={(e) => updateDraft('completed', e.target.value)} className={`${inputCls} appearance-none`} aria-label="Completed status">
            {(filterOptions?.completed ?? [{ value: '', label: 'All' }]).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <button type="button" onClick={handleSearch} className="h-9 px-4 rounded-md bg-brand text-white text-sm font-medium hover:bg-brand-hover">
          Search
        </button>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-9 px-3 rounded-md border border-input-border bg-input-bg text-text-muted text-sm font-medium hover:bg-surface-hover disabled:opacity-50 flex items-center gap-1.5"
        >
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {/* classic "+ New" = takeposnew/waiter_order.php, the waiter order screen (the menu's Create Orders) */}
      <InBanner>
        <Link to={ROUTES.kitchenCreateOrder} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90">
          <Plus size={14} /> New
        </Link>
      </InBanner>
      <DataTable<KitchenOrderRow>
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : rows}
        loading={isLoading}
        fetching={isFetching}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={{ page: query.page, pages: query.per < 0 ? 1 : Math.max(Math.ceil(total / query.per), 1), filtered: total }}
        perPageOptions={PAGE_SIZE_OPTIONS}
        getRowId={(o) => String(o.id)}
        filters={filterBox}
        exportTitle={kind === 'beverage' ? 'Beverage Orders' : 'Kitchen Orders'}
        exportData={(all) => ({
          headers: ['Ref', 'Invoice Date', 'Token No', 'Table', 'Third-Party', 'City', 'Payment Type', 'Amount (Excl. Tax)', 'Author', 'Status', 'Order Status', 'Completed'],
          rows: all.map((o) => [o.ref, o.date, o.tokenNo || '', o.table || '', o.customer, o.city, o.paymentType, o.totalHt, o.author, o.status, `${o.totalItems} (${o.pendingItems})`, o.completed ? 'Yes' : 'No']),
        })}
        emptyTitle="Nothing here yet"
        emptyText="Records will appear here once they are added."
        loadingText="Loading orders…"
      />
    </div>
  )
}
