import { StockMovementsListPage } from '../../features/warehouses/components/StockMovementsListPage'
import { BoxBreakPage } from '../../features/warehouses/components/BoxBreakPage'
import { UomManagerPage } from '../../features/warehouses/components/UomManagerPage'
import { MinMaxStockPage } from '../../features/warehouses/components/MinMaxStockPage'
import { FefoExpiryDashboardPage } from '../../features/warehouses/components/FefoExpiryDashboardPage'
import { ReplenishmentOrdersPage } from '../../features/warehouses/components/ReplenishmentOrdersPage'
import { StockCorrectionPage } from '../../features/warehouses/components/StockCorrectionPage'
import { StockTransferPage } from '../../features/warehouses/components/StockTransferPage'
import { MassStockTransferPage } from '../../features/warehouses/components/MassStockTransferPage'
import { ReplenishmentPage } from '../../features/warehouses/components/ReplenishmentPage'
import { StockMovementReportPage } from '../../features/warehouses/components/StockMovementReportPage'

export function StockMovementsListModule() {
  return <StockMovementsListPage />
}
export function BoxBreakModule() {
  return <BoxBreakPage />
}
export function UomManagerModule() {
  return <UomManagerPage />
}
export function MinMaxStockModule() {
  return <MinMaxStockPage />
}
export function FefoDashboardModule() {
  return <FefoExpiryDashboardPage />
}
export function StockCorrectionModule() {
  return <StockCorrectionPage />
}
export function StockTransferModule() {
  return <StockTransferPage />
}
export function MassStockTransferModule() {
  return <MassStockTransferPage />
}
export function ReplenishmentOrdersModule() {
  return <ReplenishmentOrdersPage />
}
export function ReplenishmentModule() {
  return <ReplenishmentPage />
}
export function StockMovementReportModule() {
  return <StockMovementReportPage />
}
