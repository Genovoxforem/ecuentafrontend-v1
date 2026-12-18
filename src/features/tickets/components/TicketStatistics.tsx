import { useState } from 'react'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useTicketFormOptions, useTicketStats } from '../tickets.queries'
import { averageResolutionHours, byMonth, byType, byYear, CLOSED_CODES, countTickets, DEFAULT_SLA, isClosed, OPEN_CODES, ticketTime, useAllTickets, useTicketConfig, workload } from '../ticketOverview.data'
import { Bars, Box, Empty, MonthBars, StatusDonut } from './TicketCharts'
import { TicketTabs } from './TicketTabs'

const createdIn = (year: number) => (t: { dateCreate: string }) => {
  const time = ticketTime(t.dateCreate)
  return time !== null && new Date(time).getFullYear() === year
}

// The live #stats tab: the same five filters, applied to the ticket list's own rows (ticket/fapi/ticket_stats.php ignores them).
export function TicketStatistics() {
  const all = useAllTickets({ mine: false })
  const stats = useTicketStats()
  const { data: options } = useTicketFormOptions()
  const sla = useTicketConfig().data?.sla ?? DEFAULT_SLA
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [createdBy, setCreatedBy] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [status, setStatus] = useState('')
  const [thirdParty, setThirdParty] = useState('')

  const wanted = status === 'open' ? OPEN_CODES : status === 'closed' ? CLOSED_CODES : status === '' ? null : [Number(status)]
  const source = all.data ?? []
  const rows = source.filter(
    (t) => (!createdBy || t.authorUserId === createdBy) && (!assignedTo || t.assignedToUserId === assignedTo) && (!thirdParty || t.thirdPartySocid === thirdParty) && (!wanted || wanted.includes(t.statusCode)),
  )
  const years = [...new Set([thisYear, ...byYear(source).map((y) => y.year)])].sort((a, b) => b - a)
  const inYear = rows.filter(createdIn(year))
  const resolution = averageResolutionHours(inYear.filter(isClosed))
  const c = countTickets(rows, sla)
  const months = byMonth(rows, year)
  const perYear = byYear(rows)
  const statuses = (stats.data?.byStatus ?? []).filter((s) => s.code !== 'all').map((s) => ({ ...s, count: c.byStatus[Number(s.code)] ?? 0 }))
  const types = byType(rows)
  const team = workload(rows, sla)
  const parties = [...new Map(source.filter((t) => t.thirdPartySocid).map((t) => [t.thirdPartySocid!, t.thirdParty])).entries()].map(([value, label]) => ({ value, label }))
  const users = (options?.assignable_users ?? []).map((u) => ({ value: String(u.id), label: u.name || u.login }))

  const select = (label: string, value: string, onChange: (v: string) => void, choices: Array<{ value: string; label: string }>, all: string) => (
    <label className="min-w-[9rem] flex-1">
      <span className="mb-1 block text-xs font-medium text-text-muted">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses}>
        {all && <option value="">{all}</option>}
        {choices.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
  const table = (head: string[], body: Array<Array<string | number>>, empty: string) => (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs uppercase text-text-muted">
          {head.map((h, i) => (
            <th key={h} className={`py-1 ${i ? 'text-right' : 'text-left'}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {body.length === 0 ? (
          <tr className="border-t border-border">
            <td colSpan={head.length} className="py-1.5 text-text-muted">
              {empty}
            </td>
          </tr>
        ) : (
          body.map((row) => (
            <tr key={String(row[0])} className="border-t border-border">
              {row.map((cell, i) => (
                <td key={i} className={`py-1.5 ${i ? 'text-right tabular-nums' : ''}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  )

  return (
    <div className="space-y-4">
      <TicketTabs view="stats" />
      {all.isLoading && <LegacyLoadingCard label="Loading statistics…" />}
      {all.isError && <LegacyErrorCard title="Couldn't load statistics" message={all.error instanceof Error ? all.error.message : 'Unknown error.'} onRetry={() => all.refetch()} />}

      {all.data && (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-3">
            {select('Year', String(year), (v) => setYear(Number(v)), years.map((y) => ({ value: String(y), label: String(y) })), '')}
            {select('Created by', createdBy, setCreatedBy, users, 'Everyone')}
            {select('Assigned to', assignedTo, setAssignedTo, users, 'Everyone')}
            {select('Status', status, setStatus, [{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }, ...(options?.statuses ?? []).map((s) => ({ value: String(s.id), label: s.label }))], 'All')}
            <div className="min-w-[12rem] flex-1">
              <span className="mb-1 block text-xs font-medium text-text-muted">Third party</span>
              <SearchableSelect value={thirdParty} onChange={setThirdParty} options={[{ value: '', label: 'Everyone' }, ...parties]} placeholder="Search third party…" />
            </div>
            <TableExportButtons
              title={`Ticket statistics ${year}`}
              formats={['csv']}
              getExportData={() => ({
                headers: ['Period', 'Created', 'Closed'],
                rows: [...months.map((m, i) => [`${year}-${String(i + 1).padStart(2, '0')}`, String(m.created), String(m.closed)]), ...perYear.map((y) => [String(y.year), String(y.tickets), String(y.closed)])],
              })}
            />
          </div>

          <ListKpiRow count={4}>
            <ListKpiCard label={`Tickets ${year}`} value={String(inYear.length)} caption={`${inYear.filter(isClosed).length} closed`} />
            <ListKpiCard label={`Avg resolution ${year}`} value={resolution === null ? '—' : `${resolution} h`} caption="created to closed" />
            <ListKpiCard label="Open now" value={String(c.open)} caption={`${c.overdue} overdue`} tone={c.overdue ? 'warn' : 'ok'} />
            <ListKpiCard label="All time" value={String(c.total)} caption="every ticket" />
          </ListKpiRow>

          <Box title={`Tickets by month — ${year}`}>
            <MonthBars data={months} />
          </Box>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Box title="By status">
              <StatusDonut slices={statuses} />
            </Box>
            <Box title="By type">
              {types.length ? <Bars rows={types} /> : <Empty>No data</Empty>}
              <p data-banner-keep className="mb-1 mt-4 font-semibold text-text!">
                By category
              </p>
              <Empty>{rows.length ? 'Not available yet: the ticket list does not send a category.' : 'No data'}</Empty>
            </Box>
            <Box title="By year">
              {table(
                ['Year', 'Tickets', 'Closed', 'Avg resolution (h)'],
                perYear.map((y) => [y.year, y.tickets, y.closed, y.avgHours ?? '—']),
                'No Ticket',
              )}
            </Box>
            <Box title="Open workload by assignee">
              {table(
                ['Assignee', 'Open', 'Overdue'],
                team.map((a) => [a.name, a.open, a.overdue]),
                'No Open Ticket',
              )}
            </Box>
          </div>
          <Box title="Open tickets by severity">
            <Empty>{c.open ? 'Not available yet: the ticket list does not send a severity.' : 'No open ticket'}</Empty>
          </Box>
        </>
      )}
    </div>
  )
}
