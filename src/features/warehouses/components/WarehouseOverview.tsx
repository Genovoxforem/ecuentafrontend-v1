import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, ArrowRight, Plus, RefreshCw } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard } from '../../../shared/components/ListKpiCard'
import { formatMoney, formatNumber } from '../../../utils/format'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { useRecentMovements, type WarehouseSummary } from '../warehouses.queries'

// The Dashboard tab of the live Warehouse Workspace (product/stock/workspace/index.php#/dashboard): quick buttons, six figures, the stock value
// by warehouse, operations by status, the warehouses table, the reservations and the latest stock movements.
const ghost = 'inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover hover:text-text'
const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-muted'
const td = 'px-3 py-2 text-sm text-text'
const num = 'text-right tabular-nums'
const zmw = (v: number) => `ZMW ${formatMoney(v)}`
const warehousePath = (id: number) => ROUTES.warehouseDetail.replace(':id', String(id))

function Title({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <p data-banner-keep className="font-semibold text-text!">{children}</p>
      {action}
    </div>
  )
}

const More = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
    {children} <ArrowRight size={12} />
  </Link>
)

function LatestMovements() {
  const { movements, isLoading, isError, error, refetch } = useRecentMovements(15)
  if (isLoading) return <LegacyLoadingCard label="Loading recent stock movements…" />
  if (isError) return <LegacyErrorCard title="Couldn't load stock movements" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
  if (movements.length === 0) return <p className="py-8 text-center text-sm text-text-muted">No stock movements yet</p>
  const showBatch = movements.some((m) => m.batch)
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border">
            <th className={th}>Date</th>
            <th className={th}>Product</th>
            <th className={th}>Warehouse</th>
            {showBatch && <th className={th}>Lot/Serial</th>}
            <th className={`${th} !text-right`}>Qty</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((m) => {
            const outgoing = m.qty.trim().startsWith('-')
            return (
              <tr key={m.id} className="border-b border-border/60 last:border-0">
                <td className={`${td} whitespace-nowrap`}>{m.dateFormatted}</td>
                <td className={td}>
                  <Link to={ROUTES.productDetail.replace(':id', String(m.productId))} className="text-brand hover:underline">{m.productRef}</Link> <span className="text-text-muted">{m.productLabel}</span>
                </td>
                <td className={td}>
                  <Link to={warehousePath(Number(m.warehouseId))} className="text-brand hover:underline">{m.warehouseRef || '-'}</Link>
                </td>
                {showBatch && <td className={td}>{m.batch ?? ''}</td>}
                <td className={`${td} ${num} font-semibold ${outgoing ? '!text-danger-fg' : '!text-success-fg'}`}>{outgoing ? m.qty : `+${m.qty}`}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function WarehouseOverview({ summary }: { summary: WarehouseSummary }) {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLowerCase()
  const warehouses = summary.byWarehouse.filter((w) => !needle || `${w.ref} ${w.location}`.toLowerCase().includes(needle))
  const top = Math.max(1, ...summary.byWarehouse.map((w) => w.value))
  const operations = [
    { label: 'Inventories', total: summary.inventories.total, draft: summary.inventories.draft, validated: summary.inventories.total - summary.inventories.draft, to: ROUTES.inventoryList },
    { label: 'Shipments', ...summary.shipments, to: ROUTES.shipmentList },
    { label: 'Receptions', ...summary.receptions, to: ROUTES.receptionList },
  ]
  const r = summary.reservations

  return (
    <div className="space-y-3">
      {/* the action row and the six figures stay pinned under the tab row while the rest scrolls */}
      <div className="sticky top-[calc(var(--wh-tabs-h,0px)-1.5rem)] z-10 -mx-6 space-y-3 border-b border-border bg-white px-6 pb-3 pt-3 dark:bg-gray-950">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={ROUTES.warehouseList} className={ghost}>Warehouse list</Link>
        <Link to={ROUTES.warehouseCreate} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
          <Plus size={14} /> New warehouse
        </Link>
        <Link to={ROUTES.stockCorrection} className={ghost}>Correct / transfer stock</Link>
        <Link to={ROUTES.massStockTransfer} className={ghost}>Mass transfer</Link>
        <Link to={ROUTES.stockMovementsList} className={ghost}>Movements</Link>
        <Link to={ROUTES.replenishment} className={ghost}>Replenishment</Link>
        <Link to={ROUTES.inventoryList} className={ghost}>Inventories</Link>
        <button type="button" className={`${ghost} ml-auto`} onClick={() => void queryClient.invalidateQueries({ queryKey: ['warehouses'] })}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {summary.loadError && (
        <Card className="!h-auto !bg-warning-bg border-warning/40 text-sm text-warning-fg">The warehouse figures couldn't be loaded. {summary.loadError}</Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <ListKpiCard label="Products in stock" value={formatNumber(summary.totalProductsInStock)} caption={`${formatNumber(summary.totalStockQuantity)} units`} />
        <ListKpiCard label="Stock value (sale price)" value={zmw(summary.totalStockValue)} caption="" />
        <Link to={ROUTES.productStocks} className="block">
          <ListKpiCard label="Out of stock" value={formatNumber(summary.productsOutOfStock)} caption="View →" tone={summary.productsOutOfStock > 0 ? 'warn' : 'ok'} />
        </Link>
        <ListKpiCard label="Low stock" value={formatNumber(summary.productsLowStock)} caption="at or below alert" tone={summary.productsLowStock > 0 ? 'warn' : 'ok'} />
        <Link to={ROUTES.stockMovementsList} className="block">
          <ListKpiCard label="Movements today" value={formatNumber(summary.movementsToday)} caption="All →" />
        </Link>
        <ListKpiCard label="Warehouses" value={`${formatNumber(summary.warehousesActive)} / ${formatNumber(summary.warehousesTotal)}`} caption="open / total" />
      </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="!h-auto">
          <Title>Stock value by warehouse</Title>
          {summary.byWarehouse.map((w) => (
            <div key={w.id} className="mb-2 last:mb-0">
              <div className="flex justify-between gap-3 text-sm">
                <Link to={warehousePath(w.id)} className="truncate text-brand hover:underline">{w.ref}</Link>
                <span className="tabular-nums text-text">{zmw(w.value)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface">
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(0, (w.value / top) * 100)}%` }} />
              </div>
            </div>
          ))}
          {!summary.byWarehouse.length && <p className="text-sm text-text-muted">No warehouses</p>}
        </Card>
        <Card className="!h-auto">
          <Title>Operations by status</Title>
          <div className="overflow-x-auto">
            <table className="w-full" aria-label="Operations by status">
              <thead>
                <tr className="border-b border-border">
                  <th className={th}>Operation</th>
                  <th className={`${th} !text-right`}>Total</th>
                  <th className={`${th} !text-right`}>Draft</th>
                  <th className={`${th} !text-right`}>Validated</th>
                  <th className={th} />
                </tr>
              </thead>
              <tbody>
                {operations.map((o) => (
                  <tr key={o.label} className="border-b border-border/60 last:border-0">
                    <td className={td}>{o.label}</td>
                    <td className={`${td} ${num}`}>{formatNumber(o.total)}</td>
                    <td className={`${td} ${num}`}>{formatNumber(o.draft)}</td>
                    <td className={`${td} ${num}`}>{formatNumber(o.validated)}</td>
                    <td className={`${td} text-right`}>
                      <Link to={o.to} className="text-xs font-medium text-brand hover:underline">List</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="!h-auto">
        <Title action={<input type="search" aria-label="Filter warehouses" placeholder="Filter warehouses…" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-8 w-52 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text" />}>Warehouses</Title>
        <div className="overflow-x-auto">
          <table className="w-full" aria-label="Warehouses">
            <thead>
              <tr className="border-b border-border">
                <th className={th}>Warehouse</th>
                <th className={th}>Location</th>
                <th className={th}>Status</th>
                <th className={`${th} !text-right`}>Products</th>
                <th className={`${th} !text-right`}>Units</th>
                <th className={`${th} !text-right`}>Value (sale)</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {warehouses.map((w) => (
                <tr key={w.id} className="border-b border-border/60 last:border-0">
                  <td className={td}>
                    <Link to={warehousePath(w.id)} className="font-semibold text-brand hover:underline">{w.ref}</Link>
                  </td>
                  <td className={td}>{w.location}</td>
                  <td className={td}>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${w.open ? 'bg-success/10 text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{w.open ? 'Open' : 'Closed'}</span>
                  </td>
                  <td className={`${td} ${num}`}>{formatNumber(w.products)}</td>
                  <td className={`${td} ${num}`}>{formatNumber(w.qty)}</td>
                  <td className={`${td} ${num}`}>{zmw(w.value)}</td>
                  <td className={`${td} text-right`}>
                    <More to={warehousePath(w.id)}>Open</More>
                  </td>
                </tr>
              ))}
              {!warehouses.length && (
                <tr><td colSpan={7} className="py-6 text-center text-sm text-text-muted">No warehouses</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {r && (
        <Card className="!h-auto">
          <Title action={<More to={ROUTES.warehouseWorkspaceTab.replace(':tab', 'reservations')}>All reservations</More>}>Reservations</Title>
          <div className="grid max-w-xl grid-cols-3 gap-3">
            <ListKpiCard label="Active" value={formatNumber(r.active)} caption={`${formatNumber(r.reserved)} units reserved`} />
            <ListKpiCard label="Released" value={formatNumber(r.released)} caption="" />
            <ListKpiCard label="Consumed" value={formatNumber(r.consumed)} caption="" />
          </div>
        </Card>
      )}

      <Card className="!h-auto">
        <Title action={<More to={ROUTES.stockMovementsList}>All movements</More>}>
          <span className="inline-flex items-center gap-2"><ArrowLeftRight size={15} className="text-brand" /> Latest stock movements</span>
        </Title>
        <LatestMovements />
      </Card>
    </div>
  )
}
