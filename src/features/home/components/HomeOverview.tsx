import {
  Landmark,
  TrendingUp,
  TrendingDown,
  FileText,
  ShoppingCart,
  ShoppingBag,
  ClipboardList,
  Boxes,
  BarChart3,
  Users,
  Globe,
  Receipt,
  CalendarDays,
  AlertTriangle,
  Zap,
  ChevronRight,
  UserPlus,
  RefreshCw,
  FilePlus,
  PackagePlus,
  Eye,
  ShieldCheck,
  Banknote,
  CheckCircle2,
  Inbox,
  PieChart as PieChartIcon,
  type LucideIcon,
} from 'lucide-react'
import { PieChart, Pie, Cell, ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTheme } from '../../../context/ThemeContext'
import { ROUTES } from '../../../routes'
import { formatMoney, formatNumber } from '../../../utils/format'
import { resolveLegacyRoute } from '../../../shared/legacyRoute'
import { resolveBackendAsset } from '../../../api/backends'
import { GlassCard, CardHeader, type StatTone } from './DashboardCards'
import { WorldMapDecoration } from './WorldMapDecoration'
import type { HomeDashboard } from '../home.queries'
import { LAST_ROWS, type DashInvoiceRow, type DashKpi, type DashPeriod, type DashSide, type DashTrend } from '../homeDashboard.data'
import { fontPx } from '../../../shared/fontScale'

// The home dashboard — the classic home page's widgets (mainDashboard/index.php),
// in the same order: today's KPI cards, then the Sales/Purchase tab driving the
// donut, analytics, last-7 table and by-country card, and the right-hand stack
// of bank balances, attention items and quick actions. Every figure comes from
// `dashboard` (see home.queries.ts); every link goes to the React page for the
// same screen, never to a backend page.

const TONE_CLS: Record<StatTone, string> = {
  brand: 'bg-brand/10 text-brand',
  success: 'bg-success-bg text-success-fg',
  warning: 'bg-warning-bg text-warning-fg',
  info: 'bg-info-bg text-info-fg',
  danger: 'bg-danger-bg text-danger-fg',
}

// The classic donut's colours: theme colour, light blue, grey, amber.
const DONUT_COLORS: Record<string, string> = {
  completed: 'var(--color-chart-1)',
  started: 'var(--color-chart-3)',
  draft: 'var(--color-text-faint)',
  refund: 'var(--color-chart-5)',
  // live paints the credit-note slice amber (#ffc825)
  'credit notes': '#ffc825',
}

const PERIODS: Array<{ key: DashPeriod; label: string }> = [
  { key: 'today', label: 'Today' },
  // live Home (newecuenta, 28 Dec 2026): Today | Last 7 Days | This Month | This Year, This Year picked first
  { key: 'week', label: 'Last 7 Days' },
  { key: 'month', label: 'This Month' },
  { key: 'year', label: 'This Year' },
]

const SIDE_TEXT = {
  sales: {
    tab: 'Sales',
    analytics: 'Sales Analytics',
    last7: `Last ${LAST_ROWS} Sales`,
    party: 'Customer',
    countries: 'Sales by Country',
    // live ecBuildDonut(..., 'Sales invoices', 'invoices') and erpSeriesNames.sales (28 Dec 2026)
    donutCenter: 'Sales invoices',
    series: ['Invoiced', 'Invoices', 'Sales orders', 'New customers'],
    empty: ['No sales yet', 'Recent sales invoices will appear here.'],
    list: ROUTES.invoiceList,
  },
  purchase: {
    tab: 'Purchase',
    analytics: 'Purchase Analytics',
    last7: `Last ${LAST_ROWS} Purchases`,
    party: 'Supplier',
    countries: 'Purchase by Country',
    donutCenter: 'Purchase invoices',
    series: ['Purchased', 'Invoices', 'Purchase orders', 'New vendors'],
    empty: ['No purchases yet', 'Recent purchase invoices will appear here.'],
    list: ROUTES.vendorInvoiceList,
  },
} as const

const money = (n: number, currency: string) => `${formatMoney(n)} ${currency}`.trim()

function fmtAxisMoney(n: number) {
  const abs = Math.abs(n)
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (abs >= 1_000) return `${(n / 1_000).toFixed(0)}K`
  return String(n)
}

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  if (hour < 21) return 'Good Evening'
  return 'Good Night'
}

function getGreetingEmoji() {
  const hour = new Date().getHours()
  if (hour < 12) return '\u{1F305}'
  if (hour < 17) return '\u{2600}\u{FE0F}'
  if (hour < 21) return '\u{1F307}'
  return '\u{1F319}'
}

// "Mon, 05 Oct 2026" and "06:48 AM", as the classic greeting prints them; the time ticks every 30 s like there.
function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).replace(/^(\w+) /, '$1, ')
  const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  return { date, time }
}

function TrendBadge({ trend }: { trend: DashTrend }) {
  const Icon = trend.up ? TrendingUp : TrendingDown
  return (
    <span className={`inline-flex items-center gap-0.5 font-semibold ${trend.up ? 'text-success' : 'text-danger'}`}>
      <Icon size={11} />
      {trend.percent.toFixed(1)}%
    </span>
  )
}

// Some KPIs (Unpaid Invoices) print no mini chart of their own on the classic
// page, which leaves that one card looking unfinished next to its three
// siblings — a deterministic, seeded set of bars (not random, so it's stable
// across renders) keeps the row visually even without claiming to be real data.
function decorativeSpark(seed: string): number[] {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return Array.from({ length: 12 }, () => {
    h = (h * 1103515245 + 12345) >>> 0
    return 15 + (h % 85)
  })
}

// The classic KPI card's mini bar chart (bar heights as the page draws them).
function Sparkline({ values, color }: { values: number[]; color: string }) {
  return (
    <span className="flex h-9 shrink-0 items-end gap-[2px]" aria-hidden="true">
      {values.map((v, i) => (
        <i key={i} className="block w-[3px] rounded-sm" style={{ height: `${Math.max(8, Math.min(100, v))}%`, background: color, opacity: 0.35 + (v / 100) * 0.65 }} />
      ))}
    </span>
  )
}

function KpiTile({ kpi, label, icon: Icon, accent }: { kpi: DashKpi | undefined; label: string; icon: LucideIcon; accent: string }) {
  const { theme } = useTheme()
  const light = theme === 'light'
  const value = kpi?.value ?? null
  const display = value === null ? '—' : kpi?.currency ? money(value, kpi.currency) : formatNumber(value)
  return (
    <div
      data-kpi-tile
      className="min-w-0 rounded-xl border px-4 py-2.5 backdrop-blur-sm"
      style={{
        borderColor: `color-mix(in srgb, ${accent} ${light ? 45 : 32}%, transparent)`,
        backgroundImage: `linear-gradient(135deg, color-mix(in srgb, ${accent} ${light ? 14 : 12}%, ${light ? '#ffffff' : '#0b1a2b'}) 0%, color-mix(in srgb, ${accent} ${light ? 4 : 3}%, ${light ? '#ffffff' : '#08131f'}) 100%)`,
      }}
    >
      <div className="flex items-center gap-3">
        <span
          className="shrink-0 w-12 h-12 rounded-lg grid place-items-center text-white shadow-sm"
          style={{ backgroundImage: `linear-gradient(135deg, color-mix(in srgb, ${accent} 88%, #fff), color-mix(in srgb, ${accent} 78%, #000))` }}
        >
          <Icon size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-text-muted font-medium leading-tight truncate" style={{ fontSize: fontPx('sm') }}>{kpi?.label || label}</p>
          <p className="font-bold text-hero-heading truncate leading-tight mt-1" style={{ fontSize: fontPx('2xl') }}>{display}</p>
          <div className="mt-1 flex items-center gap-1.5 min-w-0" style={{ fontSize: fontPx('sm') }}>
            {kpi?.trend && <TrendBadge trend={kpi.trend} />}
            <span className="text-text-faint truncate">{kpi ? kpi.meta : 'Not available'}</span>
          </div>
        </div>
        {kpi && <Sparkline values={kpi.spark.length > 0 ? kpi.spark : decorativeSpark(kpi.label || label)} color={accent} />}
      </div>
    </div>
  )
}

function ViewAll({ to }: { to: string }) {
  return (
    <Link to={to} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline">
      View All <ChevronRight size={14} />
    </Link>
  )
}

function EmptyState({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center">
      <span className="w-11 h-11 rounded-full grid place-items-center bg-surface-alt text-text-faint">
        <Icon size={19} />
      </span>
      <p className="text-sm font-medium text-text">{title}</p>
      <p className="text-xs text-text-faint">{text}</p>
    </div>
  )
}

// Badge colour of a classic invoice status (badge-statusN): 0 draft, 1 not paid,
// 3 started (partly paid), 4 validated, 6 paid, 8/9 abandoned.
function statusTone(code: number | null): string {
  if (code === 6) return 'bg-success-bg text-success-fg'
  if (code === 1) return 'bg-warning-bg text-warning-fg'
  if (code === 3 || code === 4) return 'bg-info-bg text-info-fg'
  if (code === 8 || code === 9) return 'bg-danger-bg text-danger-fg'
  return 'bg-neutral-bg text-neutral-fg'
}

// Premium tooltip for recharts — glass surface with brand accent border.
function ChartTooltip({ active, payload, label, formatter }: { active?: boolean; payload?: Array<{ name: string; value: number; color?: string; fill?: string }>; label?: string; formatter?: (value: number, name: string) => ReactNode }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-border bg-surface px-3 py-2 shadow-xl shadow-black/10">
      <p className="text-xs font-semibold text-text mb-1.5">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2 text-xs">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: entry.color || entry.fill }} />
          <span className="text-text-muted">{entry.name}:</span>
          <span className="font-semibold text-text tabular-nums">{formatter ? formatter(entry.value, entry.name) : entry.value}</span>
        </div>
      ))}
    </div>
  )
}

function DonutCard({ side, tab, onTab }: { side: DashSide; tab: 'sales' | 'purchase'; onTab: (t: 'sales' | 'purchase') => void }) {
  const slices = side.donut.map((s) => ({ ...s, value: s.count ?? s.percent }))
  // The centre total: every slice (the classic donut counts the credit notes in it); an old "Refund" slice is left out.
  const total = side.donut.filter((s) => s.label.toLowerCase() !== 'refund').reduce((sum, s) => sum + (s.count ?? 0), 0)
  const hasData = slices.some((s) => s.value > 0)
  return (
    <GlassCard
      className="lg:col-span-5 flex flex-col"
      header={<CardHeader icon={PieChartIcon} title="Sales vs Purchase" />}
      action={<span className="text-xs px-2.5 py-1 rounded-full bg-surface-alt text-text-muted">Whole Year</span>}
    >
      {/* Laid out as the live Home (28 Dec 2026): the Sales / Purchase tabs, the donut with its total over "Sales invoices", the legend under it
          (each status with its share), then the three counts. */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 self-start" role="tablist">
          {(['sales', 'purchase'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => onTab(t)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${tab === t ? 'bg-brand text-white shadow-md shadow-brand/25' : 'text-text-muted hover:bg-surface-alt'}`}
            >
              {t === 'sales' ? <ShoppingCart size={13} /> : <ShoppingBag size={13} />}
              {SIDE_TEXT[t].tab}
            </button>
          ))}
        </div>
        <div className="w-[11rem] h-[11rem] relative shrink-0 mx-auto">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={hasData ? slices : [{ label: 'none', value: 1 }]} dataKey="value" nameKey="label" innerRadius="72%" outerRadius="96%" paddingAngle={hasData ? 2 : 0} stroke="none" isAnimationActive={false}>
                {(hasData ? slices : [{ label: 'none', value: 1 }]).map((s) => (
                  <Cell key={s.label} fill={hasData ? (DONUT_COLORS[s.label.toLowerCase()] ?? 'var(--color-chart-2)') : 'var(--color-surface-hover)'} />
                ))}
              </Pie>
              {hasData && <Tooltip content={<ChartTooltip />} />}
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-2xl font-bold text-text tabular-nums leading-tight">{formatNumber(total)}</p>
            <p className="text-xs text-text-muted">{SIDE_TEXT[tab].donutCenter}</p>
          </div>
        </div>
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5" aria-label="Invoice status">
          {side.donut.map((s) => (
            <li key={s.label} className="flex items-center gap-1.5 text-sm" title={s.count !== null ? `${formatNumber(s.count)} invoices` : undefined}>
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: DONUT_COLORS[s.label.toLowerCase()] ?? 'var(--color-chart-2)' }} />
              <span className="text-text-muted">
                {s.label} {s.percent}%
              </span>
            </li>
          ))}
        </ul>
        {side.tiles.length > 0 && (
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border">
            {side.tiles.map((tile) => (
              <div key={tile.label} className="rounded-xl bg-surface-alt/60 px-2 py-2.5 text-center">
                <p className="text-lg font-bold text-text tabular-nums leading-tight">{formatNumber(tile.value)}</p>
                <p className="text-sm text-text-muted truncate">{tile.label}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </GlassCard>
  )
}

const SUMMARY_ICONS: LucideIcon[] = [Banknote, ShoppingCart, Receipt, Users]
const SUMMARY_TONES: StatTone[] = ['brand', 'info', 'warning', 'success']

function AnalyticsCard({ side, tab }: { side: DashSide; tab: 'sales' | 'purchase' }) {
  const available = PERIODS.filter((p) => side.periods[p.key])
  const [period, setPeriod] = useState<DashPeriod>('year')
  const active = side.periods[period] ? period : (available.at(-1)?.key ?? 'year')
  const series = side.periods[active]
  const names = SIDE_TEXT[tab].series
  const data = (series?.labels ?? []).map((label, i) => ({
    label,
    income: series?.income[i] ?? 0,
    sales: series?.sales[i] ?? 0,
    orders: series?.orders[i] ?? 0,
    customers: series?.customers[i] ?? 0,
  }))
  const currency = side.summary.find((s) => s.currency)?.currency || 'ZMW'
  // The live strip over the chart (erpSummary, 28 Dec 2026) follows the picked period: Invoiced (the amount), Invoices (the count), Avg. invoice and
  // New customers. Its sums are the period's own series (checked on newecuenta, This Year: 283,399.01 / 94 / 3,014.88 / 8 on both). The live "vs last
  // year to date" badge needs last year's total, which the JSON does not give, so it is not drawn (live hides it too while that total is 0).
  // With mainDashboard/fapi/dash_periods.php the strip shows the server's own totals and, when the previous period had any, the change badge after
  // "Invoiced" (live erpSummary: (total - prev) / prev, its title "vs previous 7 days: <amount>").
  const total = (k: 'income' | 'sales' | 'customers') => data.reduce((t, point) => t + (Number(point[k]) || 0), 0)
  const sum = series?.sum
  const invoiced = sum?.total ?? total('income')
  const invoiceCount = sum?.count ?? total('sales')
  const summary = [
    { label: names[0], value: invoiced, money: true },
    { label: names[1], value: invoiceCount, money: false },
    { label: 'Avg. invoice', value: sum?.avg ?? (invoiceCount > 0 ? invoiced / invoiceCount : 0), money: true },
    { label: names[3], value: sum?.customers ?? total('customers'), money: false },
  ]
  const prev = sum?.prev
  const change = typeof prev === 'number' && prev > 0 ? { trend: { percent: Math.round((Math.abs(invoiced - prev) / prev) * 1000) / 10, up: invoiced >= prev }, title: `${sum?.prevLabel ?? ''}: ${money(prev, currency)}` } : null
  return (
    <GlassCard
      className="lg:col-span-7"
      header={<CardHeader icon={BarChart3} title={SIDE_TEXT[tab].analytics} />}
      action={
        <div className="flex flex-wrap justify-end gap-1" role="tablist">
          {available.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={active === p.key}
              onClick={() => setPeriod(p.key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${active === p.key ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-alt'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-3 mb-3">
        {summary.map((item, i) => {
          const Icon = SUMMARY_ICONS[i] ?? Users
          return (
            <div key={item.label} className="flex items-center gap-2.5 min-w-0">
              <span className={`shrink-0 w-7 h-7 rounded-lg grid place-items-center ${TONE_CLS[SUMMARY_TONES[i] ?? 'brand']}`}>
                <Icon size={14} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-text! leading-tight whitespace-nowrap tabular-nums">{item.money ? money(item.value, currency) : formatNumber(item.value)}</p>
                <p className="text-sm text-text-muted leading-tight flex items-center gap-1.5">
                  {item.label}
                  {i === 0 && change && (
                    <span title={change.title}>
                      <TrendBadge trend={change.trend} />
                    </span>
                  )}
                </p>
              </div>
            </div>
          )
        })}
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} opacity={0.5} />
          <XAxis dataKey="label" stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} />
          {/* live axis titles: the currency on the left, "Count" on the right */}
          <YAxis yAxisId="amount" stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} width={56} tickFormatter={fmtAxisMoney} label={{ value: currency, angle: -90, position: 'insideLeft', fontSize: 11, fill: 'var(--color-text-faint)' }} />
          <YAxis yAxisId="count" orientation="right" stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} width={40} allowDecimals={false} label={{ value: 'Count', angle: 90, position: 'insideRight', fontSize: 11, fill: 'var(--color-text-faint)' }} />
          <Tooltip
            cursor={{ fill: 'var(--color-surface-hover)', opacity: 0.4 }}
            content={<ChartTooltip formatter={(v: number, name: string) => (name === names[0] ? money(v, currency) : formatNumber(v))} />}
          />
          <Legend wrapperStyle={{ fontSize: fontPx('base'), paddingTop: 8 }} iconType="circle" iconSize={8} itemSorter={null} />
          {/* live seriesFor(): the amount as columns, the three counts as lines (Invoices solid, orders dashed, new customers dotted), all four always in the legend */}
          <Bar yAxisId="amount" dataKey="income" name={names[0]} fill="var(--color-chart-1)" radius={[3, 3, 0, 0]} maxBarSize={22} />
          <Line yAxisId="count" type="monotone" dataKey="sales" name={names[1]} stroke="var(--color-chart-5)" strokeWidth={2} dot={false} />
          <Line yAxisId="count" type="monotone" dataKey="orders" name={names[2]} stroke="var(--color-chart-3)" strokeWidth={2} strokeDasharray="6 4" dot={false} />
          <Line yAxisId="count" type="monotone" dataKey="customers" name={names[3]} stroke="var(--color-chart-4)" strokeWidth={2} strokeDasharray="2 3" dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </GlassCard>
  )
}

function Last7Card({ rows, tab, currency, title }: { rows: DashInvoiceRow[]; tab: 'sales' | 'purchase'; currency: string; title?: string }) {
  const text = SIDE_TEXT[tab]
  return (
    <GlassCard className="lg:col-span-7" header={<CardHeader icon={Receipt} title={title || text.last7} />} action={<ViewAll to={text.list} />}>
      {rows.length === 0 ? (
        <EmptyState icon={Inbox} title={text.empty[0]} text={text.empty[1]} />
      ) : (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-sm text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium py-2 px-2">#</th>
                <th className="font-medium py-2 px-2">Invoice No</th>
                <th className="font-medium py-2 px-2">{text.party}</th>
                <th className="font-medium py-2 px-2 text-right">Amount</th>
                <th className="font-medium py-2 px-2">Date</th>
                <th className="font-medium py-2 px-2">Status</th>
                <th className="font-medium py-2 px-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, LAST_ROWS).map((row, i) => {
                const to = resolveLegacyRoute(row.href)
                return (
                  <tr key={`${row.id ?? row.ref}-${i}`} className="border-b border-border/50 hover:bg-surface-alt transition-colors">
                    <td className="py-2.5 px-2 text-text-faint tabular-nums">{i + 1}</td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      {to ? (
                        <Link to={to} className="inline-flex items-center gap-1.5 text-brand font-medium hover:underline">
                          <FileText size={13} />
                          {row.ref}
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-text font-medium">
                          <FileText size={13} />
                          {row.ref}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 max-w-[180px] truncate">
                      {row.partyId ? (
                        <Link to={ROUTES.customerDetail.replace(':id', String(row.partyId))} className="text-brand hover:underline" title={row.party}>
                          {row.party}
                        </Link>
                      ) : (
                        <span className="text-text">{row.party}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums font-medium text-text whitespace-nowrap">{row.amount === null ? '—' : money(row.amount, currency)}</td>
                    <td className="py-2.5 px-2 text-text-muted whitespace-nowrap">{row.date}</td>
                    <td className="py-2.5 px-2">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${statusTone(row.statusCode)}`}>{row.status}</span>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {to && (
                        <Link to={to} title="View" aria-label={`View ${row.ref}`} className="inline-flex p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-brand transition-colors">
                          <Eye size={14} />
                        </Link>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </GlassCard>
  )
}

function CountryCard({ side, tab, currency }: { side: DashSide; tab: 'sales' | 'purchase'; currency: string }) {
  const text = SIDE_TEXT[tab]
  return (
    <GlassCard className="lg:col-span-5" header={<CardHeader icon={Globe} title={text.countries} tone="info" />} action={<ViewAll to={text.list} />}>
      {/* 200px high, like the classic map. */}
      <div className="mb-3">
        <WorldMapDecoration markers={side.markers} lines={side.lines} className="block w-full h-[200px]" />
      </div>
      {side.countries.length === 0 ? (
        <EmptyState icon={Inbox} title="No country data" text="Regional totals will appear here." />
      ) : (
        <div className="max-h-[7.5rem] space-y-2.5 overflow-y-auto soft-scrollbar pr-1">
          {side.countries.map((c) => (
            <div key={`${c.code}-${c.name}`} className="flex items-center gap-2.5 text-sm">
              <span className="w-6 shrink-0">
                {c.code && (
                  <img
                    src={resolveBackendAsset(`/theme/common/flags/${c.code}.png`)}
                    alt=""
                    className="w-6 h-4 object-cover rounded-[2px]"
                    onError={(e) => {
                      e.currentTarget.style.visibility = 'hidden'
                    }}
                  />
                )}
              </span>
              <span className="min-w-0 flex-[0_1_7rem] truncate font-medium text-text" title={c.name}>
                {c.name}
              </span>
              <div className="flex-1 min-w-6 h-1.5 rounded-full bg-surface-alt overflow-hidden">
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.max(0, c.percent))}%` }} />
              </div>
              <span className="shrink-0 text-text-muted tabular-nums text-xs">{money(c.amount, currency)}</span>
              <span className="w-9 shrink-0 text-right text-text-faint tabular-nums text-xs">{c.percent}%</span>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  )
}

function BankCard({ banks }: { banks: HomeDashboard['banks'] }) {
  return (
    <GlassCard className="xl:grow xl:basis-0" header={<CardHeader icon={Landmark} title="Bank Details" tone="success" />} action={<ViewAll to={ROUTES.bankingAccounts} />}>
      {banks.length === 0 ? (
        <EmptyState icon={Landmark} title="No bank accounts" text="Bank account balances will appear here." />
      ) : (
        <div className="space-y-2">
          {banks.map((b, i) => {
            const up = b.amount >= 0
            const name = b.id ? (
              <Link to={ROUTES.bankingAccountDetail.replace(':id', String(b.id))} className="truncate font-medium text-text hover:text-brand hover:underline">
                {b.name}
              </Link>
            ) : (
              <span className="truncate font-medium text-text">{b.name}</span>
            )
            return (
              <div key={b.id ?? `bank-${i}`} className="flex items-center gap-2.5">
                <span className={`shrink-0 w-7 h-7 rounded-lg grid place-items-center ${TONE_CLS.success}`}>
                  <Landmark size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    {name}
                    <span className={`inline-flex shrink-0 items-center gap-0.5 text-xs ${up ? 'text-success' : 'text-danger'}`}>
                      {up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                      {b.percent}%
                    </span>
                  </div>
                  <div className="mt-0.5 h-1 rounded-full bg-surface-alt overflow-hidden">
                    <div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, Math.max(0, b.percent))}%` }} />
                  </div>
                  <p className={`text-xs tabular-nums ${up ? 'text-text-muted' : 'text-danger'}`}>{money(b.amount, b.currency)}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </GlassCard>
  )
}

const ATTENTION_TONES: Record<string, StatTone> = { warning: 'warning', danger: 'danger', primary: 'brand', info: 'info', success: 'success' }

function attentionIcon(href: string, title: string): LucideIcon {
  if (/zra/i.test(href)) return AlertTriangle
  if (/propal/i.test(href) || /quotation/i.test(title)) return ClipboardList
  if (/stock/i.test(href) || /stock/i.test(title)) return Boxes
  if (/bank/i.test(href)) return Landmark
  return FileText
}

function AttentionCard({ items }: { items: HomeDashboard['attention'] }) {
  return (
    <GlassCard
      className="xl:grow xl:basis-0"
      header={<CardHeader icon={AlertTriangle} title="Needs Your Attention" tone="warning" />}
      action={<ViewAll to={ROUTES.invoiceList} />}
    >
      {items.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="All clear" text="Nothing requires your attention right now." />
      ) : (
        <div className="space-y-1">
          {items.map((item) => {
            const tone = ATTENTION_TONES[item.variant] ?? 'brand'
            const Icon = attentionIcon(item.href, item.title)
            const to = resolveLegacyRoute(item.href) ?? (item.href === ROUTES.zraPendingSales ? item.href : null)
            const body = (
              <>
                <span className={`shrink-0 w-8 h-8 rounded-xl grid place-items-center ${TONE_CLS[tone]}`}>
                  <Icon size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-text truncate">{item.title}</span>
                  <span className="block text-xs text-text-faint truncate">{item.sub}</span>
                </span>
                <span className={`shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full ${TONE_CLS[tone]}`}>{formatNumber(item.count)}</span>
                {to && <ChevronRight size={16} className="shrink-0 text-text-faint" />}
              </>
            )
            return to ? (
              <Link key={item.title} to={to} className="flex items-center gap-2.5 rounded-xl p-2 -mx-2 hover:bg-surface-alt transition-colors">
                {body}
              </Link>
            ) : (
              <div key={item.title} className="flex items-center gap-2.5 rounded-xl p-2 -mx-2">
                {body}
              </div>
            )
          })}
        </div>
      )}
    </GlassCard>
  )
}

const QUICK_ACTION_ICONS: Array<[RegExp, LucideIcon, StatTone]> = [
  [/sale/i, FilePlus, 'brand'],
  [/invoice/i, FileText, 'info'],
  [/product/i, PackagePlus, 'warning'],
  [/purchase/i, ShoppingBag, 'info'],
  [/customer/i, UserPlus, 'success'],
  [/zra/i, RefreshCw, 'brand'],
]

function QuickActionsCard({ actions }: { actions: HomeDashboard['quickActions'] }) {
  return (
    <GlassCard className="xl:grow xl:basis-0" header={<CardHeader icon={Zap} title="Quick Actions" tone="brand" />}>
      <div className="grid auto-rows-[minmax(4.5rem,6.5rem)] grid-cols-3 gap-2.5">
        {actions.map((action) => {
          const [, Icon, tone] = QUICK_ACTION_ICONS.find(([re]) => re.test(action.label)) ?? [null, Zap, 'brand' as StatTone]
          const to = resolveLegacyRoute(action.href)
          const body = (
            <>
              <span className={`w-8 h-8 rounded-xl grid place-items-center ${TONE_CLS[tone]}`}>
                <Icon size={16} />
              </span>
              <span className="text-xs font-medium text-text leading-tight">{action.label}</span>
            </>
          )
          const cls = 'flex flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-alt/50 py-2.5 px-1.5 text-center'
          return to ? (
            <Link key={action.label} to={to} className={`${cls} hover:bg-surface-alt transition-colors`}>
              {body}
            </Link>
          ) : (
            <span key={action.label} aria-disabled="true" title="This page is not available in the new interface yet" className={`${cls} opacity-50 cursor-not-allowed`}>
              {body}
            </span>
          )
        })}
      </div>
    </GlassCard>
  )
}

export function HomeOverview({ username, dashboard }: { username: string; dashboard: HomeDashboard }) {
  const [tab, setTab] = useState<'sales' | 'purchase'>('sales')
  const { theme } = useTheme()
  const { date, time } = useClock()
  const side = tab === 'sales' ? dashboard.sales : dashboard.purchase
  const currency = dashboard.kpis.todaySales?.currency || dashboard.kpis.unpaid?.currency || 'ZMW'

  return (
    <div className="flex min-h-full flex-1 flex-col gap-4">
      {/* ── Greeting + today's KPI cards ─────────────────────────────────── */}
      <div
        className="relative shrink-0 overflow-hidden rounded-2xl p-5 bg-[linear-gradient(135deg,var(--color-hero-from)_0%,var(--color-hero-via)_55%,var(--color-surface)_100%)] border border-border shadow-sm"
        style={
          theme === 'blue-metal'
            ? {
                backgroundImage: "linear-gradient(90deg, rgba(5,17,31,0.94) 0%, rgba(5,17,31,0.82) 52%, rgba(5,17,31,0.66) 100%), url('/blue-metal-dashboard.jpg')",
                backgroundSize: 'cover',
                backgroundPosition: 'center 54%',
              }
            : undefined
        }
      >
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="grid h-9 w-9 place-items-center rounded-full border border-white/15 bg-black/30 text-xl">{getGreetingEmoji()}</span>
              <h2 className="text-xl font-bold text-hero-heading">
                {getGreeting()}, {username}!
              </h2>
            </div>
            <p className="text-text-muted text-sm">Here&apos;s what&apos;s happening with your business today.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dashboard.cashSession && (
              <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${dashboard.cashSession === 'open' ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>
                Cash Session: {dashboard.cashSession === 'open' ? 'Open' : 'Closed'}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 px-3 py-1.5 text-xs font-medium text-hero-heading backdrop-blur-sm">
              <CalendarDays size={13} />
              {date}
              <span className="text-text-faint">·</span>
              <span className="tabular-nums">{time}</span>
            </span>
          </div>
        </div>

        <div data-no-stat-shrink className="relative z-10 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <KpiTile kpi={dashboard.kpis.todaySales} label="Today's Sales" icon={ShoppingCart} accent="#3b82f6" />
          <KpiTile kpi={dashboard.kpis.todayPurchase} label="Today's Purchase" icon={ShoppingBag} accent="#14b8a6" />
          <KpiTile kpi={dashboard.kpis.unpaid} label="Unpaid Invoices" icon={FileText} accent="#d99a2b" />
          <KpiTile kpi={dashboard.kpis.zraSigned} label="ZRA Signed Invoices" icon={ShieldCheck} accent="#7c6ff0" />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch flex-1">
        {/* ── Sales / Purchase tab: donut, analytics, last 7, by country ── */}
        <div className="xl:col-span-9 flex flex-col gap-4 min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <DonutCard side={side} tab={tab} onTab={setTab} />
            <AnalyticsCard key={tab} side={side} tab={tab} />
          </div>
          <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 gap-4">
            <Last7Card rows={side.last7} tab={tab} currency={currency} title={side.lastTitle} />
            <CountryCard side={side} tab={tab} currency={currency} />
          </div>
        </div>

        {/* ── Bank balances, attention items, quick actions ─────────────── */}
        <div className="xl:col-span-3 min-w-0 xl:relative">
          <div className="flex flex-col gap-4 xl:absolute xl:inset-0">
          <BankCard banks={dashboard.banks} />
          <AttentionCard items={dashboard.attention} />
          <QuickActionsCard actions={dashboard.quickActions} />
          </div>
        </div>
      </div>
    </div>
  )
}
