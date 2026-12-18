import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ListKpiCard } from '../../../shared/components/ListKpiCard'
import { useAuth } from '../../auth/AuthContext'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useTicketStats } from '../tickets.queries'
import { ageBuckets, averageResolutionHours, byMonth, countTickets, DEFAULT_SLA, isClosed, isOpen, lastDays, ticketTime, useAllTickets, useTicketConfig, workload } from '../ticketOverview.data'
import { readTicketPrefs } from '../ticketPrefs'
import { Bars, Box, Empty, MonthBars, StatusDonut } from './TicketCharts'
import { TicketTabs } from './TicketTabs'

const LANDING = { list: ROUTES.ticketList, mine: ROUTES.ticketMyAssigned, all: ROUTES.ticketAll } as const

// The live #dashboard tab. ticket/app/api/app_dashboard.php takes the browser session only, so every figure is worked out from the ticket list
// (ticketOverview.data.ts); the status names and colours and "created today / by me" come from ticket/fapi/ticket_stats.php.
export function TicketDeskDashboard() {
  const { search } = useLocation()
  const prefs = readTicketPrefs()
  const { user } = useAuth()
  const stats = useTicketStats()
  const all = useAllTickets({ mine: false }, prefs.refresh * 1000)
  const sla = useTicketConfig().data?.sla ?? DEFAULT_SLA

  // the Settings tab's "Open on": only when the desk is opened bare, not from its own Dashboard tab
  if (!search && prefs.landing !== 'dashboard') return <Navigate to={LANDING[prefs.landing]} replace />

  const rows = all.data
  const year = new Date().getFullYear()
  const c = countTickets(rows ?? [], sla)
  const week = lastDays(rows ?? [], 7)
  const recentlyClosed = (rows ?? []).filter((t) => isClosed(t) && (ticketTime(t.dateClose) ?? 0) >= Date.now() - 90 * 86_400_000)
  const resolution = averageResolutionHours(recentlyClosed)
  const mineOpen = (rows ?? []).filter((t) => isOpen(t) && t.assignedToUserId === String(user?.id)).length
  const statuses = (stats.data?.byStatus ?? []).filter((s) => s.code !== 'all').map((s) => ({ ...s, count: c.byStatus[Number(s.code)] ?? 0 }))
  const team = workload(rows ?? [], sla)
  const recent = [...(rows ?? [])].sort((a, b) => b.dateCreate.localeCompare(a.dateCreate)).slice(0, 8)

  const card = (to: string | null, node: ReactNode) =>
    to ? (
      <Link key={to} to={to} className="block [&>*]:h-full">
        {node}
      </Link>
    ) : (
      node
    )

  return (
    <div className="space-y-4">
      <TicketTabs view="dashboard" />
      {(all.isLoading || stats.isLoading) && <LegacyLoadingCard label="Loading ticket desk…" />}
      {(all.isError || stats.isError) && (
        <LegacyErrorCard
          title="Couldn't load ticket desk"
          message={(all.error ?? stats.error) instanceof Error ? (all.error ?? stats.error)!.message : 'Unknown error.'}
          onRetry={() => {
            all.refetch()
            stats.refetch()
          }}
        />
      )}

      {rows && stats.data && (
        <>
          {/* data-no-stat-shrink: the theme would otherwise draw the linking wrappers as cards around the cards */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-8" data-no-stat-shrink>
            {card(ROUTES.ticketList, <ListKpiCard label="Open tickets" value={String(c.open)} caption={`${stats.data.today} created today`} />)}
            {card(`${ROUTES.ticketList}?status=0`, <ListKpiCard label="Unread" value={String(c.unread)} caption={c.unreadLate ? `${c.unreadLate} unread > ${sla.readHours} h` : 'none late'} tone={c.unreadLate ? 'warn' : undefined} />)}
            {card(null, <ListKpiCard label="Unassigned" value={String(c.unassigned)} caption="open, nobody assigned" tone={c.unassigned ? 'warn' : 'ok'} />)}
            {card(null, <ListKpiCard label="Overdue (SLA)" value={String(c.overdue)} caption={`open > ${sla.hours} h`} tone={c.overdue ? 'warn' : 'ok'} />)}
            {card(ROUTES.ticketMyAssigned, <ListKpiCard label="Assigned to me" value={String(mineOpen)} caption={`${stats.data.createdByMe} created by me`} />)}
            {card(`${ROUTES.ticketList}?status=5`, <ListKpiCard label="Waiting requester" value={String(c.byStatus[5] ?? 0)} caption="need more information" />)}
            {card(ROUTES.ticketAll, <ListKpiCard label="This week" value={`+${week.created} / −${week.closed}`} caption="created / closed (7 days)" tone={week.closed >= week.created ? 'ok' : 'warn'} />)}
            {card(ROUTES.ticketStatistics, <ListKpiCard label="Avg resolution" value={resolution === null ? '—' : `${resolution} h`} caption="first read: not available (90 days)" />)}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Box title="By status">
              <div className="mb-3 flex flex-wrap gap-2">
                {statuses.map((s) => (
                  <Link key={s.code} to={`${Number(s.code) >= 8 ? ROUTES.ticketAll : ROUTES.ticketList}?status=${s.code}`} className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs text-text hover:bg-surface-hover">
                    <b style={{ color: s.color }}>{s.count}</b> {s.label}
                  </Link>
                ))}
              </div>
              <StatusDonut slices={statuses} />
            </Box>
            <Box title="Age of open tickets">
              <Bars rows={ageBuckets(rows)} />
              <p data-banner-keep className="mb-1 mt-4 font-semibold text-text!">
                Open by severity
              </p>
              <Empty>{c.open ? 'Not available yet: the ticket list does not send a severity.' : 'No open ticket.'}</Empty>
            </Box>
            <Box title="Workload (open tickets)">
              {team.length === 0 ? (
                <Empty>No open ticket.</Empty>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-text-muted">
                      <th className="py-1">Assignee</th>
                      <th className="py-1 text-right">Open</th>
                      <th className="py-1 text-right">Overdue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.map((a) => (
                      <tr key={a.id ?? 'none'} className="border-t border-border">
                        <td className="py-1.5">{a.id ? <Link to={`${ROUTES.ticketList}?assigned=${a.id}`} className="text-brand hover:underline">{a.name}</Link> : a.name}</td>
                        <td className="py-1.5 text-right tabular-nums">{a.open}</td>
                        <td className="py-1.5 text-right tabular-nums">{a.overdue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Box>
            <Box
              title="Latest tickets"
              action={
                <Link to={ROUTES.ticketAll} className="text-sm font-medium text-brand hover:underline">
                  View all
                </Link>
              }
            >
              {recent.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="font-semibold text-text">No ticket yet</p>
                  <Link to={ROUTES.ticketNew} className="text-sm text-brand hover:underline">
                    Create the first ticket.
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-text-muted">
                        {['Ref', 'Subject', 'Third party', 'Status', 'Created'].map((h) => (
                          <th key={h} className="py-1 pr-3">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((t) => (
                        <tr key={t.id} className="border-t border-border">
                          <td className="whitespace-nowrap py-1.5 pr-3">
                            <Link to={ROUTES.ticketDetail.replace(':id', String(t.id))} className="font-medium text-brand hover:underline">
                              {t.ref}
                            </Link>
                          </td>
                          <td className="py-1.5 pr-3">{t.subject}</td>
                          <td className="py-1.5 pr-3">{t.thirdParty}</td>
                          <td className="whitespace-nowrap py-1.5 pr-3">{t.status}</td>
                          <td className="whitespace-nowrap py-1.5">{t.dateCreate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Box>
          </div>

          <Box title={`Created vs closed — ${year}`}>
            <MonthBars data={byMonth(rows, year)} />
          </Box>
        </>
      )}
    </div>
  )
}
