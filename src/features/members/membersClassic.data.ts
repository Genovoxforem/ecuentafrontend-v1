import { useQuery } from '@tanstack/react-query'
import { loadStatsBreakdown, loadSubscriptionStats, loadSubscriptionsTable, loadTypesTable } from './membersApi.data'

// The read-only tables of the Members pages, in the layout of the classic pages (title, header row, rows, the "None" / "No validated members found"
// lines). Since 3 Dec 2026 every one comes from adherents/fapi (membersApi.data.ts); the classic adherents/*.php pages are no longer read.
// The keys name the classic page each table stands for.
export const MEMBER_PAGES = {
  types: 'types', // adherents/type.php
  subscriptions: 'subscriptions', // adherents/subscription/list.php
  statsSubscriptions: 'stats', // adherents/stats/index.php
  statsCountry: 'stats:country', // adherents/stats/geo.php?mode=memberbycountry
  statsRegion: 'stats:region', // ...?mode=memberbyregion
  statsState: 'stats:state', // ...?mode=memberbystate
  statsTown: 'stats:town', // ...?mode=memberbytown
  statsNature: 'stats:nature', // adherents/stats/byproperties.php
} as const

export type MemberPage = (typeof MEMBER_PAGES)[keyof typeof MEMBER_PAGES]

export interface MemberTable {
  title: string
  headers: string[]
  rows: string[][]
  // The one-cell row a table prints when it is empty ("None"); '' when there is none.
  emptyNote: string
  // The line printed above a statistics table ("No validated members found"); '' when there is none.
  message: string
  // The React page a cell opens (null = plain text), as LegacyReportTable reads it.
  links?: Array<Array<string | null>>
}

function loadTables(page: MemberPage): Promise<MemberTable[]> {
  if (page === MEMBER_PAGES.types) return loadTypesTable()
  if (page === MEMBER_PAGES.subscriptions) return loadSubscriptionsTable()
  if (page === MEMBER_PAGES.statsSubscriptions) return loadSubscriptionStats()
  return loadStatsBreakdown(page.slice('stats:'.length) as Parameters<typeof loadStatsBreakdown>[0])
}

export function useMemberTables(page: MemberPage) {
  return useQuery({ queryKey: ['members', 'tables', page], queryFn: () => loadTables(page), staleTime: 1000 * 30 })
}
