import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { SALON_INPUT, useDebounced } from './SalonUi'

// Search boxes shared by the booking form, the waitlist form and Settings: a closed box that opens a search field and a list (like the live app's SearchSelect).
export interface PickOption {
  id: number
  label: string
  sub?: string
  raw: Record<string, unknown>
}
export function SearchPick({ label, placeholder, searchPh, action, params, toOptions, onPick, clearable }: { label: string | null; placeholder: string; searchPh: string; action: string; params: Record<string, string | number>; toOptions: (d: Record<string, unknown>) => PickOption[]; onPick: (o: PickOption | null) => void; clearable?: boolean }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const term = useDebounced(text, 250).trim()
  const res = useSalonQuery<Record<string, unknown>>(action, { ...params, q: term }, open)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  const options = res.data ? toOptions(res.data) : []
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={placeholder} aria-haspopup="listbox" aria-expanded={open} className={`${SALON_INPUT} flex w-full items-center justify-between gap-2 text-left`} onClick={() => setOpen((o) => !o)}>
        <span className={label ? 'truncate' : 'truncate text-text-faint'}>{label || placeholder}</span>
        <ChevronDown size={14} className="shrink-0 text-text-muted" />
      </button>
      {open && (
        <div className="absolute z-40 mt-1 w-full min-w-64 rounded-lg border border-border bg-surface p-2 shadow-lg">
          <label className="relative mb-2 block">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input autoFocus type="search" aria-label={searchPh} placeholder={searchPh} className={`${SALON_INPUT} w-full pl-9`} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <ul role="listbox" className="max-h-60 overflow-y-auto">
            {clearable && label && (
              <li role="presentation">
                <button type="button" className="w-full rounded-md px-2 py-1.5 text-left text-sm text-text-muted hover:bg-surface-hover" onClick={() => { onPick(null); setOpen(false) }}>
                  Clear
                </button>
              </li>
            )}
            {options.map((o) => (
              <li key={o.id} role="presentation">
                <button type="button" role="option" aria-selected={false} className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-hover" onClick={() => { onPick(o); setOpen(false); setText('') }}>
                  <span className="font-medium">{o.label}</span>
                  {o.sub && <small className="text-text-muted">{o.sub}</small>}
                </button>
              </li>
            ))}
            {res.data && !options.length && <li className="px-2 py-2 text-sm text-text-muted">Nothing found.</li>}
            {!res.data && <li className="px-2 py-2 text-sm text-text-muted">Loading…</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

export interface PickedClient {
  id: number
  name: string
  phone?: string | null
  tpin?: string | null
}
export function ClientPick({ value, onPick, placeholder = 'Select an existing client…', searchPh = 'Name, phone or TPIN…' }: { value: PickedClient | null; onPick: (c: PickedClient | null) => void; placeholder?: string; searchPh?: string }) {
  return (
    <SearchPick
      label={value?.name ?? null}
      placeholder={placeholder}
      searchPh={searchPh}
      action="customerSearch"
      params={{ limit: 8 }}
      clearable
      toOptions={(d) => ((d.customers as PickedClient[]) ?? []).map((c) => ({ id: c.id, label: c.name, sub: [c.phone, c.tpin ? `TPIN ${c.tpin}` : ''].filter(Boolean).join(' · '), raw: c as unknown as Record<string, unknown> }))}
      onPick={(o) => onPick(o ? (o.raw as unknown as PickedClient) : null)}
    />
  )
}

export interface PickedService {
  id: number
  label: string
  price?: number
  duration?: number
}
export function ServicePick({ value, onPick, placeholder = 'Select a service…', clearable }: { value: PickedService | null; onPick: (s: PickedService | null) => void; placeholder?: string; clearable?: boolean }) {
  return (
    <SearchPick
      label={value?.label ?? null}
      placeholder={placeholder}
      searchPh="Search services…"
      action="catalogSearch"
      params={{ limit: 40, type: 'service' }}
      clearable={clearable}
      toOptions={(d) => ((d.products as PickedService[]) ?? []).map((s) => ({ id: s.id, label: s.label, sub: `K${Number(s.price ?? 0).toFixed(2)}${s.duration ? ` · ${s.duration}m` : ''}`, raw: s as unknown as Record<string, unknown> }))}
      onPick={(o) => onPick(o ? (o.raw as unknown as PickedService) : null)}
    />
  )
}

// What the signed-in user may do: an administrator can do everything, others need the right the user card ticks (boot.rights).
export function useSalonAdmin(): boolean {
  const boot = useSalonBoot().data
  const rights = (boot?.rights ?? {}) as Record<string, unknown>
  return !!boot?.user?.admin || rights.menu_mode === 'super'
}
export function useSalonRight(): (right: string) => boolean {
  const admin = useSalonAdmin()
  const boot = useSalonBoot().data
  const rights = (boot?.rights ?? {}) as Record<string, unknown>
  return (r: string) => admin || !!rights[r]
}
