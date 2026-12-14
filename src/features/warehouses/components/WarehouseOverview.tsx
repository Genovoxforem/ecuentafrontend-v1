import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart2,
  Bookmark,
  Boxes,
  CalendarDays,
  ClipboardList,
  FilePenLine,
  History,
  List,
  ListChecks,
  PackagePlus,
  Package,
  Plus,
  RefreshCw,
  Shuffle,
  ShoppingCart,
  TrendingDown,
  Warehouse,
  Zap,
  ArrowLeftRight,
  PieChart,
} from 'lucide-react'
import { ROUTES } from '../../../routes'
import { DashboardFrame } from '../../../shared/components/dashboard/DashboardFrame'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { ActionGroupCard, Card, EmptyPanel, ICON_STYLES, InvoiceStatusChart, SectionHeading, ViewAllLink, type IconColor } from '../../../shared/components/dashboard/DashboardKit'
import { formatMoney, formatNumber } from '../../../utils/format'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { useRecentMovements, type WarehouseSummary } from '../warehouses.queries'
import { operationRows, warehouseValueRows } from '../warehouseDashboard.data'

// recharts is loaded on demand (see InvoiceStatusPie).
const OperationsBars = lazy(() => import('./OperationsBars'))

// "Wed, 09 Dec 2026", the date chip of the classic page header.
const fmtChipDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })

// The slice colours of the classic "Stock value by warehouse" donut.
const WAREHOUSE_COLORS = ['var(--color-chart-1)', '#95bdf2', '#51d28c', '#ffc825', '#7a5af8', '#06aed4', '#dfe2e6']

function KpiTile({
  label,
  value,
  unit,
  meta,
  icon: Icon,
  color,
  highlighted,
  children,
}: {
  label: string
  value: string | number
  unit?: string
  meta?: ReactNode
  icon: ComponentType<{ size?: number }>
  color: IconColor
  highlighted?: boolean
  children?: ReactNode
}) {
  return (
    <Card className={`!p-3 gap-1 ${highlighted ? 'border-brand ring-1 ring-brand/40' : ''}`}>
      <div className="flex items-start gap-3">
        <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES[color]}`}>
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-text-muted truncate">{label}</p>
          <p className="text-xl font-bold text-text! leading-tight">
            {value}
            {unit && <span className="ml-1 text-xs font-medium text-text-muted">{unit}</span>}
          </p>
          {meta && <div className="text-xs text-text-faint mt-0.5">{meta}</div>}
        </div>
      </div>
      {children}
    </Card>
  )
}

const Badge = ({ tone, children }: { tone: 'success' | 'neutral'; children: ReactNode }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tone === 'success' ? 'bg-success/10 text-success' : 'bg-surface-hover text-text-muted'}`}>
    <span className="w-1.5 h-1.5 rounded-full bg-current" /> {children}
  </span>
)

const MetaLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs font-medium text-brand hover:underline">
    {children} <ArrowRight size={12} />
  </Link>
)

function StatsLoadWarning({ message }: { message: string }) {
  return (
    <Card className="!bg-warning-bg border-warning/40 flex items-start gap-3">
      <AlertOctagon size={18} className="text-warning-fg shrink-0 mt-0.5" />
      <div>
        <p className="text-sm font-semibold text-warning-fg">The warehouse figures couldn't be loaded</p>
        <p className="text-xs text-warning-fg/80 mt-0.5">The tiles below show 0 until the dashboard loads. {message}</p>
      </div>
    </Card>
  )
}

// "Latest stock movements": the classic table's Date, Product, Warehouse, Lot/Serial and Qty columns. The Sell-by and Eat-by columns of the classic table are not shown
// (the movement rows here do not carry them).
function LatestMovements() {
  const { movements, isLoading, isError, error, refetch } = useRecentMovements()
  if (isLoading) return <LegacyLoadingCard label="Loading recent stock movements…" />
  if (isError) {
    return <LegacyErrorCard title="Couldn't load stock movements" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
  }
  if (movements.length === 0) {
    return <EmptyPanel icon={History} title="No stock movements yet" text="" />
  }
  const showBatch = movements.some((m) => m.batch)
  return (
    <div className="soft-scrollbar max-h-96 overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10">
          <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-y border-border bg-surface">
            <th className="px-4 py-2.5 font-medium">Date</th>
            <th className="px-4 py-2.5 font-medium">Product</th>
            <th className="px-4 py-2.5 font-medium">Warehouse</th>
            {showBatch && <th className="px-4 py-2.5 font-medium">Lot/Serial</th>}
            <th className="px-4 py-2.5 font-medium text-right">Qty</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((m) => {
            const outgoing = m.qty.trim().startsWith('-')
            return (
              <tr key={m.id} className="border-b border-border hover:bg-surface-hover">
                <td className="px-4 py-2.5 text-text-muted whitespace-nowrap">{m.dateFormatted}</td>
                <td className="px-4 py-2.5 text-text!">
                  <Link to={ROUTES.productDetail.replace(':id', String(m.productId))} className="hover:text-brand hover:underline">
                    <span className="font-semibold">{m.productRef}</span> <span className="text-text-muted">{m.productLabel}</span>
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-text-muted">
                  <Link to={ROUTES.warehouseDetail.replace(':id', String(m.warehouseId))} className="hover:text-brand hover:underline">
                    {m.warehouseRef || '-'}
                  </Link>
                </td>
                {showBatch && <td className="px-4 py-2.5 text-text-muted">{m.batch ?? ''}</td>}
                <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${outgoing ? 'text-danger' : 'text-success'}`}>{outgoing ? m.qty : `+${m.qty}`}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// The classic warehouse dashboard (product/stock/index.php) as it stands on newecuenta since the server UI update: eight figure cards, "Stock value by warehouse",
// "Operations by status", the Warehouses table, the quick actions, the reservations and the latest stock movements.
export function WarehouseOverview({ summary }: { summary: WarehouseSummary }) {
  const queryClient = useQueryClient()
  const opsTotal = summary.inventories.total + summary.shipments.total + summary.receptions.total
  const valueRows = warehouseValueRows(summary.byWarehouse)
  const ops = operationRows(summary)
  const hasOps = ops.some((r) => r.draft + r.validated + r.other > 0)

  const opsRow = (label: string, total: number, draft: number, path: string) => (
    <Link key={label} to={path} className="flex items-center gap-2 text-xs hover:text-brand" title={draft ? `${draft} draft` : undefined}>
      <span className="flex-1 text-text-muted">{label}</span>
      {draft > 0 && <span className="rounded bg-surface-hover px-1.5 text-text-muted">{draft} draft</span>}
      <span className="min-w-5 text-right font-semibold tabular-nums text-text!">{formatNumber(total)}</span>
    </Link>
  )

  return (
    <DashboardFrame
      header={
        <>
          {/* Shown in the page banner (in themes without a banner it stays here, above the cards). */}
          <InBanner>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <span className="text-sm text-text-muted">Stock levels, warehouses and stock movements at a glance.</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted">
                  <CalendarDays size={14} className="text-brand" /> {fmtChipDate(new Date())}
                </span>
                <Link to={ROUTES.warehouseCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-semibold text-white hover:opacity-90">
                  <Plus size={14} /> New warehouse / Stock Location
                </Link>
                <Link to={ROUTES.warehouseList} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-xs font-semibold text-text-muted hover:text-brand">
                  <List size={14} /> List
                </Link>
                <button
                  type="button"
                  aria-label="Refresh"
                  title="Refresh"
                  onClick={() => void queryClient.invalidateQueries({ queryKey: ['warehouses'] })}
                  className="flex items-center rounded-md border border-border p-1.5 text-text-muted hover:text-brand"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>
          </InBanner>

          {summary.loadError && <StatsLoadWarning message={summary.loadError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiTile label="Products in stock" value={formatNumber(summary.totalProductsInStock)} meta="Distinct products stocked" icon={Boxes} color="blue" />
            <KpiTile label="Total stock quantity" value={formatNumber(summary.totalStockQuantity)} meta="Units in active warehouses" icon={Package} color="cyan" />
            <KpiTile label="Stock value" value={formatMoney(summary.totalStockValue)} unit="ZMW" meta="at sale price" icon={Banknote} color="green" />
            <KpiTile label="Warehouses" value={formatNumber(summary.warehousesTotal)} meta={`${formatNumber(summary.warehousesActive)} active`} icon={Warehouse} color="violet" highlighted />

            <KpiTile
              label="Out of stock"
              value={formatNumber(summary.productsOutOfStock)}
              icon={AlertTriangle}
              color="rose"
              meta={summary.productsOutOfStock > 0 ? <MetaLink to={ROUTES.productStocks}>View details</MetaLink> : <Badge tone="success">All in stock</Badge>}
            />
            <KpiTile
              label="Low stock"
              value={formatNumber(summary.productsLowStock)}
              icon={TrendingDown}
              color="amber"
              meta={summary.productsLowStock > 0 ? <MetaLink to={ROUTES.minMaxStock}>View details</MetaLink> : <Badge tone="success">No alerts</Badge>}
            />
            <KpiTile
              label="Movements today"
              value={formatNumber(summary.movementsToday)}
              icon={ArrowLeftRight}
              color="cyan"
              meta={<MetaLink to={ROUTES.stockMovementsList}>View all</MetaLink>}
            />
            <KpiTile label="Operations" value={formatNumber(opsTotal)} icon={ClipboardList} color="blue">
              <div className="mt-1 space-y-1.5">
                {opsRow('Inventories', summary.inventories.total, summary.inventories.draft, ROUTES.inventoryList)}
                {opsRow('Shipments', summary.shipments.total, summary.shipments.draft, ROUTES.shipmentList)}
                {opsRow('Receptions', summary.receptions.total, summary.receptions.draft, ROUTES.receptionList)}
              </div>
            </KpiTile>
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <InvoiceStatusChart
          title="Stock value by warehouse"
          rows={valueRows}
          byAmount
          colors={WAREHOUSE_COLORS}
          viewAllPath={ROUTES.warehouseList}
          empty={<EmptyPanel icon={PieChart} title="No stock value yet" text="Stock value per warehouse appears once products are in stock." />}
        />
        <Card>
          <div className="flex items-center justify-between">
            <SectionHeading icon={BarChart2}>Operations by status</SectionHeading>
            <ViewAllLink to={ROUTES.shipmentList}>Shipments</ViewAllLink>
          </div>
          <div className={`flex-1 min-h-[240px] mt-3 ${hasOps ? '' : 'flex items-center justify-center'}`}>
            {hasOps ? (
              <Suspense fallback={<p className="text-sm text-text-faint">Loading chart…</p>}>
                <OperationsBars rows={ops} />
              </Suspense>
            ) : (
              <EmptyPanel icon={BarChart2} title="No operations yet" text="Inventories, shipments and receptions will be charted here." />
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 !p-0 overflow-x-auto">
          <div className="flex items-center justify-between p-4 pb-0">
            <SectionHeading icon={Warehouse}>Warehouses</SectionHeading>
            <div className="flex items-center gap-3">
              <span className="rounded bg-brand/10 px-1.5 text-xs font-semibold text-brand">{summary.byWarehouse.length}</span>
              <ViewAllLink to={ROUTES.warehouseList} />
            </div>
          </div>
          {summary.byWarehouse.length === 0 ? (
            <EmptyPanel icon={Warehouse} title="No warehouses yet" text="" />
          ) : (
            <table className="w-full text-sm mt-3">
              <thead>
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-y border-border bg-surface">
                  <th className="px-4 py-2.5 font-medium">Warehouse</th>
                  <th className="px-4 py-2.5 font-medium">Location</th>
                  <th className="px-4 py-2.5 font-medium text-right">Products</th>
                  <th className="px-4 py-2.5 font-medium text-right">Qty</th>
                  <th className="px-4 py-2.5 font-medium text-right">Value</th>
                  <th className="px-4 py-2.5 font-medium text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {summary.byWarehouse.map((w) => (
                  <tr key={w.id} className="border-b border-border">
                    <td className="px-4 py-3">
                      <Link to={ROUTES.warehouseDetail.replace(':id', String(w.id))} className="font-semibold text-brand hover:underline">
                        {w.ref}
                      </Link>
                      <div>
                        <Link to={ROUTES.stockMovementsList} className="mt-1 inline-flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-xs text-text-muted hover:text-brand">
                          <RefreshCw size={11} /> Stock movements
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-text-muted">{w.location}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-text!">{formatNumber(w.products)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-text!">{formatNumber(w.qty)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-text!">{formatMoney(w.value)}</td>
                    <td className="px-4 py-3 text-center">{w.open ? <Badge tone="success">Open</Badge> : <Badge tone="neutral">Closed</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <ActionGroupCard
          icon={Zap}
          title="Quick actions"
          actions={[
            { icon: ShoppingCart, label: 'Replenishment', path: ROUTES.replenishment, color: 'blue' },
            { icon: FilePenLine, label: 'Stock correction', path: ROUTES.stockCorrection, color: 'amber' },
            { icon: ArrowLeftRight, label: 'Transfer stock', path: ROUTES.stockTransfer, color: 'cyan' },
            { icon: Shuffle, label: 'Mass stock transfer', path: ROUTES.massStockTransfer, color: 'violet' },
            { icon: PackagePlus, label: 'New inventory', path: ROUTES.inventoryCreate, color: 'green' },
            { icon: ListChecks, label: 'Movement Report', path: ROUTES.stockMovementReport, color: 'indigo' },
            { icon: BarChart2, label: 'Statistics', path: ROUTES.shipmentStatistics, color: 'cyan' },
          ]}
        />
      </div>

      <Card className="!h-auto">
        <div className="flex items-center justify-between">
          <SectionHeading icon={Bookmark}>Reservations</SectionHeading>
        </div>
        {/* the warehouse dashboard call has no reservation figures (the classic page reads them from a session-only call), so the card says so instead of showing 0 */}
        <p className="mt-3 text-sm text-text-muted">Not available: the server does not return stock reservation figures yet.</p>
      </Card>

      <Card className="!p-0 !h-auto overflow-hidden">
        <div className="flex items-center justify-between p-4 pb-3">
          <SectionHeading icon={History}>Latest stock movements</SectionHeading>
          <ViewAllLink to={ROUTES.stockMovementsList} />
        </div>
        <LatestMovements />
      </Card>
    </DashboardFrame>
  )
}
