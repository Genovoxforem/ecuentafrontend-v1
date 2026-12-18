import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ProjectTabs } from './ProjectTabs'
import { StatsBarChart } from './StatsBarChart'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useTimeSpentSummary } from '../timeSpent.queries'
import { useTimesheetWeek } from '../timeSpentGrid.data'

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const control = 'h-9 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const step = 'grid h-9 w-9 place-items-center rounded-md border border-input-border text-text-muted hover:bg-surface-hover'
const NO_SAVE = 'No API saves time yet'

const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pad = (n: number) => String(n).padStart(2, '0')
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
// The Monday of the week a date falls in, moved by whole weeks.
function mondayOf(iso: string, weeks = 0): string {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weeks * 7)
  return isoOf(d)
}

// The live Timesheet tab (projet/app.php#timesheet): one week of the user's tasks, then the time recorded in a year. Saving time, the user
// picker and "Show all tasks of open projects" have no key-authenticated API (BUG-227).
export function TimeSpentPage() {
  const [monday, setMonday] = useState(() => mondayOf(isoOf(new Date())))
  const [mode, setMode] = useState<'month' | 'week'>('month')
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const { data, isLoading, isError, error } = useTimesheetWeek(monday)
  const summary = useTimeSpentSummary(mode, year)

  return (
    <div className="space-y-3">
      <ProjectTabs view="timesheet" />

      <Card className="!h-auto !p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={step} aria-label="Previous week" onClick={() => setMonday(mondayOf(monday, -1))}>
            <ChevronLeft size={16} />
          </button>
          <input type="date" className={control} aria-label="Week of" value={monday} onChange={(e) => e.target.value && setMonday(mondayOf(e.target.value))} />
          <button type="button" className={step} aria-label="Next week" onClick={() => setMonday(mondayOf(monday, 1))}>
            <ChevronRight size={16} />
          </button>
          <button type="button" className="h-9 rounded-md px-3 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setMonday(mondayOf(isoOf(new Date())))}>
            This week
          </button>
          <label className="flex cursor-not-allowed items-center gap-2 text-sm text-text-faint" title="The API lists your assigned tasks only">
            <input type="checkbox" disabled /> Show all tasks of open projects
          </label>
          <button type="button" disabled title={NO_SAVE} className="ml-auto h-9 cursor-not-allowed rounded-lg bg-brand px-4 text-sm font-medium text-white opacity-60">
            Save time
          </button>
        </div>
      </Card>

      {isError && <Card className="!h-auto !bg-danger-bg border-danger/40 text-sm font-medium text-danger-fg">{error instanceof Error ? error.message : 'Failed to load the timesheet.'}</Card>}
      {isLoading && <p className="text-sm text-text-muted">Loading…</p>}

      {data && !data.rows.length && (
        <Card className="!h-auto items-center py-8 text-center">
          <p data-banner-keep className="font-semibold text-text!">No task to show</p>
          <p className="mt-1 text-sm text-text-muted">You are not assigned to a task of an open project.</p>
        </Card>
      )}

      {data && data.rows.length > 0 && (
        <Card className="!h-auto !p-0 overflow-x-auto">
          <table className="w-full text-sm" aria-label="Timesheet">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
                <th className="px-4 py-2 font-medium">Project / task</th>
                {data.days.map((day, i) => (
                  <th key={day} className="px-3 py-2 text-right font-medium">
                    {DAY_NAMES[i]}
                    <span className="block font-normal normal-case">{day.slice(5)}</span>
                  </th>
                ))}
                <th className="px-4 py-2 text-right font-medium">Week</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="whitespace-nowrap px-4 py-2 text-text">
                    {[row.project, row.task].filter(Boolean).join(' · ')}
                    {row.progress && <span className="text-text-faint"> ({row.progress} %)</span>}
                  </td>
                  {row.days.map((d, j) => (
                    <td key={j} className="px-3 py-2 text-right tabular-nums text-text-muted">{d}</td>
                  ))}
                  <td className="px-4 py-2 text-right font-semibold tabular-nums text-text">{row.week}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold text-text">
                <td className="px-4 py-2">Total</td>
                {data.dayTotals.map((d, i) => (
                  <td key={i} className="px-3 py-2 text-right tabular-nums">{d}</td>
                ))}
                <td className="px-4 py-2 text-right tabular-nums">{data.total}</td>
              </tr>
            </tfoot>
          </table>
        </Card>
      )}

      <Card className="!h-auto">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <p data-banner-keep className="font-semibold text-text!">Time recorded in</p>
          <select className={control} aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[0, 1, 2, 3, 4].map((back) => (
              <option key={back} value={thisYear - back}>{thisYear - back}</option>
            ))}
          </select>
          <div className="flex items-center gap-0.5 rounded-lg border border-border p-0.5" data-no-banner>
            {(['month', 'week'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`rounded-md px-3 py-1 text-sm font-medium ${mode === m ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'}`}>
                Per {m}
              </button>
            ))}
          </div>
          {summary.data && (
            <p className="ml-auto text-sm text-text-muted">
              Total <span className="font-semibold text-text">{money(summary.data.totals.duration_hours)} h</span> · {summary.data.totals.entries} entries
            </p>
          )}
        </div>
        {summary.data && (
          <StatsBarChart chart={{ title: 'Hours', type: 'bar', labels: summary.data.buckets.map((b) => b.label), datasets: [{ label: 'Hours', data: summary.data.buckets.map((b) => b.duration_hours) }] }} />
        )}
      </Card>
    </div>
  )
}
