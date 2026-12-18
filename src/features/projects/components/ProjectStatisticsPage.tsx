import { useMemo, useState } from 'react'
import { ProjectTabs } from './ProjectTabs'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { useCustomerOptions } from '../../customers/customerOptions'
import { useProjectStats } from '../projectStats.queries'
import { useTaskStats } from '../taskStats.queries'
import { StatsBarChart } from './StatsBarChart'

const selectCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30 appearance-none w-full'
const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// The live Statistics tab (projet/app.php#stats): Year and Third party filters, the year's figures, four charts and the table of years. Its
// third filter, "Created by", is left out: projet/fapi/stats.php?userid= answers a web page instead of JSON (BUG-228).
export function ProjectStatisticsPage() {
  const [year, setYear] = useState<string | undefined>(undefined)
  const [socid, setSocid] = useState('')
  const { data, isLoading, isError, error } = useProjectStats(year, socid || undefined)
  const { data: tasks } = useTaskStats(year)
  const { data: customers = [] } = useCustomerOptions()
  const customerOptions = useMemo(() => customers.map((customer) => ({ value: customer.id, label: customer.name })), [customers])
  const selectedYear = year ?? data?.selectedYear ?? ''
  const totals = data?.totals
  const taskChart = tasks?.charts[0]
  const charts = [...(data?.charts ?? []), ...(taskChart ? [{ ...taskChart, title: 'Tasks by month' }] : [])]

  return (
    <div className="space-y-3">
      <ProjectTabs view="stats" />
      <Card className="!h-auto !p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block w-36">
            <span className="mb-1 block text-xs font-medium text-text-muted">Year</span>
            <select value={selectedYear} onChange={(event) => setYear(event.target.value || undefined)} className={selectCls} disabled={isLoading}>
              {(data?.yearOptions ?? []).map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          <div className="w-full min-w-[220px] sm:w-72">
            <span className="mb-1 block text-xs font-medium text-text-muted">Third party</span>
            <SearchableSelect value={socid} onChange={setSocid} options={customerOptions} placeholder="All" />
          </div>
        </div>
      </Card>

      {isError && (
        <Card className="!h-auto !bg-danger-bg border-danger/40 text-sm font-medium text-danger-fg">
          {error instanceof Error ? error.message : 'Failed to load project statistics.'}
        </Card>
      )}
      {isLoading && <p className="text-sm text-text-muted">Loading…</p>}

      {totals && (
        <ListKpiRow count={tasks?.totals ? 4 : 3}>
          <ListKpiCard label={`Projects created in ${data.selectedYear}`} value={String(totals.count)} caption={`Previous year ${totals.previous}`} />
          <ListKpiCard label="Opportunity amount" value={money(totals.amount)} caption="ZMW" />
          <ListKpiCard label="Weighted amount" value={money(totals.weighted)} caption="ZMW" tone="ok" />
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
                {!data.table.rows.length && (
                  <tr><td colSpan={data.table.headers.length} className="px-3 py-5 text-center text-sm text-text-faint">Nothing here yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
