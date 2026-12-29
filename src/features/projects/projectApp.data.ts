import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// projet/fapi/app.php (API #592): the key-authenticated copy of projet/app/api/app.php, the API of the live Projects app (projet/app.php). The
// tabs below send the same actions and parameters as the live scripts (projet/js/app-*.js, read 29 Dec 2026). Read on newecuenta with the key on
// 29 Dec 2026: boot, dashboard, list, timesheet and next_task_ref answer 200 (0 projects, 0 tasks); tasks / times need a project id.
const APP = '/projet/fapi/app.php'

export interface IdLabel {
  id: number
  label: string
}

export interface ProjectBoot {
  user: { id: number; name: string; socid: number }
  rights: { read: boolean; create: boolean; delete: boolean; all_read: boolean; all_create: boolean; export: boolean; admin: boolean }
  config: { use_opportunities: number; hide_tasks: number; create_no_draft: number; comments_project: number; comments_task: number; upload: boolean; categories: boolean; currency: string }
  third_parties: Array<IdLabel & { code?: string }>
  users: Array<IdLabel & { login?: string }>
  sales_reps: IdLabel[]
  categories: IdLabel[]
  opp_statuses: Array<IdLabel & { code: string; percent: number | null }>
  contact_types: { project: { internal?: IdLabel[]; external?: IdLabel[] }; task: { internal?: IdLabel[]; external?: IdLabel[] } }
  extrafields: { project?: Array<{ key: string; label: string }>; task?: Array<{ key: string; label: string }> }
  next_ref: string
  statuses: IdLabel[]
}

// action=boot: what the live app loads once (user, rights, module options, the lists of its selects).
export function useProjectBoot() {
  return useQuery({ queryKey: ['projects', 'app', 'boot'], queryFn: () => fapiGet<ProjectBoot>(APP, { action: 'boot' }), staleTime: 1000 * 60 * 5 })
}

// action=dashboard (app-dashboard.js). The row fields of by_opp / late_tasks / recent are the ones the live script prints; newecuenta has no
// project, so no row has been seen.
export interface ProjectDashboard {
  kpi: { draft: number; open: number; closed: number; leads_open: number; opp_amount: number; opp_weighted: number; budget_open: number; mine: number; new_month: number }
  tasks: { open: number; late: number }
  time: { month_seconds: number; mine_seconds: number }
  by_opp: Array<{ label: string; code?: string; count: number; amount: number | null }>
  late_tasks: Array<{ id: number; ref: string; label: string; project_id: number; project_ref: string; date_end: string | null; progress: number | null }>
  recent: Array<{ id: number; ref: string; title: string; third_party: string | null; date_creation: string | null; status: number }>
  config: ProjectBoot['config']
}

export function useProjectAppDashboard() {
  return useQuery({ queryKey: ['projects', 'app', 'dashboard'], queryFn: () => fapiGet<ProjectDashboard>(APP, { action: 'dashboard' }), staleTime: 1000 * 30 })
}

// action=timesheet&week=<monday>&userid=&all=0|1 (app-timesheet.js): the days of the week and one row per task, the seconds already recorded
// per day. Seen on 29 Dec 2026: week=2026-12-28 answers the days 2026-12-29 .. 2027-01-04 (live too; see the bug list).
export interface TimesheetData {
  days: string[]
  user_id: number
  rows: Array<{ project_id: number; project_ref: string; task_id: number; task_ref: string; task_label: string; progress: number | null; days: number[] }>
  can_other_users: boolean
}

export function useProjectTimesheet(week: string, userid: number | undefined, all: boolean) {
  return useQuery({
    queryKey: ['projects', 'app', 'timesheet', week, userid ?? '', all],
    queryFn: () => fapiGet<TimesheetData>(APP, { action: 'timesheet', week, userid, all: all ? 1 : 0 }),
    enabled: userid !== undefined,
    staleTime: 1000 * 30,
  })
}

// action=list (app-list.js / app-gantt.js): the Gantt picker asks for every project not closed, sorted by ref.
export interface ProjectAppListRow {
  id: number
  ref: string
  title: string
  nb_tasks?: number
}

export function useProjectPickList() {
  return useQuery({
    queryKey: ['projects', 'app', 'list', 'gantt'],
    queryFn: () => fapiGet<{ items: ProjectAppListRow[] }>(APP, { action: 'list', status: '99', limit: 500, sort: 'ref', dir: 'asc' }),
    staleTime: 1000 * 30,
  })
}

// action=tasks&id= (app-gantt.js): the tasks of one project with their dates, level, progress and late flag, and the project's own dates.
export interface GanttTask {
  id: number
  ref: string
  label: string
  level?: number
  date_start: string | null
  date_end: string | null
  progress: number | null
  late?: boolean
}

export function useProjectTasksForGantt(id: number | undefined) {
  return useQuery({
    queryKey: ['projects', 'app', 'tasks', id],
    queryFn: () => fapiGet<{ items: GanttTask[]; project?: { date_start?: string | null; date_end?: string | null } }>(APP, { action: 'tasks', id }),
    enabled: !!id,
    staleTime: 1000 * 30,
  })
}

// h:mm from seconds, as the live app prints durations (PA.dur).
export function durationOf(seconds: number | null | undefined): string {
  const s = Number(seconds) || 0
  let h = Math.floor(s / 3600)
  let m = Math.round((s % 3600) / 60)
  if (m === 60) {
    h += 1
    m = 0
  }
  return `${h}:${String(m).padStart(2, '0')}`
}
