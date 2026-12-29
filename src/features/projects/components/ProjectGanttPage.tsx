import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CalendarBlankIcon } from '@phosphor-icons/react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'
import { useProjectPickList, useProjectTasksForGantt, type GanttTask } from '../projectApp.data'
import { ProjectAppEmpty } from './ProjectAppEmpty'
import { ProjectTabs } from './ProjectTabs'

const DAY = 86400000
const dayOf = (s: string | null | undefined) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00`).getTime() : null)

// The live #gantt tab (projet/js/app-gantt.js): a project picker (every project not closed, from action=list), then the project's tasks
// (action=tasks&id=) drawn as bars on a month scale with a line for today. Same rules as the live script: a task with one date gets that date
// for both ends, the scale runs from two days before the first date to three days after the last.
export function ProjectGanttPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const projectId = id ? Number(id) : undefined
  const list = useProjectPickList()
  const tasks = useProjectTasksForGantt(projectId)

  return (
    <div className="space-y-4">
      <ProjectTabs view="gantt" />
      <Card className="!h-auto">
        <select
          aria-label="Project"
          className="h-9 min-w-[280px] rounded-md border border-input-border bg-input-bg px-2 text-sm text-text"
          value={projectId ? String(projectId) : ''}
          onChange={(e) => navigate(e.target.value ? ROUTES.projectGanttProject.replace(':id', e.target.value) : ROUTES.projectGantt, { replace: true })}
        >
          {list.isLoading ? (
            <option value="">Loading projects…</option>
          ) : (
            <>
              <option value="">— Pick a project —</option>
              {(list.data?.items ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {`${p.ref} — ${p.title}${p.nb_tasks ? ` (${p.nb_tasks} tasks)` : ''}`}
                </option>
              ))}
            </>
          )}
        </select>
        <div className="pt-3">
          {list.error && <p className="text-sm text-danger-fg">{list.error instanceof Error ? list.error.message : 'Could not load the projects.'}</p>}
          {!projectId && !list.isLoading && !list.error && (
            <ProjectAppEmpty icon={<CalendarBlankIcon size={32} weight="fill" />} title="Pick a project">
              Its tasks are drawn on a timeline.
            </ProjectAppEmpty>
          )}
          {projectId && tasks.isLoading && <p className="text-sm text-text-muted">Loading…</p>}
          {projectId && tasks.error && <p className="text-sm text-danger-fg">{tasks.error instanceof Error ? tasks.error.message : 'Could not load the tasks.'}</p>}
          {projectId && tasks.data && <GanttChart items={tasks.data.items} project={tasks.data.project} />}
        </div>
      </Card>
    </div>
  )
}

function GanttChart({ items, project }: { items: GanttTask[]; project?: { date_start?: string | null; date_end?: string | null } }) {
  const [now] = useState(() => Date.now())
  const chart = useMemo(() => {
    const rows = items.map((t) => {
      let s = dayOf(t.date_start)
      let e = dayOf(t.date_end)
      if (s && !e) e = s
      if (e && !s) s = e
      return { t, s, e }
    })
    const dated = rows.filter((r) => r.s)
    if (!dated.length) return null
    const ps = dayOf(project?.date_start), pe = dayOf(project?.date_end)
    const min = Math.min(...dated.map((r) => r.s!), ...(ps ? [ps] : [])) - 2 * DAY
    const max = Math.max(...dated.map((r) => r.e!), ...(pe ? [pe] : [])) + 3 * DAY
    const span = Math.max(DAY, max - min)
    const pct = (x: number) => ((x - min) / span) * 100
    const months: Array<{ label: string; s: number; e: number }> = []
    const m = new Date(min)
    m.setDate(1)
    while (m.getTime() <= max) {
      const next = new Date(m)
      next.setMonth(next.getMonth() + 1)
      months.push({ label: m.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }), s: Math.max(m.getTime(), min), e: Math.min(next.getTime(), max) })
      m.setTime(next.getTime())
    }
    return { rows, months, pct, today: now > min && now < max ? pct(now) : null }
  }, [items, project, now])

  if (!chart) {
    return (
      <ProjectAppEmpty icon={<CalendarBlankIcon size={32} weight="fill" />} title="No dated task">
        Give the tasks a start and end date to see them on the chart.
      </ProjectAppEmpty>
    )
  }
  const { rows, months, pct, today } = chart
  return (
    <div className="overflow-x-auto text-sm">
      <div className="relative min-w-[720px]">
        <div className="flex border-b border-border text-xs font-semibold text-text-muted">
          <div className="w-64 shrink-0 px-2 py-1.5">Task</div>
          <div className="relative h-7 flex-1">
            {months.map((x) => (
              <span key={x.s} className="absolute top-1.5 truncate border-l border-border pl-1" style={{ left: `${pct(x.s)}%`, width: `${pct(x.e) - pct(x.s)}%` }}>
                {x.label}
              </span>
            ))}
          </div>
        </div>
        {rows.map(({ t, s, e }) => {
          const p = t.progress == null ? 0 : t.progress
          return (
            <div key={t.id} className="flex border-b border-border/60">
              <div className="w-64 shrink-0 truncate py-1.5 pr-2" style={{ paddingLeft: 8 + (t.level ?? 0) * 14 }}>
                <span className="font-medium text-text">{t.ref}</span> <span className="text-text-muted">{t.label}</span>
              </div>
              <div className="relative flex-1">
                {s && e ? (
                  <span
                    className={`absolute top-1.5 h-4 overflow-hidden rounded ${t.late ? 'bg-danger/40' : 'bg-brand/30'}`}
                    style={{ left: `${pct(s)}%`, width: `max(6px, ${pct(e + DAY) - pct(s)}%)` }}
                    title={`${t.ref} ${t.label} · ${(t.date_start ?? '').slice(0, 10)} → ${(t.date_end ?? '').slice(0, 10)} · ${p} %`}
                  >
                    <span className={`block h-full ${t.late ? 'bg-danger' : 'bg-brand'}`} style={{ width: `${p}%` }} />
                  </span>
                ) : (
                  <span className="pl-1 text-[11px] text-text-faint">no date</span>
                )}
              </div>
            </div>
          )
        })}
        {today !== null && <span title="Today" className="pointer-events-none absolute bottom-0 top-0 w-px bg-danger" style={{ left: `calc(16rem + (100% - 16rem) * ${today / 100})` }} />}
      </div>
    </div>
  )
}
