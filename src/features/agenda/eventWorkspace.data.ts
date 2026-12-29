import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { useAgendaFilterOptions } from './calendarApi.queries'
import { useCustomerOptions, useVendorOptions } from '../customers/customerOptions'

// The live Event Workspace (comm/action/workspace/index.php, newecuenta 29 Dec 2026): Recent events (#/), the full list (#/list) and New
// event (#/new). Live reads the session-only comm/action/api/{events,list,meta}.php; the app reads the key-authenticated
// comm/fapi/calendar.php action=list (every llx_actioncomm row; `user=` keeps one assigned user's events, `type=` one type code) and
// action=filters (user and third-party names), and creates through action=create.

// Live meta.php type names (Dolibarr's translated ones) in live's order; calendar.php answers the raw c_actioncomm names
// ("Rendez-vous", "Other (automatically inserted events)") instead.
export const LIVE_TYPES: { code: string; label: string }[] = [
  { code: 'AC_RDV', label: 'Meetings' },
  { code: 'AC_TEL', label: 'Phone call' },
  { code: 'AC_INT', label: 'Intervention on site' },
  { code: 'AC_OTH', label: 'Other' },
  { code: 'AC_OTH_AUTO', label: 'Automatically inserted events' },
  { code: 'AC_EO_ONLINEBOOTH', label: 'Online/Virtual booth' },
  { code: 'AC_EO_INDOORBOOTH', label: 'Indoor booth' },
  { code: 'AC_EO_ONLINECONF', label: 'Online/Virtual conference' },
  { code: 'AC_EO_INDOORCONF', label: 'Indoor conference' },
]
const TYPE_LABEL = new Map(LIVE_TYPES.map((t) => [t.code, t.label]))
export const DEFAULT_TYPE = 'AC_OTH'

// Live New event "Status" (meta.php statuses) and the list's filter options (evws-list.js).
export const FORM_STATUSES = [
  { v: '-1', l: 'Not applicable' },
  { v: '0', l: 'To do' },
  { v: '50', l: 'In process' },
  { v: '100', l: 'Complete' },
]
export const LIST_STATUSES = [
  { v: '', l: 'Any status' },
  { v: 'todo', l: 'To do (not done)' },
  { v: 'done', l: 'Done' },
  { v: '0', l: 'Not started' },
  { v: '50', l: 'In progress' },
  { v: 'na', l: 'Not applicable' },
]
export const LIST_TYPES_EXTRA = [
  { v: '', l: 'All types' },
  { v: 'AC_NON_AUTO', l: 'Manual events only' },
  { v: 'AC_ALL_AUTO', l: 'Automatic events only' },
]
export const WHOSE = [
  { v: '', l: 'Everyone' },
  { v: 'mine', l: 'Mine' },
  { v: 'others', l: 'Others (not mine)' },
]
export const LIST_LIMITS = [10, 25, 50, 100, 250]

export interface WsEvent {
  id: number
  ref: string
  label: string
  note: string
  /** epoch seconds */
  start: number
  end: number | null
  fullday: boolean
  percentage: number
  typeCode: string
  typeLabel: string
  location: string
  socid: number
  thirdparty: string
  projectId: number
  ownerId: number
  owner: string
}

interface RawItem {
  id: number
  label: string | null
  description: string | null
  datep: number | null
  datef: number | null
  fulldayevent: number
  percentage: number | null
  type_code: string | null
  type_label: string | null
  location: string | null
  fk_soc: number | null
  fk_project: number | null
  fk_user_action: number | null
}

const pad = (n: number) => String(n).padStart(2, '0')
// Live shows dd/mm/yyyy and a 24-hour time in the browser's own zone.
export function wsDate(sec: number | null): string {
  if (!sec) return ''
  const d = new Date(sec * 1000)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}
export function wsTime(sec: number | null): string {
  if (!sec) return ''
  const d = new Date(sec * 1000)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
/** a list cell: the date, plus the time unless the event is all-day */
export function wsDateTime(sec: number | null, fullday: boolean): string {
  if (!sec) return ''
  return wsDate(sec) + (fullday ? '' : ` ${wsTime(sec)}`)
}
/** live Recent events "When": start → end time (same day) or start → end date-time, "(all day)" for a full-day event */
export function wsWhen(e: Pick<WsEvent, 'start' | 'end' | 'fullday'>): string {
  if (!e.start) return '—'
  const a = wsDateTime(e.start, e.fullday)
  if (!e.end) return a
  const b = wsDate(e.end) === wsDate(e.start) ? (e.fullday ? '' : wsTime(e.end)) : wsDateTime(e.end, e.fullday)
  return a + (b ? ` → ${b}` : '') + (e.fullday ? ' (all day)' : '')
}
/** live status badge: N/A, To do, Done, In progress N% */
export function wsStatus(p: number): { text: string; tone: 'neutral' | 'warn' | 'ok' | 'info' } {
  if (p < 0) return { text: 'N/A', tone: 'neutral' }
  if (p === 0) return { text: 'To do', tone: 'warn' }
  if (p >= 100) return { text: 'Done', tone: 'ok' }
  return { text: `In progress ${p}%`, tone: 'info' }
}

// Live orders both lists by start date, newest first, then by id, newest first (checked against all 27 pages of live Recent events).
export function byStartDesc(a: WsEvent, b: WsEvent) {
  return b.start - a.start || b.id - a.id
}

export function mapEvent(r: RawItem, users: Map<number, string>, socs: Map<number, string>): WsEvent {
  const typeCode = r.type_code ?? ''
  return {
    id: r.id,
    ref: String(r.id),
    label: r.label ?? '',
    note: r.description ?? '',
    start: r.datep ?? 0,
    end: r.datef ?? null,
    fullday: !!r.fulldayevent,
    percentage: r.percentage ?? -1,
    typeCode,
    typeLabel: TYPE_LABEL.get(typeCode) ?? r.type_label ?? typeCode,
    location: r.location ?? '',
    socid: r.fk_soc ?? 0,
    thirdparty: r.fk_soc ? (socs.get(r.fk_soc) ?? '') : '',
    projectId: r.fk_project ?? 0,
    ownerId: r.fk_user_action ?? 0,
    // the filters API pads the name with two spaces ("Voxforem  Admin"); live shows one
    owner: (users.get(r.fk_user_action ?? 0) ?? '').replace(/\s+/g, ' ').trim(),
  }
}

/** user and third-party names, and the pickers' option lists */
export function useWorkspaceLookups() {
  const { data: options } = useAgendaFilterOptions()
  const { data: customers } = useCustomerOptions()
  const { data: vendors } = useVendorOptions()
  return useMemo(() => {
    const users = new Map<number, string>((options?.users ?? []).map((u) => [u.id, u.name.replace(/\s+/g, ' ').trim()]))
    const socs = new Map<number, string>()
    for (const t of options?.thirdparties ?? []) socs.set(t.id, t.name)
    for (const c of [...(customers ?? []), ...(vendors ?? [])]) if (!socs.has(Number(c.id))) socs.set(Number(c.id), c.name)
    const socOptions = [...socs].map(([id, name]) => ({ value: String(id), label: name })).sort((a, b) => a.label.localeCompare(b.label))
    return { options, users, socs, socOptions }
  }, [options, customers, vendors])
}

/** every event, or only those assigned to one user (`user` > 0), newest first */
export function useWorkspaceEvents(user: number) {
  const { users, socs } = useWorkspaceLookups()
  const q = useQuery({
    queryKey: ['agenda', 'workspace', user],
    queryFn: async () => {
      const d = await fapiGet<{ items?: RawItem[] }>('/comm/fapi/calendar.php', {
        action: 'list',
        start: '1970-01-01',
        end: '2099-12-31',
        user: user > 0 ? user : undefined,
      })
      return d.items ?? []
    },
    staleTime: 30_000,
  })
  const rows = useMemo(() => q.data?.map((r) => mapEvent(r, users, socs)).sort(byStartDesc), [q.data, users, socs])
  return { ...q, rows }
}

export interface ListFilters {
  q: string
  status: string
  filter: string
  /** '' = Default (me), '-1' = All users, else a user id */
  user: string
  usergroup: string
  type: string
  socid: string
  projectid: string
  ds_from: string
  ds_to: string
  de_from: string
  de_to: string
  ref: string
  note: string
}
export const EMPTY_LIST_FILTERS: ListFilters = { q: '', status: '', filter: '', user: '', usergroup: '', type: '', socid: '', projectid: '', ds_from: '', ds_to: '', de_from: '', de_to: '', ref: '', note: '' }

/** the yyyy-mm-dd day of an epoch, in the browser's zone (the date inputs' format) */
function isoDay(sec: number | null) {
  if (!sec) return ''
  const d = new Date(sec * 1000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** the list's filters other than the assigned user, which the API applies */
export function matchesListFilters(e: WsEvent, f: ListFilters, meId: number): boolean {
  const p = e.percentage
  if (f.status === 'todo' && !(p >= 0 && p < 100)) return false
  if (f.status === 'done' && p < 100) return false
  if (f.status === '0' && p !== 0) return false
  if (f.status === '50' && !(p > 0 && p < 100)) return false
  if (f.status === 'na' && p >= 0) return false
  if (f.filter === 'mine' && e.ownerId !== meId) return false
  if (f.filter === 'others' && e.ownerId === meId) return false
  if (f.type === 'AC_NON_AUTO' && /_AUTO$/.test(e.typeCode)) return false
  if (f.type === 'AC_ALL_AUTO' && !/_AUTO$/.test(e.typeCode)) return false
  if (f.type && !/^AC_(NON|ALL)_AUTO$/.test(f.type) && e.typeCode !== f.type) return false
  if (f.socid && String(e.socid) !== f.socid) return false
  if (f.projectid && String(e.projectId) !== f.projectid) return false
  const ds = isoDay(e.start)
  const de = isoDay(e.end)
  if (f.ds_from && ds < f.ds_from) return false
  if (f.ds_to && ds > f.ds_to) return false
  if (f.de_from && (!de || de < f.de_from)) return false
  if (f.de_to && (!de || de > f.de_to)) return false
  if (f.ref && !e.ref.includes(f.ref.trim())) return false
  if (f.note && !e.note.toLowerCase().includes(f.note.trim().toLowerCase())) return false
  const q = f.q.trim().toLowerCase()
  if (q && !`${e.label} ${e.location} ${e.thirdparty}`.toLowerCase().includes(q)) return false
  return true
}

/** the assigned user the API is asked for: Default (me) → me, All users → none */
export function apiUser(f: ListFilters, meId: number): number {
  if (f.user === '-1') return 0
  if (f.user) return Number(f.user) || 0
  return meId
}

/** the list's CSV: its columns, in the shown order */
export function listCsv(rows: WsEvent[]): string {
  const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const head = ['Ref', 'Owner', 'Type', 'Title', 'Start', 'End', 'Third party', 'Status']
  const body = rows.map((e) => [e.ref, e.owner, e.typeLabel, e.label, wsDateTime(e.start, e.fullday), wsDateTime(e.end, e.fullday), e.thirdparty, wsStatus(e.percentage).text])
  return '\ufeff' + [head, ...body].map((r) => r.map(cell).join(',')).join('\r\n')
}

/** live nowIso: now (+ minutes), rounded up to the next quarter hour, as yyyy-mm-dd and HH:MM */
export function quarterHour(addMin: number, now = Date.now()): { date: string; time: string } {
  const d = new Date(now + addMin * 60000)
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0)
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}
