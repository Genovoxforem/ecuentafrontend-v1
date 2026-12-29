import { Link } from 'react-router-dom'
import { ChartLineIcon, CheckCircleIcon, FolderOpenIcon } from '@phosphor-icons/react'
import { ListKpiCard } from '../../../shared/components/ListKpiCard'
import { Box } from '../../../shared/components/dashboard/PanelKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { formatDate, formatMoney } from '../../../utils/format'
import { ROUTES } from '../../../routes'
import { durationOf, useProjectAppDashboard, useProjectBoot } from '../projectApp.data'
import { ProjectAppEmpty } from './ProjectAppEmpty'
import { ProjectTabs } from './ProjectTabs'
import { StatsBarChart } from './StatsBarChart'

const detail = (id: number) => ROUTES.projectDetail.replace(':id', String(id))
const STATUS = ['Draft', 'Open', 'Closed']
const th = 'py-1.5 pr-3 text-left text-xs font-semibold uppercase tracking-wide text-text-muted'

// The live #dashboard tab (projet/js/app-dashboard.js) on projet/fapi/app.php?action=dashboard, the key copy of the live app's own call: the same
// seven figures, "+ New project / Record time / Statistics", Leads by status (only when the module follows leads), Late tasks and Recently created.
export function ProjectDashboardPage() {
  const { data: d, isLoading, error, refetch } = useProjectAppDashboard()
  const currency = useProjectBoot().data?.config.currency ?? d?.config.currency ?? ''
  const money = (n: number | null | undefined) => formatMoney(Number(n) || 0)
  const useOpp = !!d?.config.use_opportunities

  return (
    <div className="space-y-4">
      <ProjectTabs view="dashboard" />
      {isLoading && <LegacyLoadingCard label="Loading dashboard…" />}
      {error && <LegacyErrorCard title="Couldn't load the dashboard" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-7">
            <ListKpiCard label="Open projects" value={String(d.kpi.open)} caption={`${d.kpi.draft} draft · ${d.kpi.closed} closed`} />
            <ListKpiCard label="My open projects" value={String(d.kpi.mine)} caption={`${d.kpi.new_month} created this month`} />
            {useOpp && <ListKpiCard label="Open leads" value={String(d.kpi.leads_open)} caption={`Pipeline ${money(d.kpi.opp_amount)} ${currency}`} />}
            {useOpp && <ListKpiCard label="Weighted pipeline" value={money(d.kpi.opp_weighted)} caption={`${currency} (amount × probability)`} tone="ok" />}
            <ListKpiCard label="Open budget" value={money(d.kpi.budget_open)} caption={`${currency} on draft + open projects`} />
            <ListKpiCard label="Open tasks" value={String(d.tasks.open)} caption={d.tasks.late ? `${d.tasks.late} late` : 'None late'} tone={d.tasks.late ? 'warn' : 'ok'} />
            <ListKpiCard label="Time this month" value={`${durationOf(d.time.month_seconds)} h`} caption={`Mine: ${durationOf(d.time.mine_seconds)} h`} />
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
          {/* live: Leads by status two thirds, Late tasks one third (acws-twocol) */}
          <div className={`grid grid-cols-1 gap-4 ${useOpp ? 'xl:grid-cols-[2fr_1fr]' : ''}`}>
            {useOpp && (
              <Box title="Leads by status">
                {d.by_opp.length ? (
                  <>
                    <StatsBarChart chart={{ title: '', type: 'doughnut', centerLabel: 'Amount', labels: d.by_opp.map((r) => r.label), datasets: [{ label: 'Amount', data: d.by_opp.map((r) => Number(r.amount) || r.count) }] }} />
                    <table className="mt-3 w-full text-sm">
                      <thead>
                        <tr>
                          <th className={th}>Status</th>
                          <th className={`${th} text-right`}>Leads</th>
                          <th className={`${th} text-right`}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.by_opp.map((r) => (
                          <tr key={r.label} className="border-t border-border">
                            <td className="py-1.5">{r.label}</td>
                            <td className="py-1.5 text-right tabular-nums">{r.count}</td>
                            <td className="py-1.5 text-right tabular-nums">{money(r.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <ProjectAppEmpty icon={<ChartLineIcon size={32} weight="bold" />} title="No open lead" />
                )}
              </Box>
            )}
            <Box title="Late tasks">
              {d.late_tasks.length ? (
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <th className={th}>Task</th>
                      <th className={th}>Project</th>
                      <th className={th}>Due</th>
                      <th className={`${th} text-right`}>Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.late_tasks.map((t) => (
                      <tr key={t.id} className="border-t border-border">
                        <td className="py-1.5">
                          <b>{t.ref}</b> {t.label}
                        </td>
                        <td className="py-1.5">
                          <Link to={detail(t.project_id)} className="text-brand hover:underline">
                            {t.project_ref}
                          </Link>
                        </td>
                        <td className="py-1.5">{t.date_end ? formatDate(t.date_end) : '—'}</td>
                        <td className="py-1.5 text-right tabular-nums">{t.progress == null ? '—' : `${t.progress}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <ProjectAppEmpty icon={<CheckCircleIcon size={32} weight="fill" />} title="No late task">
                  Everything is on schedule.
                </ProjectAppEmpty>
              )}
            </Box>
          </div>
          {/* !flex-none: the theme stretches the last card of a page to the bottom; live keeps this box its own height */}
          <Box title="Recently created" className="!flex-none">
            {d.recent.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className={th}>Ref</th>
                    <th className={th}>Label</th>
                    <th className={th}>Third party</th>
                    <th className={th}>Created</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recent.map((p) => (
                    <tr key={p.id} className="border-t border-border">
                      <td className="py-1.5">
                        <Link to={detail(p.id)} className="font-semibold text-brand hover:underline">
                          {p.ref}
                        </Link>
                      </td>
                      <td className="py-1.5">{p.title}</td>
                      <td className="py-1.5">{p.third_party}</td>
                      <td className="py-1.5">{p.date_creation ? formatDate(p.date_creation) : '—'}</td>
                      <td className="py-1.5">{STATUS[p.status] ?? `#${p.status}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <ProjectAppEmpty icon={<FolderOpenIcon size={32} weight="fill" />} title="No project yet" />
            )}
          </Box>
        </>
      )}
    </div>
  )
}
