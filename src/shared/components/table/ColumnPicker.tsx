import { useEffect, useRef, useState } from 'react'
import { Columns3 } from 'lucide-react'
import { Tooltip } from '../Tooltip'

export interface PickableColumn {
  key: string
  label: string
}

// The "Columns" button of the classic lists: a small panel of checkboxes that shows or hides table columns. The choice is kept in the browser
// (localStorage, per list) and comes back at the next visit. A table passes the chosen keys to its column list.
export function useColumnChoice(storageKey: string, all: PickableColumn[], defaults: string[]) {
  const [shown, setShown] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (Array.isArray(saved)) return saved.filter((k: string) => all.some((c) => c.key === k))
    } catch {
      /* storage blocked: the defaults are used */
    }
    return defaults
  })
  const set = (next: string[]) => {
    setShown(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      /* not kept */
    }
  }
  return [shown, set] as const
}

export function ColumnPicker({ all, shown, onChange }: { all: PickableColumn[]; shown: string[]; onChange: (next: string[]) => void }) {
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
  return (
    <div className="relative" ref={ref}>
      <Tooltip content="Choose the columns to show" disabled={open}>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
          <Columns3 size={14} /> Columns
        </button>
      </Tooltip>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-border bg-white p-2 shadow-lg dark:bg-gray-900">
          {all.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-text hover:bg-surface-hover">
              <input type="checkbox" checked={shown.includes(c.key)} onChange={(e) => onChange(e.target.checked ? all.map((x) => x.key).filter((k) => k === c.key || shown.includes(k)) : shown.filter((k) => k !== c.key))} />
              {c.label}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
