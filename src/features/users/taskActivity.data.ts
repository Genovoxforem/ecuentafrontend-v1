import { fapiGet } from '../../api/fapiEnvelope'

// Users > Activities (classic compta/resultat/task_activity.php + task_activity-kanban.php) on GET compta/resultat/fapi/task_activity.php
// (API #498, 4 Dec 2026), replacing the scraped pages, their CSRF token and their POST Search:
//   action=form_options  the Customer Details select (name + "ref | TPIN | country"), the Created By users and the customer types
//   action=list          the rows of the list, type=all = tasks, meetings and calls in one answer (each row carries its type)
//   action=kanban        the classic Kanban's 13 counters (the Statistics sidebar) for the customer type / third party / creator
// The backend compared every list cell and all 13 counters with the classic pages on its whtest clone. newecuenta has no activity row
// (4 Dec 2026), so rows were not seen on live data. Both reports keep the classic end-of-period rule (date_to at 00:00).

export type TaskActivityType = 'task' | 'meeting' | 'calls'

export interface TaskActivityOption {
  value: string
  label: string
  description?: string
}

export interface TaskActivityFormOptions {
  thirdPartyOptions: TaskActivityOption[]
  userOptions: TaskActivityOption[]
  customerTypes: TaskActivityOption[]
}

interface FapiFormOptions {
  third_parties?: Array<{ id: number; name: string; ref?: string | null; tpin?: string | null; country?: string | null }>
  users?: Array<{ id: number; name: string }>
  customer_types?: Array<{ value: number | string; label: string }>
}

export function mapTaskActivityFormOptions(d: FapiFormOptions): TaskActivityFormOptions {
  return {
    thirdPartyOptions: (d.third_parties ?? []).map((t) => {
      const description = [t.ref, t.tpin, t.country].filter((x) => x).join(' | ')
      return { value: String(t.id), label: t.name, description: description || undefined }
    }),
    userOptions: (d.users ?? []).map((u) => ({ value: String(u.id), label: u.name })),
    customerTypes: (d.customer_types ?? []).map((c) => ({ value: String(c.value), label: c.label })),
  }
}

export async function loadTaskActivityFormOptions(signal?: AbortSignal): Promise<TaskActivityFormOptions> {
  return mapTaskActivityFormOptions(await fapiGet<FapiFormOptions>('/compta/resultat/fapi/task_activity.php', { action: 'form_options' }, signal))
}

export interface CombinedActivityRow {
  id: string
  activityType: TaskActivityType
  subject: string
  date: string // yyyy-mm-dd (the due date)
  relatedTo: string
  priority: string
  userRelatedTo: string
  thirdPartyRelatedTo: string
  thirdPartySocId: string | null
  createdBy: string
  createdById: string | null
  status: string
}

interface FapiActivityItem {
  id: number
  type: TaskActivityType
  subject?: string | null
  date?: string | null
  related_to?: string | null
  priority?: string | null
  purpose?: string | null
  user?: string | null
  socid?: number | null
  third_party?: string | null
  created_by?: string | null
  created_by_id?: number | null
  status?: string | null
}

// The Priority cell is the call purpose for calls (the classic cells per type); `priority` is used, else `purpose`.
export function mapActivityRow(i: FapiActivityItem): CombinedActivityRow {
  return {
    id: String(i.id),
    activityType: i.type,
    subject: i.subject ?? '',
    date: (i.date ?? '').slice(0, 10),
    relatedTo: i.related_to ?? '',
    priority: i.priority || i.purpose || '',
    userRelatedTo: i.user ?? '',
    thirdPartyRelatedTo: i.third_party ?? '',
    thirdPartySocId: i.socid ? String(i.socid) : null,
    createdBy: i.created_by ?? '',
    createdById: i.created_by_id ? String(i.created_by_id) : null,
    status: i.status ?? '',
  }
}

export interface ActivitiesInput {
  from: string // yyyy-mm-dd
  to: string // yyyy-mm-dd
  thirdPartyId: string // '' = all third parties
}

export async function loadActivities(input: ActivitiesInput, signal?: AbortSignal): Promise<CombinedActivityRow[]> {
  const d = await fapiGet<{ items?: FapiActivityItem[] }>(
    '/compta/resultat/fapi/task_activity.php',
    { action: 'list', type: 'all', date_from: input.from, date_to: input.to, ...(input.thirdPartyId ? { socid: input.thirdPartyId } : {}), limit: 200 },
    signal,
  )
  return (d.items ?? []).map(mapActivityRow)
}

export interface TaskActivityStats {
  totalProspects: number
  totalCustomers: number
  prospectToCustomer: number
  totalDemosGiven: number
  totalTasks: number
  totalMeetings: number
  totalCalls: number
  totalProposals: number
  leadsWon: number
  totalDropped: number
  totalLoss: number
  totalPaidLeads: number
  totalOrganicLeads: number
}

type FapiStats = Partial<Record<
  'prospects' | 'customers' | 'prospect_to_customer' | 'demos' | 'tasks' | 'meetings' | 'calls' | 'proposals' | 'leads_won' | 'dropped' | 'loss' | 'paid_leads' | 'organic_leads',
  number | string | null
>>

export function mapTaskActivityStats(s: FapiStats | undefined): TaskActivityStats {
  const n = (v: number | string | null | undefined) => Number(v) || 0
  return {
    totalProspects: n(s?.prospects),
    totalCustomers: n(s?.customers),
    prospectToCustomer: n(s?.prospect_to_customer),
    totalDemosGiven: n(s?.demos),
    totalTasks: n(s?.tasks),
    totalMeetings: n(s?.meetings),
    totalCalls: n(s?.calls),
    totalProposals: n(s?.proposals),
    leadsWon: n(s?.leads_won),
    totalDropped: n(s?.dropped),
    totalLoss: n(s?.loss),
    totalPaidLeads: n(s?.paid_leads),
    totalOrganicLeads: n(s?.organic_leads),
  }
}

export interface KanbanStatsInput {
  from: string
  to: string
  customerType: string
  thirdPartyId: string // '' = all
  createdByUserId: string // '' = all
}

export async function loadKanbanStats(input: KanbanStatsInput | null, signal?: AbortSignal): Promise<TaskActivityStats> {
  // null = the classic first load (no Search yet): the endpoint's defaults (this month, prospects).
  const params = input
    ? {
        action: 'kanban',
        date_from: input.from,
        date_to: input.to,
        customer_type: input.customerType,
        ...(input.thirdPartyId ? { socid: input.thirdPartyId } : {}),
        ...(input.createdByUserId ? { user_id: input.createdByUserId } : {}),
      }
    : { action: 'kanban' }
  const d = await fapiGet<{ stats?: FapiStats }>('/compta/resultat/fapi/task_activity.php', params, signal)
  return mapTaskActivityStats(d.stats)
}
