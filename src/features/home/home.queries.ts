import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { BankAccountRow } from '../banking/banking.queries'
import { type DashAttention, type DashBank, type DashInvoiceRow, type DashKpi, type DashKpiKey, type DashPeriod, type DashPeriodSeries, type DashQuickAction, type DashSide } from './homeDashboard.data'

export interface HomeBank {
  id: number | null
  name: string
  amount: number
  currency: string
  // Share of the summed balances, as the classic Bank Details card draws it.
  percent: number
}

// What the dashboard shows: the classic home page's own widgets (shapes in
// homeDashboard.data.ts), filled from the fapi JSON.
export interface HomeDashboard {
  cashSession: 'open' | 'closed' | null
  kpis: Partial<Record<Exclude<DashKpiKey, 'other'>, DashKpi>>
  sales: DashSide
  purchase: DashSide
  banks: HomeBank[]
  attention: DashAttention[]
  quickActions: DashQuickAction[]
}

// The classic dashboard's six shortcuts, for the computed fallback (the
// classic page prints the same list for every user).
export const QUICK_ACTIONS: DashQuickAction[] = [
  { label: 'New Sale', href: '/takeposnew/index.php' },
  { label: 'Create Invoice', href: '/compta/facture/card.php?action=create' },
  { label: 'Add Product', href: '/product/card.php?action=create' },
  { label: 'New Purchase', href: '/fourn/facture/card.php?action=create' },
  { label: 'Add Customer', href: '/societe/card.php?action=create' },
  { label: 'ZRA Sync', href: '/custom/zra/zraindex.php' },
]

// Bank Details rows. The account list (bank-sidebar-list-ajax.php) carries each
// account's name, currency and exact balance — the classic card prints the same
// sums rounded to an even number, and on some installs without the account names
// (its Account::fetch comes back empty) — so its rows are used when they load,
// and the card's own rows only when they don't. The share is the classic card's:
// balance over the summed balances, never below 0.
export function homeBanks(accounts: BankAccountRow[] | undefined, legacyRows: DashBank[] | undefined, fallbackCurrency: string): HomeBank[] {
  if (accounts) {
    const total = accounts.reduce((sum, a) => sum + a.balance, 0)
    return accounts.map((a) => ({
      id: a.id,
      name: a.ref || a.label,
      amount: a.balance,
      currency: a.currencyCode || fallbackCurrency,
      percent: total > 0 ? Math.max(0, Math.round((a.balance / total) * 100)) : 0,
    }))
  }
  return (legacyRows ?? []).map((b, i) => ({
    id: b.id,
    name: b.name || `Bank account ${i + 1}`,
    amount: b.amount ?? 0,
    currency: fallbackCurrency,
    percent: b.percent,
  }))
}

// core/fapi/home_dashboard.php returns dashboard aggregates plus recent invoices.
// Some aggregate KPIs currently include non-standard invoice types, so use the
// invoice-list FAPI rows for calculations and only use this response to fill
// missing recent rows.
export interface FapiHomeDashboard {
  currency: string
  kpis: DashKpi[]
  // periods since fapi round 15 (17 Dec 2026): the classic erpPeriodData (today = 24 hourly labels, week 7 days, month 30 days, year 12 months)
  sales: { last7: DashInvoiceRow[]; periods?: Partial<Record<DashPeriod, DashPeriodSeries>> }
  purchase: { last7: DashInvoiceRow[]; periods?: Partial<Record<DashPeriod, DashPeriodSeries>> }
  attention: DashAttention[]
}

export function useFapiHomeDashboard(enabled = true) {
  return useQuery({
    queryKey: ['dashboard', 'fapi-home'],
    queryFn: () => fapiGet<FapiHomeDashboard>('/core/fapi/home_dashboard.php'),
    staleTime: 1000 * 60,
    retry: false,
    enabled,
  })
}

// Fill recent rows only. Dashboard KPIs and attention are calculated from the
// invoice and banking FAPI data, not from home_dashboard.php's broader aggregates.
export function withFapiHome(base: HomeDashboard, f: FapiHomeDashboard | undefined): HomeDashboard {
  if (!f) return base
  // the four period series come from the server as the classic page draws them (Today tab included); the rows are filled only when the invoice list gave none
  const fill = (side: HomeDashboard['sales'], from: { last7?: DashInvoiceRow[]; periods?: Partial<Record<DashPeriod, DashPeriodSeries>> } | undefined) => {
    const withRows = side.last7.length === 0 && from?.last7?.length ? { ...side, last7: from.last7 } : side
    return from?.periods ? { ...withRows, periods: { ...withRows.periods, ...from.periods } } : withRows
  }
  // BUG-200: the ZRA Signed Invoices tile is the one KPI taken from the server: live prints its count with "This fiscal year" under it (newecuenta,
  // 28 Dec 2026: 43, the same as home_dashboard.php's zraSigned with fiscal_year 2026-01-01..2026-12-31); the invoice list does not know the fiscal year.
  const zra = f.kpis?.find((k) => k.key === 'zraSigned')
  const kpis = zra && typeof zra.value === 'number' ? { ...base.kpis, zraSigned: { ...(base.kpis.zraSigned ?? zra), value: zra.value, meta: zra.meta } } : base.kpis
  return { ...base, kpis, sales: fill(base.sales, f.sales), purchase: fill(base.purchase, f.purchase) }
}

// mainDashboard/fapi/dash_periods.php?chart=sales|purchase: what the live Home (28 Dec 2026) reads for its Today, Last 7 Days and This Month tabs (the
// year is in the page). Key-authenticated, GET (checked on newecuenta, 28 Dec 2026). Each period has labels, the four series and sum {total, count, avg,
// customers, orders, prev, prevLabel}; This Month runs from the 1st (home_dashboard.php's month is the last 30 days); yearPrev is last year to date.
export interface DashPeriodsAnswer {
  today?: DashPeriodSeries
  week?: DashPeriodSeries
  month?: DashPeriodSeries
  yearPrev?: number | null
}

export function useDashPeriods(enabled = true) {
  return useQuery({
    queryKey: ['dashboard', 'dash-periods'],
    queryFn: async () => {
      const [sales, purchase] = await Promise.all(
        (['sales', 'purchase'] as const).map((chart) => fapiGet<DashPeriodsAnswer>('/mainDashboard/fapi/dash_periods.php', { chart })),
      )
      return { sales, purchase }
    },
    staleTime: 1000 * 60,
    retry: false,
    enabled,
  })
}

// The live periods replace the others when they arrive; the year keeps its series and gets last year's total for the badge ("vs last year to date").
export function withDashPeriods(base: HomeDashboard, p: { sales: DashPeriodsAnswer; purchase: DashPeriodsAnswer } | undefined): HomeDashboard {
  if (!p) return base
  const fill = (side: HomeDashboard['sales'], from: DashPeriodsAnswer): HomeDashboard['sales'] => {
    const periods = { ...side.periods }
    for (const k of ['today', 'week', 'month'] as const) if (from[k]?.labels) periods[k] = from[k]
    const year = periods.year
    if (year && typeof from.yearPrev === 'number') {
      const income = year.income.reduce((t, v) => t + (Number(v) || 0), 0)
      const count = year.sales.reduce((t, v) => t + (Number(v) || 0), 0)
      periods.year = {
        ...year,
        sum: year.sum ?? {
          total: income,
          count,
          avg: count > 0 ? income / count : 0,
          customers: year.customers.reduce((t, v) => t + (Number(v) || 0), 0),
          orders: year.orders.reduce((t, v) => t + (Number(v) || 0), 0),
          prev: from.yearPrev,
          prevLabel: 'vs last year to date',
        },
      }
    }
    return { ...side, periods }
  }
  return { ...base, sales: fill(base.sales, p.sales), purchase: fill(base.purchase, p.purchase) }
}
