import type { ProjectRow } from './projects.queries'
import type { TaskRow } from './tasks.queries'

// The live dashboard tiles, worked out from the lists. "Open leads" is the open-leads list's own rule (matchesProjectFilter), "late" the
// Tasks page's rule (end date passed, progress under 100 %). The server's own rules for the tiles cannot be seen.
export const isLateTask = (t: TaskRow) => !!t.dateEnd && new Date(t.dateEnd).getTime() < Date.now() && (t.progress ?? 0) < 100

const amount = (text: string | null) => Number((text ?? '').replace(/,/g, '')) || 0
// "11/05/2026 10:44 AM" -> a number that sorts
const createdAt = (p: ProjectRow) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}) (AM|PM)/.exec(p.creationDate ?? '')
  return m ? Date.UTC(Number(m[3]), Number(m[1]) - 1, Number(m[2]), (Number(m[4]) % 12) + (m[6] === 'PM' ? 12 : 0), Number(m[5])) : 0
}

export function dashboardFigures(projects: ProjectRow[], tasks: TaskRow[], now: Date = new Date()) {
  const leads = projects.filter((p) => {
    const code = p.opportunity?.code
    return p.statusCode !== 2 && !!code && code !== 'WON' && code !== 'LOST'
  })
  const byStatus = new Map<string, { label: string; count: number; amount: number }>()
  for (const p of leads) {
    const label = p.opportunity!.label
    const entry = byStatus.get(label) ?? { label, count: 0, amount: 0 }
    entry.count += 1
    entry.amount += p.opportunity!.amount ?? 0
    byStatus.set(label, entry)
  }
  const month = `${String(now.getMonth() + 1).padStart(2, '0')}/`
  const year = `/${now.getFullYear()}`
  return {
    draft: projects.filter((p) => p.statusCode === 0).length,
    open: projects.filter((p) => p.statusCode === 1).length,
    closed: projects.filter((p) => p.statusCode === 2).length,
    createdThisMonth: projects.filter((p) => p.creationDate?.startsWith(month) && p.creationDate.includes(year)).length,
    leads,
    pipeline: leads.reduce((a, p) => a + (p.opportunity!.amount ?? 0), 0),
    weighted: leads.reduce((a, p) => a + ((p.opportunity!.amount ?? 0) * (p.opportunity!.percent ?? 0)) / 100, 0),
    openBudget: projects.filter((p) => p.statusCode === 0 || p.statusCode === 1).reduce((a, p) => a + amount(p.budgetAmount), 0),
    byStatus: [...byStatus.values()],
    openTasks: tasks.filter((t) => (t.progress ?? 0) < 100).length,
    late: tasks.filter(isLateTask),
    recent: [...projects].sort((a, b) => createdAt(b) - createdAt(a)).slice(0, 8),
  }
}
