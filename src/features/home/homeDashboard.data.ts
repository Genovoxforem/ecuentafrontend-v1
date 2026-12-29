// Shapes of the Main Dashboard's widgets (the same widgets the classic home page shows). Every figure is computed from the fapi JSON lists
// (homeDashboardFallback.ts) and core/fapi/home_dashboard.php (home.queries.ts); no classic page is read.

// Rows of the "Last N Sales / Purchases" card: the live classic home prints 5 (its own title is "Last 5 Sales"), while
// core/fapi/home_dashboard.php answers 7, so every source is cut to this.
export const LAST_ROWS = 5

export interface DashTrend {
  percent: number
  up: boolean
}

export type DashKpiKey = 'todaySales' | 'todayPurchase' | 'unpaid' | 'zraSigned' | 'other'

export interface DashKpi {
  key: DashKpiKey
  label: string
  value: number | null
  // Currency code printed in front of the value ("ZMW 0.00"), empty for counts.
  currency: string
  meta: string
  trend: DashTrend | null
  // Bar heights (percent of the tallest month) of the card's mini chart.
  spark: number[]
}

export interface DashPeriodSeries {
  labels: string[]
  income: number[]
  sales: number[]
  orders: number[]
  customers: number[]
  // the live strip over the chart (mainDashboard/fapi/dash_periods.php): the period's totals and the previous period's total for the change badge
  sum?: { total: number; count: number; avg: number; customers: number; orders: number; prev: number | null; prevLabel: string }
}

export type DashPeriod = 'today' | 'week' | 'month' | 'year'

export interface DashInvoiceRow {
  ref: string
  id: number | null
  href: string
  party: string
  partyId: number | null
  amount: number | null
  date: string
  status: string
  // The classic status badge number (0 draft, 1 not paid, 3 started, 4 validated, 6 paid, 8/9 abandoned).
  statusCode: number | null
}

export interface DashCountry {
  code: string
  name: string
  amount: number
  percent: number
}

export interface DashMarker {
  name: string
  coords: [number, number]
}

export interface DashLine {
  from: string
  to: string
}

export interface DashSide {
  donut: Array<{ label: string; count: number | null; percent: number }>
  tiles: Array<{ label: string; value: number }>
  summary: Array<{ label: string; value: number | null; currency: string; trend: DashTrend | null }>
  periods: Partial<Record<DashPeriod, DashPeriodSeries>>
  last7: DashInvoiceRow[]
  // The card's own title ("Last 5 Sales"): the row count is a per-install setting.
  lastTitle?: string
  countries: DashCountry[]
  markers: DashMarker[]
  lines: DashLine[]
}

export interface DashBank {
  name: string
  id: number | null
  percent: number
  amount: number | null
}

export interface DashAttention {
  title: string
  sub: string
  count: number
  href: string
  variant: string
}

export interface DashQuickAction {
  label: string
  href: string
}
