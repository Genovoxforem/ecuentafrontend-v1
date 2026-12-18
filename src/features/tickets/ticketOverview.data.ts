import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadTicketsPage, type TicketListFilters, type TicketRow } from './tickets.queries'

// The live ticket app (ticket/app.php, 17 Dec 2026) reads its cards, dashboard and statistics from ticket/app/api/app_dashboard.php and app_list.php,
// which answer the classic browser session only: the API key gets the sign-in page, and there is no ticket/fapi twin (404). So the figures here are
// worked out from the rows of ticket/fapi/ticket_list.php (every ticket in one read, length -1), by the rules the live screens print: "open" is every
// status but solved and cancelled, "overdue" is open longer than the SLA hours, "unread late" is unread longer than the read hours.
// newecuenta holds no ticket, so none of these figures could be compared with the live ones on real rows.

export const OPEN_CODES = [0, 1, 2, 3, 5, 7]
export const CLOSED_CODES = [8, 9]
export const isOpen = (t: TicketRow) => OPEN_CODES.includes(t.statusCode)
export const isClosed = (t: TicketRow) => CLOSED_CODES.includes(t.statusCode)

export interface TicketSla {
  hours: number
  readHours: number
}
// the live app's own defaults when TICKET_APP_SLA_HOURS / TICKET_APP_SLA_READ_HOURS are not set (its Settings tab prints them)
export const DEFAULT_SLA: TicketSla = { hours: 72, readHours: 24 }

// The API's dates are the server's UTC "Y-m-d H:i", as tickets.queries.ts keeps them.
export function ticketTime(v: string): number | null {
  if (!v) return null
  const t = Date.parse(`${v.replace(' ', 'T')}Z`)
  return Number.isNaN(t) ? null : t
}

export function ageHours(t: TicketRow, now = Date.now()): number {
  const created = ticketTime(t.dateCreate)
  return created === null ? 0 : (now - created) / 3_600_000
}

export function ageText(hours: number): string {
  if (hours < 1) return '< 1 h'
  return hours < 48 ? `${Math.floor(hours)} h` : `${Math.floor(hours / 24)} d`
}

export const isOverdue = (t: TicketRow, sla: TicketSla, now = Date.now()) => isOpen(t) && ageHours(t, now) > sla.hours
export const isUnreadLate = (t: TicketRow, sla: TicketSla, now = Date.now()) => t.statusCode === 0 && ageHours(t, now) > sla.readHours

export function countTickets(rows: TicketRow[], sla: TicketSla, now = Date.now()) {
  const byStatus: Record<number, number> = {}
  for (const t of rows) byStatus[t.statusCode] = (byStatus[t.statusCode] ?? 0) + 1
  const open = rows.filter(isOpen)
  return {
    total: rows.length,
    open: open.length,
    unread: byStatus[0] ?? 0,
    unreadLate: rows.filter((t) => isUnreadLate(t, sla, now)).length,
    overdue: open.filter((t) => isOverdue(t, sla, now)).length,
    unassigned: open.filter((t) => !t.assignedTo).length,
    solved: byStatus[8] ?? 0,
    abandoned: byStatus[9] ?? 0,
    byStatus,
  }
}

const AGE_BUCKETS = [
  { label: '< 1 Day', below: 24 },
  { label: '1–3 Days', below: 72 },
  { label: '3–7 Days', below: 168 },
  { label: '7–30 Days', below: 720 },
  { label: '> 30 Days', below: Infinity },
]

export function ageBuckets(rows: TicketRow[], now = Date.now()): Array<{ label: string; count: number }> {
  const counts = AGE_BUCKETS.map((b) => ({ label: b.label, count: 0 }))
  for (const t of rows.filter(isOpen)) counts[AGE_BUCKETS.findIndex((b) => ageHours(t, now) < b.below)].count += 1
  return counts
}

export function workload(rows: TicketRow[], sla: TicketSla, now = Date.now()) {
  const by = new Map<string, { id: string | null; name: string; open: number; overdue: number }>()
  for (const t of rows.filter(isOpen)) {
    const key = t.assignedToUserId ?? ''
    const row = by.get(key) ?? { id: t.assignedToUserId, name: t.assignedTo || 'Unassigned', open: 0, overdue: 0 }
    row.open += 1
    if (isOverdue(t, sla, now)) row.overdue += 1
    by.set(key, row)
  }
  return [...by.values()].sort((a, b) => b.open - a.open)
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const yearOf = (v: string) => {
  const t = ticketTime(v)
  return t === null ? null : new Date(t).getFullYear()
}

export function byMonth(rows: TicketRow[], year: number): Array<{ label: string; created: number; closed: number }> {
  const out = MONTHS.map((label) => ({ label, created: 0, closed: 0 }))
  for (const t of rows) {
    const created = ticketTime(t.dateCreate)
    if (created !== null && new Date(created).getFullYear() === year) out[new Date(created).getMonth()].created += 1
    const closed = ticketTime(t.dateClose)
    if (closed !== null && new Date(closed).getFullYear() === year) out[new Date(closed).getMonth()].closed += 1
  }
  return out
}

const resolutionHours = (t: TicketRow) => {
  const from = ticketTime(t.dateCreate)
  const to = ticketTime(t.dateClose)
  return from === null || to === null ? null : (to - from) / 3_600_000
}

export function averageResolutionHours(rows: TicketRow[]): number | null {
  const hours = rows.map(resolutionHours).filter((h): h is number => h !== null)
  return hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null
}

export function byYear(rows: TicketRow[]) {
  const by = new Map<number, TicketRow[]>()
  for (const t of rows) {
    const year = yearOf(t.dateCreate)
    if (year !== null) by.set(year, [...(by.get(year) ?? []), t])
  }
  return [...by.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, list]) => ({ year, tickets: list.length, closed: list.filter(isClosed).length, avgHours: averageResolutionHours(list.filter(isClosed)) }))
}

export function byType(rows: TicketRow[]): Array<{ label: string; count: number }> {
  const by = new Map<string, number>()
  for (const t of rows) if (t.type) by.set(t.type, (by.get(t.type) ?? 0) + 1)
  return [...by.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)
}

// Tickets created, and closed, in the last `days` days.
export function lastDays(rows: TicketRow[], days: number, now = Date.now()) {
  const since = now - days * 86_400_000
  const after = (v: string) => (ticketTime(v) ?? -Infinity) >= since
  return { created: rows.filter((t) => after(t.dateCreate)).length, closed: rows.filter((t) => after(t.dateClose)).length }
}

// Every ticket that matches the filters, whatever its status.
export function useAllTickets(filters: Omit<TicketListFilters, 'status' | 'sortField' | 'sortOrder'>, refetchMs?: number) {
  return useQuery({
    queryKey: ['tickets', 'all-rows', filters],
    queryFn: async ({ signal }) => (await loadTicketsPage({ ...filters, status: '-1' }, 0, -1, signal)).rows,
    placeholderData: (prev) => prev,
    staleTime: 1000 * 30,
    refetchInterval: refetchMs || false,
  })
}

// The module's settings as the live Settings tab lists them, from core/fapi/constants.php (admin only). A constant that was never set is off.
export interface TicketConfig {
  autoRead: boolean
  autoAssign: number
  onHold: boolean
  assignedOnly: boolean
  contractHardLink: boolean
  publicInterface: boolean
  uploadKb: number
  sla: TicketSla
}

const CONFIG_NAMES = [
  'TICKET_AUTO_READ_WHEN_CREATED_FROM_BACKEND',
  'TICKET_AUTO_ASSIGN_USER_CREATE',
  'TICKET_INCLUDE_SUSPENDED_STATUS',
  'TICKET_LIMIT_VIEW_ASSIGNED_ONLY',
  'TICKET_LINK_TO_CONTRACT_WITH_HARDLINK',
  'TICKET_ENABLE_PUBLIC_INTERFACE',
  'MAIN_UPLOAD_DOC',
  'TICKET_APP_SLA_HOURS',
  'TICKET_APP_SLA_READ_HOURS',
]

export function mapTicketConfig(values: Record<string, string | null>): TicketConfig {
  const n = (name: string) => Number(values[name] ?? 0) || 0
  return {
    autoRead: n(CONFIG_NAMES[0]) > 0,
    autoAssign: n(CONFIG_NAMES[1]),
    onHold: n(CONFIG_NAMES[2]) > 0,
    assignedOnly: n(CONFIG_NAMES[3]) > 0,
    contractHardLink: n(CONFIG_NAMES[4]) > 0,
    publicInterface: n(CONFIG_NAMES[5]) > 0,
    uploadKb: n('MAIN_UPLOAD_DOC'),
    sla: { hours: n('TICKET_APP_SLA_HOURS') || DEFAULT_SLA.hours, readHours: n('TICKET_APP_SLA_READ_HOURS') || DEFAULT_SLA.readHours },
  }
}

export function useTicketConfig() {
  return useQuery({
    queryKey: ['tickets', 'config'],
    queryFn: async () => mapTicketConfig((await fapiGet<{ values: Record<string, string | null> }>('/core/fapi/constants.php', { names: CONFIG_NAMES.join(',') })).values),
    staleTime: 1000 * 60 * 10,
    retry: false,
  })
}
