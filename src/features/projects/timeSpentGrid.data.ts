import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { hhmm, type FapiTimeSpent } from '../users/timeSpentFapi'

// The week grid of the live Timesheet tab (projet/app.php#timesheet) from userprofile/fapi/time_spent.php?period=week: the live page reads
// projet/app/api/app.php, which needs a browser session. The JSON is the signed-in user's own week; it takes no other user and no "all tasks of
// open projects" switch, and nothing saves time. No server has a task, so the row fields are the API document's, not a row seen live.

export interface TimesheetRow {
  task: string
  project: string
  progress: string
  // One cell per day of the week, blank when nothing is recorded.
  days: string[]
  week: string
}

export interface TimesheetWeek {
  days: string[]
  rows: TimesheetRow[]
  dayTotals: string[]
  total: string
}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const time = (seconds: number) => (seconds > 0 ? hhmm(seconds) : '')
const add = (a: number, b: number) => a + b

export function buildTimesheetWeek(d: FapiTimeSpent): TimesheetWeek {
  const columns = d.period.day_columns
  const seconds = d.rows.map((r) => columns.map((day) => Number((r.days as Record<string, number> | undefined)?.[day]) || 0))
  const totals = columns.map((_, i) => seconds.map((s) => s[i]).reduce(add, 0))
  return {
    days: columns,
    rows: d.rows.map((r, i) => ({
      task: [str(r.task_ref), str(r.task_label)].filter(Boolean).join(' '),
      project: str(r.project_ref),
      progress: str(r.progress),
      days: seconds[i].map(time),
      week: hhmm(seconds[i].reduce(add, 0)),
    })),
    dayTotals: totals.map((s) => hhmm(s)),
    total: hhmm(totals.reduce(add, 0)),
  }
}

export function useTimesheetWeek(monday: string) {
  return useQuery({
    queryKey: ['projects', 'timesheet', monday],
    queryFn: async () => buildTimesheetWeek(await fapiGet<FapiTimeSpent>('/userprofile/fapi/time_spent.php', { period: 'week', date: monday })),
    staleTime: 1000 * 30,
    retry: false,
  })
}
