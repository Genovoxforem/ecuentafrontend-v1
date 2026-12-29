import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { CalendarDotsIcon } from '@phosphor-icons/react'
import { ProjectTabs } from './ProjectTabs'
import { ProjectAppEmpty } from './ProjectAppEmpty'
import { StatsBarChart } from './StatsBarChart'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard } from '../../../shared/components/ListKpiCard'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { ROUTES } from '../../../routes'
import { useTimeSpentSummary } from '../timeSpent.queries'
import { durationOf, useProjectBoot, useProjectTimesheet } from '../projectApp.data'

const control = 'h-9 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const step = 'grid h-9 w-9 place-items-center rounded-md border border-input-border text-text-muted hover:bg-surface-hover'
const NO_SAVE = 'Saving time is not switched on in the app yet (see the bug list)'

const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pad = (n: number) => String(n).padStart(2, '0')
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
// The Monday of the week a date falls in, moved by whole weeks.
function mondayOf(iso: string, weeks = 0): string {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + weeks * 7)
  return isoOf(d)
}
// The weekday of a day the server sent ("2026-12-29" -> "Tue"). The live page names the columns Mon..Sun by position; the server answers the
// week one day late (BUG-290), so the name is taken from the date itself to show the day the time would be saved on.
const weekdayOf = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

// The live Timesheet tab (projet/js/app-timesheet.js): the week bar (arrows, date, This week, User, "Show all tasks of open projects", Save time),
// the week of tasks from projet/fapi/app.php?action=timesheet (the key copy of the live call, same week / userid / all), then "Time recorded in"
// a year from projet/fapi/time_spent.php for the same user. The tabs and the week bar stay pinned while the rest scrolls (StickyFormShell).
// Saving time (live: POST timesheet_save) is not switched on yet: it is a write on the live server and has not been tested.
export function TimeSpentPage() {
  const boot = useProjectBoot().data
  const [monday, setMonday] = useState(() => mondayOf(isoOf(new Date())))
  const [picked, setPicked] = useState<number | undefined>(undefined)
  const [all, setAll] = useState(false)
  const [mode, setMode] = useState<'month' | 'week'>('month')
  const [thisYear] = useState(() => new Date().getFullYear())
  const [year, setYear] = useState(thisYear)
  const userid = picked ?? boot?.user.id
  const { data, isLoading, isError, error } = useProjectTimesheet(monday, userid, all)
  const summary = useTimeSpentSummary(mode, year, userid)
  const canPickUser = !!boot && (boot.rights.all_read || boot.rights.admin)
  const [today] = useState(() => isoOf(new Date()))
  const rows = data?.rows ?? []
  const dayTotals = (data?.days ?? []).map((_, i) => rows.reduce((a, r) => a + (Number(r.days[i]) || 0), 0))

  return (
    <StickyFormShell
      headerClassName="py-2"
      header={
        <div className="space-y-2">
          <ProjectTabs view="timesheet" />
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
            {canPickUser && (
              <select className={control} aria-label="User" value={userid ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
                {boot.users.map((u) => (
                  <option key={u.id} value={u.id}>{u.label}</option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-2 text-sm text-text">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show all tasks of open projects
            </label>
            <button type="button" disabled title={NO_SAVE} className="ml-auto h-9 cursor-not-allowed rounded-lg bg-brand px-4 text-sm font-medium text-white opacity-60">
              Save time
            </button>
          </div>
          <p className="text-xs text-text-muted">
            Type hours (1.5) or h:mm (1:30) in a day cell — the amount is <b>added</b> to what is already recorded.
          </p>
        </div>
      }
    >
      {isError && <Card className="!h-auto !bg-danger-bg border-danger/40 text-sm font-medium text-danger-fg">{error instanceof Error ? error.message : 'Failed to load the timesheet.'}</Card>}
      {(isLoading || !boot) && !isError && <p className="text-sm text-text-muted">Loading…</p>}

      {data && !rows.length && (
        <Card className="!h-auto">
          <ProjectAppEmpty icon={<CalendarDotsIcon size={32} weight="fill" />} title="No task to show">
            You are not assigned to a task of an open project. Tick “Show all tasks of open projects” or get assigned on a task.
          </ProjectAppEmpty>
        </Card>
      )}

      {data && rows.length > 0 && (
        <Card className="!h-auto !p-0 overflow-x-auto">
          <table className="w-full text-sm" aria-label="Timesheet">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
                <th className="px-4 py-2 font-medium">Project / task</th>
                {data.days.map((day) => (
                  <th key={day} className={`px-3 py-2 text-right font-medium ${day === today ? 'text-brand' : ''}`}>
                    {weekdayOf(day)}
                    <span className="block font-normal normal-case">{day.slice(5)}</span>
                  </th>
                ))}
                <th className="px-4 py-2 text-right font-medium">Week</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.task_id} className="border-b border-border">
                  <td className="whitespace-nowrap px-4 py-2 text-text">
                    <Link to={ROUTES.projectDetail.replace(':id', String(row.project_id))} className="text-brand hover:underline">
                      {row.project_ref}
                    </Link>
                    {' · '}
                    {row.task_ref} {row.task_label}
                    {row.progress != null && <span className="text-text-faint"> ({row.progress} %)</span>}
                  </td>
                  {row.days.map((s, j) => (
                    <td key={j} className="px-3 py-2 text-right">
                      <div className="text-[11px] tabular-nums text-text-muted">{s ? durationOf(s) : ''}</div>
                      <input disabled title={NO_SAVE} placeholder="+" inputMode="decimal" aria-label={`${row.task_ref} ${data.days[j]}`} className="h-8 w-16 cursor-not-allowed rounded-md border border-input-border bg-input-bg px-2 text-right text-sm opacity-60" />
                    </td>
                  ))}
                  <td className="px-4 py-2 text-right font-semibold tabular-nums text-text">{durationOf(row.days.reduce((a, b) => a + (Number(b) || 0), 0))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold text-text">
                <td className="px-4 py-2">Total</td>
                {dayTotals.map((s, i) => (
                  <td key={i} className="px-3 py-2 text-right tabular-nums">{durationOf(s)}</td>
                ))}
                <td className="px-4 py-2 text-right tabular-nums">{durationOf(dayTotals.reduce((a, b) => a + b, 0))}</td>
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
        </div>
        {summary.isError && <p className="text-sm text-danger-fg">{summary.error instanceof Error ? summary.error.message : 'Could not load the time recorded.'}</p>}
        {summary.data && (
          <>
            <div className="mb-3">
              <ListKpiCard label="Total" value={`${money(summary.data.totals.duration_hours)} h`} caption={`${summary.data.totals.entries} entries`} />
            </div>
            <StatsBarChart chart={{ title: '', type: 'bar', labels: summary.data.buckets.map((b) => b.label), datasets: [{ label: 'Hours', data: summary.data.buckets.map((b) => b.duration_hours) }] }} />
          </>
        )}
      </Card>
    </StickyFormShell>
  )
}
