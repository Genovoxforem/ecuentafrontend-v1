import { dayOf, type JobCardRow } from './jobCardList.queries'

// The figures of the live Job Cards app, worked out from the job card list (the live app's own endpoints take the browser session only).

// the live tab words (status 2 is "Billed" there, the list answer calls it "Invoiced")
export const JOB_STATUSES = [
  { code: 0, label: 'Draft' },
  { code: 1, label: 'Validated' },
  { code: 2, label: 'Billed' },
  { code: 3, label: 'Done' },
] as const

export function statusClasses(code: number | null) {
  if (code === 0) return 'bg-neutral-bg text-neutral-fg'
  if (code === 1) return 'bg-warning-bg text-warning-fg'
  if (code === 2 || code === 3) return 'bg-success-bg text-success-fg'
  return 'bg-info-bg text-info-fg'
}

// as the live J.hours(): 5400 s -> "1h30", 0 -> "0h"
export function hoursText(seconds: number): string {
  const minutes = Math.round((Number(seconds) || 0) / 60)
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`
}

export interface JobCardFilters {
  userId: string
  from: string
  to: string
  ref: string
  company: string
  description: string
  project: string
  contract: string
  vehicle: string
  inFrom: string
  inTo: string
}

export const NO_FILTERS: JobCardFilters = { userId: '', from: '', to: '', ref: '', company: '', description: '', project: '', contract: '', vehicle: '', inFrom: '', inTo: '' }

const has = (value: string, query: string) => !query.trim() || value.toLowerCase().includes(query.trim().toLowerCase())
const between = (day: string, from: string, to: string) => (!from && !to) || (day !== '' && (!from || day >= from) && (!to || day <= to))

export function filterJobCards(rows: JobCardRow[], f: JobCardFilters, projectRef: (id: number) => string, contractRef: (id: number) => string): JobCardRow[] {
  return rows.filter(
    (r) =>
      (!f.userId || String(r.allottedToId) === f.userId) &&
      has(r.ref, f.ref) &&
      has(r.company, f.company) &&
      has(r.description, f.description) &&
      has(projectRef(r.projectId), f.project) &&
      has(contractRef(r.contractId), f.contract) &&
      has(r.vehicle, f.vehicle) &&
      between(r.createdDay, f.from, f.to) &&
      between(r.inDay, f.inFrom, f.inTo),
  )
}

export function summarize(rows: JobCardRow[]) {
  const byStatus = JOB_STATUSES.map((s) => {
    const own = rows.filter((r) => r.statusBadge === s.code)
    return { ...s, count: own.length, seconds: own.reduce((a, r) => a + r.seconds, 0) }
  })
  const distinct = (values: string[]) => new Set(values.filter(Boolean)).size
  const today = dayOf(new Date())
  return {
    total: rows.length,
    byStatus,
    open: byStatus[0].count + byStatus[1].count,
    seconds: rows.reduce((a, r) => a + r.seconds, 0),
    // clocked in, not out
    inWorkshop: rows.filter((r) => r.inDay && !r.outDay).length,
    customers: distinct(rows.map((r) => (r.companyId ? String(r.companyId) : ''))),
    vehicles: distinct(rows.map((r) => r.vehicle.trim().toLowerCase())),
    createdToday: rows.filter((r) => r.createdDay === today).length,
    createdThisMonth: rows.filter((r) => r.createdDay.slice(0, 7) === today.slice(0, 7)).length,
  }
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Job cards and hours per month of one year, by creation date. */
export function byMonth(rows: JobCardRow[], year: number) {
  return MONTHS.map((label, i) => {
    const prefix = `${year}-${String(i + 1).padStart(2, '0')}`
    const own = rows.filter((r) => r.createdDay.startsWith(prefix))
    return { label, count: own.length, hours: Math.round((own.reduce((a, r) => a + r.seconds, 0) / 3600) * 100) / 100 }
  })
}

/** Every year that has a job card, newest first. */
export function byYear(rows: JobCardRow[]) {
  const years = [...new Set(rows.map((r) => r.createdDay.slice(0, 4)).filter(Boolean))].sort().reverse()
  return years.map((year) => {
    const own = rows.filter((r) => r.createdDay.startsWith(year))
    return { year: Number(year), count: own.length, seconds: own.reduce((a, r) => a + r.seconds, 0) }
  })
}

export function topBy(rows: JobCardRow[], name: (r: JobCardRow) => string, limit = 8) {
  const found = new Map<string, { label: string; count: number; open: number }>()
  for (const r of rows) {
    const label = name(r)
    if (!label) continue
    const entry = found.get(label) ?? { label, count: 0, open: 0 }
    entry.count += 1
    if (r.statusBadge === 0 || r.statusBadge === 1) entry.open += 1
    found.set(label, entry)
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, limit)
}
