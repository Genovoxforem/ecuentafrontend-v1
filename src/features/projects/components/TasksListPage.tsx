import { useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { fapiGet } from '../../../api/fapiEnvelope'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { formatDate } from '../../../utils/format'
import { useTasksPage, type TaskRow } from '../tasks.queries'
import { ProjectTabs } from './ProjectTabs'
import { TaskCreateDialog } from './TaskCreateDialog'

// seconds -> hours:minutes
function hoursMinutes(seconds: number | null | undefined) {
  if (!seconds) return ''
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return `${h}:${String(m).padStart(2, '0')}`
}

// The live rule: a task is Late when its end date has passed and its progress is under 100 %.
const isLate = (t: TaskRow) => !!t.dateEnd && new Date(t.dateEnd).getTime() < Date.now() && (t.progress ?? 0) < 100

// tone as the live kpi(): Late is 'ok' (teal card, green figure) at 0 and 'bad' (red figure) otherwise
function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'ok' | 'bad' }) {
  return (
    <Card className={`!h-auto !p-3 ${tone === 'ok' ? '!border-teal-500/40 !bg-teal-500/10' : ''}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-0.5 text-xl font-bold ${tone === 'bad' ? 'text-danger-fg' : tone === 'ok' ? 'text-success-fg' : 'text-text!'}`}>{value}</p>
      {hint && <p className="text-xs text-text-faint">{hint}</p>}
    </Card>
  )
}

// The live Tasks page ("All tasks of the projects you can see"): KPI cards (Tasks, Time spent this page, Late this page), the search "Search task ref or label…",
// the project select "All projects", and the columns Project, Ref, Label, Third party, Start, End, Planned, Spent, Progress. The server pages, searches
// and sorts (projet/fapi/tasks.php); 50 rows a page like the live page. The project select is the live one (tasks.php?action=form_options).
// "+ New task" sits in the toolbar as on live (the banner has no New button here): with no project picked it says "Pick a project in the filter
// first.", otherwise it opens the live New task dialog for that project. The live menu entry "New task" opens this same page (#tasks).
export function TasksListPage() {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 50, q: '', sort: 'project', dir: 'asc' })
  const [project, setProject] = useState('')
  const [newTask, setNewTask] = useState(false)
  const [hint, setHint] = useState('')
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const addTask = () => {
    if (project) return setNewTask(true)
    // the live toast (PA.toast ..., 'warn')
    setHint('Pick a project in the filter first.')
    clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setHint(''), 4000)
  }
  const { data, isLoading, isFetching, error, refetch } = useTasksPage({ page: query.page, limit: query.per, search: query.q.trim(), project, sort: query.sort, direction: query.dir })
  const projects = useQuery({
    queryKey: ['projects', 'tasks', 'form_options'],
    queryFn: () => fapiGet<{ projects: Array<{ id: number; ref: string; title: string }> }>('/projet/fapi/tasks.php', { action: 'form_options' }),
    staleTime: 1000 * 60,
  })

  const rows = data?.items
  const spent = (rows ?? []).reduce((a, t) => a + (t.timeSpentSeconds ?? 0), 0)
  const late = (rows ?? []).filter(isLate).length

  const columns = useMemo<DataColumn<TaskRow>[]>(
    () => [
      { key: 'project', header: 'Project', sort: 'project', cell: (t) => [t.projectRef, t.projectTitle].filter(Boolean).join(' — '), value: (t) => t.projectRef },
      { key: 'ref', header: 'Ref', sort: 'ref', mono: true, cell: (t) => <span className="font-semibold text-brand">{t.ref || '—'}</span>, value: (t) => t.ref },
      { key: 'label', header: 'Label', sort: 'label', cell: (t) => t.label },
      { key: 'thirdParty', header: 'Third party', cell: (t) => t.thirdPartyName ?? '', value: (t) => t.thirdPartyName },
      { key: 'date_start', header: 'Start', sort: 'date_start', cell: (t) => (t.dateStart ? formatDate(t.dateStart) : ''), value: (t) => t.dateStart },
      {
        key: 'date_end',
        header: 'End',
        sort: 'date_end',
        cell: (t) => (
          <span className="inline-flex items-center gap-2">
            {t.dateEnd ? formatDate(t.dateEnd) : ''}
            {isLate(t) && <span className="rounded-full bg-danger-bg px-2 py-0.5 text-xs font-medium text-danger-fg">Late</span>}
          </span>
        ),
        value: (t) => t.dateEnd,
      },
      { key: 'planned', header: 'Planned', num: true, cell: (t) => hoursMinutes(t.plannedWorkload), value: (t) => t.plannedWorkload },
      { key: 'spent', header: 'Spent', num: true, cell: (t) => hoursMinutes(t.timeSpentSeconds), value: (t) => t.timeSpentSeconds },
      { key: 'progress', header: 'Progress', sort: 'progress', num: true, cell: (t) => (t.progress != null ? `${t.progress}%` : ''), value: (t) => t.progress },
    ],
    [],
  )

  return (
    <div className="-m-6 flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 py-4">
        <ProjectTabs view="tasks" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Kpi label="Tasks" value={String(data?.total ?? 0)} hint="in this view" />
          <Kpi label="Time spent (this page)" value={`${hoursMinutes(spent) || '0:00'} h`} />
          <Kpi label="Late (this page)" value={String(late)} tone={late > 0 ? 'bad' : 'ok'} />
        </div>
        <DataTable
          mode="server"
          columns={columns}
          rows={isLoading ? undefined : rows}
          loading={isLoading}
          fetching={isFetching}
          error={error}
          onRetry={() => void refetch()}
          query={query}
          onQueryChange={setQuery}
          pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
          perPageOptions={[25, 50, 100]}
          searchPlaceholder="Search task ref or label…"
          emptyTitle="No task"
          emptyText=""
          canClear={project !== ''}
          onClear={() => {
            setProject('')
            setQuery((q) => ({ ...q, page: 1 }))
          }}
          filters={
            <select
              value={project}
              onChange={(e) => {
                setProject(e.target.value)
                setQuery((q) => ({ ...q, page: 1 }))
              }}
              aria-label="Project"
              className="rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text"
            >
              <option value="">All projects</option>
              {(projects.data?.projects ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.ref} — {p.title}
                </option>
              ))}
            </select>
          }
          actions={
            <button type="button" onClick={addTask} className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white">
              + New task
            </button>
          }
          exportTitle="Tasks"
          exportData={(list) => ({
            headers: ['Project', 'Ref', 'Label', 'Third party', 'Start', 'End', 'Planned (h)', 'Spent (h)', 'Progress %'],
            rows: list.map((t) => [t.projectRef ?? '', t.ref ?? '', t.label, t.thirdPartyName ?? '', t.dateStart ?? '', t.dateEnd ?? '', hoursMinutes(t.plannedWorkload), hoursMinutes(t.timeSpentSeconds), t.progress != null ? String(t.progress) : '']),
          })}
        />
      </div>
      {newTask && project && <TaskCreateDialog projectId={Number(project)} onClose={() => setNewTask(false)} />}
      {hint && (
        <div role="status" className="fixed bottom-4 right-4 z-[60] rounded-xl border border-warning-fg/30 bg-warning-bg px-4 py-3 text-sm text-warning-fg shadow-lg">
          {hint}
        </div>
      )}
    </div>
  )
}
