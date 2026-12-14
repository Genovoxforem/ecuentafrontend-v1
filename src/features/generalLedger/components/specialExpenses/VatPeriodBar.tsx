import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'

// The period bar of the live VAT reports (compta/tva/index.php, clients.php, quadri_detail.php, 14 Dec 2026): Month / Quarter / Year / Custom
// and Previous period / Next period. "range" is null until the user picks a period, so the page first shows the API's own default period.
export type VatPeriodMode = 'month' | 'quarter' | 'year' | 'custom'
export type VatRange = { start: string; end: string }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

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

const chip = (on: boolean) =>
  `h-8 px-3 rounded-md text-sm font-medium border ${on ? 'bg-brand text-white border-brand' : 'border-border bg-surface text-text-muted hover:bg-surface-hover'}`
const input = 'h-8 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm'

export function VatPeriodBar({ onChange }: { onChange: (range: VatRange | null) => void }) {
  const [mode, setMode] = useState<VatPeriodMode | null>(null)
  const [anchor, setAnchor] = useState(() => new Date())
  const [custom, setCustom] = useState<VatRange>({ start: '', end: '' })

  function pick(next: VatPeriodMode) {
    setMode(next)
    if (next === 'custom') onChange(custom.start && custom.end ? custom : null)
    else onChange(rangeOf(next, anchor))
  }
  function step(n: number) {
    if (!mode || mode === 'custom') return
    const a = shiftAnchor(mode, anchor, n)
    setAnchor(a)
    onChange(rangeOf(mode, a))
  }
  function setCustomPart(part: keyof VatRange, value: string) {
    const next = { ...custom, [part]: value }
    setCustom(next)
    if (next.start && next.end) onChange(next)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden" role="group" aria-label="Period">
      {(['month', 'quarter', 'year', 'custom'] as const).map((m) => (
        <button key={m} type="button" onClick={() => pick(m)} className={chip(mode === m)} aria-pressed={mode === m}>
          {m[0].toUpperCase() + m.slice(1)}
        </button>
      ))}
      <button type="button" onClick={() => step(-1)} disabled={!mode || mode === 'custom'} title="Previous period" aria-label="Previous period" className={`${chip(false)} disabled:opacity-40`}>
        <ChevronLeft size={14} />
      </button>
      <button type="button" onClick={() => step(1)} disabled={!mode || mode === 'custom'} title="Next period" aria-label="Next period" className={`${chip(false)} disabled:opacity-40`}>
        <ChevronRight size={14} />
      </button>
      {mode === 'custom' && (
        <>
          <input type="date" aria-label="Date from" value={custom.start} onChange={(e) => setCustomPart('start', e.target.value)} className={input} />
          <input type="date" aria-label="Date to" value={custom.end} onChange={(e) => setCustomPart('end', e.target.value)} className={input} />
        </>
      )}
    </div>
  )
}
