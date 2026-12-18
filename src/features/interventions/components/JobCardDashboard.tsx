import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ListKpiCard } from '../../../shared/components/ListKpiCard'
import { Bars, Box, Empty } from '../../../shared/components/dashboard/PanelKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useJobCards, type JobCardRow } from '../jobCardList.queries'
import { byMonth, hoursText, statusClasses, summarize, topBy } from '../jobCardDesk.data'
import { JobCardTabs } from './JobCardTabs'

function Latest({ rows, empty }: { rows: JobCardRow[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className="py-1.5 font-semibold">{r.ref}</td>
            <td className="py-1.5">{r.company}</td>
            <td className="py-1.5">
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusClasses(r.statusBadge)}`}>{r.status}</span>
            </td>
            <td className="whitespace-nowrap py-1.5 text-right text-text-muted">{r.createdOn}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// The live #dashboard tab, worked out from the job card list. "Recently modified" needs a modification date the list does not send.
export function JobCardDashboard() {
  const { data: rows, isLoading, isError, error, refetch } = useJobCards()
  const year = new Date().getFullYear()
  const s = summarize(rows ?? [])
  const months = byMonth(rows ?? [], year)
  const before = byMonth(rows ?? [], year - 1)
  const chart = months.map((m, i) => ({ label: m.label, now: m.count, before: before[i].count }))
  const drafts = (rows ?? []).filter((r) => r.statusBadge === 0).sort((a, b) => b.id - a.id).slice(0, 8)
  const technicians = topBy(rows ?? [], (r) => r.allottedTo)
  const customers = topBy(rows ?? [], (r) => r.company)

  return (
    <div className="space-y-4">
      <JobCardTabs view="dashboard" />
      {isLoading && <LegacyLoadingCard label="Loading job cards…" />}
      {isError && <LegacyErrorCard title="Couldn't load job cards" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {rows && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <ListKpiCard label="Job cards" value={String(s.total)} caption={`${s.createdThisMonth} this month · ${s.createdToday} today`} />
            <ListKpiCard label="Open" value={String(s.open)} caption={`${s.byStatus[0].count} draft · ${s.byStatus[1].count} validated`} tone={s.open ? 'warn' : 'ok'} />
            <ListKpiCard label="In workshop" value={String(s.inWorkshop)} caption="clocked in, not out" />
            <ListKpiCard label="Billed / done" value={String(s.byStatus[2].count + s.byStatus[3].count)} caption={`${s.byStatus[2].count} billed`} tone="ok" />
            <ListKpiCard label="Hours logged" value={hoursText(s.seconds)} caption="all job cards" />
            <ListKpiCard label="Customers · vehicles" value={`${s.customers} · ${s.vehicles}`} caption="distinct" />
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Box title={`Job cards created in ${year}`}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.3} vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} width={32} />
                  <Tooltip />
                  <Legend itemSorter={null} />
                  <Bar dataKey="now" name={String(year)} fill="#3b5bdb" />
                  <Bar dataKey="before" name={String(year - 1)} fill="#adb5bd" />
                </BarChart>
              </ResponsiveContainer>
            </Box>
            <Box title="By status">
              <Bars rows={s.byStatus} />
              <div className="mt-3 flex flex-wrap gap-2">
                {s.byStatus.map((b) => (
                  <Link key={b.code} to={`${ROUTES.ticketIntervention}?status=${b.code}`} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClasses(b.code)}`}>
                    {b.label} · {b.count}
                  </Link>
                ))}
              </div>
            </Box>
            <Box
              title="Drafts to finish"
              action={
                <Link to={ROUTES.ticketIntervention} className="text-sm font-medium text-brand hover:underline">
                  All job cards
                </Link>
              }
            >
              <Latest rows={drafts} empty="No draft job cards." />
            </Box>
            <Box title="Recently modified">
              <Empty>Not available: the job card list sends no modification date.</Empty>
            </Box>
            <Box title="Workload by technician (job alloted to)">{technicians.length ? <Bars rows={technicians} /> : <Empty>No data yet.</Empty>}</Box>
            <Box title="Top customers">{customers.length ? <Bars rows={customers} /> : <Empty>No data yet.</Empty>}</Box>
          </div>
          <div>
            <Link to={ROUTES.jobCardCreate} className="inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium !text-white hover:bg-brand-hover">
              + New job card
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
