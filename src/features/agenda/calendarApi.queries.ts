import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The Agenda on key-authenticated comm/fapi/calendar.php: filters, event, contacts, list and, since 4 Dec 2026, events (the classic
// getEvents) and create (the classic createEvent), replacing the session-only comm/action/ajax/calendar_api.php.

export interface ActionType {
  id: number
  code: string
  label: string
  color: string
  type: string
}

export interface AgendaFilterOptions {
  users: { id: number; name: string }[]
  usergroups: { id: number; name: string }[]
  types: ActionType[]
  statuses: { id: string; label: string }[]
  projects: { id: number; name: string }[]
  thirdparties: { id: number; name: string }[]
  categories: { id: number; name: string }[]
  resources: { id: number; name: string }[]
}

interface RawFiltersResponse {
  success: boolean
  data: {
    users: { id: number; name: string }[]
    usergroups: { id: number; name: string }[]
    types: { id: number; code: string; label: string; color: string | null; type: string; picto: string | null }[]
    statuses: { id: string; label: string }[]
    projects: { id: number; name: string }[]
    thirdparties: { id: number; name: string }[]
    categories: { id: number; name: string }[]
    resources: { id: number; name: string }[]
  }
}

export function useAgendaFilterOptions() {
  return useQuery({
    queryKey: ['agenda', 'filterOptions'],
    queryFn: async (): Promise<AgendaFilterOptions> => {
      // comm/fapi/calendar.php?action=filters (captured from newecuenta on 23 Oct 2026, tests/fixtures/calendar-filters.json); a type without a colour answers null
      const d = await fapiGet<RawFiltersResponse['data']>('/comm/fapi/calendar.php', { action: 'filters' })
      return { ...d, types: d.types.map((t) => ({ ...t, color: t.color ?? '' })) }
    },
    staleTime: 5 * 60_000,
  })
}

export type CalendarViewMode = 'show_month' | 'show_week' | 'show_day'

export interface CalendarQueryParams {
  mode: CalendarViewMode
  year: number
  month: number
  day: number
  ownerId?: number
  usergroupId?: number
  status?: string
  actionCodes?: string[]
  socid?: number
  projectId?: number
  categoryId?: number
  resourceId?: number
  showBirthday?: boolean
  checkHoliday?: boolean
}

export interface CalendarEvent {
  id: number
  label: string
  description: string
  startMs: number
  endMs: number
  /** the server's own start text (datep_formatted, e.g. "12/15/2026 09:55 AM"); live shows "<label> - <this>" as the event's hover tooltip */
  startFormatted: string
  fullDayEvent: boolean
  percentage: number
  statusLabel: string
  typeCode: string
  typeLabel: string
  typeColor: string
  family: string
  priority: number
  location: string
  busy: boolean
  elementtype: string
  projectTitle: string
  thirdpartyName: string
  contactName: string
  userOwner: string
  userAssigned: { id: number; name: string }[]
  url: string
  source: 'action' | 'birthday' | 'holiday'
}

interface RawEvent {
  id: number
  label: string
  description?: string
  datep: number
  datef: number
  datep_formatted?: string
  fulldayevent: number
  percentage: number
  status_label: string
  type_code: string
  type_label: string
  type_color: string
  family: string
  priority?: number
  location?: string
  transparency?: number
  elementtype?: string
  project_title?: string
  thirdparty_name?: string
  contact_name?: string
  user_owner?: string
  userassigned?: { id: number; name: string }[]
  url: string
  source: 'action' | 'birthday' | 'holiday'
}

function mapEvent(e: RawEvent): CalendarEvent {
  return {
    id: e.id,
    label: e.label,
    description: e.description ?? '',
    startMs: e.datep * 1000,
    endMs: (e.datef || e.datep) * 1000,
    startFormatted: e.datep_formatted ?? '',
    fullDayEvent: !!e.fulldayevent,
    percentage: e.percentage,
    statusLabel: e.status_label,
    typeCode: e.type_code,
    typeLabel: e.type_label,
    typeColor: e.type_color || '#397db9',
    family: e.family,
    priority: e.priority ?? 0,
    location: e.location ?? '',
    busy: !!e.transparency,
    elementtype: e.elementtype ?? '',
    projectTitle: e.project_title ?? '',
    thirdpartyName: e.thirdparty_name ?? '',
    contactName: e.contact_name ?? '',
    userOwner: e.user_owner ?? '',
    userAssigned: e.userassigned ?? [],
    url: e.url,
    source: e.source,
  }
}

// Real via api_action=getEvents — every filter the real Filters panel
// exposes (Owner, User Group, Status, Type, Project, Third-Party,
// Tag/Category, Resource, Birthdays, Holidays) maps to a real GETPOST this
// endpoint reads directly (confirmed by reading getCalendarFilters()):
// filtert, usergroup, status, search_actioncode, socid, projectid,
// search_categ_cus, resourceid, showbirthday, check_holiday.
// Chromium reports some zones by the name they had before the IANA rename (Asia/Calcutta on Windows for India); comm/fapi/calendar.php answers 422
// "an IANA timezone name" to those (checked live, GET, 7 Dec 2026: tz=Asia/Calcutta 422, tz=Asia/Kolkata 200), so they are sent under the current name.
const RENAMED_ZONES: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Europe/Kiev': 'Europe/Kyiv',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
}
function browserTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  return zone ? (RENAMED_ZONES[zone] ?? zone) : 'Africa/Lusaka'
}

export function useCalendarEvents(params: CalendarQueryParams, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['agenda', 'events', params],
    queryFn: async (): Promise<CalendarEvent[]> => {
      // comm/fapi/calendar.php?action=events (4 Dec 2026): the classic getEvents verbatim, with the API key, replacing the session-only
      // comm/action/ajax/calendar_api.php. tz gives the browser time zone the classic took from the session. Compared live on newecuenta
      // by the backend (9 filter sets, 0 differences).
      const body = new URLSearchParams({
        action: 'events',
        tz: browserTimeZone(),
        mode: params.mode,
        year: String(params.year),
        month: String(params.month),
        day: String(params.day),
      })
      if (params.ownerId) body.set('filtert', String(params.ownerId))
      if (params.usergroupId) body.set('usergroup', String(params.usergroupId))
      if (params.status) body.set('status', params.status)
      if (params.actionCodes && params.actionCodes.length > 0) body.set('search_actioncode', params.actionCodes.join(','))
      if (params.socid) body.set('socid', String(params.socid))
      if (params.projectId) body.set('projectid', String(params.projectId))
      if (params.categoryId) body.set('search_categ_cus', String(params.categoryId))
      if (params.resourceId) body.set('search_resourceid', String(params.resourceId))
      if (params.showBirthday) body.set('showbirthday', '1')
      if (params.checkHoliday) body.set('check_holiday', '1')
      const query = Object.fromEntries(body)
      // A zone the server still refuses (its message names the IANA zone it wants) is asked again without tz, so the server's own zone is used
      // instead of the whole calendar failing.
      const d = await fapiGet<{ events?: RawEvent[] }>('/comm/fapi/calendar.php', query).catch((e: unknown) => {
        if (!/IANA timezone/i.test(e instanceof Error ? e.message : '')) throw e
        return fapiGet<{ events?: RawEvent[] }>('/comm/fapi/calendar.php', { ...query, tz: undefined })
      })
      return (d.events ?? []).map(mapEvent)
    },
    placeholderData: (prev) => prev,
  })
}

// Real via api_action=getContacts&socid=X — populates "Related contact" once
// a "Related company" is chosen in the create-event form.
export function useContactsByCompany(socid: number | null) {
  return useQuery({
    queryKey: ['agenda', 'contacts', socid],
    queryFn: async (): Promise<{ id: number; name: string }[]> => {
      return (await fapiGet<{ contacts: { id: number; name: string }[] }>('/comm/fapi/calendar.php', { action: 'contacts', socid: socid! })).contacts
    },
    enabled: !!socid && socid > 0,
  })
}

export interface EventDetail {
  id: number
  label: string
  description: string
  datepFormatted: string
  datefFormatted: string
  fullDayEvent: boolean
  percentage: number
  statusLabel: string
  typeLabel: string
  typeColor: string
  priority: number
  location: string
  busy: boolean
  projectTitle: string
  thirdpartyName: string
  contactName: string
  userOwner: string
  userAssigned: { id: number; name: string }[]
  url: string
}

interface RawEventDetail {
  id: number
  label: string
  description: string
  datep_formatted: string
  datef_formatted: string
  fulldayevent: number
  percentage: number
  status_label: string
  type_label: string
  type_color: string
  priority: number
  location: string
  transparency: number
  project_title: string
  thirdparty_name: string
  contact_name: string
  user_owner: string
  userassigned: { id: number; name: string }[]
  url: string
}

// api_action=getEventDetails&event_id=X: powers the in-app event detail view,
// so viewing an event stays inside the SPA.
export function useEventDetail(eventId: number | null) {
  return useQuery({
    queryKey: ['agenda', 'eventDetail', eventId],
    queryFn: async (): Promise<EventDetail> => {
      // comm/fapi/calendar.php?action=event&id= (entity-guarded; 404 for an unknown event)
      const e = (await fapiGet<{ event: RawEventDetail }>('/comm/fapi/calendar.php', { action: 'event', id: eventId! })).event
      return {
        id: e.id,
        label: e.label,
        description: e.description ?? '',
        datepFormatted: e.datep_formatted,
        datefFormatted: e.datef_formatted,
        fullDayEvent: !!e.fulldayevent,
        percentage: e.percentage,
        statusLabel: e.status_label,
        typeLabel: e.type_label,
        typeColor: e.type_color || '#397db9',
        priority: e.priority,
        location: e.location ?? '',
        busy: !!e.transparency,
        projectTitle: e.project_title ?? '',
        thirdpartyName: e.thirdparty_name ?? '',
        contactName: e.contact_name ?? '',
        userOwner: e.user_owner ?? '',
        userAssigned: e.userassigned ?? [],
        url: e.url,
      }
    },
    enabled: !!eventId,
  })
}

export interface CreateEventInput {
  actioncode: string
  label: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  fullday: boolean
  percent: number
  priority: number
  location: string
  note: string
  busy: boolean
  socid?: number
  contactIds?: number[]
  projectId?: number
  assignedUserIds?: number[]
  categoryIds?: number[]
  // Origin-record linkage (unchanged contract used by every existing
  // AddEventModal caller — CustomerDetail, ContractDetail, InvoiceDetail,
  // OrderDetail, QuotationDetail, PurchaseOrderDetail, ContactDetail).
  elementtype?: string
  fkElement?: number
}

interface RawCreateEventResponse {
  id?: number
}

function splitDate(date: string, time: string, fullday: boolean) {
  const [year, month, day] = date.split('-')
  const [hour, minute] = fullday ? ['0', '0'] : time.split(':')
  return { year, month, day, hour, minute }
}

// The classic createEvent — a genuine, secured
// (hasRight('agenda','myactions'|'allactions','create')) mutation that
// inserts a real llx_actioncomm row, with real support for every field in
// the rich Create Event form: type, label, full-day, separate start/end
// dates, status (percent), priority, location, description (note), busy
// (transparency), related company/contact/project, assigned users, and
// categories — confirmed by reading createEvent()'s own GETPOST list
// directly, not guessed. Not live-tested against this instance's database
// during this pass (mutation, requires per-instance approval per this
// session's standing rule).
export function useCreateEvent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateEventInput) => {
      const start = splitDate(input.startDate, input.startTime, input.fullday)
      const end = splitDate(input.endDate || input.startDate, input.endTime || input.startTime, input.fullday)
      const body = new URLSearchParams({
        actioncode: input.actioncode,
        label: input.label,
        fullday: input.fullday ? '1' : '0',
        apyear: start.year,
        apmonth: start.month,
        apday: start.day,
        aphour: start.hour,
        apmin: start.minute,
        p2year: end.year,
        p2month: end.month,
        p2day: end.day,
        p2hour: end.hour,
        p2min: end.minute,
        percentage: String(input.percent),
        priority: String(input.priority),
        location: input.location,
        note: input.note,
        transparency: input.busy ? '1' : '0',
      })
      if (input.socid) body.set('socid', String(input.socid))
      if (input.projectId) body.set('projectid', String(input.projectId))
      if (input.fkElement) body.set('fk_element', String(input.fkElement))
      if (input.elementtype) body.set('elementtype', input.elementtype)
      if (input.contactIds) for (const id of input.contactIds) body.append('socpeopleassigned[]', String(id))
      if (input.assignedUserIds) for (const id of input.assignedUserIds) body.append('assignedtouser[]', String(id))
      if (input.categoryIds) for (const id of input.categoryIds) body.append('categories[]', String(id))
      // POST comm/fapi/calendar.php?action=create (4 Dec 2026): the classic createEvent (ActionComm::create + categories, the same field
      // names); 201 {id, event}; 422 before any write. Compared with the classic create on whtest by the backend; not run on newecuenta.
      const d = await fapiPost<RawCreateEventResponse>('/comm/fapi/calendar.php', body, { action: 'create' })
      return d.id
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agenda', 'events'] })
    },
  })
}
