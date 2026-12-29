import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'

// A multi-select like the live wizard's select2 "multiple" boxes (Sales representatives, Customer / prospect categories, Supplier
// categories): the picks as removable chips, a "Select…" box that filters the remaining options as you type.
export function MultiChoiceField({
  id,
  options,
  value,
  onChange,
}: {
  id: string
  options: Array<{ value: string; label: string }>
  value: string[]
  onChange: (next: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const picked = value.map((v) => options.find((o) => o.value === v)).filter((o): o is { value: string; label: string } => !!o)
  const rest = options.filter((o) => !value.includes(o.value) && o.label.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <div ref={box} className="relative">
      <div
        className="flex min-h-[34px] w-full flex-wrap items-center gap-1 rounded-lg border border-input-border bg-input-bg px-1.5 py-1 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/30"
        onClick={() => setOpen(true)}
      >
        {picked.map((o) => (
          <span key={o.value} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-hover px-1.5 py-0.5 text-xs text-text">
            {o.label}
            <button type="button" aria-label={`Remove ${o.label}`} onClick={() => onChange(value.filter((v) => v !== o.value))} className="text-text-faint hover:text-danger">
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={q}
          placeholder={picked.length ? '' : 'Select…'}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
            if (e.key === 'Escape') setOpen(false)
          }}
          className="min-w-[80px] flex-1 bg-transparent px-1 py-0.5 text-sm text-text placeholder:text-text-faint focus:outline-none"
        />
      </div>
      {open && (
        <ul role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-56 overflow-auto rounded-lg border border-border bg-surface py-1 text-sm shadow-lg">
          {rest.length ? (
            rest.map((o) => (
              <li key={o.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    onChange([...value, o.value])
                    setQ('')
                  }}
                  className="block w-full px-3 py-1.5 text-left text-text hover:bg-surface-hover"
                >
                  {o.label}
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-1.5 text-text-faint">{options.length ? 'No results found' : 'No options'}</li>
          )}
        </ul>
      )}
    </div>
  )
}
