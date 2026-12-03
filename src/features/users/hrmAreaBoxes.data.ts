import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { mapClassicExpenseItem, type ExpenseReportRow, type FapiClassicExpenseItem } from '../expenseReports/expenseReportsList.queries'

// Two of the four boxes of the classic HRM area (hrm/index.php, read on newecuenta with a classic session on 3 Dec 2026):
//   "Leave"  -> "Leave balance is <b>N</b> days."  : N is the user's balance summed over every leave type (holiday/fapi/leave.php balances[], from
//               Holiday::getCPforUser like the classic box); newecuenta answers days null for each type and the classic box prints 0.
//   "Latest N modified expense reports" | "Total (inc. tax)" | "Full list" -> expensereport/fapi/list.php, 3 rows (the classic shortlist size).
//               N is the number of rows shown (the classic prints "Latest 0 ..." when there is none) and an empty box prints "None".
// Not verified: the list's order. The classic box takes the latest MODIFIED reports (sort d.tms DESC); list.php is asked for sort=tms, direction=desc,
// but it answers any sort value the same way and no report exists on newecuenta to see the order. The two other boxes (latest leave requests,
// latest candidatures) have no endpoint yet (holiday/fapi/list.php, recruitment/fapi/candidatures.php answer 404: HU-3 of the backend list).

export const HRM_SHORTLIST = 3

export function leaveBalanceDays(balances: Array<{ days: number | string | null }>): string {
  const sum = balances.reduce((s, b) => s + (Number(b.days) || 0), 0)
  return String(Math.round(sum * 1e5) / 1e5)
}

export function useLeaveBalance() {
  return useQuery({
    queryKey: ['users', 'hrmArea', 'leaveBalance'],
    queryFn: async () => leaveBalanceDays((await fapiGet<{ balances: Array<{ days: number | string | null }> }>('/holiday/fapi/leave.php')).balances ?? []),
    staleTime: 1000 * 60,
  })
}

export function useLatestExpenseReports() {
  return useQuery({
    queryKey: ['users', 'hrmArea', 'latestExpenseReports'],
    queryFn: async (): Promise<ExpenseReportRow[]> =>
      (await fapiGet<{ items: FapiClassicExpenseItem[] }>('/expensereport/fapi/list.php', { limit: HRM_SHORTLIST, sort: 'tms', direction: 'desc' })).items.slice(0, HRM_SHORTLIST).map(mapClassicExpenseItem),
    staleTime: 1000 * 60,
  })
}
