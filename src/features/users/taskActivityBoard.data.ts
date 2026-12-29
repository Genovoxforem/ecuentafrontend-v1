import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// Users > Activitieslist. Live (29 Dec 2026) opens compta/resultat/task_activity-kanban.php, the "Task / Activities" board
// (compta/resultat/js/leads-board.js): the Lead Management leads on their status, with activity counts, next and last activity, and the
// statistics of the same filters. The live page reads leads/leads_ajax.php (action=dicts, board, board_stats, board_activities) and
// activities_ajax.php with the classic session only. Their key copies are actions of compta/resultat/fapi/task_activity.php (read
// 29 Dec 2026 with the key, same fields as the live answers):
//   action=form_options  data.board = statuses, sources (with "none"), campaigns, owners (with "none" = Unassigned), priorities
//   action=board         columns[{id, code, label, color, is_closed, count, sum, leads[]}], total, shown, truncated, currency
//   action=board_stats   leads / outcomes / activities figures, sources, campaigns, owners
//   action=board_activities  the activities of those leads in the period, kind= call | meeting | demo | task | email | whatsapp |
//                        completed | rescheduled | overdue | upcoming
// The key file takes date_from / date_to (live sends from / to) and status, source, campaign, assigned, priority, q. Empty dates give
// this month on the key file, while live's "All time" sends none: the app sends 2000-01-01 to 2100-12-31 then, the range live's own CSV
// export uses for a missing date.
const FILE = '/compta/resultat/fapi/task_activity.php'
const ALL_FROM = '2000-01-01'
const ALL_TO = '2100-12-31'

export interface BoardStatus {
  id: number
  code: string
  label: string
  color: string | null
  is_closed: number
  requires_reason: number
}
export interface BoardDicts {
  statuses: BoardStatus[]
  sources: Array<{ id: number | string; label: string }>
  campaigns: Array<{ id: number; label: string }>
  owners: Array<{ id: number | string; name: string }>
  priorities: Array<{ id: string; label: string }>
}
export interface BoardLead {
  id: number
  ref: string | null
  name: string
  company: string | null
  phone: string | null
  value: number | null
  score: number | null
  status_id: number
  priority: string | null
  datec: string
  source: string | null
  campaign: string | null
  owner: string | null
  owner_id: number | null
  converted: boolean
  deal_status: string | null
  counts: { call: number; meeting: number; task: number; email: number; whatsapp: number; note: number }
  open: number
  overdue: number
  last_activity: string | null
  next: { id: number; type: string; subject: string; date: string; overdue: number } | null
}
export interface BoardColumn extends BoardStatus {
  count: number
  sum: number | null
  leads: BoardLead[]
}
export interface Board {
  columns: BoardColumn[]
  total: number
  shown: number
  truncated: boolean
  currency?: string
}
export interface BoardStats {
  currency?: string
  leads: { total: number; value: number; prospects: number; new: number; contacted: number; qualified: number; nurture: number; converted: number; unassigned: number; not_contacted: number; avg_response_hours: number | null; conversion_rate: number }
  outcomes: { won: number; won_value: number; open_deals: number; deals_lost: number; lost: number; unqualified: number; junk: number; in_progress: number }
  activities: { calls: number; meetings: number; tasks: number; emails: number; whatsapp: number; notes: number; demos: number; completed: number; cancelled: number; rescheduled: number; overdue: number; upcoming: number }
  sources: Array<{ id: number | string; label: string; count: number; converted: number }>
  campaigns: Array<{ id: number; label: string; count: number }>
  owners: Array<{ id: number | null; name: string; count: number; converted: number }>
}
export interface BoardActivity {
  id: number
  type: string
  type_label: string
  subject: string
  status: string
  date: string
  due: string | null
  result: string | null
  owner: string | null
  owner_id: number | null
  lead_id: number
  lead: string
  company: string | null
  overdue: number
}

export interface BoardFilters {
  from: string
  to: string
  status: string
  source: string
  campaign: string
  assigned: string
  priority: string
  q: string
}

// The query of the key file for the page's filters (see the header for the dates).
export function boardParams(f: BoardFilters, extra: Record<string, string | number> = {}): Record<string, string | number> {
  const p: Record<string, string | number> = {
    date_from: f.from || ALL_FROM,
    date_to: f.to || ALL_TO,
  }
  for (const k of ['status', 'source', 'campaign', 'assigned', 'priority', 'q'] as const) if (f[k].trim()) p[k] = f[k].trim()
  return { ...p, ...extra }
}

export function useBoardDicts() {
  return useQuery({
    queryKey: ['users', 'taskBoard', 'dicts'],
    queryFn: async () => (await fapiGet<{ board: BoardDicts }>(FILE, { action: 'form_options' })).board,
    staleTime: 1000 * 60 * 10,
  })
}

export function useBoard(f: BoardFilters) {
  return useQuery({
    queryKey: ['users', 'taskBoard', 'board', f],
    queryFn: () => fapiGet<Board>(FILE, boardParams(f, { action: 'board' })),
    placeholderData: keepPreviousData,
  })
}

export function useBoardStats(f: BoardFilters) {
  return useQuery({
    queryKey: ['users', 'taskBoard', 'stats', f],
    queryFn: () => fapiGet<BoardStats>(FILE, boardParams(f, { action: 'board_stats' })),
    placeholderData: keepPreviousData,
  })
}

// The drawer of a Statistics row ("Calls", "Overdue now" ...): the activities of the filtered leads in the period.
export function useBoardActivities(f: BoardFilters, kind: string | null) {
  return useQuery({
    queryKey: ['users', 'taskBoard', 'activities', f, kind],
    queryFn: async () => (await fapiGet<{ items: BoardActivity[] }>(FILE, boardParams(f, { action: 'board_activities', kind: kind ?? '' }))).items ?? [],
    enabled: !!kind,
  })
}

// The drawer of one lead (the eye button). Live reads activities_ajax.php?action=list&origin=lead&id= (session only); the key file has
// no per-lead read, so this asks board_activities for the lead's ref over all dates and keeps that lead's rows. Fewer fields than live's
// list (no details, no outcome text, no reschedule history).
export function useLeadActivities(lead: { id: number; ref: string | null; name: string } | null) {
  return useQuery({
    queryKey: ['users', 'taskBoard', 'lead', lead?.id],
    queryFn: async () => {
      const d = await fapiGet<{ items: BoardActivity[] }>(FILE, { action: 'board_activities', date_from: ALL_FROM, date_to: ALL_TO, q: lead!.ref || lead!.name })
      return (d.items ?? []).filter((a) => a.lead_id === lead!.id)
    },
    enabled: !!lead,
  })
}
