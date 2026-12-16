import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import type { HolidayRequestRow, HolidayStats } from './holiday.types'

// The leave list and its stat cards on holiday/fapi/list.php (12 Dec 2026). The earlier payroll/fapi/leave_list.php answers 404 on newecuenta
// since then, which put "Request failed with status code 404" on the page. Checked live on 12 Dec 2026 (GET only):
//   - the period is date_from / date_to (the answer's period echoes them; date_start / date_end are ignored);
//   - search_status takes 1..5 (or -1 for all; any other number is a 422 that says so);
//   - summary {employees, total, this_month, approved, cancelled_refused}, columns [{key, label}], options.statuses, pagination (200 a page).
// newecuenta holds no leave request (items: []), so the row shape is NOT verified on live data: the cells read the column keys the answer
// lists (ref, employee, validator, type_label, duration_days, date_debut, date_fin, date_create, date_update, status) and accept a person as
// a name string or a {firstname, lastname, login} object, and a status as its label or its 1..5 code (named from options.statuses).

type FapiPerson = string | { firstname?: string | null; lastname?: string | null; login?: string | null; name?: string | null } | null | undefined

export interface FapiLeaveItem {
  id: number | string
  ref?: string | null
  employee?: FapiPerson
  validator?: FapiPerson
  type_label?: string | null
  duration_days?: number | string | null
  date_debut?: string | null
  date_fin?: string | null
  date_create?: string | null
  date_update?: string | null
  status?: number | string | null
  status_label?: string | null
}
export interface FapiLeaveList {
  summary?: { employees?: number; total?: number; this_month?: number; approved?: number; cancelled_refused?: number }
  items?: FapiLeaveItem[]
  pagination?: { page: number; limit: number; total: number; pages: number }
  options?: { statuses?: Array<{ value: number; label: string; menu_label?: string }> }
}

const name = (u: FapiPerson): string => {
  if (!u) return ''
  if (typeof u === 'string') return u
  return u.name || [u.firstname, u.lastname].filter(Boolean).join(' ') || u.login || ''
}
// "2026-10-26" -> "10/26/2026"
const mdy = (iso: string | null | undefined) => {
  const [y, m, d] = (iso ?? '').slice(0, 10).split('-')
  return y && m && d ? `${m}/${d}/${y}` : ''
}
// "2026-10-23 10:15:00" -> "10/23/2026 10:15 AM" (the way the old table printed it)
export const mdyHm = (value: string | null | undefined) => {
  const m = (value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!m) return mdy(value)
  const h = Number(m[4])
  return `${m[2]}/${m[3]}/${m[1]} ${String(h % 12 || 12).padStart(2, '0')}:${m[5]} ${h >= 12 ? 'PM' : 'AM'}`
}

export const mapHolidayStats = (s: FapiLeaveList['summary']): HolidayStats => ({
  employees: Number(s?.employees) || 0,
  leaveRecords: Number(s?.total) || 0,
  thisMonth: Number(s?.this_month) || 0,
  approved: Number(s?.approved) || 0,
  cancelled: Number(s?.cancelled_refused) || 0,
})

export const mapLeaveItem = (r: FapiLeaveItem, statuses: NonNullable<FapiLeaveList['options']>['statuses'] = []): HolidayRequestRow => {
  const code = Number(r.status)
  const status = r.status_label || (Number.isInteger(code) && code > 0 ? (statuses.find((s) => s.value === code)?.label ?? String(r.status)) : String(r.status ?? ''))
  return {
    id: String(r.id),
    ref: r.ref ?? String(r.id),
    employeeName: name(r.employee),
    validatorName: name(r.validator),
    typeLabel: r.type_label ?? '',
    duration: r.duration_days == null ? '' : String(r.duration_days),
    startDate: mdy(r.date_debut),
    endDate: mdy(r.date_fin),
    createDate: mdyHm(r.date_create),
    updateDate: mdyHm(r.date_update),
    status,
  }
}

const LEAVE_LIST = '/holiday/fapi/list.php'

export const loadHolidayStats = async () => mapHolidayStats((await fapiGet<FapiLeaveList>(LEAVE_LIST, { limit: 1 })).summary)

export async function loadLeaveRequests(f: { from: string; to: string; status: string }): Promise<HolidayRequestRow[]> {
  const page = (n: number) =>
    fapiGet<FapiLeaveList>(LEAVE_LIST, { page: n, limit: 200, date_from: f.from || undefined, date_to: f.to || undefined, search_status: f.status || undefined })
  const first = await page(1)
  const rows = [...(first.items ?? [])]
  for (let n = 2; n <= Math.min(first.pagination?.pages ?? 1, 25); n++) rows.push(...((await page(n)).items ?? []))
  const statuses = first.options?.statuses ?? []
  return rows.map((r) => mapLeaveItem(r, statuses))
}

// ── Leave Request: holiday/fapi/leave.php (#393, Nov 2026) ───────────────────
// Replaces the legacy HTML scrape of holiday/card.php?action=create + api/user/leave-types.php.
// GET ?action=form: leave types, approvers, per-type balances, session/mode vocab, can_create.
// POST ?action=create: files a validated request via Holiday ORM (create + validate), hierarchy-gated,
// overlap-guarded, returning 422 for validation errors.

export interface LeaveFormOption {
  value: string
  label: string
}

export interface LeaveType {
  id: number
  code: string
  label: string
  balanceDays: number
}

export interface LeaveCreateForm {
  employees: LeaveFormOption[]
  types: LeaveFormOption[]
  approvers: LeaveFormOption[]
  canCreate: boolean
  leaveTypes: LeaveType[]
  defaultEmployeeId?: string
}

export type LeaveDayPortion = 'fullday' | 'morning' | 'afternoon'

export interface NewLeaveRequestInput {
  employeeId: string
  typeId: string
  mode: 'single' | 'multi'
  startDate: string // yyyy-mm-dd
  startSession: LeaveDayPortion
  endDate: string // yyyy-mm-dd, multi-day only
  endSession: LeaveDayPortion
  approverId: string
  description: string
}

export interface FapiUserRef {
  id?: number | string
  rowid?: number | string
  login?: string
  firstname?: string
  lastname?: string
  name?: string
  fullname?: string
  label?: string
  value?: string
}

export interface FapiLeaveTypeRef {
  id?: number | string
  rowid?: number | string
  code?: string
  label?: string
  name?: string
  balance?: number | string
  balance_days?: number | string
  nb_days?: number | string
  newByMonth?: number | string
}

export interface FapiLeaveFormData {
  can_create?: boolean
  types?: FapiLeaveTypeRef[]
  leave_types?: FapiLeaveTypeRef[]
  approvers?: FapiUserRef[]
  valideurs?: FapiUserRef[]
  balances?:
    | Record<string, number | string>
    | Array<{
        type_id?: number | string
        fk_type?: number | string
        id?: number | string
        code?: string
        days?: number | string | null
        balance?: number | string
        balance_days?: number | string
        nb_days?: number | string
      }>
  employees?: FapiUserRef[]
  users?: FapiUserRef[]
  target_user?: FapiUserRef
  user?: FapiUserRef
  session_vocab?: string[] | Array<{ value: string; label: string }>
  sessions?: string[] | Array<{ value: string; label: string }>
  mode_vocab?: string[] | Array<{ value: string; label: string }>
  modes?: string[] | Array<{ value: string; label: string }>
}

function formatUserLabel(u: FapiUserRef): string {
  if (u.label) return u.label
  if (u.fullname) return u.fullname
  if (u.name) return u.name
  const parts = [u.firstname, u.lastname].filter(Boolean).join(' ')
  return parts || u.login || String(u.id ?? u.rowid ?? '')
}

export function mapLeaveCreateForm(d: FapiLeaveFormData): LeaveCreateForm {
  const rawApprovers = d.approvers ?? d.valideurs ?? []
  const approvers: LeaveFormOption[] = rawApprovers.map((a) => ({
    value: String(a.value ?? a.id ?? a.rowid ?? ''),
    label: formatUserLabel(a),
  }))

  const balanceMap = new Map<string, number>()
  if (d.balances) {
    if (Array.isArray(d.balances)) {
      for (const b of d.balances) {
        const key = String(b.type_id ?? b.fk_type ?? b.id ?? b.code ?? '')
        const val = Number(b.days ?? b.balance ?? b.balance_days ?? b.nb_days ?? 0)
        if (key) balanceMap.set(key, val)
      }
    } else if (typeof d.balances === 'object') {
      for (const [key, val] of Object.entries(d.balances)) {
        balanceMap.set(String(key), Number(val) || 0)
      }
    }
  }

  const rawTypes = d.types ?? d.leave_types ?? []
  const types: LeaveFormOption[] = []
  const leaveTypes: LeaveType[] = []

  for (const t of rawTypes) {
    const id = Number(t.id ?? t.rowid ?? 0)
    const code = String(t.code ?? t.id ?? t.rowid ?? '')
    const label = String(t.label ?? t.name ?? code)
    const valFromType = t.balance ?? t.balance_days ?? t.nb_days
    const balanceDays =
      valFromType !== undefined
        ? Number(valFromType) || 0
        : balanceMap.get(String(id)) ?? balanceMap.get(code) ?? (t.newByMonth ? Math.round(Number(t.newByMonth) * 12) : 0)

    types.push({ value: String(id), label })
    leaveTypes.push({
      id,
      code: code || String(id),
      label,
      balanceDays,
    })
  }

  const rawEmployees = d.employees ?? d.users ?? []
  const employees: LeaveFormOption[] = rawEmployees.map((e) => ({
    value: String(e.value ?? e.id ?? e.rowid ?? ''),
    label: formatUserLabel(e),
  }))

  const target = d.target_user ?? d.user
  let defaultEmployeeId: string | undefined = target ? String(target.id ?? target.rowid ?? '') : undefined

  if (target) {
    const targetIdStr = String(target.id ?? target.rowid ?? '')
    if (targetIdStr && !employees.some((e) => e.value === targetIdStr)) {
      employees.unshift({ value: targetIdStr, label: formatUserLabel(target) })
    }
  }

  if (!defaultEmployeeId && employees.length > 0) {
    defaultEmployeeId = employees[0].value
  }

  return {
    employees,
    types,
    approvers,
    canCreate: d.can_create !== false,
    leaveTypes,
    defaultEmployeeId,
  }
}

export const loadLeaveCreateForm = async (): Promise<LeaveCreateForm> => {
  const d = await fapiGet<FapiLeaveFormData>('/holiday/fapi/leave.php', { action: 'form' })
  return mapLeaveCreateForm(d)
}

// The body of holiday/fapi/leave.php?action=create as the API reference documents it (#393, 10 Nov 2026):
// {fuserid?, type, valideur, description?, leave_mode: single|range, date_debut, date_fin?, start_session_type, end_session_type?}, sessions full|morning|afternoon.
const SESSION_CODE: Record<LeaveDayPortion, string> = { fullday: 'full', morning: 'morning', afternoon: 'afternoon' }

export function leaveCreateBody(input: NewLeaveRequestInput) {
  const range = input.mode === 'multi'
  return {
    ...(input.employeeId ? { fuserid: Number(input.employeeId) } : {}),
    type: Number(input.typeId),
    valideur: Number(input.approverId),
    ...(input.description.trim() ? { description: input.description.trim() } : {}),
    leave_mode: range ? 'range' : 'single',
    date_debut: input.startDate,
    ...(range ? { date_fin: input.endDate } : {}),
    start_session_type: SESSION_CODE[input.startSession],
    ...(range ? { end_session_type: SESSION_CODE[input.endSession] } : {}),
  }
}

export const createLeaveRequestFapi = async (input: NewLeaveRequestInput): Promise<string> => {
  const res = await fapiPost<{ id?: number | string; holiday_id?: number | string; ref?: string }>(
    '/holiday/fapi/leave.php',
    leaveCreateBody(input),
    { action: 'create' },
  )
  const id = res?.id ?? res?.holiday_id
  return id ? String(id) : ''
}
