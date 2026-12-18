import { useParams } from 'react-router-dom'
import { WarehouseFrame } from '../WarehouseTabs'
import { WarehouseTabUnavailable } from '../WarehouseTabUnavailable'
import { ReservationsTab } from './ReservationsTab'
import { ScanTab } from './ScanTab'
import { StockAtDateTab } from './StockAtDateTab'
import { ValuationTab } from './ValuationTab'

// /warehouses/workspace/:tab: the tabs without a route of their own.
export function WorkspaceTabRoute() {
  const { tab } = useParams()
  if (tab === 'scan') return <WarehouseFrame view="scan"><ScanTab /></WarehouseFrame>
  if (tab === 'stock-at-date') return <WarehouseFrame view="stock-at-date"><StockAtDateTab /></WarehouseFrame>
  if (tab === 'reservations') return <WarehouseFrame view="reservations"><ReservationsTab /></WarehouseFrame>
  if (tab === 'valuation') return <WarehouseFrame view="valuation"><ValuationTab /></WarehouseFrame>
  return <WarehouseTabUnavailable />
}
