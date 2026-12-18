import { useEffect, useRef, useState } from 'react'
import { Calendar, CalendarCheck, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Clock, Columns2, Grid2x2, SlidersHorizontal, type LucideIcon } from 'lucide-react'

// The period picker of the live report pages (Sales Invoices, 15 Dec 2026): one field "MM/DD/YYYY - MM/DD/YYYY" that opens a panel with the presets
// on the left (Today … This Year, Custom Range), one month calendar (month + year selects, previous / next) and the chosen range with Cancel / Apply.
// Values are ISO dates (YYYY-MM-DD).

export const PERIOD_PRESETS = ['Today', 'Yesterday', 'This Month', 'Last Month', 'This Quarter', 'This Half', 'This Year'] as const

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const us = (v: string) => (v ? `${v.slice(5, 7)}/${v.slice(8, 10)}/${v.slice(0, 4)}` : '')
const PRESET_ICONS: Record<string, LucideIcon> = { Today: CalendarDays, Yesterday: Clock, 'This Month': CalendarCheck, 'Last Month': Calendar, 'This Quarter': Grid2x2, 'This Half': Columns2, 'This Year': CalendarRange, 'Custom Range': SlidersHorizontal }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

export function presetRange(preset: string, now = new Date()): { start: string; end: string } | null {
  const y = now.getFullYear()
  const m = now.getMonth()
  const span = (fromMonth: number, months: number) => ({ start: iso(new Date(y, fromMonth, 1)), end: iso(new Date(y, fromMonth + months, 0)) })
  switch (preset) {
    case 'Today':
      return { start: iso(now), end: iso(now) }
    case 'Yesterday': {
      const d = new Date(y, m, now.getDate() - 1)
      return { start: iso(d), end: iso(d) }
    }
    case 'This Month':
      return span(m, 1)
    case 'Last Month':
      return span(m - 1, 1)
    case 'This Quarter':
      return span(m - (m % 3), 3)
    case 'This Half':
      return span(m < 6 ? 0 : 6, 6)
    case 'This Year':
      return span(0, 12)
    default:
      return null
  }
}

function presetOf(start: string, end: string): string {
  return PERIOD_PRESETS.find((p) => {
    const r = presetRange(p)
    return r && r.start === start && r.end === end
  }) ?? 'Custom Range'
}

function Month({ year, month, start, end, onPick, onShift, onJump }: { year: number; month: number; start: string; end: string; onPick: (d: string) => void; onShift: (n: number) => void; onJump: (y: number, m: number) => void }) {
  const first = new Date(year, month, 1)
  const cells = Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - first.getDay() + i))
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: 21 }, (_, i) => thisYear - 15 + i)
  const sel = 'h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text'
  const arrow = 'grid h-8 w-8 place-items-center rounded-md border border-input-border text-text hover:bg-surface-hover'
  return (
    <div className="p-1">
      <div className="mb-2 flex items-center gap-2">
        <button type="button" aria-label="Previous month" onClick={() => onShift(-1)} className={arrow}>
          <ChevronLeft size={14} />
        </button>
        <select aria-label="Month" value={month} onChange={(e) => onJump(year, Number(e.target.value))} className={`${sel} flex-1`}>
          {MONTHS.map((n, i) => (
            <option key={n} value={i}>
              {n}
            </option>
          ))}
        </select>
        <select aria-label="Year" value={year} onChange={(e) => onJump(Number(e.target.value), month)} className={sel}>
          {(years.includes(year) ? years : [...years, year]).map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <button type="button" aria-label="Next month" onClick={() => onShift(1)} className={arrow}>
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {DAYS.map((d) => (
          <span key={d} className="py-1 font-semibold text-text-muted">
            {d}
          </span>
        ))}
        {cells.map((d) => {
          const v = iso(d)
          const out = d.getMonth() !== month
          const edge = v === start || v === end
          const inside = start && end && v > start && v < end
          const cls = edge ? 'bg-brand font-semibold text-white' : inside ? `bg-brand/20 ${out ? 'text-text-faint' : 'text-text'}` : out ? 'text-text-faint' : 'text-text hover:bg-surface-hover'
          return (
            <button key={v} type="button" onClick={() => onPick(v)} className={`h-8 w-9 rounded-md ${cls}`}>
              {d.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function DateRangePicker({ start, end, onChange, label = 'Period' }: { start: string; end: string; onChange: (start: string, end: string) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(start)
  const [to, setTo] = useState(end)
  const [view, setView] = useState(() => ({ y: Number(start.slice(0, 4)) || new Date().getFullYear(), m: (Number(start.slice(5, 7)) || 1) - 1 }))
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const show = () => {
    setFrom(start)
    setTo(end)
    setView({ y: Number(start.slice(0, 4)) || new Date().getFullYear(), m: (Number(start.slice(5, 7)) || 1) - 1 })
    setOpen((o) => !o)
  }
  const shift = (n: number) => setView((v) => {
    const d = new Date(v.y, v.m + n, 1)
    return { y: d.getFullYear(), m: d.getMonth() }
  })
  // first click starts a new range, the second closes it (an earlier day starts again)
  const pick = (d: string) => {
    if (!from || to || d < from) {
      setFrom(d)
      setTo('')
    } else setTo(d)
  }
  const choose = (p: string) => {
    const r = presetRange(p)
    if (!r) return
    onChange(r.start, r.end)
    setOpen(false)
  }
  const active = to ? presetOf(from, to) : 'Custom Range'

  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={label} aria-expanded={open} onClick={show} className="inline-flex h-9 min-w-60 items-center gap-2 rounded-md border border-input-border bg-input-bg px-3 text-left text-sm text-text outline-none focus:ring-2 focus:ring-brand/30">
        <CalendarDays size={15} className="text-text-muted" aria-hidden="true" />
        {us(start)} – {us(end)}
      </button>
      {open && (
        <div role="dialog" aria-label={label} className="absolute left-0 top-full z-30 mt-1 rounded-xl border border-border bg-surface-alt shadow-xl">
          <div className="flex flex-col sm:flex-row">
            <ul className="w-48 shrink-0 space-y-0.5 border-b border-border p-2 sm:border-b-0 sm:border-r">
              {[...PERIOD_PRESETS, 'Custom Range'].map((p) => {
                const Icon = PRESET_ICONS[p]
                return (
                <li key={p}>
                  <button type="button" onClick={() => choose(p)} className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm ${active === p ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                    <Icon size={15} aria-hidden="true" /> {p}
                  </button>
                </li>
                )
              })}
            </ul>
            <div className="p-2">
              <Month year={view.y} month={view.m} start={from} end={to} onPick={pick} onShift={shift} onJump={(y, m) => setView({ y, m })} />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-border px-3 py-2 text-sm">
            <span className="text-text">
              {us(from)} – {us(to)}
            </span>
            <button type="button" onClick={() => setOpen(false)} className="h-8 rounded-md border border-border px-3 text-text hover:bg-surface-hover">
              Cancel
            </button>
            <button
              type="button"
              disabled={!from || !to}
              onClick={() => {
                onChange(from, to)
                setOpen(false)
              }}
              className="h-8 rounded-md bg-brand px-3 font-medium text-white disabled:opacity-50"
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
