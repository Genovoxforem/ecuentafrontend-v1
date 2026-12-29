import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useInventoryProductSearch, type InventoryProductOption } from '../inventoryList.data'

const inputCls = 'w-full h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'

// The live inventory product picker (product/inventory/js/app.js productPicker): type to search options.php?products=1,
// "ref — label · barcode" rows, arrow keys + Enter or a click to choose, Escape to close, and a clear button.
export function InventoryProductPicker({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string
  value: InventoryProductOption | null
  onChange: (p: InventoryProductOption | null) => void
  placeholder: string
}) {
  const [text, setText] = useState(value ? `${value.ref} — ${value.label}` : '')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(-1)
  const root = useRef<HTMLDivElement>(null)
  // A product chosen or cleared from outside (Reset) shows in the box
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setText(value ? `${value.ref} — ${value.label}` : '')
  }
  useEffect(() => {
    const t = setTimeout(() => setSearch(value ? '' : text), 250)
    return () => clearTimeout(t)
  }, [text, value])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const { data: options = [], isFetching } = useInventoryProductSearch(search, open)
  const choose = (p: InventoryProductOption) => {
    setShown(p)
    onChange(p)
    setText(`${p.ref} — ${p.label}`)
    setOpen(false)
  }

  return (
    <div ref={root} className="relative">
      <div className="flex">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={`${id}_list`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (value) {
              setShown(null)
              onChange(null)
            }
            setOpen(true)
            setAt(-1)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (!open) setOpen(true)
              else setAt((i) => Math.max(0, Math.min(options.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
            } else if (open && e.key === 'Enter') {
              e.preventDefault()
              const p = options[at] ?? (options.length === 1 ? options[0] : undefined)
              if (p) choose(p)
            } else if (open && e.key === 'Escape') {
              e.preventDefault()
              setOpen(false)
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={`${inputCls} rounded-r-none`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Clear"
          onClick={() => {
            setText('')
            setShown(null)
            onChange(null)
          }}
          className="rounded-r-md border border-l-0 border-input-border px-3 text-text-muted hover:bg-surface-hover"
        >
          <X size={14} />
        </button>
      </div>
      {open && (
        <div id={`${id}_list`} role="listbox" aria-label="Products" className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 min-w-[260px] overflow-auto rounded-md border border-border bg-surface shadow-lg">
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-text-muted">{isFetching ? 'Loading…' : 'No product found'}</div>
          ) : (
            options.map((p, n) => (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={n === at}
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(p)
                }}
                className={`block w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-hover ${n === at ? 'bg-surface-hover' : ''}`}
              >
                {p.ref} — {p.label}
                {p.barcode && <span className="text-xs text-text-muted"> · {p.barcode}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
