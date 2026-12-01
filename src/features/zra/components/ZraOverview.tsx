import { useEffect, useState, type ComponentType } from 'react'
import { Calculator, CalendarDays, CheckCheck, ExternalLink, FileText, ListChecks, Package, Percent, ReceiptText, RefreshCw, ShoppingCart, X } from 'lucide-react'
import { formatMoney } from '../../../utils/format'
import { useZraManualSync } from '../zraActions.queries'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { useZraServerStatus, type ZraSummary, type ZraSyncDetailRow, type ZraSyncStat } from '../zra.queries'

// The backend prints a negative amount as "-ZMW 2,220.43".
const fmt = (n: number) => `${n < 0 ? '-' : ''}ZMW ${formatMoney(Math.abs(n))}`
const fmtCount = (n: number) => n.toLocaleString('en-US')

// The "Verify Invoices" button of the backend dashboard opens the ZRA Smart Invoice Portal's verify page in a frame (zraindex.php, zraVerifyDialog).
const ZRA_VERIFY_URL = 'https://siportal.zra.org.zm/basic/verify/indexInvoiceVerify'

// The icon tint of each card / table row, built from the app's own theme tokens (tokens.css) so every theme's palette shows here.
const TINT = {
  blue: 'text-[var(--color-info-fg)]',
  cyan: 'text-[var(--color-accent-cyan-2)]',
  violet: 'text-[var(--color-brand)]',
  amber: 'text-[var(--color-warning-fg)]',
  green: 'text-[var(--color-success-fg)]',
} as const
type Tint = keyof typeof TINT

// One card of the backend's "Sync Controls" panel: label, the succeeded amount, an "Unsynced: …" badge (or "✓ All synced"), a progress meter of the
// succeeded share and a total line (zraindex.php setKpiCard: the meter is succeeded / total, 100% when the total is 0).
function KpiCard({ label, icon: Icon, tint, value, badge, meter, note }: { label: string; icon: ComponentType<{ size?: number }>; tint: Tint; value: string; badge: { ok: boolean; text: string }; meter: number; note: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface-alt px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-text-muted">
        <span className={TINT[tint]}>
          <Icon size={13} />
        </span>
        {label}
      </p>
      <p className="mt-1.5 truncate text-xl font-bold leading-7 text-text!">{value}</p>
      <p className="mt-1">
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.ok ? 'bg-success-bg text-success-fg' : 'bg-warning-bg text-warning-fg'}`}>{badge.text}</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" role="meter" aria-label={`${label} synced`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meter)}>
        <span className="block h-full rounded-full bg-[var(--color-success-fg)]" style={{ width: `${meter}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-text-faint">{note}</p>
    </div>
  )
}

function SyncKpiCard({ label, stat, icon, tint, totalLabel = 'Total' }: { label: string; stat: ZraSyncStat; icon: ComponentType<{ size?: number }>; tint: Tint; totalLabel?: string }) {
  const total = stat.succeededAmount + stat.unsyncedAmount
  const rate = total > 0 ? (stat.succeededAmount / total) * 100 : total === 0 ? 100 : 0
  return (
    <KpiCard
      label={label}
      icon={icon}
      tint={tint}
      value={fmt(stat.succeededAmount)}
      badge={stat.unsyncedAmount !== 0 ? { ok: false, text: `Unsynced: ${fmt(stat.unsyncedAmount)}` } : { ok: true, text: '✓ All synced' }}
      meter={Math.max(0, Math.min(100, rate))}
      note={`${totalLabel}: ${fmt(total)}`}
    />
  )
}

const STATUS_BADGE: Record<ZraSyncDetailRow['status'], { label: string; cls: string; symbol: string }> = {
  poor: { label: 'Poor', cls: 'bg-danger-bg text-danger-fg', symbol: '✗' },
  fair: { label: 'Fair', cls: 'bg-warning-bg text-warning-fg', symbol: '⚠' },
  good: { label: 'Good', cls: 'bg-success-bg text-success-fg', symbol: '✓' },
  complete: { label: 'Complete', cls: 'bg-success-bg text-success-fg', symbol: '✓' },
}

const ROW_ICONS: Record<string, { icon: ComponentType<{ size?: number }>; tint: Tint }> = {
  'Sales Invoices': { icon: ReceiptText, tint: 'blue' },
  'Credit Notes': { icon: FileText, tint: 'cyan' },
  'Stock Items': { icon: Package, tint: 'amber' },
  'VAT Amount': { icon: Percent, tint: 'amber' },
  'Purchase Amount': { icon: ShoppingCart, tint: 'green' },
}

// Years list matches zraindex.php's own generation exactly (current year down to current year - 5); the summary endpoint takes a `year` param and
// filters by it, so this is a live filter, not decorative.
const CURRENT_YEAR = new Date().getFullYear()
const FILTER_YEARS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i)

function YearFilter({ value, onChange }: { value: number | null; onChange: (year: number | null) => void }) {
  return (
    <label className="flex items-center gap-1.5">
      <span className="sr-only">Filter by year</span>
      <CalendarDays size={15} className="text-brand" aria-hidden />
      <select
        value={value ?? 'all'}
        onChange={(e) => onChange(e.target.value === 'all' ? null : Number(e.target.value))}
        className="min-w-28 rounded-md border border-input-border bg-input-bg px-2.5 py-1 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30"
      >
        <option value="all">All Years</option>
        {FILTER_YEARS.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </label>
  )
}

const PRIMARY_BTN = 'flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60'

// The dashboard's "Manual Sync": runs the full ZRA synchronization now (custom/zra/zra_run_sync.php) and reports how long it took.
function ManualSyncButton() {
  const sync = useZraManualSync()
  const confirm = useConfirm()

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
      <button type="button" onClick={run} disabled={sync.isPending} title="Run full ZRA synchronization now" className={PRIMARY_BTN}>
        <RefreshCw size={14} className={sync.isPending ? 'animate-spin' : ''} /> {sync.isPending ? 'Syncing…' : 'Manual Sync'}
      </button>
      {sync.isSuccess && <span className="rounded-full bg-success-bg px-2.5 py-0.5 text-xs font-semibold text-success-fg">✓ Sync completed ({sync.data.durationSec}s)</span>}
      {sync.isError && <span className="max-w-64 rounded-full bg-danger-bg px-2.5 py-0.5 text-xs font-semibold text-danger-fg">{sync.error instanceof Error ? sync.error.message : 'Sync failed'}</span>}
    </>
  )
}

// The "Verify Invoices" dialog: the ZRA Smart Invoice Portal's verify page in a frame (loaded only once opened), with a link to open it in its own tab.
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
      <div role="dialog" aria-modal="true" aria-label="Verify Invoices" className="w-[min(1200px,96vw)] overflow-hidden rounded-xl border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <p className="flex items-center gap-2 text-sm font-bold text-text">
            <CheckCheck size={16} className="text-brand" /> Verify Invoices <span className="font-normal text-text-muted">ZRA Smart Invoice Portal</span>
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

// The dashboard's "ZRA Server Synchronization Status": the backend asks the ZRA gateway for the branch sync status (quicklinks_ajax.php,
// type=getzraresponse) and prints the answer, e.g. "000 - It is succeeded", with when it was checked and how long the answer took. The refresh button asks again.
function ZraStatusBadge() {
  const { data, isFetching, isError, error, dataUpdatedAt, refetch } = useZraServerStatus()
  const tone = isError ? 'bg-danger-bg text-danger-fg' : 'bg-info-bg text-info-fg'

  return (
    <>
      <div className={`min-w-0 max-w-[34rem] rounded-lg px-3 py-1.5 text-xs font-semibold leading-snug ${tone}`} role="status">
        {data ? (
          <>
            <span className="block break-words">
              {data.code ? `${data.code} - ` : ''}
              {data.message}
            </span>
            {dataUpdatedAt > 0 && !isFetching && (
              <span className="block text-[11px] font-normal">
                Last checked: {new Date(dataUpdatedAt).toLocaleTimeString()} (Response: {data.responseTimeMs}ms)
              </span>
            )}
          </>
        ) : isError ? (
          <>❌ {error instanceof Error ? error.message : 'Connection failed'}</>
        ) : (
          'Checking…'
        )}
      </div>
      <button type="button" onClick={() => refetch()} disabled={isFetching} title="Refresh ZRA status" aria-label="Refresh ZRA status" className="grid h-8 w-8 place-items-center rounded-md border border-border text-text-muted hover:bg-surface-hover disabled:opacity-50">
        <RefreshCw size={15} className={isFetching ? 'animate-spin' : ''} />
      </button>
    </>
  )
}

function detailCell(row: ZraSyncDetailRow, v: number | null) {
  if (v === null) return '-'
  return row.money ? fmt(v) : fmtCount(v)
}

export function ZraOverview({ summary, year, onYearChange }: { summary: ZraSummary; year: number | null; onYearChange: (year: number | null) => void }) {
  const [verifyOpen, setVerifyOpen] = useState(false)

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-surface-alt">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-text!">
            <RefreshCw size={15} className="text-brand" /> Sync Controls
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <ZraStatusBadge />
            <YearFilter value={year} onChange={onYearChange} />
            <button type="button" onClick={() => setVerifyOpen(true)} className={PRIMARY_BTN}>
              <CheckCheck size={14} /> Verify Invoices
            </button>
            <ManualSyncButton />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5">
          <SyncKpiCard label="Sales Invoices" stat={summary.salesInvoices} icon={ReceiptText} tint="blue" />
          <SyncKpiCard label="Credit Notes" stat={summary.creditNotes} icon={FileText} tint="cyan" />
          <SyncKpiCard label="Income" stat={summary.income} icon={Calculator} tint="violet" totalLabel="Combined Total" />
          <SyncKpiCard label="VAT Amount" stat={summary.vatAmount} icon={Percent} tint="amber" />
          <KpiCard label="Purchase Amount" icon={ShoppingCart} tint="green" value={fmt(summary.purchaseAmount.amount)} badge={{ ok: true, text: 'Supplier Invoices' }} meter={100} note={`${fmtCount(summary.purchaseAmount.count)} invoices`} />
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface-alt">
        <div className="border-b border-border px-5 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-text!">
            <ListChecks size={15} className="text-brand" /> Synchronization Details
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-bold uppercase tracking-wide text-text-muted">
                <th className="px-5 py-3 text-left">Category</th>
                <th className="px-5 py-3 text-center">Total</th>
                <th className="px-5 py-3 text-center">Succeeded</th>
                <th className="px-5 py-3 text-center">Unsynced</th>
                <th className="px-5 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {summary.details.map((row) => {
                const badge = STATUS_BADGE[row.status]
                const rowIcon = ROW_ICONS[row.category]
                const RowIcon = rowIcon?.icon
                return (
                  <tr key={row.category} className="border-t border-border">
                    <td className="px-5 py-2.5">
                      <span className="flex items-center gap-2.5 font-medium text-text">
                        {RowIcon && (
                          <span className={TINT[rowIcon.tint]}>
                            <RowIcon size={15} />
                          </span>
                        )}
                        {row.category}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-text">{detailCell(row, row.totalCount)}</td>
                    <td className="px-5 py-2.5 text-right font-bold tabular-nums text-success">{detailCell(row, row.succeeded)}</td>
                    <td className="px-5 py-2.5 text-right font-bold tabular-nums text-danger">{detailCell(row, row.unsynced)}</td>
                    <td className="px-5 py-2.5 text-center">
                      <span className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-semibold ${badge.cls}`}>
                        {badge.symbol} {badge.label}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {verifyOpen && <VerifyInvoicesDialog onClose={() => setVerifyOpen(false)} />}
    </div>
  )
}
