import { useMemo, useState } from 'react'
import { Info, Settings2 } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { useFefoLots, type FefoLotRow, type FefoStatus } from '../fefo.queries'
import { FefoLotModal } from './FefoLotModal'
import { KpiStrip } from './workspace/KpiStrip'
import { CONTROL, ROW_LINK } from './workspace/controls'

const STATUS_CLS: Record<FefoStatus, string> = {
  Expired: 'bg-danger-bg text-danger-fg',
  'Expiring Soon': 'bg-warning-bg text-warning-fg',
  'No Date': 'bg-surface-hover text-text-muted',
  OK: 'bg-success-bg text-success-fg',
}
const TABS = [
  { key: '', label: 'All' },
  { key: 'Expired', label: 'Expired' },
  { key: 'Expiring Soon', label: 'Expiring' },
  { key: 'OK', label: 'OK' },
  { key: 'No Date', label: 'No date' },
]
const NONE = { warehouse: '', product: '', lot: '' }

// First Expired First Out, the live "Expiry (FEFO)" tab: product/stock/fapi/fefo.php returns one row per lot per warehouse in expiry
// order with the status and the counters worked out by the server. Expired stock can be written off from the row (write-off is a
// recorded stock movement). Mfg Date and Shelf Life are not part of the endpoint and stay "-".
export function FefoExpiryDashboardPage() {
  const [warnDays, setWarnDays] = useState(30)
  const { data, isLoading, isFetching, error, refetch } = useFefoLots(warnDays)
  const [managed, setManaged] = useState<FefoLotRow | null>(null)
  const [status, setStatus] = useState<'' | FefoStatus>('')
  const [filters, setFilters] = useState(NONE)
  const change = (patch: Partial<typeof NONE>) => setFilters((f) => ({ ...f, ...patch }))

  const warehouses = useMemo(() => Array.from(new Set([...(data?.warehouses ?? []), ...(data?.rows ?? []).map((r) => r.warehouse)].filter(Boolean))).sort(), [data])
  const rows = useMemo(() => {
    const has = (value: string, part: string) => !part.trim() || value.toLowerCase().includes(part.trim().toLowerCase())
    return data?.rows.filter(
      (r) => (!status || r.status === status) && (!filters.warehouse || r.warehouse === filters.warehouse) && (has(r.label, filters.product) || has(r.ref, filters.product)) && has(r.lotSerial, filters.lot),
    )
  }, [data, status, filters])
  const c = data?.counters

  const columns: DataColumn<FefoLotRow>[] = [
    { key: 'label', header: 'Product', sort: true, cell: (r) => <span className="font-semibold text-brand">{r.label}</span> },
    { key: 'lotSerial', header: 'Batch/Lot', sort: true },
    { key: 'warehouse', header: 'Warehouse', sort: true },
    { key: 'qty', header: 'Qty', sort: true, num: true, cell: (r) => r.qty.toFixed(2) },
    { key: 'mfg', header: 'Mfg Date', cell: () => '-' },
    { key: 'eatByDate', header: 'Eat-By', sort: true, cell: (r) => r.eatByDate || '-' },
    { key: 'sellByDate', header: 'Sell-By', sort: true, cell: (r) => r.sellByDate || '-' },
    { key: 'shelfLife', header: 'Shelf Life', cell: () => '-' },
    { key: 'daysLeft', header: 'Days Left', sort: true, num: true, cell: (r) => r.daysLeft ?? '-' },
    { key: 'status', header: 'Status', sort: true, fit: true, cell: (r) => <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${STATUS_CLS[r.status]}`}>{r.status.toUpperCase()}</span> },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (r) => (
        <button type="button" disabled={!r.lotId} onClick={() => setManaged(r)} title="Write off, approve, quarantine or correct the dates of this lot" className={`${ROW_LINK} inline-flex items-center gap-1 disabled:opacity-50`}>
          <Settings2 size={13} /> Manage
        </button>
      ),
    },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {c && (
        <KpiStrip
          tiles={[
            { label: 'Expired lots', value: c.expiredLots, note: `${c.expiredQty} units`, warn: c.expiredLots > 0 },
            { label: 'Expiring lots', value: c.expiringLots, note: `${c.expiringQty} units in ${warnDays} days`, warn: c.expiringLots > 0 },
            { label: 'No expiry date', value: c.noExpiryLots },
            { label: 'Lots in stock', value: c.lotsInStock },
          ]}
        />
      )}
      <DataTable
        mode="client"
        columns={columns}
        rows={rows}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        getRowId={(r) => r.key}
        leading={<StatusTabs tabs={TABS} value={status} onChange={(v) => setStatus(v as '' | FefoStatus)} />}
        emptyTitle="No lots in stock match"
        emptyText="Change the status tab or filters."
        canClear={status !== '' || JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => {
          setStatus('')
          setFilters(NONE)
        }}
        resetKey={JSON.stringify([status, filters])}
        filters={
          <>
            <label className="flex items-center gap-1.5 text-xs text-text-muted">
              Warn window (days)
              <input type="number" min={1} value={warnDays} onChange={(e) => setWarnDays(Number(e.target.value) || 30)} className={`${CONTROL} w-20`} />
            </label>
            <select aria-label="Warehouse" value={filters.warehouse} onChange={(e) => change({ warehouse: e.target.value })} className={`${CONTROL} max-w-44`}>
              <option value="">All warehouses</option>
              {warehouses.map((w) => <option key={w} value={w}>{w}</option>)}
            </select>
            <input aria-label="Product" placeholder="Product" value={filters.product} onChange={(e) => change({ product: e.target.value })} className={`${CONTROL} w-32`} />
            <input aria-label="Lot / serial" placeholder="Lot / serial" value={filters.lot} onChange={(e) => change({ lot: e.target.value })} className={`${CONTROL} w-32`} />
          </>
        }
        exportTitle="FEFO Expiry Dashboard"
        exportData={(all) => ({
          headers: ['Product', 'Batch/Lot', 'Warehouse', 'Qty', 'Eat-By', 'Sell-By', 'Days Left', 'Status'],
          rows: all.map((r) => [r.label, r.lotSerial, r.warehouse, r.qty.toFixed(2), r.eatByDate || '-', r.sellByDate || '-', String(r.daysLeft ?? '-'), r.status]),
        })}
      />
      <p className="flex shrink-0 items-start gap-2 text-xs text-text-muted">
        <Info size={14} className="mt-0.5 shrink-0" />
        When picking stock against a Sales Order, pick the lot with the earliest expiry date first: the list is in that order until a column is clicked.
      </p>
      {managed && data && <FefoLotModal row={managed} rights={data} onClose={() => setManaged(null)} />}
    </div>
  )
}
