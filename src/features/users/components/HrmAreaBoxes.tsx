import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useHrmCandidatureBox, useHrmLeaveBox, useLatestExpenseReports } from '../hrmAreaBoxes.data'

const th = 'px-3 py-2 text-xs font-semibold text-text-faint uppercase tracking-wide'
const fullListCls = 'normal-case text-brand hover:underline'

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

function NoneRow({ colSpan }: { colSpan: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-3 py-3 text-text-faint">
        None
      </td>
    </tr>
  )
}

// The four boxes of the classic HRM area (hrm/index.php) in its layout: left Leave + latest leave requests, right latest expense reports +
// latest candidatures (hrmAreaBoxes.data.ts). The candidatures' "Full list" has no React page yet, so it is not a link.
export function HrmAreaBoxes() {
  const leave = useHrmLeaveBox()
  const reports = useLatestExpenseReports()
  const cands = useHrmCandidatureBox()
  const reportRows = reports.data ?? []
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <div className="space-y-4">
        <Card className="!h-auto !p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left">
                <th className={th}>Leave</th>
              </tr>
            </thead>
            <tbody>
              <BoxState loading={leave.isLoading} error={leave.error} colSpan={1} />
              {leave.data && (
                <tr>
                  <td className="px-3 py-3 text-text">
                    Leave balance is <b>{leave.data.balanceDays}</b> days.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>

        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-left">
                  <th colSpan={3} className={th}>
                    {leave.data?.title ?? 'Latest modified leave requests'}
                  </th>
                  <th className={th}>from</th>
                  <th className={th}>to</th>
                  <th colSpan={2} className={`${th} text-right`}>
                    <Link to={ROUTES.leaveList} className={fullListCls}>
                      Full list
                    </Link>
                  </th>
                </tr>
              </thead>
              <tbody>
                <BoxState loading={leave.isLoading} error={leave.error} colSpan={7} />
                {leave.data && leave.data.rows.length === 0 && <NoneRow colSpan={7} />}
                {leave.data?.rows.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <Link to={ROUTES.leaveDetail.replace(':id', String(r.id))} className="text-brand hover:underline">
                        {r.ref}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-text-muted">{r.employee}</td>
                    <td className="px-3 py-2 text-text-muted">{r.type}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.from}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.to}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap text-text-muted">{r.modified}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap text-text-muted">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="!h-auto !p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left">
                <th colSpan={2} className={th}>
                  Latest {reportRows.length} modified expense reports
                </th>
                <th className={`${th} text-right`}>Total (inc. tax)</th>
                <th colSpan={2} className={`${th} text-right`}>
                  <Link to={ROUTES.expenseReportsList} className={fullListCls}>
                    Full list
                  </Link>
                </th>
              </tr>
            </thead>
            <tbody>
              <BoxState loading={reports.isLoading} error={reports.error} colSpan={5} />
              {reports.data && reportRows.length === 0 && <NoneRow colSpan={5} />}
              {reportRows.map((r) => (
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

        <Card className="!h-auto !p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface text-left">
                <th colSpan={2} className={th}>
                  {cands.data?.title ?? 'Latest modified candidatures'}
                </th>
                <th colSpan={2} className={`${th} text-right normal-case`}>
                  Full list
                </th>
              </tr>
            </thead>
            <tbody>
              <BoxState loading={cands.isLoading} error={cands.error} colSpan={4} />
              {cands.data && cands.data.rows.length === 0 && <NoneRow colSpan={4} />}
              {cands.data?.rows.map((r) => (
                <tr key={r.id} className="border-b border-border last:border-0">
                  {/* The fapi's columns are Ref. / Modif. date / Status; the name is a tooltip only. */}
                  <td colSpan={2} className="px-3 py-2 whitespace-nowrap" title={r.name}>
                    {r.ref}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-text-muted">{r.modified}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap text-text-muted">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  )
}
