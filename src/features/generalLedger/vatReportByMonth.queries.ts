import { useQuery } from '@tanstack/react-query'
import { loadVatByMonth } from './vatReportsFapi'

// compta/tva/fapi/report_by_month.php — the tax collected and paid month by month for the year.
export function useVatReportByMonth(range?: { start: string; end: string } | null) {
  return useQuery({
    queryKey: ['generalLedger', 'vatReportByMonth', 'fapi', range?.start ?? '', range?.end ?? ''],
    queryFn: () => loadVatByMonth(range),
  })
}
