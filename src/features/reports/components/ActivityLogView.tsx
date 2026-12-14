import { useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { LegacyReportTable } from '../../../shared/components/table/LegacyReportTable'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { activityTable, activityUsers, useActivityLog } from '../activityLog.data'
import { inputCls, ReportError, ReportLoading } from './ReportWidgets'

const labelCls = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-text-muted'

// "Activity Log" and "Online Transaction Log" of the Reports Center, read from custom/reports/fapi/activity_log.php (admin only on the backend).
// Laid out as the live page (custom/reports/log_report.php, redesigned, read 14 Dec 2026): the subtitle, one filter bar User / From / To / Search that
// applies as soon as it changes (no button; empty dates = every session), then the "Activity" table with its number of entries.
export function ActivityLogView({ title }: { title: string }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [user, setUser] = useState('')
  const [search, setSearch] = useState('')
  const q = useActivityLog(from, to, user)
  const table = useMemo(() => activityTable(q.data?.items ?? []), [q.data])
  // the user list comes from the last answer that was not narrowed to one user, so the other users stay in the select
  const [users, setUsers] = useState<Array<{ id: number; name: string }>>([])
  const [usersFrom, setUsersFrom] = useState<unknown>(null)
  if (!user && q.data && q.data !== usersFrom) {
    setUsersFrom(q.data)
    setUsers(activityUsers(q.data.items))
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <History size={20} className="text-brand" /> {title}
        </h2>
        <p className="mt-0.5 text-sm text-text-muted">User logins and activity with created-document counts.</p>
      </div>
      <Card className="!h-auto">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[2fr_1fr_1fr_2fr]">
          <label className="text-sm">
            <span className={labelCls}>User</span>
            <select value={user} onChange={(e) => setUser(e.target.value)} className={`${inputCls} w-full`} aria-label="User">
              <option value="">All users</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className={labelCls}>From</span>
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} w-full`} aria-label="From" />
          </label>
          <label className="text-sm">
            <span className={labelCls}>To</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${inputCls} w-full`} aria-label="To" />
          </label>
          <label className="text-sm">
            <span className={labelCls}>Search</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="User, IP, action…" className={`${inputCls} w-full`} aria-label="Search" />
          </label>
        </div>
      </Card>
      {q.isLoading && <ReportLoading label="Loading the activity log…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && <LegacyReportTable title={title} table={table} heading="Activity" search={search} />}
    </div>
  )
}
