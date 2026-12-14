import { YearStatsView } from './YearStatsView'

// The live Receptions "Statistics" tab (reception/stats/index.php), drawn from reception/fapi/stats.php.
export function ReceptionStatisticsPage() {
  return <YearStatsView kind="reception" />
}
