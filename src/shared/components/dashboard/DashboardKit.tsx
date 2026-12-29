import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BarChart2, LayoutGrid, Package, PieChart as PieChartIcon } from 'lucide-react'
import { useTheme, usesBlueLayout } from '../../../context/ThemeContext'
import { formatMoney } from '../../../utils/format'

// The pie is loaded on demand: recharts is large and DashboardKit is imported by almost every page.
const InvoiceStatusPie = lazy(() => import('./InvoiceStatusPie'))
const MonthlyBars = lazy(() => import('./MonthlyBars'))

// Shared building blocks for the "module dashboard" pages ported from the
// reference app (Sales, Purchases, Warehouse, Payroll, ...) — each one is an
// Overall-Statistics stat-card row + a Today's-Activity row + a
// chart/status-table/top-list three-column row, just with different labels,
// icons, and data. Factored out here after the second near-identical copy
// (Sales, then Purchases) rather than duplicated a third time.

export const fmtZMW = (n: number) => `${formatMoney(n)} ZMW`

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
export function fmtLongDate(d: Date) {
  return `${String(d.getDate()).padStart(2, '0')} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`app-card bg-surface-alt border border-border rounded-xl p-4 h-full flex flex-col ${className}`}>{children}</div>
}

// Purely a visual texture next to the number (same role as the page banner's
// own background chart graphic, see PageBanner.tsx) — a fixed bar pattern
// derived from the label text, not a plot of any real daily/weekly figures.
// No per-tile time series exists on the backend for these totals, so this
// never claims to show one: heights are deterministic (stable across
// re-renders, same tile always looks the same) rather than random noise.
function decorativeBarHeights(seed: string): number[] {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return Array.from({ length: 8 }, (_, i) => {
    h = (h * 1103515245 + 12345) >>> 0
    return 25 + (h % 75) + i // mild upward drift, same flavor as the reference tile
  }).map((v) => Math.min(100, v))
}

function DecorativeSparkline({ seed, color }: { seed: string; color: string }) {
  const heights = decorativeBarHeights(seed)
  return (
    <span className="hidden lg:flex h-8 w-10 shrink-0 items-end gap-[2px]" aria-hidden="true">
      {heights.map((v, i) => (
        <i key={i} className="block w-[3px] rounded-sm" style={{ height: `${v}%`, background: color, opacity: 0.35 + (v / 100) * 0.55 }} />
      ))}
    </span>
  )
}

const DETAIL_TILE_ACCENT: Record<IconColor, string> = {
  blue: '#3b82f6',
  cyan: '#06b6d4',
  green: '#10b981',
  amber: '#f59e0b',
  rose: '#ec4899',
  violet: '#8b5cf6',
  indigo: '#6366f1',
}

export function DetailMetricTile({
  label,
  value,
  icon: Icon,
  color = 'blue',
  sparkline = true,
}: {
  label: string
  value: ReactNode
  icon: ComponentType<{ size?: number; className?: string }>
  color?: IconColor
  // Off for tiles whose value isn't a running total (dates, labels, free text) —
  // a trend-shaped decoration next to "Start Date: 01/01/2026" would be misleading.
  sparkline?: boolean
}) {
  return (
    <div className="flex flex-1 min-w-[175px] items-center gap-2.5 px-3 first:pl-1 last:pr-1">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${ICON_STYLES[color]}`}>
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text-faint uppercase tracking-wide">{label}</p>
        <p className="mt-0.5 truncate text-lg font-bold text-text!">{value}</p>
      </div>
      {sparkline && <DecorativeSparkline seed={label} color={DETAIL_TILE_ACCENT[color]} />}
    </div>
  )
}

// Lays out a row of DetailMetricTile with a vertical divider between each —
// the common KPI strip shared by every detail page (Customer, Project,
// Warehouse, Inventory, Pay Run, ...).
export function DetailMetricRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center divide-x divide-border ${className}`}>{children}</div>
}

export function SectionHeading({ icon: Icon, children }: { icon: ComponentType<{ size?: number; className?: string }>; children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 font-semibold text-text!">
      <Icon size={16} className="text-brand" /> {children}
    </h3>
  )
}

// A centred icon, title and line of text for a card with nothing to draw (the classic dashboards' "No purchases yet", "Nothing to chart yet").
export function EmptyPanel({ icon: Icon, title, text }: { icon: ComponentType<{ size?: number }>; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-1 py-6 px-4">
      <span className="w-14 h-14 rounded-xl flex items-center justify-center bg-surface text-text-faint mb-2">
        <Icon size={26} />
      </span>
      <p className="font-semibold text-text!">{title}</p>
      <p className="text-sm text-text-muted max-w-md">{text}</p>
    </div>
  )
}

// The "View all →" link at the right of a card heading (the classic Sales dashboard puts one on the status cards).
export function ViewAllLink({ to, children = 'View all' }: { to: string; children?: ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-1 text-xs font-medium text-brand hover:underline">
      {children} <ArrowRight size={12} />
    </Link>
  )
}

export const ICON_STYLES = {
  blue: 'bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400',
  cyan: 'bg-cyan-50 text-cyan-500 dark:bg-cyan-500/10 dark:text-cyan-400',
  green: 'bg-emerald-50 text-emerald-500 dark:bg-emerald-500/10 dark:text-emerald-400',
  amber: 'bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400',
  rose: 'bg-rose-50 text-rose-500 dark:bg-rose-500/10 dark:text-rose-400',
  violet: 'bg-violet-50 text-violet-500 dark:bg-violet-500/10 dark:text-violet-400',
  indigo: 'bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10 dark:text-indigo-400',
} as const
export type IconColor = keyof typeof ICON_STYLES

// Solid-filled status pills for a detail page's identity row (Customer /
// Active / "It is succeeded", ...) — same semantic tones every soft badge in
// this app already uses, just filled solid rather than tinted, for the rows
// that sit directly on the banner's own dark/photo surface where a soft tint
// reads too faint.
export type PillTone = 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'
const PILL_STYLES: Record<PillTone, string> = {
  brand: 'bg-brand text-white brightness-90',
  success: 'bg-success text-white brightness-90',
  warning: 'bg-warning text-white brightness-90',
  danger: 'bg-danger text-white brightness-90',
  info: 'bg-info text-white brightness-90',
  neutral: 'bg-surface-hover text-text-muted',
}

export function StatusPill({ tone = 'neutral', icon: Icon, children }: { tone?: PillTone; icon?: ComponentType<{ size?: number }>; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${PILL_STYLES[tone]}`}>
      {Icon && <Icon size={12} />}
      {children}
    </span>
  )
}

// One of the small identity-row chips that pair a colored icon square with a
// value (a customer/supplier code, a location, ...) — with an optional label
// line above the value when there's room to name what the value is.
export function InfoChip({
  icon: Icon,
  label,
  value,
  color = 'blue',
}: {
  icon: ComponentType<{ size?: number }>
  label?: string
  value: ReactNode
  color?: IconColor
}) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ICON_STYLES[color]}`}>
        <Icon size={15} />
      </span>
      {label ? (
        <span className="min-w-0 leading-tight">
          <span className="block text-xs text-text-faint whitespace-nowrap">{label}</span>
          <span className="block text-sm font-semibold text-text! truncate">{value}</span>
        </span>
      ) : (
        <span className="text-sm font-semibold text-text! truncate">{value}</span>
      )}
    </span>
  )
}

export interface StatCardLink {
  label: string
  path: string
}

export function StatCard({
  label,
  count,
  color,
  icon: Icon,
  listPath,
  newPath,
  extraLink,
  className,
}: {
  label: string
  count: number
  color: IconColor
  icon: ComponentType<{ size?: number }>
  listPath?: string
  newPath?: string
  extraLink?: StatCardLink
  className?: string
}) {
  const { theme } = useTheme()
  const compact = usesBlueLayout(theme)
  return (
    <Card className={`${className ?? ''} ${compact ? 'blue-compact-card' : '!p-3'} flex flex-col ${compact ? 'gap-1' : 'gap-2'}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">{label}</p>
          <p className={`${compact ? 'text-base leading-tight mt-0.5' : 'text-2xl mt-1'} font-bold text-text!`}>{count}</p>
        </div>
        <span className={`shrink-0 ${compact ? 'w-6 h-6 rounded-md' : 'w-9 h-9 rounded-lg'} flex items-center justify-center ${ICON_STYLES[color]}`}>
          <Icon size={compact ? 14 : 18} />
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs">
        {listPath && (
          <Link to={listPath} className="flex items-center gap-1 text-brand hover:underline">
            <LayoutGrid size={11} /> List
          </Link>
        )}
        {newPath && (
          <Link to={newPath} className="flex items-center gap-1 text-brand hover:underline">
            + New
          </Link>
        )}
        {extraLink && (
          <Link to={extraLink.path} className="flex items-center gap-1 text-brand hover:underline">
            + {extraLink.label}
          </Link>
        )}
      </div>
    </Card>
  )
}

export function TodayStatCard({
  label,
  value,
  caption,
  icon: Icon,
  color,
}: {
  label: string
  value: string
  caption: ReactNode
  icon: ComponentType<{ size?: number }>
  color: IconColor
}) {
  const { theme } = useTheme()
  const compact = usesBlueLayout(theme)
  return (
    <Card className={`${compact ? 'blue-compact-card gap-2' : '!p-3 gap-3'} !flex-row items-center justify-between`}>
      <div>
        <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">{label}</p>
        <p className={`${compact ? 'text-base leading-tight mt-0.5' : 'text-xl mt-1'} font-bold text-text!`}>{value}</p>
        <div className="text-xs text-text-faint mt-0.5">{caption}</div>
      </div>
      <span className={`shrink-0 ${compact ? 'w-6 h-6 rounded-md' : 'w-10 h-10 rounded-lg'} flex items-center justify-center ${ICON_STYLES[color]}`}>
        <Icon size={compact ? 14 : 20} />
      </span>
    </Card>
  )
}

// A stat card showing two related counts stacked (e.g. "Validated" +
// "Draft", or "Running total" + "Started this month") instead of one big
// number — the reference dashboards use this whenever a single metric alone
// wouldn't convey the split that matters.
export function TwoValueStatCard({
  label,
  primary,
  primaryLabel,
  secondary,
  secondaryLabel,
  icon: Icon,
  color,
}: {
  label: string
  primary: number
  primaryLabel: string
  secondary: number
  secondaryLabel: string
  icon: ComponentType<{ size?: number }>
  color: IconColor
}) {
  const { theme } = useTheme()
  const compact = usesBlueLayout(theme)
  return (
    <Card className={`${compact ? 'blue-compact-card gap-2' : '!p-3 gap-3'} !flex-row items-center justify-between`}>
      <div>
        <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">{label}</p>
        <p className={`${compact ? 'text-base leading-tight mt-0.5' : 'text-xl mt-1'} font-bold text-text!`}>
          {primary} <span className="text-xs font-normal text-text-faint">{primaryLabel}</span>
        </p>
        <p className={`${compact ? 'text-xs mt-0' : 'text-sm mt-0.5'} font-semibold text-text!`}>
          {secondary} <span className="text-xs font-normal text-text-faint">{secondaryLabel}</span>
        </p>
      </div>
      <span className={`shrink-0 ${compact ? 'w-6 h-6 rounded-md' : 'w-10 h-10 rounded-lg'} flex items-center justify-center ${ICON_STYLES[color]}`}>
        <Icon size={compact ? 14 : 20} />
      </span>
    </Card>
  )
}

export interface InvoiceStatusRow {
  status: string
  count: number
  amount: number
}

// byAmount: the slices are the amount of each status (the classic Sales dashboard donut), with the grand total in the centre and a legend below;
// without it the slices are the counts, as before.
export function InvoiceStatusChart({
  title,
  rows,
  byAmount = false,
  viewAllPath,
  empty,
  colors,
}: {
  title: string
  rows: InvoiceStatusRow[]
  byAmount?: boolean
  viewAllPath?: string
  // slice colours of the amount donut (the status colours of the Sales dashboard by default)
  colors?: string[]
  // what to show when no status has a document (the default is the plain "Not enough data..." line)
  empty?: ReactNode
}) {
  const hasData = rows.some((row) => row.count > 0)
  return (
    <Card>
      <div className="flex items-center justify-between">
        <SectionHeading icon={PieChartIcon}>{title}</SectionHeading>
        {viewAllPath && <ViewAllLink to={viewAllPath} />}
      </div>
      <div className="flex-1 min-h-56 flex items-center justify-center mt-2">
        {hasData ? (
          <Suspense fallback={<p className="text-sm text-text-faint">Loading chart…</p>}>
            <InvoiceStatusPie rows={rows} byAmount={byAmount} colors={colors} />
          </Suspense>
        ) : (
          (empty ?? <p className="text-sm text-text-faint">Not enough data...</p>)
        )}
      </div>
    </Card>
  )
}

export interface MonthlySeries {
  name: string
  // twelve amounts, January first
  data: number[]
}

// A bar per month for each series (the classic "Invoiced per month": the previous year next to the current one), with a summary row above it.
export function MonthlyBarsCard({
  title,
  series,
  summary,
  linkPath,
  linkLabel = 'Statistics',
  className = '',
  empty,
}: {
  title: string
  series: MonthlySeries[]
  summary?: ReactNode
  linkPath?: string
  linkLabel?: string
  className?: string
  // shown in place of the chart when every month is empty
  empty?: ReactNode
}) {
  return (
    <Card className={className}>
      <div className="flex items-center justify-between">
        <SectionHeading icon={BarChart2}>{title}</SectionHeading>
        {linkPath && <ViewAllLink to={linkPath}>{linkLabel}</ViewAllLink>}
      </div>
      {summary}
      {/* 240px is MonthlyBars' own minimum height: reserved before the chart code arrives, so nothing below moves. */}
      <div className={`flex-1 min-h-[240px] mt-3 ${empty ? 'flex items-center justify-center' : ''}`}>
        {empty ?? (
          <Suspense fallback={<p className="text-sm text-text-faint">Loading chart…</p>}>
            <MonthlyBars series={series} />
          </Suspense>
        )}
      </div>
    </Card>
  )
}

// rowHref: where a status row leads (the classic page links each status to the invoice list filtered by it); rows without one stay plain text.
export function InvoiceStatusTable({
  title,
  rows,
  rowHref,
  viewAllPath,
}: {
  title: string
  rows: InvoiceStatusRow[]
  rowHref?: (row: InvoiceStatusRow, index: number) => string | undefined
  viewAllPath?: string
}) {
  const total = rows.reduce((acc, row) => ({ count: acc.count + row.count, amount: acc.amount + row.amount }), { count: 0, amount: 0 })
  return (
    <Card className="!p-0 overflow-x-auto">
      <div className="flex items-center justify-between p-4 pb-0">
        <SectionHeading icon={LayoutGrid}>{title}</SectionHeading>
        {viewAllPath && <ViewAllLink to={viewAllPath} />}
      </div>
      <table className="w-full text-sm mt-3">
        <thead>
          <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-y border-border bg-surface">
            <th className="font-medium px-4 py-2.5">Status</th>
            <th className="font-medium px-4 py-2.5 text-right">Count</th>
            <th className="font-medium px-4 py-2.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const href = rowHref?.(row, index)
            return (
            <tr key={row.status} className="border-b border-border">
              <td className="px-4 py-3 text-text-muted">
                {href ? (
                  <Link to={href} className="text-text-muted hover:text-brand hover:underline">
                    {row.status}
                  </Link>
                ) : (
                  row.status
                )}
              </td>
              <td className="px-4 py-3 text-right">
                <span className="inline-block min-w-6 rounded bg-surface-hover px-1.5 text-text-muted">{row.count}</span>
              </td>
              <td className="px-4 py-3 text-right text-text! tabular-nums">{formatMoney(row.amount)} ZMW</td>
            </tr>
            )
          })}
          <tr className="font-semibold">
            <td className="px-4 py-3 text-text!">Total</td>
            <td className="px-4 py-3 text-right">
              <span className="inline-block min-w-6 rounded bg-brand/10 px-1.5 text-brand">{total.count}</span>
            </td>
            <td className="px-4 py-3 text-right text-text! tabular-nums">{formatMoney(total.amount)} ZMW</td>
          </tr>
        </tbody>
      </table>
    </Card>
  )
}

export interface ActionTileSpec {
  icon: ComponentType<{ size?: number }>
  label: string
  color?: IconColor
}

// Cycled when an action doesn't specify its own color, so every
// ActionGroupCard gets varied, legible icon badges (matching the reference
// app's colorful per-action icons) without every call site needing to pick
// one explicitly.
const ACTION_TILE_COLORS: IconColor[] = ['blue', 'green', 'amber', 'violet', 'rose', 'cyan', 'indigo']

// A stub-safe action button: disabled/inert until a real route exists for it,
// so pages can show the full reference layout without inventing fake links.
// Pass `path` once the corresponding page is built.
export function ActionTile({ icon: Icon, label, path, color = 'blue' }: ActionTileSpec & { path?: string }) {
  const className = 'group flex flex-col items-center justify-center gap-2 rounded-lg bg-surface border border-border p-3 text-center text-xs transition-all'
  const badge = (
    <span className={`w-9 h-9 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110 ${ICON_STYLES[color]}`}>
      <Icon size={18} />
    </span>
  )
  if (path) {
    return (
      <Link to={path} className={`${className} text-text hover:border-brand/40 hover:shadow-sm hover:-translate-y-0.5`}>
        {badge}
        {label}
      </Link>
    )
  }
  return (
    <button type="button" disabled title="Not built yet" className={`${className} text-text-muted cursor-default opacity-70`}>
      {badge}
      {label}
    </button>
  )
}

export function ActionGroupCard({
  icon,
  title,
  actions,
  columns = 3,
  className = '',
}: {
  icon: ComponentType<{ size?: number; className?: string }>
  title: string
  actions: (ActionTileSpec & { path?: string })[]
  columns?: 2 | 3
  className?: string
}) {
  return (
    <Card className={className}>
      <SectionHeading icon={icon}>{title}</SectionHeading>
      <div className={`grid ${columns === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2 mt-3`}>
        {actions.map((a, i) => (
          <ActionTile key={a.label} icon={a.icon} label={a.label} path={a.path} color={a.color ?? ACTION_TILE_COLORS[i % ACTION_TILE_COLORS.length]} />
        ))}
      </div>
    </Card>
  )
}

export interface TopProductRow {
  product: string
  count: number
  // the product reference and id: the classic list prints "ref - label" and links each name to the product card
  ref?: string
  id?: number
}

export function TopProductsTable({
  icon,
  title,
  year,
  rows,
  emptyLabel = 'No data yet.',
  emptyTitle,
  years,
  onYearChange,
  productHref,
  countLabel = 'Count',
  total,
  liveCase,
}: {
  icon: ComponentType<{ size?: number; className?: string }>
  title: string
  year: number
  rows: TopProductRow[]
  emptyLabel?: string
  // with a title, an empty list shows the classic empty panel (title over emptyLabel) instead of the one-line note
  emptyTitle?: string
  // with both, the year badge becomes the classic page's year select (a live filter of the list)
  years?: number[]
  onYearChange?: (year: number) => void
  productHref?: (row: TopProductRow) => string | undefined
  countLabel?: string
  // with a value, a "Total" row closes the list (the live Sales dashboard, 28 Dec 2026: "Total 3,578.6")
  total?: number
  // the live Sales dashboard capitalises the product names like its other table cells ("T001 - Beer")
  liveCase?: boolean
}) {
  // the classic bar under each name: the row's share of the top row
  const max = rows.reduce((m, row) => Math.max(m, row.count), 0)
  // live prints the quantities with thousands separators and the decimals they have ("2,495", "101.5")
  const qty = (n: number) => (total === undefined ? String(n) : n.toLocaleString('en-US', { maximumFractionDigits: 8 }))
  return (
    <Card className="!p-0 overflow-x-auto">
      <div className="flex items-center justify-between p-4 pb-0">
        <SectionHeading icon={icon}>{title}</SectionHeading>
        {years && onYearChange ? (
          <select
            aria-label="Year"
            value={year}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="text-xs font-medium rounded-md border border-border bg-input-bg px-2 py-1 text-text-muted"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs font-medium rounded-md border border-border px-2 py-1 text-text-muted">{year}</span>
        )}
      </div>
      {/* the list is the top ten, shown whole as on the classic page: rank, product (with its bar) and quantity; a Total row when `total` is given */}
      <table data-no-autopage className="w-full text-sm mt-3">
        <thead>
          <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-y border-border bg-surface">
            <th className="font-medium px-4 py-2.5 w-10">#</th>
            <th className="font-medium px-4 py-2.5">Product</th>
            <th className="font-medium px-4 py-2.5 text-right">{countLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              {emptyTitle ? (
                <td colSpan={3} className="normal-case">
                  <EmptyPanel icon={Package} title={emptyTitle} text={emptyLabel} />
                </td>
              ) : (
                <td className="px-4 py-3 text-text-faint italic normal-case" colSpan={3}>
                  {emptyLabel}
                </td>
              )}
            </tr>
          )}
          {rows.map((row, i) => (
            <tr key={row.product} className="border-b border-border">
              <td className="px-4 py-3 text-text-faint tabular-nums">{i + 1}</td>
              <td className={`px-4 py-3 text-text-muted ${liveCase ? '' : 'normal-case'}`}>
                {productHref?.(row) ? (
                  <Link to={productHref(row)!} className="text-text-muted hover:text-brand hover:underline">
                    {row.product}
                  </Link>
                ) : (
                  row.product
                )}
                <div className="mt-1.5 h-1 rounded-full bg-surface-alt overflow-hidden" aria-hidden="true">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${max > 0 ? Math.round((row.count / max) * 100) : 0}%` }} />
                </div>
              </td>
              <td className="px-4 py-3 text-right text-text!">{qty(row.count)}</td>
            </tr>
          ))}
          {total !== undefined && (
            <tr className="font-semibold">
              <td className="px-4 py-3" />
              <td className="px-4 py-3 text-text">Total</td>
              <td className="px-4 py-3 text-right text-text!">{qty(total)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
  )
}
