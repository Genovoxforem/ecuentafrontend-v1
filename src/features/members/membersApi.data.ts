import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { ROUTES } from '../../routes'
import { fmt } from '../reports/reportFormat'
import type { MemberTable } from './membersClassic.data'

// adherents/fapi (key-authenticated) for every Members page; no classic adherents/*.php page is read or posted to since 3 Dec 2026 (M-1..M-5):
//   types.php          GET {items, count}; POST {action: create|update|delete, id?, label, status, morphy, subscription, vote, duration_value,
//                      duration_unit, comment, mail_valid} (201 / 200 the saved type; 422 missing / duplicate label, 404 unknown id, 409 delete of a
//                      type that has members) = adherents/type.php
//   subscriptions.php  {items, totals, pagination} = adherents/subscription/list.php
//   stats.php          {year, by_status, by_type, new_by_year, new_by_month, subscription_amount_by_year, totals} = stats/index.php;
//                      ?breakdown=country|region|state|town|nature -> {title, message, columns [{key,label}], items} = stats/geo.php?mode=memberby* and
//                      stats/byproperties.php (API update of 3 Dec 2026)
//   area.php           (#481) the blocks of adherents/index.php: kpis, latest_members, latest_subscriptions, subscriptions_by_year, by_type_status,
//                      totals, columns, titles, empty_label ("None")
//   form_options.php   the New Member options, with genders, default_country_id, states (?country_id=), public_options, social_networks,
//                      login_required, email_required (update of 3 Dec 2026)
// Every read answers module_enabled; with the Members module off the lists are empty and every write answers 409 "Members module is disabled".
// newecuenta has no member type, member or subscription (read 3 Dec 2026), so the row fields are taken from the backend's whtest examples; the
// fields of a latest_subscriptions row were not shown in any example (see areaSubscriptionRow).

type Row = Record<string, unknown>
const pick = (r: Row, ...keys: string[]) => {
  for (const k of keys) {
    const v = r[k]
    if (v !== undefined && v !== null && v !== '') return v
  }
  return ''
}
const text = (r: Row, ...keys: string[]) => String(pick(r, ...keys))
const yesNo = (v: unknown) => (v === 1 || v === '1' || v === true || v === 'yes' ? 'Yes' : v === '' ? '' : 'No')
const money = (v: unknown) => (v === '' || v === null || v === undefined ? '' : fmt(v as number))
const day = (v: unknown) => {
  const s = String(v ?? '')
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return `${s.slice(5, 7)}/${s.slice(8, 10)}/${s.slice(0, 4)}`
  return /^\d{9,10}$/.test(s) ? new Date(Number(s) * 1000).toISOString().slice(0, 10).replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1') : s
}
// "2026-12-03 10:43:54" -> "12/03/2026 10:43" (the time format the classic statistics print was not seen: no member on newecuenta)
const dayTime = (v: unknown) => {
  const s = String(v ?? '')
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(s)
  return m ? `${m[2]}/${m[3]}/${m[1]} ${m[4]}:${m[5]}` : day(s)
}
const nature = (v: unknown) => (v === 'phy' ? 'Physical' : v === 'mor' ? 'Moral' : v === '' || v === 'moral_physical' ? 'Moral and Physical' : String(v))

const table = (title: string, headers: string[], rows: string[][], emptyNote = 'None'): MemberTable => ({ title, headers, rows, emptyNote: rows.length ? '' : emptyNote, message: '' })

// ---- Member types (M-3) --------------------------------------------------------------------------------------------------------

export interface MemberTypeRow {
  id: string
  label: string
  morphy: '' | 'phy' | 'mor'
  subscription: '0' | '1'
  vote: '0' | '1'
  status: '0' | '1'
  durationValue: string
  durationUnit: string
  comment: string
  mailValid: string
  memberCount: number
}

export function mapMemberType(r: Row): MemberTypeRow {
  // duration "2m" (the GET) or duration_value / duration_unit (the write answers)
  const dur = /^(\d*)([a-z]?)$/.exec(String(r.duration ?? '')) ?? ['', '', '']
  const morphy = String(r.morphy ?? '')
  return {
    id: text(r, 'id', 'rowid'),
    label: text(r, 'label'),
    morphy: morphy === 'phy' || morphy === 'mor' ? morphy : '',
    subscription: yesNo(pick(r, 'subscription', 'subscription_required')) === 'Yes' ? '1' : '0',
    vote: yesNo(pick(r, 'vote', 'vote_allowed')) === 'Yes' ? '1' : '0',
    status: String(pick(r, 'status', 'statut')) === '1' ? '1' : '0',
    durationValue: r.duration_value != null ? String(r.duration_value) : dur[1],
    durationUnit: r.duration_unit != null ? String(r.duration_unit) : dur[2] || 'y',
    comment: text(r, 'comment', 'note'),
    mailValid: text(r, 'mail_valid'),
    memberCount: Number(r.member_count) || 0,
  }
}

// The classic list: Ref. | Label | Nature of members | Subscription required | Vote allowed | Status; the Ref. opens the type (edit / delete).
export function memberTypesTable(types: MemberTypeRow[]): MemberTable {
  return {
    ...table(
      '',
      ['Ref.', 'Label', 'Nature of members', 'Subscription required', 'Vote allowed', 'Status'],
      types.map((t) => [t.id, t.label, nature(t.morphy), t.subscription === '1' ? 'Yes' : 'No', t.vote === '1' ? 'Yes' : 'No', t.status === '1' ? 'Open' : 'Closed']),
      'No data available in table',
    ),
    links: types.map((t) => [`${ROUTES.memberTypes}?edit=${t.id}`, null, null, null, null, null]),
  }
}

export async function loadMemberTypes(): Promise<MemberTypeRow[]> {
  const d = await fapiGet<{ items: Row[] }>('/adherents/fapi/types.php')
  return (d.items ?? []).map(mapMemberType)
}

export async function loadTypesTable(): Promise<MemberTable[]> {
  return [memberTypesTable(await loadMemberTypes())]
}

export type MemberTypeAction = 'create' | 'update' | 'delete'

// The write of the New / Edit type forms. update sends only the fields given (the backend keeps the others); delete sends the id alone.
export async function saveMemberType(action: MemberTypeAction, values: Partial<Omit<MemberTypeRow, 'memberCount'>>): Promise<MemberTypeRow | null> {
  const body: Record<string, unknown> = { action }
  if (values.id) body.id = Number(values.id)
  if (action !== 'delete') {
    const map: Array<[Exclude<keyof MemberTypeRow, 'memberCount' | 'id'>, string, (v: string) => unknown]> = [
      ['label', 'label', (v) => v.trim()],
      ['status', 'status', Number],
      ['morphy', 'morphy', (v) => v],
      ['subscription', 'subscription', Number],
      ['vote', 'vote', Number],
      ['durationValue', 'duration_value', (v) => (v === '' ? '' : Number(v))],
      ['durationUnit', 'duration_unit', (v) => v],
      ['comment', 'comment', (v) => v],
      ['mailValid', 'mail_valid', (v) => v],
    ]
    for (const [k, name, conv] of map) if (values[k] !== undefined) body[name] = conv(String(values[k]))
  }
  const d = await fapiPost<Row | null>('/adherents/fapi/types.php', body)
  return d && typeof d === 'object' && 'label' in d ? mapMemberType(d) : null
}

// ---- Subscriptions ------------------------------------------------------------------------------------------------------------

export async function loadSubscriptionsTable(): Promise<MemberTable[]> {
  const items: Row[] = []
  for (let page = 1; page <= 50; page++) {
    const d = await fapiGet<{ items: Row[]; pagination?: { pages?: number } }>('/adherents/fapi/subscriptions.php', { page, limit: 200 })
    items.push(...d.items)
    if (page >= (d.pagination?.pages ?? 1)) break
  }
  return [
    table(
      '',
      ['Ref.', 'Type', 'Last name', 'First name', 'Login', 'Label', 'Bank account', 'Subscription date', 'End subscription', 'Amount'],
      items.map((r) => [text(r, 'id', 'rowid', 'ref'), text(r, 'type_label', 'type'), text(r, 'lastname'), text(r, 'firstname'), text(r, 'login'), text(r, 'label', 'note'), text(r, 'bank_account', 'bank'), day(pick(r, 'date_subscription', 'datec', 'dateh', 'date')), day(pick(r, 'date_end', 'datef', 'end_date')), money(pick(r, 'amount'))]),
      'No data available in table',
    ),
  ]
}

// ---- Statistics (M-4) ---------------------------------------------------------------------------------------------------------

// "Statistics on subscriptions" (classic stats/index.php): Year | Number of subscriptions | Total amount | Average amount
export async function loadSubscriptionStats(): Promise<MemberTable[]> {
  const d = await fapiGet<{ subscription_amount_by_year: Row[] }>('/adherents/fapi/stats.php')
  return [
    table(
      '',
      ['Year', 'Number of subscriptions', 'Total amount', 'Average amount'],
      d.subscription_amount_by_year.map((r) => [text(r, 'year'), text(r, 'count', 'subscriptions', 'nb'), money(pick(r, 'amount', 'total', 'total_amount')), money(pick(r, 'average', 'avg', 'average_amount'))]),
    ),
  ]
}

// The two classic charts of Statistics on subscriptions ("Number of subscriptions", "Amount of subscriptions", Jan to Dec, one series per year):
// adherents/fapi/stats.php subscriptions_by_month [{ year, month, label, count, amount }] since fapi round 15 (17 Dec 2026); all 0 on newecuenta (no subscription).
export interface SubscriptionMonthPoint {
  month: string
  [year: string]: number | string
}
export async function loadSubscriptionsByMonth(): Promise<{ years: number[]; count: SubscriptionMonthPoint[]; amount: SubscriptionMonthPoint[] }> {
  const d = await fapiGet<{ subscriptions_by_month?: Array<{ year: number; month: number; label: string; count: number; amount: number }> }>('/adherents/fapi/stats.php')
  const rows = d.subscriptions_by_month ?? []
  const years = [...new Set(rows.map((r) => r.year))].sort()
  const build = (key: 'count' | 'amount'): SubscriptionMonthPoint[] =>
    Array.from({ length: 12 }, (_, i) => {
      const point: SubscriptionMonthPoint = { month: rows.find((r) => r.month === i + 1)?.label ?? String(i + 1) }
      for (const y of years) point[String(y)] = Number(rows.find((r) => r.year === y && r.month === i + 1)?.[key]) || 0
      return point
    })
  return { years, count: build('count'), amount: build('amount') }
}

export type StatsBreakdown = 'country' | 'region' | 'state' | 'town' | 'nature'

interface FapiColumns {
  columns: Array<{ key: string; label: string }>
}

// One cell of a statistics row: dates as mm/dd/yyyy hh:mm, an absent count (null) blank, the rest as the backend sends it.
const statsCell = (key: string, v: unknown) => (v === null || v === undefined ? '' : /date/i.test(key) ? dayTime(v) : String(v))

// The country / region / state / town / nature tabs: the classic columns and their order from the answer, and the line the classic prints above
// the table ("No validated members found").
export function mapStatsBreakdown(d: FapiColumns & { title?: string; message?: string | null; items: Row[] }): MemberTable {
  return {
    title: d.title ?? '',
    headers: d.columns.map((c) => c.label),
    rows: d.items.map((it) => d.columns.map((c) => statsCell(c.key, it[c.key]))),
    emptyNote: '',
    message: d.message ?? '',
  }
}

export async function loadStatsBreakdown(breakdown: StatsBreakdown): Promise<MemberTable[]> {
  return [mapStatsBreakdown(await fapiGet('/adherents/fapi/stats.php', { breakdown }))]
}

// ---- Members area (M-1) -------------------------------------------------------------------------------------------------------

type Columns = Array<{ key: string; label: string }>

interface FapiArea {
  module_enabled: boolean
  limit: number
  kpis: { total: number; up_to_date: number; out_of_date: number; draft: number; terminated: number; subscriptions_amount: number; labels: Record<string, string> }
  latest_members: Row[]
  latest_subscriptions: Row[]
  subscriptions_by_year: Row[]
  by_type_status: Row[]
  totals: { subscriptions_by_year: Row; by_type_status: Row }
  columns: Record<'by_type_status' | 'subscriptions_by_year' | 'latest_members' | 'latest_subscriptions', Columns>
  titles: Record<string, string>
  empty_label: string
}

export interface MemberArea {
  moduleEnabled: boolean
  kpis: { total: number; upToDate: number; outOfDate: number; draft: number; terminated: number; subscriptionsAmount: number; labels: Record<string, string> }
  byType: Array<{ type: string; draft: number; outOfDate: number; upToDate: number; terminated: number }>
  byTypeTable: MemberTable
  perYear: MemberTable
  yearBars: Array<{ year: string; amount: number }>
  latestMembers: MemberTable
  latestSubscriptions: MemberTable
}

// A latest_subscriptions row: the columns are ref | member | period | amount | tms. The row fields were not in any example (no subscription on
// newecuenta or in the whtest excerpt): `period` is used when sent, else date_start – date_end as the classic block prints them.
function areaSubscriptionRow(r: Row, key: string): string {
  if (key === 'period') return r.period != null && r.period !== '' ? String(r.period) : [day(r.date_start), day(r.date_end)].filter(Boolean).join(' - ')
  if (key === 'amount') return money(r.amount)
  if (key === 'tms') return dayTime(r.tms)
  return text(r, key)
}

function areaTable(title: string, cols: Columns, rows: Row[], cell: (r: Row, key: string) => string, empty: string, total?: Row): MemberTable {
  const body = rows.map((r) => cols.map((c) => cell(r, c.key)))
  if (total && rows.length) body.push(cols.map((c, i) => (i === 0 ? String(total.label ?? 'Total') : cell(total, c.key))))
  return { title, headers: cols.map((c) => c.label), rows: body, emptyNote: rows.length ? '' : empty, message: '' }
}

export function mapMemberArea(d: FapiArea): MemberArea {
  const empty = d.empty_label || 'None'
  const num = (r: Row, k: string) => Number(r[k]) || 0
  const plainCell = (r: Row, key: string) => (key === 'amount' || key === 'average' ? money(r[key]) : key === 'tms' ? dayTime(r[key]) : text(r, key))
  return {
    moduleEnabled: d.module_enabled !== false,
    kpis: {
      total: d.kpis?.total ?? 0,
      upToDate: d.kpis?.up_to_date ?? 0,
      outOfDate: d.kpis?.out_of_date ?? 0,
      draft: d.kpis?.draft ?? 0,
      terminated: d.kpis?.terminated ?? 0,
      subscriptionsAmount: d.kpis?.subscriptions_amount ?? 0,
      labels: d.kpis?.labels ?? {},
    },
    byType: d.by_type_status.map((r) => ({ type: text(r, 'type'), draft: num(r, 'draft'), outOfDate: num(r, 'out_of_date'), upToDate: num(r, 'up_to_date'), terminated: num(r, 'terminated') })),
    // a type row prints a count of 0 as nothing (only the status dot: classic adherents/index.php seen 6 Nov 2026); the Total row prints its numbers
    byTypeTable: areaTable(
      d.titles?.by_type_status ?? 'Members types',
      d.columns.by_type_status,
      d.by_type_status,
      (r, k) => (k === 'type' || k === 'label' ? text(r, k) : r === d.totals?.by_type_status ? String(num(r, k)) : num(r, k) ? String(num(r, k)) : ''),
      empty,
      d.totals?.by_type_status,
    ),
    perYear: areaTable(d.titles?.subscriptions_by_year ?? 'Subscriptions / Year', d.columns.subscriptions_by_year, d.subscriptions_by_year, plainCell, empty, d.totals?.subscriptions_by_year),
    yearBars: d.subscriptions_by_year.map((r) => ({ year: text(r, 'year'), amount: Number(r.amount) || 0 })),
    latestMembers: areaTable(d.titles?.latest_members ?? '', d.columns.latest_members, d.latest_members, plainCell, empty),
    latestSubscriptions: areaTable(d.titles?.latest_subscriptions ?? '', d.columns.latest_subscriptions, d.latest_subscriptions, areaSubscriptionRow, empty),
  }
}

export const loadMemberArea = async (): Promise<MemberArea> => mapMemberArea(await fapiGet<FapiArea>('/adherents/fapi/area.php'))

// ---- New member form options (M-2) ----------------------------------------------------------------------------------------------

export interface ApiOption {
  value: string
  label: string
}

export interface MemberFormOptions {
  moduleEnabled: boolean
  types: ApiOption[]
  natures: ApiOption[]
  civilities: ApiOption[]
  countries: ApiOption[]
  // the classic gender select starts on an empty choice ('' here, "-1" in the answer)
  genders: ApiOption[]
  defaultCountry: string
  // the states of defaultCountry, "Select a state / province" (0) first
  states: ApiOption[]
  publicOptions: ApiOption[]
  publicDefault: string
  socialNetworks: Array<{ field: string; label: string }>
  loginRequired: boolean
  emailRequired: boolean
}

interface FapiFormOptions {
  member_types: Row[]
  natures: ApiOption[]
  civilities: Array<{ code: string; label: string }>
  countries: Array<{ id: number; label: string }>
  genders?: Array<{ value: string; label: string }>
  default_country_id?: number
  states?: Array<{ value: number; label: string }>
  public_options?: Array<{ value: number; label: string }>
  public_default?: number
  social_networks?: Array<{ key: string; field: string; label: string }>
  login_required?: boolean
  email_required?: boolean
  module_enabled?: boolean
}

const statesOf = (d: { states?: Array<{ value: number; label: string }> }): ApiOption[] => (d.states ?? []).map((s) => ({ value: String(s.value), label: s.label }))

export function mapMemberFormOptions(d: FapiFormOptions): MemberFormOptions {
  return {
    moduleEnabled: d.module_enabled !== false,
    types: d.member_types.map((t) => ({ value: text(t, 'id', 'value', 'rowid'), label: text(t, 'label') })),
    natures: d.natures,
    civilities: d.civilities.map((c) => ({ value: c.code, label: c.label })),
    countries: d.countries.map((c) => ({ value: String(c.id), label: c.label })),
    genders: (d.genders ?? []).map((g) => ({ value: g.value === '-1' ? '' : g.value, label: g.label })),
    defaultCountry: d.default_country_id != null ? String(d.default_country_id) : '',
    states: statesOf(d),
    publicOptions: (d.public_options ?? []).map((p) => ({ value: String(p.value), label: p.label })),
    publicDefault: d.public_default != null ? String(d.public_default) : '',
    socialNetworks: (d.social_networks ?? []).map((s) => ({ field: s.field, label: s.label })),
    loginRequired: !!d.login_required,
    emailRequired: !!d.email_required,
  }
}

export const loadMemberFormOptions = async (): Promise<MemberFormOptions> => mapMemberFormOptions(await fapiGet<FapiFormOptions>('/adherents/fapi/form_options.php'))

// The states of another country (form_options.php?country_id=N, as the classic form reloads them).
export const loadMemberStates = async (countryId: string): Promise<ApiOption[]> => statesOf(await fapiGet<FapiFormOptions>('/adherents/fapi/form_options.php', { country_id: countryId }))
