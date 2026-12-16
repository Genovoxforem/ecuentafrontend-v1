import { useEffect, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'

// Shared pieces of the Salon & Spa screens (the classic app's Panel, Grid, Pager, Modal, badges and formatters).

export const STATUS_NAME: Record<string, string> = { booked: 'Booked', confirmed: 'Confirmed', arrived: 'Arrived', in_progress: 'In service', completed: 'Completed', no_show: 'No-show', cancelled: 'Cancelled' }
export const STATUS_COLOR: Record<string, string> = { booked: '#2f6fe4', confirmed: '#6d3beb', arrived: '#b4852f', in_progress: '#e08a1e', completed: '#12835f', no_show: '#d33f4c', cancelled: '#99a0b4' }
export const BOOKING_STATUSES = ['booked', 'confirmed', 'arrived', 'in_progress', 'completed', 'no_show', 'cancelled']
export const PAY_NAME: Record<string, string> = { cash: 'Cash', card: 'Card', airtel: 'Airtel Money', mtn: 'MTN MoMo', mobile: 'Mobile money', lenco: 'Lenco', giftcard: 'Gift card', loyalty: 'Loyalty points', other: 'Other' }

export const money = (n: unknown) => (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const qtyFmt = (v: unknown) => {
  const n = Number(v) || 0
  return Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 3 })
}
const pad = (n: number) => String(n).padStart(2, '0')
// "2026-11-25 14:30:00" -> "25 Nov 2026 14:30"
export function fmtDT(v: string | null | undefined): string {
  if (!v) return '—'
  const d = new Date(String(v).replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? String(v) : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
// "2026-11-25" -> "Wed, 25 Nov 2026"
export const fmtD = (v: string | null | undefined): string => (v ? new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—')

export function StatusBadge({ status }: { status: string }) {
  const c = STATUS_COLOR[status] ?? '#99a0b4'
  return (
    <span className="inline-block rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `${c}22`, color: STATUS_COLOR[status] ?? '#697189' }}>
      {STATUS_NAME[status] ?? status}
    </span>
  )
}

export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface overflow-hidden">
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-border bg-surface-alt px-4 py-3">
          <h3 className="text-sm font-bold text-text!">{title}</h3>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export const Empty = ({ big, text }: { big: string; text?: string }) => (
  <div className="px-4 py-10 text-center">
    <p className="text-sm font-semibold text-text!">{big}</p>
    {text && <p className="mt-1 text-sm text-text-muted">{text}</p>}
  </div>
)

export const SALON_BTN = 'inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50'
export const SALON_BTN_PRIMARY = 'inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50'
export const SALON_INPUT = 'h-9 rounded-lg border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:border-brand'
export const TH = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-muted whitespace-nowrap'
export const THR = `${TH} text-right`
export const TD = 'px-3 py-2.5 align-top text-sm text-text'
export const TDR = `${TD} text-right tabular-nums`

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
      {label}
      {children}
    </label>
  )
}

export function ScreenHead({ title, sub, actions }: { title?: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {title && <h2 className="text-xl font-bold text-text!">{title}</h2>}
        {sub != null && <p className="text-sm text-text-muted">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

// Rows-per-page + range + page buttons, as the classic pager ("1–20 of 63", "Page 1 of 4").
export function SalonPager({ page, pages, limit, total, onPage, onLimit, sizes = [10, 20, 50, 100] }: { page: number; pages: number; limit: number; total: number; onPage: (p: number) => void; onLimit?: (n: number) => void; sizes?: number[] }) {
  const btn = 'grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover disabled:opacity-40'
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2 text-sm text-text-muted">
      <span>{total ? `${(page - 1) * limit + 1}–${Math.min(page * limit, total)} of ${total.toLocaleString()}` : '0 results'}</span>
      <div className="flex items-center gap-2">
        {onLimit && (
          <label className="flex items-center gap-1.5 text-xs">
            Rows
            <select value={limit} onChange={(e) => onLimit(Number(e.target.value))} className="rounded-md border border-input-border bg-input-bg px-1.5 py-1 text-text">
              {sizes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(1)} aria-label="First page">
          «
        </button>
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={15} />
        </button>
        <span className="px-1 text-xs">
          Page {page} of {pages}
        </span>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight size={15} />
        </button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(pages)} aria-label="Last page">
          »
        </button>
      </div>
    </nav>
  )
}

export function SalonModal({ title, onClose, wide, children, footer }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xl ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h3 className="text-base font-bold text-text!">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover">
            <X size={16} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</footer>}
      </div>
    </div>
  )
}

// A query's loading / error states in one place; renders children once there is data.
export function QueryGate({ q, label, children }: { q: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }; label: string; children: ReactNode }) {
  if (q.isLoading) return <LegacyLoadingCard label={label} />
  if (q.isError) return <LegacyErrorCard title="Couldn't load this page" message={q.error instanceof Error ? q.error.message : 'Unknown error.'} onRetry={() => q.refetch()} />
  return <>{children}</>
}

export function KeyValue({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-text-muted">{k}</dt>
          <dd className="text-text!">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

// A debounced copy of a value (the classic search boxes wait 350 ms).
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// Client-side CSV download of the rows on screen ("Export page" of the classic app).
export function downloadCsv(name: string, head: string[], rows: Array<Array<string | number | null | undefined>>) {
  const q = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const blob = new Blob([[head, ...rows].map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
