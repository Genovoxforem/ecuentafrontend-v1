import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useLatestExpenseReports, useLeaveBalance } from '../hrmAreaBoxes.data'

const th = 'px-3 py-2 text-xs font-semibold text-text-faint uppercase tracking-wide'

function BoxState({ loading, error, colSpan }: { loading: boolean; error: unknown; colSpan: number }) {
  if (!loading && !error) return null
  return (
    <tr>
      <td colSpan={colSpan} className={`px-3 py-3 text-sm ${error ? 'text-danger' : 'text-text-faint'}`}>
        {error ? (error instanceof Error ? error.message : 'Could not load.') : 'Loading…'}
      </td>
    </tr>
  )
}

// The "Leave" and "Latest N modified expense reports" boxes of the classic HRM area (hrm/index.php), in its layout (hrmAreaBoxes.data.ts).
export function HrmAreaBoxes() {
  const balance = useLeaveBalance()
  const reports = useLatestExpenseReports()
  const rows = reports.data ?? []
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card className="!h-auto !p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface text-left">
              <th className={th}>Leave</th>
            </tr>
          </thead>
          <tbody>
            <BoxState loading={balance.isLoading} error={balance.error} colSpan={1} />
            {balance.data !== undefined && (
              <tr>
                <td className="px-3 py-3 text-text">
                  Leave balance is <b>{balance.data}</b> days.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Card className="!h-auto !p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface text-left">
              <th colSpan={2} className={th}>
                Latest {rows.length} modified expense reports
              </th>
              <th className={`${th} text-right`}>Total (inc. tax)</th>
              <th colSpan={2} className={`${th} text-right`}>
                <Link to={ROUTES.expenseReportsList} className="normal-case text-brand hover:underline">
                  Full list
                </Link>
              </th>
            </tr>
          </thead>
          <tbody>
            <BoxState loading={reports.isLoading} error={reports.error} colSpan={5} />
            {reports.data && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-3 text-text-faint">
                  None
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="px-3 py-2 whitespace-nowrap">
                  <Link to={ROUTES.expenseReportDetail.replace(':id', String(r.id))} className="text-brand hover:underline">
                    {r.ref}
                  </Link>
                </td>
                <td className="px-3 py-2 text-text-muted">{r.user}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.totalTtc}</td>
                <td colSpan={2} className="px-3 py-2 text-right text-text-muted">
                  {r.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
