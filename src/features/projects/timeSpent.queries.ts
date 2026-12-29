import { useQuery } from '@tanstack/react-query'
import { loadTimeSpentSummary } from './projectStatsApi.data'

// The year's hours by month or week from projet/fapi/time_spent.php, under the week grid of the Timesheet tab.
export function useTimeSpentSummary(mode: 'month' | 'week', year: number, userid?: number) {
  return useQuery({
    queryKey: ['projects', 'timeSpentSummary', mode, year, userid ?? ''],
    queryFn: () => loadTimeSpentSummary(mode, year, userid),
    staleTime: 1000 * 30,
    retry: false,
  })
}
