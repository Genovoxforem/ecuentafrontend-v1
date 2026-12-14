import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The classic list's status filter (search_fk_status): "openall" (unread to
// on hold — what the Ticket / List / My Tickets menu entries open), "-1" every
// ticket, "closeall" solved + deleted, or one fk_statut code.
export const TICKET_STATUS_FILTERS: Array<{ value: string; label: string }> = [
  { value: 'openall', label: '-- Open (All) --' },
  { value: '-1', label: 'All' },
  { value: '0', label: 'Unread' },
  { value: '1', label: 'Read' },
  { value: '2', label: 'Assigned' },
  { value: '3', label: 'In progress' },
  { value: '5', label: 'Waiting for reporter feedback' },
  { value: '7', label: 'On hold' },
  { value: 'closeall', label: '-- Closed (All) --' },
  { value: '8', label: 'Solved' },
  { value: '9', label: 'Deleted' },
]

// ticket/fapi/form_options.php (API #394, key-authenticated), read live on newecuenta on 10 Nov 2026: the dictionaries of the ticket forms and filters.
//   { types [{code, label}] (7), severities [{code, label}] (4), categories [{code, label}] (2, "Ticket group"), statuses [{id, code, label}] (8),
//     assignable_users [{id, login, name}] (5) }
export interface TicketFormOptions {
  types: Array<{ code: string; label: string }>
  severities: Array<{ code: string; label: string }>
  categories: Array<{ code: string; label: string }>
  statuses: Array<{ id: number; code: string; label: string }>
  assignable_users: Array<{ id: number; login: string; name: string }>
}

export function fetchTicketFormOptions(): Promise<TicketFormOptions> {
  return fapiGet<TicketFormOptions>('/ticket/fapi/form_options.php')
}

export function useTicketFormOptions() {
  return useQuery({ queryKey: ['tickets', 'form-options'], queryFn: fetchTicketFormOptions, staleTime: 1000 * 60 * 10 })
}

// ticket/fapi/status.php?action=set_status (API #396, POST {track_id, status}; status is an id 0,1,2,3,5,7,8,9 or a code): the list's quick status
// change. A missing track_id or a bad status answers 422, an unknown ticket 404, a closed or cancelled ticket 409 (the message is shown as it comes).
export async function setTicketStatus(trackId: string, status: number | string): Promise<{ track_id: string; ref: string; status: { id: number; label: string } }> {
  return fapiPost('/ticket/fapi/status.php', { track_id: trackId, status }, { action: 'set_status' })
}

export function useChangeTicketStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ trackId, status }: { trackId: string; status: number }) => setTicketStatus(trackId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tickets'] }),
  })
}

// ── The Tickets list, the stats card and the ticket card on key-authenticated ticket/fapi (4 Dec 2026), replacing the session-only
// ticket/ticket_list_ajax.php and ticket_stats_ajax.php (whose cells were HTML fragments) and the read of every ticket to find one:
//   ticket/fapi/ticket_list.php  (API #505) the classic DataTables source, same SQL and filters (status openall / closeall / -1 / id, mode=mine,
//                                date range, assignee, author, type, project, global search), start / length paging, total + total_filtered
//   ticket/fapi/ticket_stats.php (API #506) the stats card (totals, today, mine, assigned to me, by_status chips)
//   ticket/fapi/card.php         (API #500) one ticket as the classic card prints it
// The backend compared 14 list filter sets, the stats and the card with the classic pages on its whtest clone. newecuenta has no ticket
// (4 Dec 2026): rows were not seen on live data. Dates are the server's Y-m-d H:i:s (UTC), shown to the minute.

export interface TicketRow {
  id: number
  trackId: string
  statusCode: number
  ref: string
  author: string
  authorUserId: string | null
  subject: string
  type: string
  thirdParty: string
  thirdPartySubtitle: string
  thirdPartySocid: string | null
  jobcards: string
  dateCreate: string
  dateClose: string
  assignedTo: string
  assignedToUserId: string | null
  status: string
}

export interface TicketListFilters {
  status: string // the classic search_fk_status: openall | closeall | -1 | one status id
  mine: boolean
  dateFrom?: string // yyyy-mm-dd
  dateTo?: string // yyyy-mm-dd
  assignedToUserId?: string
  createdByUserId?: string
  search?: string
  typeCode?: string // c_ticket_type code (search_type_code)
  projectId?: number // a project's tickets (ProjectDetail)
  // the classic filter dialog's text fields (not seen with data: newecuenta has no ticket, 11 Dec 2026)
  ref?: string
  subject?: string
  societe?: string // third-party name
  // the classic table sorts on these three only; the answer echoes the sort it applied
  sortField?: 'ticket_ref' | 'subject' | 'datec'
  sortOrder?: 'asc' | 'desc'
}

interface FapiPerson {
  id: number | null
  name: string
}

interface FapiTicketListItem {
  id: number
  ref: string
  track_id: string
  fk_statut?: number
  author?: FapiPerson | null
  subject: string
  type?: { code: string; label: string } | null
  thirdparty?: { id: number; name: string; name_alias?: string | null } | null
  jobcards?: Array<{ ref?: string } | string> | null
  datec?: string | null
  date_close?: string | null
  assigned_to?: FapiPerson | null
  status: { id: number; label: string }
}

// "2026-12-04 06:20:26" -> "2026-12-04 06:20".
export function ticketDateText(v: string | null | undefined): string {
  return v ? String(v).slice(0, 16) : ''
}

const personId = (p: FapiPerson | null | undefined) => (p?.id ? String(p.id) : null)

// The linked job cards: their refs (the item shape is not printed in the API document; not seen with data).
const jobcardRefs = (j: FapiTicketListItem['jobcards']) => (j ?? []).map((x) => (typeof x === 'string' ? x : (x.ref ?? ''))).filter(Boolean).join(', ')

export function mapTicketListItem(t: FapiTicketListItem): TicketRow {
  return {
    id: t.id,
    trackId: t.track_id,
    statusCode: t.status?.id ?? t.fk_statut ?? 0,
    ref: t.ref,
    author: t.author?.name ?? '',
    authorUserId: personId(t.author),
    subject: t.subject,
    type: t.type?.label ?? '',
    thirdParty: t.thirdparty?.name ?? '',
    thirdPartySubtitle: t.thirdparty?.name_alias ?? '',
    thirdPartySocid: t.thirdparty?.id ? String(t.thirdparty.id) : null,
    jobcards: jobcardRefs(t.jobcards),
    dateCreate: ticketDateText(t.datec),
    dateClose: ticketDateText(t.date_close),
    assignedTo: t.assigned_to?.name ?? '',
    assignedToUserId: personId(t.assigned_to),
    status: t.status?.label ?? '',
  }
}

export function ticketListParams(filters: TicketListFilters, start: number, length: number): Record<string, string | number> {
  const p: Record<string, string | number> = { start, length }
  if (filters.status) p.search_fk_status = filters.status
  if (filters.mine) p.mode = 'mine'
  if (filters.dateFrom && filters.dateTo) {
    p.date_from = filters.dateFrom
    p.date_to = filters.dateTo
  }
  if (filters.assignedToUserId) p.search_fk_user_assign = filters.assignedToUserId
  if (filters.createdByUserId) p.search_fk_user_create = filters.createdByUserId
  if (filters.search) p.search = filters.search
  if (filters.typeCode) p.search_type_code = filters.typeCode
  if (filters.projectId) p.projectid = filters.projectId
  if (filters.ref) p.search_ref = filters.ref
  if (filters.subject) p.search_subject = filters.subject
  if (filters.societe) p.search_societe = filters.societe
  if (filters.sortField) {
    p.sortfield = filters.sortField
    p.sortorder = filters.sortOrder ?? 'desc'
  }
  return p
}

export async function loadTicketsPage(filters: TicketListFilters, page: number, length: number, signal?: AbortSignal) {
  const d = await fapiGet<{ items: FapiTicketListItem[]; total?: number; total_filtered?: number }>('/ticket/fapi/ticket_list.php', ticketListParams(filters, length > 0 ? page * length : 0, length), signal)
  const rows = (d.items ?? []).map(mapTicketListItem)
  return { rows, total: d.total ?? rows.length, filtered: d.total_filtered ?? rows.length }
}

export function useTicketsList(filters: TicketListFilters, page: number, length: number) {
  return useQuery({
    queryKey: ['tickets', 'list', filters, page, length],
    queryFn: ({ signal }) => loadTicketsPage(filters, page, length, signal),
    placeholderData: (prev) => prev,
    staleTime: 1000 * 30,
  })
}

// One ticket from ticket/fapi/card.php, in the list row's shape (TicketDetail shows these fields).
interface FapiTicketCard {
  id: number
  ref: string
  track_id: string
  subject: string
  status: { id: number; label: string }
  type?: { label: string } | null
  thirdparty?: { id: number; name: string; name_alias?: string | null } | null
  created_by?: FapiPerson | null
  assigned_to?: FapiPerson | null
  dates?: { datec?: string | null; date_close?: string | null }
  interventions?: { items?: Array<{ ref?: string } | string> | null } | null
}

export function mapTicketCard(c: FapiTicketCard): TicketRow {
  return {
    id: c.id,
    trackId: c.track_id,
    statusCode: c.status.id,
    ref: c.ref,
    author: c.created_by?.name ?? '',
    authorUserId: personId(c.created_by),
    subject: c.subject,
    type: c.type?.label ?? '',
    thirdParty: c.thirdparty?.name ?? '',
    thirdPartySubtitle: c.thirdparty?.name_alias ?? '',
    thirdPartySocid: c.thirdparty?.id ? String(c.thirdparty.id) : null,
    jobcards: jobcardRefs(c.interventions?.items),
    dateCreate: ticketDateText(c.dates?.datec),
    dateClose: ticketDateText(c.dates?.date_close),
    assignedTo: c.assigned_to?.name ?? '',
    assignedToUserId: personId(c.assigned_to),
    status: c.status.label,
  }
}

// null for an unknown ticket (404 "Ticket not found").
export function useTicketDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['tickets', 'detail', id],
    queryFn: async ({ signal }): Promise<TicketRow | null> => {
      try {
        return mapTicketCard(await fapiGet<FapiTicketCard>('/ticket/fapi/card.php', { id }, signal))
      } catch (e) {
        if (e instanceof Error && /not found/i.test(e.message)) return null
        throw e
      }
    },
    enabled: !!id,
    retry: false,
  })
}

export interface TicketStatusCount {
  code: string
  label: string
  color: string
  icon: string
  count: number
}
export interface TicketStats {
  total: number
  today: number
  createdByMe: number
  createdByMeToday: number
  assignedToMe: number
  assignedToMeToday: number
  byStatus: TicketStatusCount[]
}
interface FapiTicketStats {
  total: number
  today: number
  created_by_me: number
  created_by_me_today: number
  assigned_to_me: number
  assigned_to_me_today: number
  by_status: Array<{ code: string | number; label: string; color: string; icon: string; count: number }>
}
export function useTicketStats(projectId?: number) {
  return useQuery({
    queryKey: ['tickets', 'stats', projectId ?? 'all'],
    queryFn: async ({ signal }): Promise<TicketStats> => {
      const d = await fapiGet<FapiTicketStats>('/ticket/fapi/ticket_stats.php', projectId ? { projectid: projectId } : undefined, signal)
      return {
        total: d.total,
        today: d.today,
        createdByMe: d.created_by_me,
        createdByMeToday: d.created_by_me_today,
        assignedToMe: d.assigned_to_me,
        assignedToMeToday: d.assigned_to_me_today,
        byStatus: (d.by_status ?? []).map((s) => ({ code: String(s.code), label: s.label, color: s.color, icon: s.icon, count: s.count })),
      }
    },
    staleTime: 1000 * 30,
  })
}

