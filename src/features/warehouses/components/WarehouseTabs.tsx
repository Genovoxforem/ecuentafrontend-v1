import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Warehouse } from 'lucide-react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ROUTES } from '../../../routes'

// The live "Warehouse Workspace" (product/stock/workspace/index.php): one page with this tab row.
const TABS = [
  { key: 'dashboard', label: 'Dashboard', to: ROUTES.warehouseDashboard },
  { key: 'warehouses', label: 'Warehouses', to: ROUTES.warehouseList },
  { key: 'movements', label: 'Movements', to: ROUTES.stockMovementsList },
  { key: 'correction', label: 'Correct / Transfer', to: ROUTES.stockCorrection },
  { key: 'mass', label: 'Mass transfer', to: ROUTES.massStockTransfer },
  { key: 'reservations', label: 'Reservations' },
  { key: 'stock-at-date', label: 'Stock at date' },
  { key: 'valuation', label: 'Valuation' },
  { key: 'lots', label: 'Lots / Serials', to: ROUTES.warehouseLots },
  { key: 'replenishment', label: 'Replenishment', to: ROUTES.replenishment },
  { key: 'replenish-orders', label: 'Replenish orders', to: ROUTES.replenishOrders },
  { key: 'stock-list', label: 'Stock list', to: ROUTES.warehouseStockList },
  { key: 'stock-by-lot', label: 'Stock by lot', to: ROUTES.warehouseStockByLot },
  { key: 'fefo', label: 'Expiry (FEFO)', to: ROUTES.fefoDashboard },
  { key: 'minmax', label: 'Min/Max', to: ROUTES.minMaxStock },
  { key: 'stock-card', label: 'Stock card', to: ROUTES.stockMovementReport },
  { key: 'box-break', label: 'Box break', to: ROUTES.boxBreak },
  { key: 'scan', label: 'Barcode scan' },
] as const

export type WarehouseTab = (typeof TABS)[number]['key']

const hrefOf = (t: (typeof TABS)[number]) => ('to' in t ? t.to : ROUTES.warehouseWorkspaceTab.replace(':tab', t.key))

export const warehouseTabLabel = (key: string) => TABS.find((t) => t.key === key)?.label ?? 'This tab'

export function WarehouseTabs({ view }: { view: WarehouseTab }) {
  return (
    <div className="shrink-0 space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Warehouse size={20} className="text-brand" /> Warehouse Workspace
        </h2>
        <BannerNote>Warehouses, stock levels, movements, transfers, lots and replenishment — one page.</BannerNote>
      </div>
      <nav aria-label="Warehouse workspace" className="flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5" data-no-banner>
        {TABS.map((t) => (
          <Link
            key={t.key}
            to={hrefOf(t)}
            aria-current={t.key === view ? 'page' : undefined}
            className={`inline-flex h-8 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium ${t.key === view ? 'bg-brand !text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}

// A workspace page under the tab row. Pages that fill the screen (lists with a fixed footer) keep doing so.
// `scroll` is for pages that are longer than the screen (the dashboard and the report-like tabs): the title and tab row then stay at
// the top while the page scrolls under them (sticky -top-6 negates the scroll container's own p-6, as the other sticky headers do), and
// the height of that row is published as --wh-tabs-h so a page can pin its own toolbar right below it.
export function WarehouseFrame({ view, scroll = false, children }: { view: WarehouseTab; scroll?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!scroll || !bar.current || !root.current) return
    const el = bar.current
    const host = root.current
    const sync = () => host.style.setProperty('--wh-tabs-h', `${el.offsetHeight}px`)
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [scroll])
  if (!scroll) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        <WarehouseTabs view={view} />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    )
  }
  // shrink-0: the page is a flex item of the scroll container and is longer than it; allowed to shrink it was cut to the screen height
  // with the rest spilling out, so the shared table pager (autoPaginate), which goes after the page, landed in the middle of the
  // "Latest stock movements" rows (29 Dec 2026).
  return (
    <div ref={root} className="flex min-h-full shrink-0 flex-col gap-3">
      <div ref={bar} className="sticky -top-6 z-20 -mx-6 -mt-6 border-b border-border bg-white px-6 pb-2.5 pt-6 dark:bg-gray-950">
        <WarehouseTabs view={view} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
