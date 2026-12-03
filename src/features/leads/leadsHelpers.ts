import { ROUTES } from '../../routes'
import type { Activity, ActivityKind, LeadRights } from './leadsModels'
import type { LeadsConfig } from './leadsService'

// Plain helpers of the Lead Management pages (no components, so the .tsx files only export components).

export const leadPath = (id: number | string, tab?: string) => `${ROUTES.leadDetail.replace(':id', String(id))}${tab && tab !== 'overview' ? `/${tab}` : ''}`
export const dealPath = (id: number | string, tab?: string) => `${ROUTES.dealDetail.replace(':id', String(id))}${tab && tab !== 'overview' ? `/${tab}` : ''}`
export const customerPath = (socId: number | string) => ROUTES.customerDetail.replace(':id', String(socId))
export const quotationPath = (id: number | string) => ROUTES.quotationDetail.replace(':id', String(id))
export const originPath = (origin: string, id: number) => (origin === 'deal' ? dealPath(id) : leadPath(id))

// The rights the classic page prints for this user (window.ACWS.rights); none known yet = show nothing that writes.
export function rightsOf(cfg: LeadsConfig | undefined): LeadRights {
  const r = cfg?.rights ?? {}
  return {
    write: !!r.write,
    delete: !!r.delete,
    convert: !!r.convert,
    assign: !!r.assign,
    import: !!r.import,
    export: !!r.export,
    settings: !!r.settings,
  }
}

// K.money of acws-core.js: two decimals with the thousand separator.
export function money(v: number | string | null | undefined): string {
  const n = Number(v) || 0
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function int(v: number | string | null | undefined): string {
  return (Number(v) || 0).toLocaleString('en-US')
}

// K.fmtDate: the company date format of this install is mm/dd/yyyy (window.ACWS.dateFormat "mm/dd/yy").
export function fmtDate(s: string | null | undefined): string {
  if (!s) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s))
  return m ? `${m[2]}/${m[3]}/${m[1]}` : ''
}

// LDUI.fmtDt: the date, then the time unless it is midnight.
export function fmtDt(s: string | null | undefined): string {
  if (!s) return ''
  const d = fmtDate(s)
  const t = String(s).slice(11, 16)
  return d + (t && t !== '00:00' ? ` ${t}` : '')
}

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function today(offsetDays = 0): string {
  return ymd(new Date(Date.now() + offsetDays * 86400000))
}

export function nowTime(): string {
  return new Date().toTimeString().slice(0, 5)
}

export function daysSince(s: string | null | undefined): number {
  if (!s) return 0
  const t = new Date(String(s).replace(' ', 'T')).getTime()
  return Number.isNaN(t) ? 0 : Math.max(0, Math.round((Date.now() - t) / 86400000))
}

export function initials(name: string | null | undefined): string {
  if (!name) return ''
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase()
}

// A phone number as wa.me wants it (digits only); the classic page offers WhatsApp from 9 digits up.
export function waDigits(phone: string | null | undefined): string {
  return (phone ?? '').replace(/\D+/g, '')
}

// Score colour of leads-common.js scoreBadge: 60+ green, 30+ amber, else grey.
export function scoreColor(score: number): string {
  return score >= 60 ? '#16a34a' : score >= 30 ? '#d97706' : '#6b7280'
}

export const KIND_COLOR: Record<string, string> = {
  call: '#0ea5e9',
  meeting: '#f59e0b',
  task: '#14b8a6',
  email: '#6366f1',
  whatsapp: '#16a34a',
  note: '#6b7280',
  status: '#3b82f6',
  system: '#94a3b8',
}

export const ACTIVITY_STATUS: Record<string, [string, string]> = {
  open: ['Open', '#2563eb'],
  in_progress: ['In progress', '#7c3aed'],
  waiting: ['Waiting', '#b45309'],
  done: ['Completed', '#15803d'],
  cancelled: ['Cancelled', '#64748b'],
}

export const OPEN_STATUSES = ['open', 'in_progress', 'waiting']
export const isOpenActivity = (a: Activity) => OPEN_STATUSES.includes(a.status)

export const DURATION_OPTIONS: Array<[string, string]> = [
  ['15', '15 min'],
  ['30', '30 min'],
  ['45', '45 min'],
  ['60', '1 hour'],
  ['90', '1.5 hours'],
  ['120', '2 hours'],
  ['180', '3 hours'],
  ['240', 'Half day'],
]

export const REMINDER_OPTIONS: Array<[string, string]> = [
  ['', 'No reminder'],
  ['0', 'At start time'],
  ['5', '5 min before'],
  ['10', '10 min before'],
  ['15', '15 min before'],
  ['30', '30 min before'],
  ['60', '1 hour before'],
  ['120', '2 hours before'],
  ['1440', '1 day before'],
]

// The subtype a new activity of each kind starts with (LDUI.openActivity).
export const START_SUBTYPE: Record<string, string> = { call: 'call_out', meeting: 'meeting', task: 'task', email: 'email', whatsapp: 'whatsapp', note: 'note' }

export const KIND_GROUP_LABEL: Record<string, string> = { call: 'Calls', meeting: 'Meetings', task: 'Tasks', email: 'Email', whatsapp: 'WhatsApp', note: 'Notes' }

export function kindOfSubtype(types: Array<{ code: string; kind: ActivityKind }>, code: string): ActivityKind {
  return types.find((t) => t.code === code)?.kind ?? 'note'
}

export function labelOf(list: Array<{ id: string | number; label: string }> | undefined, id: string | number | null | undefined): string {
  if (id === null || id === undefined || id === '') return ''
  return list?.find((o) => String(o.id) === String(id))?.label ?? String(id)
}

// Monday-first weeks, as the classic calendar draws them.
export function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  return x
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
