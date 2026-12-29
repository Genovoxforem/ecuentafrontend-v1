import { useEffect, useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ACTIVITY_PER_PAGE, activityTable, docsCreated, loadActivityAll, sessionDetails, useActivityPage, useActivityUsers, utcDateTime, type ActivityFilter, type ActivitySession } from '../activityLog.data'
import { inputCls, ReportError } from './ReportWidgets'

const labelCls = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-text-muted'

// The live columns (log_report.php, 28 Dec 2026): Date | User | Login | IP | Details | Docs created.
const COLUMNS: DataColumn<ActivitySession>[] = [
  { key: 'date', header: 'Date', value: (s) => utcDateTime(s.login), className: 'whitespace-nowrap' },
  { key: 'user', header: 'User', value: (s) => s.user?.name ?? '' },
  { key: 'login', header: 'Login', value: (s) => s.login_name ?? '' },
  { key: 'ip', header: 'IP', value: (s) => s.ip ?? '' },
  { key: 'details', header: 'Details', value: (s) => sessionDetails(s), className: 'text-xs' },
  { key: 'docs', header: 'Docs created', value: (s) => docsCreated(s), className: 'text-xs' },
]

// "Activity Log" and "Online Transaction Log" of the Reports Center, read from custom/reports/fapi/activity_log.php (admin only on the backend).
// Laid out as the live page (custom/reports/log_report.php, redesigned, read 14 and 28 Dec 2026): the subtitle, one filter bar User / From / To / Search that
// applies as soon as it changes (no button; empty dates = every session; the search waits 0.3 s after typing, like live), then the "Activity" table with
// its number of entries. Like live, the server pages the sessions (50 a page) and searches them (BUG-262: one call a page, not every page at once).
export function ActivityLogView({ title }: { title: string }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [user, setUser] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: ACTIVITY_PER_PAGE, q: '', sort: '', dir: 'asc' })
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300)
    return () => clearTimeout(t)
  }, [search])
  const filter: ActivityFilter = useMemo(() => ({ from, to, user, q }), [from, to, user, q])
  // a new filter starts again on page 1 (live: page = 1 on every change)
  const [filterKey, setFilterKey] = useState(filter)
  if (filterKey !== filter) {
    setFilterKey(filter)
    if (query.page !== 1) setQuery({ ...query, page: 1 })
  }
  const list = useActivityPage(filter, query.page, query.per)
  const users = useActivityUsers().data ?? []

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
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="User, IP, action…" className={`${inputCls} w-full`} aria-label="Search" />
          </label>
        </div>
      </Card>
      <DataTable
        mode="server"
        columns={COLUMNS}
        rows={list.data?.items}
        loading={list.isLoading}
        fetching={list.isFetching && !list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        renderError={(e) => <ReportError error={e} onRetry={() => void list.refetch()} />}
        query={query}
        onQueryChange={setQuery}
        pageInfo={list.data ? { page: list.data.page, pages: list.data.pages, filtered: list.data.total } : undefined}
        perPageOptions={[15, 25, 50, 100]}
        getRowId={(s) => String(s.id)}
        leading={
          <h3 className="flex items-baseline gap-3 text-sm font-semibold text-text!">
            Activity {list.data && <span className="text-xs font-normal text-text-muted">{list.data.total.toLocaleString()} entries</span>}
          </h3>
        }
        loadingText="Loading the activity log…"
        emptyTitle="No activity found"
        emptyText="Try another user, a wider period or a shorter search."
        exportTitle={title}
        exportData={async () => {
          const t = activityTable(await loadActivityAll(filter))
          return { headers: t.headers, rows: t.rows.map((r) => r.map((c) => c.replace(/\n/g, ', '))) }
        }}
      />
    </div>
  )
}
