import { useState, type ReactNode } from 'react'
import { Filter } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card } from './DashboardKit'
import { BannerNote } from '../layout/bannerSlot'
import type { SearchableSelectOption } from '../forms/SearchableSelect'
import type { MonthlyStats } from '../../../features/salesOrders/orderStats.queries'
import { useCustomerOptions } from '../../../features/customers/customerOptions'
import { loadUserDirectory } from '../../../features/users/userDirectory.data'

// The Dec 2026 statistics pages of the live server (core/lib/ecstats.lib.php + core/js/ec-stats.js, newecuenta 28 Dec 2026), used by
// commande/stats, comm/propal/stats and compta/facture/stats: a filter card (Refresh applies it, Reset clears it), four cards
// ("Number of … · year", "Amount of … (excl. tax) · year", "Average amount · year", "All years" + "N year(s) with data"; the amount and
// average cards are left out when the year has nothing), three charts in a row (number: bars, amount: line, average: bars; the chosen
// year and the one before, the newest in the theme colour, the older teal as ec-charts.js paints them; a chart with nothing in it says
// "No data / Nothing recorded in this period.") and the "By year" table (Year, Number, %, Amount, %, Average, %; "No data yet / Nothing
// recorded for these filters." when empty). Live rounds the amounts to whole numbers with thousands separators ("308,250", "2,446").
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const OLDER = '#14b8a6'
const NEWEST = 'var(--color-brand)'
const whole = (n: number) => Math.round(n).toLocaleString('en-US')
const compact = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}B`
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`
  if (a >= 1e3) return `${+(v / 1e3).toFixed(1)}k`
  return String(Math.round(v * 100) / 100)
}
const tip = (money: boolean) => (v: unknown) => Number(v).toLocaleString('en-US', { minimumFractionDigits: money ? 2 : 0, maximumFractionDigits: money ? 2 : 0 })

export const FILTER_CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-3 py-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

export function StatsFilter({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-[200px] max-w-[320px] flex-1 flex-col gap-1">
      <span className="text-[12.5px] font-semibold text-text">{label}</span>
      {children}
    </label>
  )
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div role="status" className="flex h-full flex-col items-center justify-center py-8 text-center">
      <p className="text-base font-semibold text-text">{title}</p>
      <p className="text-sm text-text-muted">{text}</p>
    </div>
  )
}

function ChartCard({ title, kind, money, byYear, year }: { title: string; kind: 'bar' | 'line'; money: boolean; byYear: Record<string, number[]>; year: number }) {
  const labels = [String(year - 1), String(year)]
  const data = MONTHS.map((m, i) => Object.fromEntries([['month', m], ...labels.map((y) => [y, byYear[y]?.[i] ?? 0])]))
  const total = labels.reduce((s, y) => s + (byYear[y] ?? []).reduce((a, b) => a + (Number(b) || 0), 0), 0)
  const common = (
    <>
      <CartesianGrid vertical={false} stroke="var(--color-border)" />
      <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
      <YAxis tickFormatter={compact} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} width={44} />
      <Tooltip formatter={tip(money)} cursor={{ fill: 'var(--color-surface-hover)' }} />
      <Legend verticalAlign="top" align="right" iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
    </>
  )
  return (
    <Card className="!h-auto">
      <p className="mb-2 text-sm font-semibold text-text">{title}</p>
      <div className="h-64">
        {!total ? (
          <Empty title="No data" text="Nothing recorded in this period." />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {kind === 'bar' ? (
              <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                {common}
                {labels.map((y, i) => (
                  <Bar key={y} dataKey={y} fill={i ? NEWEST : OLDER} radius={[4, 4, 0, 0]} maxBarSize={22} />
                ))}
              </BarChart>
            ) : (
              <AreaChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                {common}
                {labels.map((y, i) => (
                  <Area key={y} type="monotone" dataKey={y} stroke={i ? NEWEST : OLDER} fill={i ? NEWEST : OLDER} fillOpacity={0.12} strokeWidth={2} dot={false} />
                ))}
              </AreaChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  )
}

function Kpi({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="!h-auto">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-text">{value}</p>
      {note && <p className="text-xs text-text-muted">{note}</p>}
    </Card>
  )
}

// "%": the change against the next older year of the table; blank when there is none (live, one year of data, 28 Dec 2026).
function Pct({ value, previous }: { value: number; previous: number | undefined }) {
  if (!previous) return <td className="px-3 py-2 text-right" />
  const pct = Math.round(((value - previous) / previous) * 100)
  return <td className={`px-3 py-2 text-right tabular-nums ${pct < 0 ? 'text-danger' : 'text-success-fg'}`}>{pct}%</td>
}

export function YearStatsWorkspace({
  noun,
  subtitleNoun,
  stats,
  year,
  onYearClick,
  filters,
  onRefresh,
  onReset,
}: {
  // "orders" -> "Number of orders", "Amount of orders (excl. tax)"
  noun: string
  // the subtitle's first words: "Orders per month, …", "Proposals created per month, …"
  subtitleNoun: string
  stats: MonthlyStats | undefined
  // the year the figures are for (the applied filter)
  year: number
  onYearClick: (year: number) => void
  filters: ReactNode
  onRefresh: () => void
  onReset: () => void
}) {
  const years = stats?.years ?? []
  const count = stats?.summary.count ?? 0
  const allYears = years.reduce((s, y) => s + y.count, 0)
  return (
    <div className="flex flex-col gap-3">
      <BannerNote>
        {subtitleNoun} per month, amounts and averages - {year} compared with {year - 1}.
      </BannerNote>
      <Card className="!h-auto">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            onRefresh()
          }}
        >
          {filters}
          <div className="flex gap-2">
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
              <Filter size={14} /> Refresh
            </button>
            <button type="button" onClick={onReset} className="rounded-md border border-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover">
              Reset
            </button>
          </div>
        </form>
      </Card>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={`Number of ${noun} · ${year}`} value={whole(count)} />
        {count > 0 && <Kpi label={`Amount of ${noun} (excl. tax) · ${year}`} value={whole(stats?.summary.totalAmount ?? 0)} />}
        {count > 0 && <Kpi label={`Average amount · ${year}`} value={whole(stats?.summary.averageAmount ?? 0)} />}
        <Kpi label="All years" value={whole(allYears)} note={`${years.length} year(s) with data`} />
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <ChartCard title={`Number of ${noun}`} kind="bar" money={false} byYear={stats?.countByMonth ?? {}} year={year} />
        <ChartCard title={`Amount of ${noun} (excl. tax)`} kind="line" money byYear={stats?.amountByMonth ?? {}} year={year} />
        <ChartCard title="Average amount" kind="bar" money byYear={stats?.averageByMonth ?? {}} year={year} />
      </div>
      <Card className="!h-auto">
        <p data-banner-keep className="mb-2 text-sm font-semibold text-text">
          By year
        </p>
        {years.length === 0 ? (
          <Empty title="No data yet" text="Nothing recorded for these filters." />
        ) : (
          <div className="overflow-x-auto">
            <table data-no-autopage data-no-sort className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-faint">
                  <th className="px-3 py-2 font-semibold">Year</th>
                  <th className="px-3 py-2 text-right font-semibold">Number of {noun}</th>
                  <th className="px-3 py-2 text-right font-semibold">%</th>
                  <th className="px-3 py-2 text-right font-semibold">Amount of {noun} (excl. tax)</th>
                  <th className="px-3 py-2 text-right font-semibold">%</th>
                  <th className="px-3 py-2 text-right font-semibold">Average amount</th>
                  <th className="px-3 py-2 text-right font-semibold">%</th>
                </tr>
              </thead>
              <tbody>
                {years.map((y, i) => {
                  const older = years[i + 1]
                  // live prints the chosen year's row in bold
                  return (
                    <tr key={y.year} className={`border-b border-border last:border-0 ${y.year === year ? 'font-bold' : ''}`}>
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => onYearClick(y.year)} className="font-medium text-brand hover:underline">
                          {y.year}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-text">{whole(y.count)}</td>
                      <Pct value={y.count} previous={older?.count} />
                      <td className="px-3 py-2 text-right tabular-nums text-text">{whole(y.total)}</td>
                      <Pct value={y.total} previous={older?.total} />
                      <td className="px-3 py-2 text-right tabular-nums text-text">{whole(y.average)}</td>
                      <Pct value={y.average} previous={older?.average} />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

// Draft / applied filter state: the live form applies its choices on Refresh only; Reset goes back to the defaults and applies them.
export function useAppliedFilters<T>(defaults: T) {
  const [draft, setDraft] = useState<T>(defaults)
  const [applied, setApplied] = useState<T>(defaults)
  return {
    draft,
    applied,
    set: <K extends keyof T>(key: K, value: T[K]) => setDraft((d) => ({ ...d, [key]: value })),
    refresh: () => setApplied(draft),
    reset: () => {
      setDraft(defaults)
      setApplied(defaults)
    },
    // a year link of the table: picks that year and applies it at once (the live link reloads the page with ?year=)
    apply: (next: T) => {
      setDraft(next)
      setApplied(next)
    },
  }
}

// The live Third-party select: the customers by name, with "code | Tpin : … | Country : …" under the name.
export function useStatsCustomerOptions(): SearchableSelectOption[] {
  const { data } = useCustomerOptions()
  return (data ?? []).map((c) => ({
    value: c.id,
    label: c.name,
    description: [c.ref, c.tpin ? `Tpin : ${c.tpin}` : '', c.country ? `Country : ${c.country}` : ''].filter(Boolean).join(' | ') || undefined,
    keywords: `${c.ref} ${c.tpin}`,
  }))
}

// The live User select: "Firstname Lastname (Master entity)", "(All entities)" for a user of entity 0, sorted by that text.
export function useStatsUserOptions(): Array<{ value: string; label: string }> {
  const { data } = useQuery({ queryKey: ['users', 'directory'], queryFn: loadUserDirectory, staleTime: 10 * 60_000 })
  return (data ?? [])
    .map((u) => {
      const name = [u.firstname, u.lastname].filter(Boolean).join(' ') || u.login
      const entity = Number(u.entity)
      return { value: String(u.id), label: entity === 0 ? `${name} (All entities)` : entity === 1 ? `${name} (Master entity)` : name }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }))
}

// The live Year select: this year and every year with data, newest first.
export function statsYearOptions(stats: MonthlyStats | undefined): number[] {
  return [...new Set([new Date().getFullYear(), ...(stats?.years ?? []).map((y) => y.year)])].sort((a, b) => b - a)
}
