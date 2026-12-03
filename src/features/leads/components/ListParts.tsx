import { useState, type ReactNode } from 'react'
import { Download, Loader2, X } from 'lucide-react'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { GHOST_BTN, TH, THR } from '../../fixedAsset/assetUiHelpers'
import { downloadLeadsCsv, type LeadsFile, type Params } from '../leadsService'

// The pieces of acws-list.js the two lists share: the sortable column header, the pager ("1-15 of 23 · ‹ Prev · Page 1 / 2 · Next ›"),
// the CSV button and the filter row (search, Created from / to, Clear).

export const SELECT_CLS = `${inputClasses} !w-auto`

export function SortTh({ label, sort, cur, dir, onSort, right }: { label: string; sort?: string; cur: string; dir: 'asc' | 'desc'; onSort: (k: string) => void; right?: boolean }) {
  if (!sort) return <th className={right ? THR : TH}>{label}</th>
  return (
    <th className={right ? THR : TH} aria-sort={cur === sort ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => onSort(sort)} className="uppercase tracking-wide hover:text-text">
        {label}
        {cur === sort ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  )
}

export function Pager({ page, pages, per, filtered, onPage }: { page: number; pages: number; per: number; filtered: number; onPage: (p: number) => void }) {
  if (!filtered) return null
  const from = (page - 1) * per + 1
  const to = Math.min(filtered, page * per)
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-3 text-sm text-text-muted">
      <span>
        {from}–{to} of {filtered}
      </span>
      <div className="flex items-center gap-2">
        <button type="button" className={GHOST_BTN} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          ‹ Prev
        </button>
        <span>
          Page {page} / {Math.max(1, pages)}
        </span>
        <button type="button" className={GHOST_BTN} disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next ›
        </button>
      </div>
    </div>
  )
}

export function CsvButton({ file, params, enabled, onError }: { file: LeadsFile; params: Params; enabled: boolean; onError: (text: string) => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={GHOST_BTN}
      disabled={!enabled || busy}
      title={enabled ? undefined : 'You need the export right.'}
      onClick={async () => {
        setBusy(true)
        try {
          await downloadLeadsCsv(file, params)
        } catch (e) {
          onError(e instanceof Error ? e.message : 'Export failed')
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} CSV
    </button>
  )
}

export function FilterRow({
  q,
  from,
  to,
  placeholder,
  onChange,
  onClear,
}: {
  q: string
  from: string
  to: string
  placeholder: string
  onChange: (k: 'q' | 'from' | 'to', v: string) => void
  onClear: () => void
}) {
  return (
    <div className="grid items-end gap-2 px-1 pb-3 md:grid-cols-[1fr_1fr_1fr_auto]">
      <input aria-label="Search" className={inputClasses} placeholder={placeholder} value={q} onChange={(e) => onChange('q', e.target.value)} />
      <label className="flex flex-col gap-0.5 text-[11px] font-medium text-text-faint">
        Created from
        <input type="date" className={inputClasses} value={from} onChange={(e) => onChange('from', e.target.value)} />
      </label>
      <label className="flex flex-col gap-0.5 text-[11px] font-medium text-text-faint">
        Created to
        <input type="date" className={inputClasses} value={to} onChange={(e) => onChange('to', e.target.value)} />
      </label>
      <button type="button" className={GHOST_BTN} onClick={onClear} title="Clear all filters">
        <X size={14} /> Clear
      </button>
    </div>
  )
}

export function Toolbar({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
      <div className="flex flex-wrap items-center gap-2">{left}</div>
      <div className="flex flex-wrap items-center gap-2">{right}</div>
    </div>
  )
}
