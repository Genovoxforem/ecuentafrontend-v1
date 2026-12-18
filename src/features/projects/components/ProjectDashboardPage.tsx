import { Link } from 'react-router-dom'
import { ListKpiCard } from '../../../shared/components/ListKpiCard'
import { Bars, Box, Empty } from '../../../shared/components/dashboard/PanelKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useGeneralSettings } from '../../settings/settings.queries'
import { useQuery } from '@tanstack/react-query'
import { formatDate, formatMoney } from '../../../utils/format'
import { ROUTES } from '../../../routes'
import { useProjectsList, type ProjectRow } from '../projects.queries'
import { useTasksList } from '../tasks.queries'
import { loadTimeSpentSummary } from '../projectStatsApi.data'
import { dashboardFigures, isLateTask } from '../projectDashboard.data'
import { ProjectTabs } from './ProjectTabs'

const detail = (id: number) => ROUTES.projectDetail.replace(':id', String(id))

// The live #dashboard tab. Its own endpoint (projet/app/api/app.php?action=dashboard) takes the browser session only, so the tiles are worked
// out from the project list, the task list and projet/fapi/time_spent.php (see projectDashboard.data.ts and the bug list, BUG-227).
export function ProjectDashboardPage() {
  const projects = useProjectsList('all')
  const tasks = useTasksList()
  const currency = useGeneralSettings().data?.currency ?? ''
  const now = new Date()
  const time = useQuery({ queryKey: ['projects', 'timeSpent', 'month', now.getFullYear()], queryFn: () => loadTimeSpentSummary('month', now.getFullYear()) })

  const error = projects.error ?? tasks.error
  const rows = projects.data?.items
  const f = dashboardFigures(rows ?? [], tasks.data?.items ?? [], now)
  const monthHours = time.data?.buckets.find((b) => b.bucket === now.getMonth() + 1)?.duration_hours
  const money = (n: number) => formatMoney(n)

  return (
    <div className="space-y-4">
      <ProjectTabs view="dashboard" />
      {(projects.isLoading || tasks.isLoading) && <LegacyLoadingCard label="Loading dashboard…" />}
      {error && (
        <LegacyErrorCard
          title="Couldn't load the dashboard"
          message={error instanceof Error ? error.message : 'Unknown error.'}
          onRetry={() => {
            projects.refetch()
            tasks.refetch()
          }}
        />
      )}
      {rows && tasks.data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-7">
            <ListKpiCard label="Open projects" value={String(f.open)} caption={`${f.draft} draft · ${f.closed} closed`} />
            <ListKpiCard label="My open projects" value="—" caption="not available" />
            <ListKpiCard label="Open leads" value={String(f.leads.length)} caption={`Pipeline ${money(f.pipeline)} ${currency}`} />
            <ListKpiCard label="Weighted pipeline" value={money(f.weighted)} caption={`${currency} (amount × probability)`} tone="ok" />
            <ListKpiCard label="Open budget" value={money(f.openBudget)} caption={`${currency} on draft + open projects`} />
            <ListKpiCard label="Open tasks" value={String(f.openTasks)} caption={f.late.length ? `${f.late.length} late` : 'None late'} tone={f.late.length ? 'warn' : 'ok'} />
            <ListKpiCard label="Time this month" value={monthHours === undefined ? '—' : `${monthHours.toFixed(2)} h`} caption="Mine: not available" />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Link to={ROUTES.projectCreate} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
              + New project
            </Link>
            <Link to={ROUTES.projectTimeSpent} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
              Record time
            </Link>
            <Link to={ROUTES.projectStats} className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
              Statistics
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Box title="Leads by status">
              {f.byStatus.length ? (
                <>
                  <Bars rows={f.byStatus} />
                  <table className="mt-3 w-full text-sm">
                    <tbody>
                      {f.byStatus.map((s) => (
                        <tr key={s.label} className="border-t border-border">
                          <td className="py-1.5">{s.label}</td>
                          <td className="py-1.5 text-right tabular-nums">
                            {money(s.amount)} {currency}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <Empty>No open lead</Empty>
              )}
            </Box>
            <Box title="Late tasks">
              {f.late.length ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-text-muted">
                      <th className="py-1">Task</th>
                      <th className="py-1">Project</th>
                      <th className="py-1">Due</th>
                      <th className="py-1 text-right">Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.late.filter(isLateTask).map((t) => (
                      <tr key={t.id} className="border-t border-border">
                        <td className="py-1.5">
                          <b>{t.ref}</b> {t.label}
                        </td>
                        <td className="py-1.5">
                          {t.projectId ? (
                            <Link to={detail(t.projectId)} className="text-brand hover:underline">
                              {t.projectRef}
                            </Link>
                          ) : (
                            t.projectRef
                          )}
                        </td>
                        <td className="py-1.5">{formatDate(t.dateEnd)}</td>
                        <td className="py-1.5 text-right tabular-nums">{t.progress ?? 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty>No late task. Everything is on schedule.</Empty>
              )}
            </Box>
          </div>
          <Box title="Recently created">
            {f.recent.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-text-muted">
                    <th className="py-1">Ref</th>
                    <th className="py-1">Label</th>
                    <th className="py-1">Third party</th>
                    <th className="py-1">Created</th>
                    <th className="py-1">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {f.recent.map((p: ProjectRow) => (
                    <tr key={p.id} className="border-t border-border">
                      <td className="py-1.5">
                        <Link to={detail(p.id)} className="font-semibold text-brand hover:underline">
                          {p.ref}
                        </Link>
                      </td>
                      <td className="py-1.5">{p.title}</td>
                      <td className="py-1.5">{p.thirdPartyName}</td>
                      <td className="py-1.5">{p.creationDate}</td>
                      <td className="py-1.5">{p.statusLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No project yet</Empty>
            )}
          </Box>
        </>
      )}
    </div>
  )
}

// The live #gantt and #settings tabs: both read the session-only app endpoints.
export function ProjectUnavailablePage({ view }: { view: 'gantt' | 'settings' }) {
  return (
    <div className="space-y-4">
      <ProjectTabs view={view} />
      <Box title={view === 'gantt' ? 'Gantt' : 'Settings'}>
        <Empty>Not available: the server has no JSON API for {view === 'gantt' ? 'the Gantt chart' : 'the project settings'} that the app can call.</Empty>
      </Box>
    </div>
  )
}
