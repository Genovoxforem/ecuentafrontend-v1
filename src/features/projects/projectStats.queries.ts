import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { loadProjectStats, type StatsView } from './projectStatsApi.data'

// Project statistics on projet/fapi/stats.php (projectStatsApi.data.ts) instead of the classic projet/stats/index.php.
export type ProjectStats = StatsView

export function useProjectStats(year?: string, socid?: string, userid?: string) {
  return useQuery({
    queryKey: ['projects', 'stats', year ?? '', socid ?? '', userid ?? ''],
    queryFn: (): Promise<ProjectStats> => loadProjectStats(year, socid, userid),
    staleTime: 1000 * 30,
    // another year or third-party: the figures on screen stay until the new ones are in
    placeholderData: keepPreviousData,
    retry: false,
  })
}
