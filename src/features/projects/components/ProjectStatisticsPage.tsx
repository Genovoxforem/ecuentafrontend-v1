import { useState } from 'react'
import { ProjectTabs } from './ProjectTabs'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { useProjectStats } from '../projectStats.queries'
import { useTaskStats } from '../taskStats.queries'
import { useProjectBoot } from '../projectApp.data'
import { StatsBarChart } from './StatsBarChart'

const selectCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const labelCls = 'flex items-center gap-2 text-xs font-medium text-text-muted'
const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// The live Statistics tab (projet/js/app-stats.js): Year, Third party and Created by (the lists of the live app's boot answer), the year's
// figures, the charts and the table of years. Every filter goes to stats.php and task_stats.php; when task_stats.php fails the task figure and
// chart are left out, as on live. Leads | Projects > Statistics and Tasks/activities > Statistics both open this tab, as the live menu does.
export function ProjectStatisticsPage() {
  const [thisYear] = useState(() => new Date().getFullYear())
  const [year, setYear] = useState<string | undefined>(undefined)
  const [socid, setSocid] = useState('')
  const [userid, setUserid] = useState('')
  const boot = useProjectBoot().data
  const { data, isLoading, isError, error } = useProjectStats(year, socid || undefined, userid || undefined)
  const { data: tasks } = useTaskStats(year, socid || undefined, userid || undefined)
  const selectedYear = year ?? data?.selectedYear ?? String(thisYear)
  const totals = data?.totals
  const taskChart = tasks?.charts[0]
  // the opportunity figures and chart only when the module follows leads (boot config.use_opportunities), as on live
  const useOpp = boot ? !!boot.config.use_opportunities : true
  const charts = [...(data?.charts ?? []).filter((c) => useOpp || c.title !== 'Opportunity amount by month'), ...(taskChart ? [{ ...taskChart, title: 'Tasks by month' }] : [])]

  return (
    <div className="space-y-3">
      <ProjectTabs view="stats" />
      <Card className="!h-auto !p-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className={labelCls}>
            Year
            <select value={selectedYear} onChange={(event) => setYear(event.target.value || undefined)} className={selectCls}>
              {[0, 1, 2, 3, 4, 5].map((back) => (
                <option key={back} value={thisYear - back}>{thisYear - back}</option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            Third party
            <select value={socid} onChange={(event) => setSocid(event.target.value)} className={`${selectCls} min-w-64`}>
              <option value="">All</option>
              {(boot?.third_parties ?? []).map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </label>
          <label className={labelCls}>
            Created by
            <select value={userid} onChange={(event) => setUserid(event.target.value)} className={selectCls}>
              <option value="">All</option>
              {(boot?.users ?? []).map((u) => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      {isError && (
        <Card className="!h-auto !bg-danger-bg border-danger/40 text-sm font-medium text-danger-fg">
          {error instanceof Error ? error.message : 'Failed to load project statistics.'}
        </Card>
      )}
      {isLoading && <p className="text-sm text-text-muted">Loading…</p>}

      {totals && (
        <ListKpiRow count={(useOpp ? 3 : 1) + (tasks?.totals ? 1 : 0)}>
          <ListKpiCard label={`Projects created in ${data.selectedYear}`} value={String(totals.count)} caption={`Previous year ${totals.previous}`} />
          {useOpp && <ListKpiCard label="Opportunity amount" value={money(totals.amount)} caption={boot?.config.currency ?? 'ZMW'} />}
          {useOpp && <ListKpiCard label="Weighted amount" value={money(totals.weighted)} caption={boot?.config.currency ?? 'ZMW'} tone="ok" />}
          {tasks?.totals && <ListKpiCard label="Tasks created" value={String(tasks.totals.count)} caption={`Previous year ${tasks.totals.previous}`} />}
        </ListKpiRow>
      )}

      {charts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {charts.map((chart) => (
            <Card key={chart.title} className="!h-auto !p-3">
              <StatsBarChart chart={chart} />
            </Card>
          ))}
        </div>
      )}

      {data?.table && (
        <Card className="!h-auto !p-3">
          <p data-banner-keep className="mb-2 text-sm font-semibold text-text!">By year</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-text-muted">
                  {data.table.headers.map((header, i) => (
                    <th key={header} className={`whitespace-nowrap border-b border-border px-3 py-2 font-semibold ${i ? 'text-right' : ''}`}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.table.rows.map((row, rowIndex) => (
                  <tr key={`${row[0]}-${rowIndex}`} className="border-b border-border/70 last:border-0">
                    {row.map((cell, i) => (
                      <td key={i} className={`whitespace-nowrap px-3 py-2 text-text-muted ${i ? 'text-right tabular-nums' : ''}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
