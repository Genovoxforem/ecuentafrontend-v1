import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ReportTable } from '../../shared/legacyReportTableParser'

// custom/reports/fapi/activity_log.php (API #391, key-authenticated, read-only, ADMIN ONLY), read live on newecuenta on 10 Nov 2026. It replaces the
// classic Activity Log (custom/reports/log_report.php) and its byte-identical twin Online Transaction Log (transaction_report.php): one row per
// login session of llx_active_log.
//   ?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&user=ID&page&limit(<=200)   a text that is not a date answers 400
// -> { period, items [{ id, user {id, name}, login (epoch s), logout (epoch s | null), ip, browser (the geolocation text the classic page prints under
//      "Browser Address"), description ("chrome 156.0.0.0 :: login", lower case; the classic page capitalises it), created {employees, third_parties,
//      purchase_orders, purchase_invoices, contracts, sales_orders, sales_invoices, expense_reports} }], totals {sessions, ...same counts}, pagination }
// Nov 2026: 326 sessions through the API against 322 on the classic page when it was read a little earlier (each sign-in adds one).
// The classic columns Subject Type and Note are not in the answer and are not shown. The classic times are UTC, like the epoch seconds here.

export interface ActivityCreated {
  employees: number
  third_parties: number
  purchase_orders: number
  purchase_invoices: number
  contracts: number
  sales_orders: number
  sales_invoices: number
  expense_reports: number
}

export interface ActivitySession {
  id: number
  user: { id: number; name: string } | null
  login: number | null
  logout: number | null
  ip: string | null
  browser: string | null
  description: string | null
  created: ActivityCreated
  // since fapi round 15 (17 Dec 2026): the login name, the entity and the live per-user "Docs Created" totals
  login_name?: string | null
  entity?: number | null
  created_by_user?: { users?: number; customers?: number; supplier_invoices?: number; orders?: number; invoices?: number } | null
}

export interface ActivityLog {
  items: ActivitySession[]
  totals: ActivityCreated & { sessions: number }
}

interface ActivityAnswer {
  items: ActivitySession[]
  totals: ActivityLog['totals']
  pagination?: { page?: number; pages?: number; total?: number }
  options?: { users?: Array<{ id: number; login?: string; name?: string }> } | null
}

// BUG-262 (28 Dec 2026, night 11): the live page (custom/reports/log_report.php, read 28 Dec 2026) asks its server for ONE page of 50 sessions at a time
// (?ajax=1&page&perpage=50&user_id&from&to&q), with Previous / Next under the table, and its search (q, 0.3 s after typing stops) matches the user only:
// GET-checked 28 Dec on newecuenta, live and activity_log.php's q give the same counts (q=Vox 4,496 / 4,507 a few logins apart, q=10.10, login or chrome 0).
// The app used to read every page (up to 25 pages of 200, so 5,000 sessions at most; newecuenta has 4,515) and search in the browser; now one call a page.
// created=0: the per-session counts are skipped (the table does not print them; Docs Created is created_by_user, still in the answer).
export const ACTIVITY_PER_PAGE = 50

export interface ActivityFilter {
  from: string
  to: string
  user: string
  q: string
}

export interface ActivityPage {
  items: ActivitySession[]
  total: number
  page: number
  pages: number
}

const params = (f: ActivityFilter) => ({ date_from: f.from || undefined, date_to: f.to || undefined, user: f.user || undefined, q: f.q.trim() || undefined })

export async function loadActivityPage(f: ActivityFilter, page: number, limit = ACTIVITY_PER_PAGE): Promise<ActivityPage> {
  const d = await fapiGet<ActivityAnswer>('/custom/reports/fapi/activity_log.php', { ...params(f), page, limit, created: 0 })
  const items = d.items ?? []
  return { items, total: d.pagination?.total ?? d.totals?.sessions ?? items.length, page: d.pagination?.page ?? page, pages: Math.max(1, d.pagination?.pages ?? 1) }
}

export function useActivityPage(f: ActivityFilter, page: number, per = ACTIVITY_PER_PAGE) {
  return useQuery({ queryKey: ['reports', 'activityLog', f, page, per], queryFn: () => loadActivityPage(f, page, per), staleTime: 60_000, retry: false, placeholderData: keepPreviousData })
}

// The live User select lists every user (its answer's `users`); activity_log.php gives the same list with options=1 (6 users on newecuenta, 28 Dec 2026,
// E2E5 included, which core/fapi/users.php leaves out). Live prints name, else login.
export async function loadActivityUsers(): Promise<Array<{ id: number; name: string }>> {
  const d = await fapiGet<ActivityAnswer>('/custom/reports/fapi/activity_log.php', { page: 1, limit: 1, created: 0, options: 1 })
  return (d.options?.users ?? []).map((u) => ({ id: u.id, name: u.name || u.login || String(u.id) }))
}

export function useActivityUsers() {
  return useQuery({ queryKey: ['reports', 'activityLog', 'users'], queryFn: loadActivityUsers, staleTime: 10 * 60_000, retry: false })
}

// The export: every page of the filter in force, 200 a call (the API's most), up to 10,000 rows like the live export (100 calls of 100).
export async function loadActivityAll(f: ActivityFilter): Promise<ActivitySession[]> {
  const first = await loadActivityPage(f, 1, 200)
  const pages = Math.min(first.pages, 50)
  const rest = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => loadActivityPage(f, i + 2, 200)))
  return [...first.items, ...rest.flatMap((r) => r.items)]
}

const pad = (n: number) => String(n).padStart(2, '0')

// "2026-11-10 05:20:38" (UTC) for an epoch-second time; empty when there is none.
export function utcDateTime(seconds: number | null | undefined): string {
  if (!seconds) return ''
  const d = new Date(seconds * 1000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}

const CREATED_LABEL: Array<[keyof ActivityCreated, string]> = [
  ['employees', 'employees'],
  ['third_parties', 'third parties'],
  ['purchase_orders', 'purchase orders'],
  ['purchase_invoices', 'purchase invoices'],
  ['contracts', 'contracts'],
  ['sales_orders', 'sales orders'],
  ['sales_invoices', 'sales invoices'],
  ['expense_reports', 'expense reports'],
]

// "2 sales invoices, 1 contract" for what the user created during the session; empty when nothing was.
export function createdSummary(c: ActivityCreated): string {
  return CREATED_LABEL.filter(([k]) => (c[k] ?? 0) > 0)
    .map(([k, label]) => `${c[k]} ${c[k] === 1 ? label.replace(/s$/, '').replace('third partie', 'third party') : label}`)
    .join(', ')
}

// The live Activity Log (custom/reports/log_report.php, redesigned, read 14 Dec 2026) shows Date | User | Login | IP | Details | Docs Created, Details being
// "Entity: 1 · Browser: {...}" and Docs Created "Users 4, Customers 4, Orders 1, Invoices 130" (per user, the same on every row of that user). Since fapi round 15
// (17 Dec 2026) the answer has login_name, entity and created_by_user {users, customers, supplier_invoices, orders, invoices} (BUG-243). Supplier invoices has no word
// on the live row I saw (it showed none), so it is printed only when above 0 and its label is NOT verified.
const DOCS_BY_USER: Array<[keyof NonNullable<ActivitySession['created_by_user']>, string]> = [
  ['users', 'Users'],
  ['customers', 'Customers'],
  ['supplier_invoices', 'Supplier invoices'],
  ['orders', 'Orders'],
  ['invoices', 'Invoices'],
]
export function docsCreated(s: ActivitySession): string {
  const c = s.created_by_user
  if (!c) return ''
  return DOCS_BY_USER.filter(([k]) => (c[k] ?? 0) > 0)
    .map(([k, label]) => `${label} ${c[k]}`)
    .join(', ')
}

export function sessionDetails(s: ActivitySession): string {
  return [s.entity != null ? `Entity: ${s.entity}` : '', s.browser ? `Browser: ${s.browser}` : ''].filter(Boolean).join(' · ')
}

export function activityTable(items: ActivitySession[]): ReportTable {
  return {
    headers: ['Date', 'User', 'Login', 'IP', 'Details', 'Docs created'],
    rows: items.map((s) => [utcDateTime(s.login), s.user?.name ?? '', s.login_name ?? '', s.ip ?? '', sessionDetails(s), docsCreated(s)]),
  }
}

export function activityUsers(items: ActivitySession[]): Array<{ id: number; name: string }> {
  const seen = new Map<number, string>()
  for (const s of items) if (s.user) seen.set(s.user.id, s.user.name)
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
}
