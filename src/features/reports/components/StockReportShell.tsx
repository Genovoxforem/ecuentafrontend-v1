import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { reportPath } from '../reportsStructure'
import type { ReportPeriod } from '../classicReports.data'
import { inputCls, KpiCard } from './ReportWidgets'

// The shared layout of the redesigned live "Stock reports" pages (16 Dec 2026): title + subtitle, the Stock reports tab bar, the cards, one panel with
// "N rows · Clear filters · Excel PDF CSV" over the filters (Period presets, From, To, selects and text boxes), then the table.

const TABS = [
  { slug: 'stock-movement', label: 'Stock movements' },
  { slug: 'stock-at-date', label: 'Stock at date' },
  { slug: 'stocks-by-lot-serial', label: 'Stock by lot / serial' },
  { slug: 'non-movement-stock', label: 'Non-moving products' },
  { slug: 'terminal-wise-stock', label: 'POS stock movement' },
]

export function StockReportTabs({ active }: { active: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-text-faint">Stock reports</span>
      {TABS.map((t) => (
        <Link key={t.slug} to={reportPath('inventory', t.slug)} aria-current={active === t.slug ? 'page' : undefined} className={`rounded-md px-2.5 py-1 ${active === t.slug ? 'bg-brand/10 font-medium text-brand' : 'text-brand/80 hover:bg-surface-hover'}`}>
          {t.label}
        </Link>
      ))}
    </div>
  )
}

// ---- period presets (the live list, reportsapi meta "preset") ------------------------------------------------------------------------------------------

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const day = (y: number, m: number, d: number) => iso(new Date(y, m, d))

export const PERIOD_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'last90', label: 'Last 90 days' },
  { value: 'this_quarter', label: 'This quarter' },
  { value: 'this_year', label: 'This year' },
  { value: 'last_year', label: 'Last year' },
  { value: 'all', label: 'All dates' },
] as const

export function presetPeriod(preset: string, now = new Date()): ReportPeriod | null {
  const y = now.getFullYear()
  const m = now.getMonth()
  const d = now.getDate()
  const back = (days: number) => ({ start: day(y, m, d - days), end: iso(now) })
  switch (preset) {
    case 'today':
      return { start: iso(now), end: iso(now) }
    case 'yesterday':
      return { start: day(y, m, d - 1), end: day(y, m, d - 1) }
    case 'last7':
      return back(6)
    case 'this_month':
      return { start: day(y, m, 1), end: day(y, m + 1, 0) }
    case 'last_month':
      return { start: day(y, m - 1, 1), end: day(y, m, 0) }
    case 'last30':
      return back(29)
    case 'last90':
      return back(89)
    case 'this_quarter': {
      const q = Math.floor(m / 3) * 3
      return { start: day(y, q, 1), end: day(y, q + 3, 0) }
    }
    case 'this_year':
      return { start: day(y, 0, 1), end: day(y, 11, 31) }
    case 'last_year':
      return { start: day(y - 1, 0, 1), end: day(y - 1, 11, 31) }
    default:
      return null
  }
}

// value: a period, or null for "All dates"
export function PeriodFields({ value, onChange }: { value: ReportPeriod | null; onChange: (p: ReportPeriod | null) => void }) {
  const preset = value === null ? 'all' : (PERIOD_PRESETS.find((p) => p.value !== 'all' && presetPeriod(p.value)?.start === value.start && presetPeriod(p.value)?.end === value.end)?.value ?? '')
  const setDate = (k: 'start' | 'end', v: string) => {
    if (!v) return
    const next = { start: value?.start ?? v, end: value?.end ?? v, [k]: v }
    if (next.start <= next.end) onChange(next)
  }
  return (
    <>
      <FilterBox label="Period">
        <select aria-label="Period" value={preset} onChange={(e) => e.target.value && onChange(presetPeriod(e.target.value))} className={`${inputCls} w-full`}>
          <option value="">Pick a period…</option>
          {PERIOD_PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </FilterBox>
      <FilterBox label="From">
        <input type="date" aria-label="From" value={value?.start ?? ''} onChange={(e) => setDate('start', e.target.value)} className={`${inputCls} w-full`} />
      </FilterBox>
      <FilterBox label="To">
        <input type="date" aria-label="To" value={value?.end ?? ''} onChange={(e) => setDate('end', e.target.value)} className={`${inputCls} w-full`} />
      </FilterBox>
    </>
  )
}

// ---- filter boxes ---------------------------------------------------------------------------------------------------------------------------------------

export function FilterBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-text-faint">{label}</span>
      {children}
    </div>
  )
}

export function FilterSelect({ label, value, onChange, options, blank }: { label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; blank?: string }) {
  return (
    <FilterBox label={label}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} w-full`}>
        {blank !== undefined && <option value="">{blank}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FilterBox>
  )
}

export function FilterText({ label, value, onChange, placeholder, type = 'search' }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: 'search' | 'date' }) {
  return (
    <FilterBox label={label}>
      <input type={type} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${inputCls} w-full`} />
    </FilterBox>
  )
}

// ---- page -----------------------------------------------------------------------------------------------------------------------------------------------

export interface StockCard {
  label: string
  value: string
  sub?: string
}

const TONES = ['blue', 'green', 'amber', 'rose', 'blue'] as const

export function StockReportPage({
  active,
  title,
  subtitle,
  cards,
  rowCount,
  onClear,
  exportTitle,
  getExportData,
  filters,
  children,
}: {
  active: string
  title: string
  subtitle: string
  cards: StockCard[]
  rowCount: number
  onClear: () => void
  exportTitle: string
  getExportData: () => { headers: string[]; rows: string[][] }
  filters: ReactNode
  children: ReactNode
}) {
  return (
    <div className="space-y-4">
      <BannerNote>{subtitle}</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <BarChart3 size={20} className="text-brand" /> {title}
      </h2>
      <StockReportTabs active={active} />
      {cards.length > 0 && (
        <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${cards.length === 5 ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
          {cards.map((c, i) => (
            <KpiCard key={c.label} label={c.label} value={c.value} sub={c.sub} tone={TONES[i % TONES.length]} />
          ))}
        </div>
      )}
      <Card className="!h-auto space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-text-muted">{rowCount} rows</span>
          <div className="ml-auto flex items-center gap-3">
            <button type="button" onClick={onClear} className="text-sm font-medium text-brand hover:underline">
              Clear filters
            </button>
            <TableExportButtons title={exportTitle} getExportData={getExportData} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-alt p-3 md:grid-cols-4 xl:grid-cols-8">{filters}</div>
      </Card>
      {children}
    </div>
  )
}

// ---- table ----------------------------------------------------------------------------------------------------------------------------------------------

export interface StockColumn {
  label: string
  right?: boolean
}

export function StockTable({ columns, rows, footer, empty }: { columns: StockColumn[]; rows: ReactNode[][]; footer?: ReactNode[]; empty: { title: string; hint: string } }) {
  return (
    <Card className="!h-auto !p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {columns.map((c) => (
                <th key={c.label} className={`whitespace-nowrap px-3 py-2 text-xs font-medium uppercase text-text-faint ${c.right ? 'text-right' : ''}`}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-3 py-10 text-center">
                  <p className="font-semibold text-text!">{empty.title}</p>
                  <p className="text-sm text-text-muted">{empty.hint}</p>
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={i} className="border-b border-border hover:bg-surface-hover">
                  {r.map((cell, k) => (
                    <td key={k} className={`px-3 py-2 ${columns[k]?.right ? 'text-right tabular-nums' : ''}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {footer && rows.length > 0 && (
            <tfoot>
              <tr className="font-semibold text-text!">
                {footer.map((cell, k) => (
                  <td key={k} className={`px-3 py-2 ${columns[k]?.right ? 'text-right tabular-nums' : ''}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </Card>
  )
}

// a product cell as live prints it: the ref (link) over the label
export function ProductCell({ href, code, label }: { href: string; code: string; label: string }) {
  return (
    <>
      <Link to={href} className="block text-brand hover:underline">
        {code}
      </Link>
      <span className="block text-xs text-text-muted">{label}</span>
    </>
  )
}

export const qtyText = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 4 })
export const moneyText = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// negative quantities and amounts in red, as live
export function Signed({ value, money = false }: { value: number; money?: boolean }) {
  return <span className={value < 0 ? 'text-danger-fg' : ''}>{money ? moneyText(value) : qtyText(value)}</span>
}
