import type { ComponentType } from 'react'
import { RefreshCw } from 'lucide-react'
import { Card } from './DashboardKit'
import { inputClasses } from '../forms/FormField'
import { SearchableSelect, type SearchableSelectOption } from '../forms/SearchableSelect'
import { formatMoney } from '../../../utils/format'
import type { MonthlyStats } from '../../../features/salesOrders/orderStats.queries'

const CURRENT_YEAR = new Date().getFullYear()
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// The classic charts' dataset colours (commande/stats/index.php, Chart.js), oldest year first.
const SERIES_COLORS = ['rgb(120, 130, 150)', 'rgb(160, 160, 180)', 'rgb(140, 150, 170)']

// Grouped bars, one series per year, the legend on top: the classic page's Chart.js bar charts.
export function BarChartCard({ title, series, format }: { title: string; series: Array<{ label: string; values: number[] }>; format: (v: number) => string }) {
  const max = Math.max(1, ...series.flatMap((s) => s.values))
  return (
    <Card>
      <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">{title}</h3>
      <div className="mb-2 flex justify-center gap-4 text-xs text-text-muted">
        {series.map((s, i) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-4" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
            {s.label}
          </span>
        ))}
      </div>
      <div className="flex items-end gap-2 h-40 border-l border-b border-border pl-2 pb-1">
        {MONTHS.map((m, i) => (
          <div key={m} className="flex-1 flex flex-col items-center justify-end h-full">
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              {series.map((s, k) => {
                const v = s.values[i] ?? 0
                return (
                  <div key={s.label} className="flex h-full flex-1 flex-col items-center justify-end" title={`${m} ${s.label}: ${format(v)}`}>
                    <span className="text-xs text-text-muted mb-0.5">{v > 0 ? format(v) : ''}</span>
                    <div className="w-full rounded-t-sm" style={{ background: SERIES_COLORS[k % SERIES_COLORS.length], height: v === 0 ? 0 : `${Math.max(4, (v / max) * 100)}%` }} />
                  </div>
                )
              })}
            </div>
            <span className="text-xs text-text-faint mt-1">{m}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// The "%" next to each figure: the change against the next older year in the list; "0%" in green when there is none (what the live page shows
// for its only year, 10 Dec 2026). Red when it fell. Only one year has data on newecuenta, so a non-zero value has not been seen there.
function Diff({ value, previous }: { value: number; previous: number | undefined }) {
  const pct = previous ? Math.round(((value - previous) / previous) * 100) : 0
  return <td className={`py-2 pr-2 text-right tabular-nums opacity-70 ${pct < 0 ? 'text-danger' : 'text-success-fg'}`}>{pct}%</td>
}

const seriesOf = (byYear: Record<string, number[]> | undefined) =>
  Object.keys(byYear ?? {})
    .sort()
    .map((label) => ({ label, values: byYear?.[label] ?? Array(12).fill(0) }))

// Real filter data + state, supplied by a caller whose backend endpoint actually accepts
// these (currently just OrderStatistics — api/orders/stats/index.php's socid/userid/
// typent_id/categ_id/status params). Optional so PurchaseOrderStatistics/QuotationStatistics
// keep the previous disabled-placeholder rendering until/unless their own stats endpoints
// grow the same real filtering.
export interface SalesStatsFilters {
  thirdParty: { value: string; onChange: (v: string) => void; options: SearchableSelectOption[] }
  thirdPartyType: { value: string; onChange: (v: string) => void; options: SearchableSelectOption[] }
  category: { value: string; onChange: (v: string) => void; options: SearchableSelectOption[] }
  createdBy: { value: string; onChange: (v: string) => void; options: SearchableSelectOption[] }
  status: { value: string; onChange: (v: string) => void; options: SearchableSelectOption[] }
}

export function SalesStatsPage({
  labels,
  stats,
  isLoading,
  year,
  onYearChange,
  filters,
  onRefresh,
  categoryLabel = 'Tag/Category Customer',
  thirdPartyOnly = false,
  hideAverageChart = false,
}: {
  icon: ComponentType<{ size?: number; className?: string }>
  title: string
  /** the classic page's wording: the count column ("Number of orders") and the three chart titles */
  labels: { count: string; amount?: string; countChart: string; amountChart: string; averageChart: string }
  stats: MonthlyStats | undefined
  isLoading: boolean
  year: string
  onYearChange: (year: string) => void
  filters?: SalesStatsFilters
  onRefresh?: () => void
  /** the classic label of the category filter (Purchase orders: "Vendor customer", Vendor proposals: "Tag/category vendor") */
  categoryLabel?: string
  /** the classic page has only Third-party + Year (Vendor invoices statistics, live 14 Dec 2026) */
  thirdPartyOnly?: boolean
  /** the classic page draws only the number and amount charts (Vendor invoices statistics, live 14 Dec 2026) */
  hideAverageChart?: boolean
}) {
  const years = stats?.years ?? []
  // The classic Year list holds the years that have data, plus the current one.
  const yearOptions = [...new Set([CURRENT_YEAR, Number(year), ...years.map((y) => y.year)])].sort((a, b) => b - a)

  return (
    <div className="space-y-4">
      <span className="inline-block rounded-md bg-brand px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-white">By Month/Year</span>

      <div className="grid grid-cols-1 gap-4 items-start">
        <Card className="gap-3">
          <div className="flex flex-wrap items-end gap-3 [&>label]:min-w-40 [&>label]:flex-1 [&>*]:min-w-0">
            {filters ? (
              <>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-text">Third-Party</span>
                  <SearchableSelect value={filters.thirdParty.value} onChange={filters.thirdParty.onChange} options={filters.thirdParty.options} placeholder="Select…" />
                </label>
                {!thirdPartyOnly && (
                  <>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-text">Third-Party Type</span>
                  <select value={filters.thirdPartyType.value} onChange={(e) => filters.thirdPartyType.onChange(e.target.value)} className={inputClasses}>
                    <option value="">Select...</option>
                    {filters.thirdPartyType.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-text">{categoryLabel}</span>
                  <select value={filters.category.value} onChange={(e) => filters.category.onChange(e.target.value)} className={inputClasses}>
                    <option value="">Select...</option>
                    {filters.category.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-text">Created By</span>
                  <select value={filters.createdBy.value} onChange={(e) => filters.createdBy.onChange(e.target.value)} className={inputClasses}>
                    <option value="">Select...</option>
                    {filters.createdBy.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-text">Status</span>
                  <select value={filters.status.value} onChange={(e) => filters.status.onChange(e.target.value)} className={inputClasses}>
                    <option value="">Select...</option>
                    {filters.status.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
                  </>
                )}
              </>
            ) : (
              // No filtering endpoint exists yet for this entity's stats — stays decorative
              // until/unless its own backend grows the same real params OrderStatistics has.
              (thirdPartyOnly ? ['Third-Party'] : ['Third-Party', 'Third-Party Type', categoryLabel, 'Created By', 'Status']).map((label) => (
                <label key={label} className="flex flex-col gap-1">
                  <span className="text-sm text-text">{label}</span>
                  <select defaultValue="" className={inputClasses} disabled>
                    <option value="" disabled>
                      Select...
                    </option>
                  </select>
                </label>
              ))
            )}
            <label className="flex flex-col gap-1">
              <span className="text-sm text-text">Year</span>
              <select value={year} onChange={(e) => onYearChange(e.target.value)} className={inputClasses}>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} /> Refresh
            </button>
          </div>

          <table className="w-full text-sm mt-2">
            <thead>
              <tr className="text-xs font-semibold text-text-faint capitalize border-b border-border">
                <th className="font-medium py-1.5 pr-2 text-left">Year</th>
                <th className="font-medium py-1.5 pr-2 text-right">{labels.count}</th>
                <th className="font-medium py-1.5 pr-2 text-right">%</th>
                <th className="font-medium py-1.5 pr-2 text-right">{labels.amount ?? 'Total amount'}</th>
                <th className="font-medium py-1.5 pr-2 text-right">%</th>
                <th className="font-medium py-1.5 pr-2 text-right">Average amount</th>
                <th className="font-medium py-1.5 pr-2 text-right">%</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y, i) => {
                const prev = years[i + 1]
                return (
                  <tr key={y.year} className="border-b border-border last:border-0">
                    <td className="py-2 pr-2">
                      <button type="button" onClick={() => onYearChange(String(y.year))} className="font-medium text-brand hover:underline">
                        {y.year}
                      </button>
                    </td>
                    <td className="py-2 pr-2 text-right text-text! tabular-nums">{y.count}</td>
                    <Diff value={y.count} previous={prev?.count} />
                    <td className="py-2 pr-2 text-right text-text! tabular-nums">{formatMoney(y.total)}</td>
                    <Diff value={y.total} previous={prev?.total} />
                    <td className="py-2 pr-2 text-right text-text! tabular-nums">{formatMoney(y.average)}</td>
                    <Diff value={y.average} previous={prev?.average} />
                  </tr>
                )
              })}
            </tbody>
          </table>
        </Card>

        <div className="space-y-4">
          <BarChartCard title={labels.countChart} series={seriesOf(stats?.countByMonth)} format={(v) => String(v)} />
          <BarChartCard title={labels.amountChart} series={seriesOf(stats?.amountByMonth)} format={formatMoney} />
          {!hideAverageChart && <BarChartCard title={labels.averageChart} series={seriesOf(stats?.averageByMonth)} format={formatMoney} />}
        </div>
      </div>
    </div>
  )
}
