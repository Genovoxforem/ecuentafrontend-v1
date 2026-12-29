import type { ReactNode } from 'react'
import { Card } from './dashboard/DashboardKit'
import { STAT_CLASS } from './layout/bannerHeading'

// One headline card above a list, as the classic list pages draw them (AssetUI.kpi(label, value, caption, tone)): an upper-case label, the figure and
// a one-line caption, left-aligned, with no icon. Tone "ok" tints the whole card teal and its figure green; "warn" colours the figure amber.
export function ListKpiCard({ label, value, caption, tone }: { label: string; value: string; caption: string; tone?: 'ok' | 'warn' }) {
  const toneCard = tone === 'ok' ? '!border-teal-500/40 !bg-teal-500/10' : ''
  const toneValue = tone === 'ok' ? 'text-success-fg' : tone === 'warn' ? 'text-warning-fg' : 'text-text!'
  return (
    // STAT_CLASS: the theme's compact headline-card look, which it otherwise gives only to cards standing in a row of several
    <Card className={`${STAT_CLASS} invoice-summary-card !p-3 !flex-col !items-start !justify-start ${toneCard}`}>
      <p className="invoice-summary-label text-xs font-semibold text-text-muted uppercase tracking-wide">{label}</p>
      <p className={`invoice-summary-value text-xl font-bold mt-1 ${toneValue}`}>{value}</p>
      <p className="invoice-summary-caption text-xs text-text-faint mt-0.5">{caption}</p>
    </Card>
  )
}

// The row of cards: classic lists spread their cards over the whole width in equal columns (one card = the full row, four = quarters).
export function ListKpiRow({ count, children }: { count: number; children: ReactNode }) {
  const cols = count >= 5 ? 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5' : count === 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : count === 3 ? 'sm:grid-cols-3' : count === 2 ? 'sm:grid-cols-2' : ''
  return <div className={`grid grid-cols-1 gap-4 ${cols}`}>{children}</div>
}

// The classic lists' "from" / "to" date pair (acws-list filters with `above: true`: the caption sits over the field).
export function ListDateRange({ fromLabel, toLabel, from, to, onFrom, onTo }: { fromLabel: string; toLabel: string; from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  const control = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
  // live (newecuenta 28 Dec 2026: "Order date from", "Proposal date from", "Contract date from", "Invoice date from"…) prints the
  // whole label over each date box
  return (
    <>
      <label className="flex flex-col gap-0.5 text-xs text-text-muted">
        {fromLabel}
        <input type="date" aria-label={fromLabel} value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} className={control} />
      </label>
      <label className="flex flex-col gap-0.5 text-xs text-text-muted">
        {toLabel}
        <input type="date" aria-label={toLabel} value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} className={control} />
      </label>
    </>
  )
}
