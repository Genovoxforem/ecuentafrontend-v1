import { useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Activity, ArrowRight, Banknote, CalendarDays, CheckCheck, ChevronRight, CircleAlert, CircleCheck, ExternalLink, FileText, Package, Percent, ReceiptText, RefreshCw, ShoppingCart, TriangleAlert, Users, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { formatMoney } from '../../../utils/format'
import { useZraManualSync } from '../zraActions.queries'
import { DashboardFrame } from '../../../shared/components/dashboard/DashboardFrame'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { useZraServerStatus, type ZraSummary, type ZraSyncDetailRow } from '../zra.queries'
import { fontPx } from '../../../shared/fontScale'

// The ZRA Synchronization dashboard as the backend's custom/zra/zraindex.php draws it since Dec 2026 (read live on newecuenta, 7 Dec 2026): the date
// card, the year / Verify invoices / Manual sync bar, six metric cards, "Sync progress by category", "Synchronization details", the
// "ZRA connection" card with "Waiting to sync", and "Quick Actions". Labels, formulas and thresholds are the page's own script; the figures come from
// custom/zra/fapi/dashboard.php (the same answer as its zra_filter_api.php).

// formatPrice of zraindex.php: Intl currency ZMW ("ZMW 15,762.44", "-ZMW 2.00").
const fmt = (n: number) => `${n < 0 ? '-' : ''}ZMW ${formatMoney(Math.abs(n))}`
const fmtCount = (n: number) => n.toLocaleString('en-US')

// The "Verify invoices" button of the backend dashboard opens the ZRA Smart Invoice Portal's verify page in a frame (zraindex.php, zraVerifyDialog).
const ZRA_VERIFY_URL = 'https://siportal.zra.org.zm/basic/verify/indexInvoiceVerify'

type Level = 'good' | 'fair' | 'poor'
// zraLevel / zraBadgeForRate: above 80 % good, above 50 % fair, otherwise poor.
const levelOf = (rate: number): Level => (rate > 80 ? 'good' : rate > 50 ? 'fair' : 'poor')
const LEVEL_FILL: Record<Level, string> = { good: 'bg-[var(--color-success-fg)]', fair: 'bg-[var(--color-warning-fg)]', poor: 'bg-[var(--color-danger-fg)]' }
const LEVEL_BADGE: Record<Level, string> = { good: 'bg-success-bg text-success-fg', fair: 'bg-warning-bg text-warning-fg', poor: 'bg-danger-bg text-danger-fg' }

const TINT = {
  primary: 'bg-info-bg text-info-fg',
  danger: 'bg-danger-bg text-danger-fg',
  success: 'bg-success-bg text-success-fg',
  warning: 'bg-warning-bg text-warning-fg',
  purple: 'bg-surface-hover text-[var(--color-brand)]',
  info: 'bg-info-bg text-[var(--color-accent-cyan-2)]',
} as const
type Tint = keyof typeof TINT

function Dot({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full bg-current ${className}`} />
}

function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-border bg-surface-alt ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <h3 className="text-sm font-bold text-text!">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

// setKpiCard of the page: label, the succeeded figure, an "Unsynced: …" badge (or "All synced"), a meter of the succeeded share coloured by its level,
// and "of <total> · N% synced" (100 % when the total is 0).
function Metric({ label, icon: Icon, tint, value, badge, meter, note }: { label: string; icon: ComponentType<{ size?: number }>; tint: Tint; value: string; badge: { warn: boolean; text: string }; meter: number; note: string }) {
  const pct = Math.max(0, Math.min(100, meter))
  return (
    <div className="flex min-w-0 gap-2.5 rounded-xl border border-border bg-surface-alt p-3">
      <span className={`grid h-9 w-9 flex-none place-items-center rounded-lg ${TINT[tint]}`}>
        <Icon size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-text-muted">{label}</p>
        <p className="mt-0.5 truncate text-lg font-bold leading-7 text-text!" title={value}>{value}</p>
        <p className="mt-1.5">
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.warn ? 'bg-warning-bg text-warning-fg' : 'bg-success-bg text-success-fg'}`}>
            <Dot />
            {badge.text}
          </span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label={`${label} synced`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
          <span className={`block h-full rounded-full ${LEVEL_FILL[levelOf(pct)]}`} style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-text-faint">{note}</p>
      </div>
    </div>
  )
}

function syncMetric(label: string, icon: ComponentType<{ size?: number }>, tint: Tint, synced: number, unsynced: number, totalLabel: string, f: (n: number) => string) {
  const total = synced + unsynced
  const rate = total > 0 ? (synced / total) * 100 : total === 0 ? 100 : 0
  return (
    <Metric
      key={label}
      label={label}
      icon={icon}
      tint={tint}
      value={f(synced)}
      badge={unsynced !== 0 ? { warn: true, text: `Unsynced: ${f(unsynced)}` } : { warn: false, text: 'All synced' }}
      meter={rate}
      note={`${totalLabel} ${f(total)} · ${Math.round(rate)}% synced`}
    />
  )
}

const STATUS_BADGE: Record<ZraSyncDetailRow['status'], { label: string; cls: string }> = {
  poor: { label: 'Poor', cls: LEVEL_BADGE.poor },
  fair: { label: 'Fair', cls: LEVEL_BADGE.fair },
  good: { label: 'Good', cls: LEVEL_BADGE.good },
  complete: { label: 'Complete', cls: 'bg-success-bg text-success-fg' },
}

const ROW_ICONS: Record<string, { icon: ComponentType<{ size?: number }>; tint: Tint }> = {
  'Sales Invoices': { icon: ReceiptText, tint: 'primary' },
  'Credit Notes': { icon: FileText, tint: 'danger' },
  'Stock Items': { icon: Package, tint: 'info' },
  'VAT Amount': { icon: Percent, tint: 'warning' },
  'Purchase Amount': { icon: ShoppingCart, tint: 'purple' },
}

// Years list matches zraindex.php's own generation exactly (current year down to current year - 5); the summary endpoint takes a `year` param and
// filters by it, so this is a live filter, not decorative.
const CURRENT_YEAR = new Date().getFullYear()
const FILTER_YEARS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i)

const BTN = 'inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-60'
const PRIMARY_BTN = `${BTN} bg-brand text-white hover:opacity-90`
const OUTLINE_BTN = `${BTN} border border-brand text-brand hover:bg-surface-hover`

// The dashboard's "Manual sync": runs the full ZRA synchronization now (custom/zra/fapi/sync.php, the classic zra_run_sync.php job). Its status badge
// follows the classic button: "Running ZRA sync…" while it runs, "Sync completed (Ns)" or the backend's error, hidden again 12 seconds after the
// end; the dashboard numbers reload after a sync. The confirmation before the run is this app's own (a live ZRA run).
const SYNC_BADGE_MS = 12_000

function ManualSyncButton() {
  const sync = useZraManualSync()
  const confirm = useConfirm()
  const { reset, isSuccess, isError } = sync
  useEffect(() => {
    if (!isSuccess && !isError) return
    const t = window.setTimeout(() => reset(), SYNC_BADGE_MS)
    return () => window.clearTimeout(t)
  }, [isSuccess, isError, reset])

  const run = async () => {
    const ok = await confirm({
      title: 'Run the ZRA synchronization now?',
      message: 'This runs the full synchronization with the ZRA gateway and can take a while.',
      warningTitle: 'This talks to the live ZRA gateway.',
      warningMessage: 'Pending documents are exchanged with ZRA as part of the sync.',
      variant: 'default',
      confirmLabel: 'Run sync',
    })
    if (ok) sync.mutate()
  }

  return (
    <>
      {sync.isPending && (
        <span role="status" className="inline-flex items-center gap-1 rounded-full bg-info-bg px-2.5 py-0.5 text-xs font-semibold text-info-fg">
          <RefreshCw size={12} className="animate-spin" /> Running ZRA sync…
        </span>
      )}
      {sync.isSuccess && (
        <span role="status" className="inline-flex items-center gap-1 rounded-full bg-success-bg px-2.5 py-0.5 text-xs font-semibold text-success-fg">
          <CircleCheck size={12} /> Sync completed ({sync.data.durationSec}s)
        </span>
      )}
      {sync.isError && (
        <span role="alert" className="inline-flex max-w-64 items-center gap-1 rounded-full bg-danger-bg px-2.5 py-0.5 text-xs font-semibold text-danger-fg">
          <CircleAlert size={12} /> {sync.error instanceof Error ? sync.error.message : 'Sync failed'}
        </span>
      )}
      {/* the live dashboard shows no "last sync" line next to the button, so none is shown here */}
      <button type="button" onClick={run} disabled={sync.isPending} title="Run full ZRA synchronization now" className={PRIMARY_BTN}>
        <RefreshCw size={14} className={sync.isPending ? 'animate-spin' : ''} /> {sync.isPending ? 'Syncing…' : 'Manual sync'}
      </button>
    </>
  )
}

// The "Verify invoices" dialog: the ZRA Smart Invoice Portal's verify page in a frame (loaded only once opened), with a link to open it in its own tab.
function VerifyInvoicesDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Verify invoices" className="w-[min(1200px,96vw)] overflow-hidden rounded-xl border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <p className="flex items-center gap-2 text-sm font-bold text-text">
            <CheckCheck size={16} className="text-brand" /> Verify invoices <span className="font-normal text-text-muted">ZRA Smart Invoice Portal</span>
          </p>
          <div className="flex items-center gap-1.5">
            <a href={ZRA_VERIFY_URL} target="_blank" rel="noopener noreferrer" title="Open in a new tab" aria-label="Open in a new tab" className="grid h-8 w-8 place-items-center rounded-md border border-border text-text-muted hover:bg-surface-hover">
              <ExternalLink size={15} />
            </a>
            <button type="button" onClick={onClose} title="Close" aria-label="Close" className="grid h-8 w-8 place-items-center rounded-md border border-border text-text-muted hover:bg-surface-hover">
              <X size={15} />
            </button>
          </div>
        </div>
        <iframe src={ZRA_VERIFY_URL} title="ZRA invoice verification" className="block h-[76vh] w-full border-0" />
      </div>
    </div>
  )
}

// startZRAStatusChecker of the page: the backend asks the ZRA gateway for the branch sync status (quicklinks, getzraresponse) and prints "<code> - <message>".
// 000 and 001 = connected; network_error / 894 / "refused, unreachable, timed out, could not connect" = not reachable; any other answer = an error from ZRA.
type ConnState = 'checking' | 'ok' | 'bad' | 'warn'
interface Conn {
  state: ConnState
  title: string
  message: string
  time: string
  badge: string
}

function useConnection(): { conn: Conn; refresh: () => void; busy: boolean } {
  const { data, isFetching, isError, error, dataUpdatedAt, errorUpdatedAt, refetch } = useZraServerStatus()
  let conn: Conn = { state: 'checking', title: 'Checking connection…', message: 'Asking the ZRA server for its status.', time: '', badge: 'Checking ZRA…' }
  if (!isFetching) {
    if (data) {
      const text = `${data.code ? `${data.code} - ` : ''}${data.message}`.trim()
      const stamp = `Checked at ${new Date(dataUpdatedAt).toLocaleTimeString()} (${data.responseTimeMs} ms)`
      if (!text) conn = { state: 'warn', title: 'No answer from ZRA', message: 'The server returned an empty reply.', time: stamp, badge: 'ZRA answered with an error' }
      else if (data.code === '000' || data.code === '001') conn = { state: 'ok', title: 'Connected to ZRA', message: text, time: stamp, badge: 'ZRA connected' }
      else if (data.code === 'network_error' || data.code === '894' || /refused|unreachable|timed out|could not connect/i.test(text)) conn = { state: 'bad', title: 'ZRA is not reachable', message: text, time: stamp, badge: 'ZRA not reachable' }
      else conn = { state: 'warn', title: 'ZRA answered with an error', message: text, time: stamp, badge: 'ZRA answered with an error' }
    } else if (isError) {
      conn = {
        state: 'bad',
        title: 'Connection check failed',
        message: `Network connection failed: ${error instanceof Error ? error.message : 'unknown error'}`,
        time: `Checked at ${new Date(errorUpdatedAt).toLocaleTimeString()}`,
        badge: 'ZRA not reachable',
      }
    }
  }
  return { conn, refresh: () => void refetch(), busy: isFetching }
}

const CONN_STYLE: Record<ConnState, string> = {
  checking: 'border-border bg-surface text-text',
  ok: 'border-success/30 bg-success-bg text-success-fg',
  warn: 'border-warning/30 bg-warning-bg text-warning-fg',
  bad: 'border-danger/30 bg-danger-bg text-danger-fg',
}
const CONN_BADGE: Record<ConnState, string> = { checking: 'bg-surface-hover text-text-muted', ok: 'bg-success-bg text-success-fg', warn: 'bg-warning-bg text-warning-fg', bad: 'bg-danger-bg text-danger-fg' }

// "Mon, 07 Dec 2026" and the clock of the date card (refreshed every 30 s like the page).
function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  const p = (o: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-GB', o)
  return {
    date: `${p({ weekday: 'short' })}, ${p({ day: '2-digit' })} ${p({ month: 'short' })} ${p({ year: 'numeric' })}`,
    time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }
}

function YearFilter({ value, onChange }: { value: number | null; onChange: (year: number | null) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-text">
      <CalendarDays size={15} className="text-brand" aria-hidden /> Year
      <select
        value={value ?? 'all'}
        onChange={(e) => onChange(e.target.value === 'all' ? null : Number(e.target.value))}
        className="min-w-28 rounded-md border border-input-border bg-input-bg px-2.5 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30"
      >
        <option value="all">All years</option>
        {FILTER_YEARS.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  )
}

// updateSyncChart: 100 % stacked horizontal bars, Synced vs Unsynced per category (VAT in amounts), a % label on each part of 10 % or more, and a
// tooltip with the counts.
const CHART_ROWS: Array<{ name: string; category: string; money: boolean }> = [
  { name: 'Sales invoices', category: 'Sales Invoices', money: false },
  { name: 'Credit notes', category: 'Credit Notes', money: false },
  { name: 'Stock items', category: 'Stock Items', money: false },
  { name: 'VAT amount', category: 'VAT Amount', money: true },
]

interface ChartDatum {
  name: string
  synced: number
  unsynced: number
  money: boolean
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: ChartDatum }> }) {
  const d = payload?.[0]?.payload
  if (!active || !d) return null
  const f = d.money ? fmt : fmtCount
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-text">{d.name}</p>
      <p className="flex items-center gap-2 text-text">
        <span className="h-2.5 w-2.5 rounded-full bg-[#12a05c]" /> Synced: <b>{f(d.synced)}</b>
      </p>
      <p className="flex items-center gap-2 text-text">
        <span className="h-2.5 w-2.5 rounded-full bg-[#d9822b]" /> Unsynced: <b>{f(d.unsynced)}</b>
      </p>
    </div>
  )
}

function PercentLabel({ data, part, x = 0, y = 0, width = 0, height = 0, index = 0 }: { data: ChartDatum[]; part: 'synced' | 'unsynced'; x?: number; y?: number; width?: number; height?: number; index?: number }) {
  const d = data[index]
  const total = d ? d.synced + d.unsynced : 0
  const pct = d && total > 0 ? (d[part] / total) * 100 : 0
  if (pct < 10 || !width) return null
  return (
    <text x={x + width / 2} y={y + height / 2} fill="#fff" fontSize={11} fontWeight={600} textAnchor="middle" dominantBaseline="central">
      {Math.round(pct)}%
    </text>
  )
}

function SyncChart({ data }: { data: ChartDatum[] }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-4 text-xs text-text">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#12a05c]" /> Synced
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d9822b]" /> Unsynced
        </span>
      </div>
      <div className="h-[260px]" role="img" aria-label="Synced and unsynced share per category">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" stackOffset="expand" margin={{ left: 4, right: 12, top: 4, bottom: 4 }} barSize={16}>
            <CartesianGrid horizontal={false} strokeDasharray="3 6" stroke="var(--color-border)" opacity={0.6} />
            <XAxis type="number" domain={[0, 1]} ticks={[0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]} tickFormatter={(v: number) => `${Math.round(v * 100)}%`} tick={{ fontSize: fontPx('sm'), fill: 'var(--color-text-muted)' }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={96} tick={{ fontSize: fontPx('base'), fill: 'var(--color-text)' }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(138,151,165,.12)' }} />
            <Bar dataKey="synced" name="Synced" stackId="s" fill="#12a05c" radius={[4, 0, 0, 4]} isAnimationActive={false}>
              <LabelList content={(p) => <PercentLabel data={data} part="synced" x={Number(p.x)} y={Number(p.y)} width={Number(p.width)} height={Number(p.height)} index={Number(p.index)} />} />
            </Bar>
            <Bar dataKey="unsynced" name="Unsynced" stackId="s" fill="#d9822b" radius={[0, 4, 4, 0]} isAnimationActive={false}>
              <LabelList content={(p) => <PercentLabel data={data} part="unsynced" x={Number(p.x)} y={Number(p.y)} width={Number(p.width)} height={Number(p.height)} index={Number(p.index)} />} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function detailCell(row: ZraSyncDetailRow, v: number | null) {
  if (v === null) return '-'
  return row.money ? fmt(v) : fmtCount(v)
}

function WaitingRow({ to, tint, icon: Icon, title, sub, count }: { to: string; tint: Tint; icon: ComponentType<{ size?: number }>; title: string; sub: string; count: number }) {
  return (
    <Link to={to} className="flex items-center gap-3 border-t border-border px-1 py-2.5 hover:bg-surface-hover">
      <span className={`grid h-9 w-9 flex-none place-items-center rounded-lg ${TINT[tint]}`}>
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-text">{title}</span>
        <span className="block truncate text-xs text-text-muted">{sub}</span>
      </span>
      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${TINT[tint]}`}>{fmtCount(count)}</span>
      <ChevronRight size={15} className="text-text-faint" />
    </Link>
  )
}

const QUICK_ACTIONS: Array<{ label: string; to: string; icon: ComponentType<{ size?: number }>; tint: Tint }> = [
  { label: 'Invoice details', to: ROUTES.zraInvoiceDetails, icon: FileText, tint: 'primary' },
  { label: 'Pending sales', to: ROUTES.zraPendingSales, icon: TriangleAlert, tint: 'warning' },
  { label: 'Pending purchases', to: ROUTES.zraPendingPurchase, icon: ShoppingCart, tint: 'purple' },
  { label: 'Stock list', to: ROUTES.zraStockList, icon: Package, tint: 'info' },
  { label: 'Item details', to: ROUTES.zraItemDetails, icon: Banknote, tint: 'success' },
  { label: 'Customers', to: ROUTES.zraCustomerInfo, icon: Users, tint: 'danger' },
]

export function ZraOverview({ summary, year, onYearChange }: { summary: ZraSummary; year: number | null; onYearChange: (year: number | null) => void }) {
  const [verifyOpen, setVerifyOpen] = useState(false)
  const clock = useClock()
  const { conn, refresh, busy } = useConnection()

  const row = (category: string) => summary.details.find((r) => r.category === category)
  const sales = row('Sales Invoices')
  const credit = row('Credit Notes')
  const stock = row('Stock Items')
  const chart: ChartDatum[] = CHART_ROWS.map((c) => {
    const r = row(c.category)
    return { name: c.name, synced: r?.succeeded ?? 0, unsynced: r?.unsynced ?? 0, money: c.money }
  })
  const hasChart = chart.some((d) => d.synced > 0 || d.unsynced > 0)
  // The share of documents (invoices, credit notes, stock movements) already synced.
  const docs = [sales, credit, stock].reduce((a, r) => ({ total: a.total + (r?.succeeded ?? 0) + (r?.unsynced ?? 0), synced: a.synced + (r?.succeeded ?? 0) }), { total: 0, synced: 0 })
  const overall = docs.total > 0 ? Math.round((docs.synced / docs.total) * 100) : null

  const waiting = [
    sales && (sales.unsynced ?? 0) > 0 && (
      <WaitingRow key="s" to={ROUTES.zraPendingSales} tint="warning" icon={ReceiptText} title="Sales invoices" sub={sales.unsyncedAmount ? `${fmt(sales.unsyncedAmount)} not yet signed` : 'Not yet signed by ZRA'} count={sales.unsynced ?? 0} />
    ),
    credit && (credit.unsynced ?? 0) > 0 && (
      <WaitingRow key="c" to={ROUTES.zraPendingSales} tint="danger" icon={FileText} title="Credit notes" sub={credit.unsyncedAmount ? `${fmt(credit.unsyncedAmount)} not yet signed` : 'Not yet signed by ZRA'} count={credit.unsynced ?? 0} />
    ),
    stock && (stock.unsynced ?? 0) > 0 && <WaitingRow key="k" to={ROUTES.zraUnuploadedStockMovements} tint="info" icon={Package} title="Stock movements" sub="Not yet uploaded" count={stock.unsynced ?? 0} />,
  ].filter(Boolean)

  return (
    <DashboardFrame
      header={
        <>
          {/* The date, the time and the ZRA connection state sit in the page banner next to the two tabs (where the banner is not shown they stay on the page, on the right). */}
          <InBanner>
            <div className="ml-auto flex items-center gap-3 rounded-lg border border-border bg-surface-alt/60 px-2.5 py-0.5">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-surface-hover text-brand">
                <CalendarDays size={15} />
              </span>
              <span className="flex flex-col text-sm leading-tight">
                <span className="flex items-center gap-2 whitespace-nowrap text-text">
                  <b>{clock.date}</b>
                  <span className="text-text-muted">{clock.time}</span>
                </span>
                <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 text-[11px] font-semibold leading-4 ${CONN_BADGE[conn.state]}`}>
                  <Dot />
                  {conn.badge}
                </span>
              </span>
            </div>
          </InBanner>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-alt px-4 py-3">
            <YearFilter value={year} onChange={onYearChange} />
            <span className="flex-1" />
            <button type="button" onClick={() => setVerifyOpen(true)} className={OUTLINE_BTN}>
              <CheckCheck size={14} /> Verify invoices
            </button>
            <ManualSyncButton />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            {syncMetric('Sales invoices', ReceiptText, 'primary', summary.salesInvoices.succeededAmount, summary.salesInvoices.unsyncedAmount, 'of', fmt)}
            {syncMetric('Credit notes', FileText, 'danger', summary.creditNotes.succeededAmount, summary.creditNotes.unsyncedAmount, 'of', fmt)}
            {syncMetric('Income', Banknote, 'success', summary.income.succeededAmount, summary.income.unsyncedAmount, 'of combined', fmt)}
            {syncMetric('VAT amount', Percent, 'warning', summary.vatAmount.succeededAmount, summary.vatAmount.unsyncedAmount, 'of', fmt)}
            <Metric
              label="Purchase amount"
              icon={ShoppingCart}
              tint="purple"
              value={fmt(summary.purchaseAmount.amount)}
              badge={{ warn: false, text: 'Supplier invoices' }}
              meter={100}
              note={`${fmtCount(summary.purchaseAmount.count)} ${summary.purchaseAmount.count === 1 ? 'invoice' : 'invoices'}`}
            />
            {syncMetric('Stock items', Package, 'info', stock?.succeeded ?? 0, stock?.unsynced ?? 0, 'of', fmtCount)}
          </div>
        </>
      }
    >
      {/* both columns end on the same line: each is a flex column whose last card takes the space left over */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Card
            title="Sync progress by category"
            action={
              overall === null ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-hover px-2.5 py-0.5 text-xs font-semibold text-text-muted">
                  <Dot /> No documents
                </span>
              ) : (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${LEVEL_BADGE[levelOf(overall)]}`}>
                  <Dot /> {overall}% of documents synced
                </span>
              )
            }
          >
            <div className="px-5 pb-4 pt-3">
              {hasChart ? (
                <SyncChart data={chart} />
              ) : (
                <div role="status" className="py-10 text-center">
                  <p className="text-sm font-semibold text-text!">Nothing to show yet</p>
                  <p className="mt-1 text-sm text-text-muted">Sync progress appears once invoices or stock movements exist for this period.</p>
                </div>
              )}
            </div>
          </Card>

          <Card
            className="flex-1"
            title="Synchronization details"
            action={
              <Link to={ROUTES.zraInvoiceDetails} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                View all <ArrowRight size={14} />
              </Link>
            }
          >
            <div className="overflow-x-auto px-3 pb-3 pt-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs font-semibold text-text-muted">
                    <th className="px-3 py-2.5 text-left">Category</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-3 py-2.5 text-right">Synced</th>
                    <th className="px-3 py-2.5 text-right">Unsynced</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.details.map((r) => {
                    const badge = STATUS_BADGE[r.status]
                    const ico = ROW_ICONS[r.category]
                    const RowIcon = ico?.icon
                    return (
                      <tr key={r.category} className="border-t border-border">
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-2.5 font-semibold text-text">
                            {RowIcon && (
                              <span className={`grid h-7 w-7 place-items-center rounded-md ${TINT[ico.tint]}`}>
                                <RowIcon size={14} />
                              </span>
                            )}
                            {r.category}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-text">{detailCell(r, r.totalCount)}</td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-success">{detailCell(r, r.succeeded)}</td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-danger">{detailCell(r, r.unsynced)}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-semibold ${badge.cls}`}>
                            <Dot />
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <Card
            title="ZRA connection"
            action={
              <button type="button" onClick={refresh} disabled={busy} title="Check the connection again" aria-label="Check the ZRA connection again" className="grid h-8 w-8 place-items-center rounded-md border border-border text-text-muted hover:bg-surface-hover disabled:opacity-50">
                <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
              </button>
            }
          >
            <div className="px-5 pb-4 pt-3">
              <div className={`flex gap-3 rounded-lg border px-3 py-3 ${CONN_STYLE[conn.state]}`}>
                <span className="mt-0.5">
                  <Activity size={18} />
                </span>
                <span className="min-w-0 text-sm">
                  <span className="block font-bold">{conn.title}</span>
                  <span role="status" aria-live="polite" className="block break-words">
                    {conn.message}
                  </span>
                  {conn.time && <span className="block text-xs opacity-80">{conn.time}</span>}
                </span>
              </div>
              <p className="mb-1 mt-4 text-sm font-bold uppercase tracking-wide text-text-muted">Waiting to sync</p>
              {waiting.length > 0 ? (
                waiting
              ) : (
                <div role="status" className="border-t border-border py-4 text-center">
                  <p className="text-sm font-semibold text-text!">All synced</p>
                  <p className="text-xs text-text-muted">Nothing is waiting for ZRA in this period.</p>
                </div>
              )}
            </div>
          </Card>

          <Card title="Quick Actions" className="flex flex-1 flex-col">
            <div className="grid flex-1 auto-rows-fr grid-cols-3 gap-2.5 px-5 pb-5 pt-3">
              {QUICK_ACTIONS.map((a) => (
                <Link key={a.label} to={a.to} className="flex flex-col items-center gap-2 rounded-xl border border-border px-1.5 py-3 text-center text-xs font-medium text-text hover:bg-surface-hover">
                  <span className={`grid h-9 w-9 place-items-center rounded-lg ${TINT[a.tint]}`}>
                    <a.icon size={16} />
                  </span>
                  {a.label}
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {verifyOpen && <VerifyInvoicesDialog onClose={() => setVerifyOpen(false)} />}
    </DashboardFrame>
  )
}
