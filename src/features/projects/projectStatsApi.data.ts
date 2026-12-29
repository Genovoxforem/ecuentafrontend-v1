import { fapiGet } from '../../api/fapiEnvelope'
import type { StatsChart, StatsResultsTable } from './projectStats.types'

// projet/fapi/stats.php and task_stats.php (13 Nov 2026, #399-400, key-authenticated, read-only), read live on newecuenta (all zero: no project, no task):
//   stats.php?year=       -> {year, by_status [], nb_by_month / amount_by_month / weighted_by_month [{month: 'Jan', previous, current}] (12), by_year [], basis}
//   task_stats.php?year=  -> {year, nb_by_month (12), by_year [], basis}
// "previous" is the year before `year`. The classic pages draw the same charts (datasets named after the two years: 2025 and 2026) and print a table
// of years; the rows of by_year have not been seen (empty), so they are read under the classic columns' names and left blank when a field is absent.
// The live #stats tab (projet/js/app-stats.js) sends year, socid and userid ("Created by") to both stats.php and task_stats.php, and draws the
// selected year first, then the year before. 29 Dec 2026 on newecuenta: stats.php?userid=1 answers JSON; task_stats.php?userid=1 answers the
// sign-in page, so the task figures are left out then, as the live script does when that call fails (the live page itself fails on any user).

type Row = Record<string, unknown>
interface Monthly {
  month: string
  previous: number
  current: number
}

export interface StatsView {
  yearOptions: Array<{ value: string; label: string }>
  selectedYear: string
  table: StatsResultsTable | null
  charts: StatsChart[]
  // The headline figures of the live page: the selected year's sums, and the year before for the project count.
  totals?: { count: number; previous: number; amount: number; weighted: number }
}

const first = (r: Row, ...keys: string[]) => {
  for (const k of keys) if (r[k] !== undefined && r[k] !== null) return String(r[k])
  return ''
}

// The classic year select lists the years there is data for; the API gives no list, so the last six years are offered.
export function yearChoices(selected: number, rows: Row[]) {
  const years = new Set<number>([selected, ...Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i), ...rows.map((r) => Number(r.year)).filter(Boolean)])
  return [...years].sort((a, b) => b - a).map((y) => ({ value: String(y), label: String(y) }))
}

const sum = (rows: Monthly[], key: 'current' | 'previous') => rows.reduce((a, r) => a + (Number(r[key]) || 0), 0)
const amountCell = (v: string) => (v === '' ? '' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

const chart = (title: string, rows: Monthly[], year: number, type: StatsChart['type'] = 'bar'): StatsChart => ({
  title,
  type,
  labels: rows.map((r) => r.month),
  datasets: [
    { label: String(year), data: rows.map((r) => Number(r.current) || 0) },
    { label: String(year - 1), data: rows.map((r) => Number(r.previous) || 0) },
  ],
})

export async function loadProjectStats(year?: string, socid?: string, userid?: string): Promise<StatsView> {
  const d = await fapiGet<{ year: number; by_status?: Row[]; nb_by_month: Monthly[]; amount_by_month: Monthly[]; weighted_by_month: Monthly[]; by_year: Row[] }>('/projet/fapi/stats.php', { year: year || undefined, socid: socid || undefined, userid: userid || undefined })
  // by_status rows have not been seen (no lead on newecuenta); the live page reads {label, count}.
  const byStatus = d.by_status ?? []
  return {
    yearOptions: yearChoices(d.year, d.by_year),
    selectedYear: String(d.year),
    table: {
      headers: ['Year', 'Projects', 'Opportunity amount', 'Weighted'],
      rows: d.by_year.map((r) => [first(r, 'year'), first(r, 'count', 'nb', 'number'), amountCell(first(r, 'total', 'amount', 'total_amount')), amountCell(first(r, 'weighted', 'weighted_amount'))]),
    },
    charts: [
      chart('Projects by month', d.nb_by_month, d.year),
      chart('Opportunity amount by month', d.amount_by_month, d.year, 'line'),
      {
        title: 'Open leads by status',
        type: 'doughnut',
        centerLabel: 'Leads',
        labels: byStatus.map((r) => first(r, 'label', 'status')),
        datasets: [{ label: 'Leads', data: byStatus.map((r) => Number(first(r, 'count', 'nb')) || 0) }],
      },
    ],
    totals: { count: sum(d.nb_by_month, 'current'), previous: sum(d.nb_by_month, 'previous'), amount: sum(d.amount_by_month, 'current'), weighted: sum(d.weighted_by_month, 'current') },
  }
}

export async function loadTaskStats(year?: string, socid?: string, userid?: string): Promise<StatsView> {
  const d = await fapiGet<{ year: number; nb_by_month: Monthly[]; by_year: Row[] }>('/projet/fapi/task_stats.php', { year: year || undefined, socid: socid || undefined, userid: userid || undefined })
  return {
    yearOptions: yearChoices(d.year, d.by_year),
    selectedYear: String(d.year),
    table: { headers: ['Year', 'Number of tasks'], rows: d.by_year.map((r) => [first(r, 'year'), first(r, 'nb', 'count', 'number', 'total')]) },
    charts: [chart('No. of created tasks by month', d.nb_by_month, d.year)],
    totals: { count: sum(d.nb_by_month, 'current'), previous: sum(d.nb_by_month, 'previous'), amount: 0, weighted: 0 },
  }
}

// projet/fapi/time_spent.php?year=&mode=month|week -> {year, mode, buckets [{bucket, label, duration_seconds, duration_hours, entries}], by_user [], totals {duration_seconds,
// duration_hours, entries}, basis}; it sums llx_projet_task_time for the year ("mirrors projet/activity/permonth.php"): the classic grid under it (tasks assigned to
// the user, the time typed per day) is not in this answer. by_user rows have not been seen (empty).
export interface TimeSpentSummary {
  year: number
  mode: 'month' | 'week'
  buckets: Array<{ bucket: number; label: string; duration_hours: number; entries: number }>
  by_user: Row[]
  totals: { duration_hours: number; entries: number }
}

// The live Timesheet sends the user picked in its User select too (app/api/time.php?year=&mode=&userid=; time_spent.php is its key twin).
export const loadTimeSpentSummary = (mode: 'month' | 'week', year: number, userid?: number) => fapiGet<TimeSpentSummary>('/projet/fapi/time_spent.php', { mode, year, userid })
