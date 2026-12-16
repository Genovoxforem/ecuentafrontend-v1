import { useEffect, useRef, useState } from 'react'
import { CalendarRange } from 'lucide-react'
import { Tooltip } from '../Tooltip'

export type RangeKey = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear' | 'custom'

export interface DateRangeValue {
  key: RangeKey | null
  from: string
  to: string
}

export const NO_DATE_RANGE: DateRangeValue = { key: null, from: '', to: '' }

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 Days' },
  { key: 'last30', label: 'Last 30 Days' },
  { key: 'thisMonth', label: 'This Month' },
  { key: 'lastMonth', label: 'Last Month' },
  { key: 'thisYear', label: 'This Year' },
  { key: 'lastYear', label: 'Last Year' },
  { key: 'custom', label: 'Custom Range' },
]

const startOfDay = (d: Date) => {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
const endOfDay = (d: Date) => {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

/** The first and last moment of the chosen range, or null when no range is chosen (or a custom one is not complete yet). */
export function rangeBounds(value: DateRangeValue): { from: Date; to: Date } | null {
  const now = new Date()
  switch (value.key) {
    case null:
      return null
    case 'today':
      return { from: startOfDay(now), to: endOfDay(now) }
    case 'yesterday': {
      const y = new Date(now)
      y.setDate(y.getDate() - 1)
      return { from: startOfDay(y), to: endOfDay(y) }
    }
    case 'last7': {
      const from = new Date(now)
      from.setDate(from.getDate() - 6)
      return { from: startOfDay(from), to: endOfDay(now) }
    }
    case 'last30': {
      const from = new Date(now)
      from.setDate(from.getDate() - 29)
      return { from: startOfDay(from), to: endOfDay(now) }
    }
    case 'thisMonth':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: endOfDay(now) }
    case 'lastMonth':
      return { from: startOfDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: endOfDay(new Date(now.getFullYear(), now.getMonth(), 0)) }
    case 'thisYear':
      return { from: new Date(now.getFullYear(), 0, 1), to: endOfDay(now) }
    case 'lastYear':
      return { from: new Date(now.getFullYear() - 1, 0, 1), to: new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999) }
    case 'custom':
      return value.from && value.to ? { from: startOfDay(new Date(value.from)), to: endOfDay(new Date(value.to)) } : null
  }
}

/** True when `iso` (a date or MySQL datetime string) falls inside the chosen range; always true when no range is chosen. A row without a date never matches a chosen range. */
export function inDateRange(value: DateRangeValue, iso: string | null | undefined): boolean {
  const range = rangeBounds(value)
  if (!range) return true
  if (!iso) return false
  const d = new Date(iso)
  return !Number.isNaN(d.getTime()) && d >= range.from && d <= range.to
}

// "Select Date Range": the preset ranges, a custom from / to, and a Clear. A table passes its rows through inDateRange() before the DataTable.
export function DateRangeFilter({
  value,
  onChange,
  placeholder = 'Select Date Range',
  hint = 'Show records created in a date range',
}: {
  value: DateRangeValue
  onChange: (next: DateRangeValue) => void
  /** the button text while no range is chosen (a page copying a live list uses the live wording) */
  placeholder?: string
  hint?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const handle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])
  const label = RANGE_OPTIONS.find((o) => o.key === value.key)?.label ?? placeholder

  return (
    <div className="relative" ref={ref}>
      <Tooltip content={hint} disabled={open}>
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover">
          <CalendarRange size={14} /> {label}
        </button>
      </Tooltip>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-border bg-white py-1 shadow-lg dark:bg-gray-900">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                onChange({ ...value, key: opt.key })
                if (opt.key !== 'custom') setOpen(false)
              }}
              className={`block w-full px-3 py-2 text-left text-sm ${value.key === opt.key ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}
            >
              {opt.label}
            </button>
          ))}
          {value.key === 'custom' && (
            <div className="space-y-2 border-t border-border px-3 py-2">
              <input type="date" aria-label="From" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} className="w-full rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text" />
              <input type="date" aria-label="To" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} className="w-full rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text" />
              <button type="button" onClick={() => setOpen(false)} className="w-full rounded-md bg-brand py-1.5 text-sm text-white hover:bg-brand-hover">
                Apply
              </button>
            </div>
          )}
          {value.key && (
            <button
              type="button"
              onClick={() => {
                onChange(NO_DATE_RANGE)
                setOpen(false)
              }}
              className="block w-full border-t border-border px-3 py-2 text-left text-sm text-danger hover:bg-surface-hover"
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  )
}
