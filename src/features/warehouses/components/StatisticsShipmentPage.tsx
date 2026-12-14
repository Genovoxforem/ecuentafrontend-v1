import { YearStatsView } from './YearStatsView'

// The live Shipments "Statistics" tab (expedition/stats/index.php), drawn from expedition/fapi/stats.php.
export function StatisticsShipmentPage() {
  return <YearStatsView kind="shipment" />
}
