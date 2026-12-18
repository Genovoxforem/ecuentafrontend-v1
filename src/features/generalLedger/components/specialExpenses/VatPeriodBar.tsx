import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ROUTES } from '../../../../routes'

// The period bar of the live VAT pages (compta/tva/index.php, clients.php, quadri_detail.php, 16 Dec 2026): Month / Quarter / Year / Custom, the
// previous-period button, the period name ("Q3 2026", "December 2026", "2026"), the next-period button and the From -> To dates (typing a date makes
// the period Custom). The page holds the mode and the range; the live pages open on a period (Overview and By customer / supplier on the last
// finished quarter, Period detail on the current month: what newecuenta showed on 16 Dec 2026).
export type VatPeriodMode = 'month' | 'quarter' | 'year' | 'custom'
export type VatRange = { start: string; end: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function rangeOf(mode: Exclude<VatPeriodMode, 'custom'>, anchor: Date): VatRange {
  const y = anchor.getFullYear()
  const m = anchor.getMonth()
  if (mode === 'year') return { start: `${y}-01-01`, end: `${y}-12-31` }
  if (mode === 'quarter') {
    const q = Math.floor(m / 3) * 3
    return { start: iso(new Date(y, q, 1)), end: iso(new Date(y, q + 3, 0)) }
  }
  return { start: iso(new Date(y, m, 1)), end: iso(new Date(y, m + 1, 0)) }
}

export function shiftAnchor(mode: Exclude<VatPeriodMode, 'custom'>, anchor: Date, step: number): Date {
  const months = mode === 'year' ? 12 : mode === 'quarter' ? 3 : 1
  return new Date(anchor.getFullYear(), anchor.getMonth() + step * months, 1)
}

// the last finished quarter (the live Overview / By customer opening period)
export const lastQuarter = (now = new Date()): VatRange => rangeOf('quarter', shiftAnchor('quarter', now, -1))

const anchorOf = (range: VatRange) => {
  const [y, m] = range.start.split('-').map(Number)
  return new Date(y, (m || 1) - 1, 1)
}

// the live label (theme tva-ui.js label(), en-US): a year is the fiscal year "FY Jan 2026 – Dec 2026" (fiscal month 1 on newecuenta), a custom range
// its two dates as "Dec 01, 2026 – Dec 31, 2026"
export const liveDate = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
}
const monthYear = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

export function periodName(mode: VatPeriodMode, range: VatRange): string {
  const a = anchorOf(range)
  if (mode === 'year') return `FY ${monthYear(range.start)} – ${monthYear(range.end)}`
  if (mode === 'quarter') return `Q${Math.floor(a.getMonth() / 3) + 1} ${a.getFullYear()}`
  if (mode === 'month') return `${MONTHS[a.getMonth()]} ${a.getFullYear()}`
  return `${liveDate(range.start)} – ${liveDate(range.end)}`
}

const tab = (on: boolean) => `h-8 px-3 rounded-md text-sm font-medium ${on ? 'bg-surface-hover text-text!' : 'text-text-muted hover:bg-surface-hover'}`
const input = 'h-8 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm'
const arrow = 'grid h-8 w-8 place-items-center rounded-md border border-border text-text-muted hover:bg-surface-hover disabled:opacity-40'

export function VatPeriodBar({ mode, range, onChange, children }: { mode: VatPeriodMode; range: VatRange; onChange: (mode: VatPeriodMode, range: VatRange) => void; children?: ReactNode }) {
  const step = (n: number) => mode !== 'custom' && onChange(mode, rangeOf(mode, shiftAnchor(mode, anchorOf(range), n)))
  const setDate = (part: keyof VatRange, value: string) => {
    const next = { ...range, [part]: value }
    if (next.start && next.end && next.start <= next.end) onChange('custom', next)
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 print:hidden" role="group" aria-label="Period">
      {(['month', 'quarter', 'year', 'custom'] as const).map((m) => (
        <button key={m} type="button" onClick={() => onChange(m, m === 'custom' ? range : rangeOf(m, anchorOf(range)))} className={tab(mode === m)} aria-pressed={mode === m}>
          {m[0].toUpperCase() + m.slice(1)}
        </button>
      ))}
      <button type="button" onClick={() => step(-1)} disabled={mode === 'custom'} title="Previous period" aria-label="Previous period" className={arrow}>
        <ChevronLeft size={14} />
      </button>
      <span className="min-w-28 text-center text-sm font-bold text-text!">{periodName(mode, range)}</span>
      <button type="button" onClick={() => step(1)} disabled={mode === 'custom'} title="Next period" aria-label="Next period" className={arrow}>
        <ChevronRight size={14} />
      </button>
      <input type="date" aria-label="Date from" value={range.start} onChange={(e) => setDate('start', e.target.value)} className={input} />
      <span className="text-text-faint">→</span>
      <input type="date" aria-label="Date to" value={range.end} onChange={(e) => setDate('end', e.target.value)} className={input} />
      {children}
    </div>
  )
}

// The live "VAT" tab bar over the four VAT pages (16 Dec 2026).
const VAT_TABS = [
  { label: 'Overview', to: ROUTES.ledgerVatReportByMonth },
  { label: 'By customer / supplier', to: ROUTES.ledgerVatReportByCustomer },
  { label: 'VAT payments', to: ROUTES.ledgerSalesTaxList },
  { label: 'Period detail', to: ROUTES.ledgerVatReportByRate },
] as const

export function VatTabs({ active }: { active: (typeof VAT_TABS)[number]['label'] }) {
  return (
    <nav className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm print:hidden" aria-label="VAT">
      <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-text-faint">VAT</span>
      {VAT_TABS.map((t) => (
        <Link key={t.label} to={t.to} aria-current={t.label === active ? 'page' : undefined} className={`rounded-md px-2.5 py-1 ${t.label === active ? 'bg-brand/10 font-medium text-brand' : 'text-brand/80 hover:bg-surface-hover'}`}>
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
