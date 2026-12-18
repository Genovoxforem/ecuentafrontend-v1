import { useQuery } from '@tanstack/react-query'
import { loadTimeSpentSummary } from './projectStatsApi.data'

// The year's hours by month or week from projet/fapi/time_spent.php, under the week grid of the Timesheet tab.
export function useTimeSpentSummary(mode: 'month' | 'week', year: number) {
  return useQuery({
    queryKey: ['projects', 'timeSpentSummary', mode, year],
    queryFn: () => loadTimeSpentSummary(mode, year),
    staleTime: 1000 * 30,
    retry: false,
  })
}
