import type { ReactNode } from 'react'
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
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${t.key === view ? 'bg-brand !text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}

// A workspace page under the tab row. Pages that fill the screen (lists with a fixed footer) keep doing so.
export function WarehouseFrame({ view, children }: { view: WarehouseTab; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <WarehouseTabs view={view} />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
