import { useEffect, useRef, useState } from 'react'
import { Info, RefreshCw } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useCategories } from '../../customers/categories.queries'
import { useProductStatistics, type ProductStatsFilters } from '../productTools.queries'
import type { ProductStatSeries } from '../productTypes'
import { LegacyLoadingCard, LegacyErrorCard } from './LegacyReportStates'
import { ProductPopularityPanel } from './ProductPopularityPanel'
import { fontPx } from '../../../shared/fontScale'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The live page's chart titles and order (product/stats/card.php?id=all), two charts a row: customer then vendor side of each document.
const ORDER = ['proposals', 'proposals_suppliers', 'orders', 'orders_suppliers', 'invoices', 'invoices_suppliers', 'contracts', 'mrp']
const TITLES: Record<'byunit' | 'bynumber', Record<string, string>> = {
  byunit: {
    proposals: 'Number of units on proposals',
    proposals_suppliers: 'Number of units on vendor proposals',
    orders: 'Number of units on sales orders',
    orders_suppliers: 'Number of units on purchase orders',
    invoices: 'Number of units on customer invoices',
    invoices_suppliers: 'Number of units on vendor invoices',
    contracts: 'Number of units on contracts',
    mrp: 'Number of units to produce in manufacturing orders',
  },
  bynumber: {
    proposals: 'Number of proposals',
    proposals_suppliers: 'Number of vendor proposals',
    orders: 'Number of sales orders',
    orders_suppliers: 'Number of purchase orders',
    invoices: 'Number of customer invoices',
    invoices_suppliers: 'Number of vendor invoices',
    contracts: 'Number of contracts',
    mrp: 'Number of manufacturing orders',
  },
}
const rank = (key?: string) => { const i = ORDER.indexOf(key ?? ''); return i < 0 ? ORDER.length : i }
const selectCls = 'w-full text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand/30'

// labels: one per point (e.g. "Nov 25" for a rolling twelve months); without
// them the points are read as January–December.
export function StatMiniChart({ series, color, labels, title, height = 140 }: { series: ProductStatSeries; color: string; labels?: string[] | null; title?: string; height?: number }) {
  const data = series.monthly.map((v, i) => ({ month: labels?.[i] ?? MONTHS[i] ?? String(i + 1), value: v }))
  return (
    <Card>
      <div className="flex items-center justify-between mb-2">
        {title ? (
          <h3 className="text-sm font-semibold text-text!">
            {title} <span className="font-normal text-text-faint">({series.total})</span>
          </h3>
        ) : (
          <>
            <h3 className="text-sm font-semibold text-text!">{series.label}</h3>
            <span className="text-xs font-medium rounded-md bg-brand/10 text-brand px-2 py-0.5">{series.total}</span>
          </>
        )}
      </div>
      {/* fills the card: the cards share the screen height under the filters (140px each on a phone) */}
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <XAxis dataKey="month" stroke="var(--color-text-faint)" fontSize={10.5} tickLine={false} axisLine={false} interval={0} />
          <Tooltip
            cursor={{ fill: 'var(--color-surface-hover)' }}
            contentStyle={{ fontSize: fontPx('base'), background: 'var(--color-surface-alt)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '6px 8px' }}
          />
          <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  )
}

// Usage per document type (proposals, orders, invoices, vendor documents,
// contracts, manufacturing) month by month, over every product or service —
// product/fapi/global_stats.php, with the classic page's filters: type, tag,
// year (or the twelve months ending this one) and the measure (units on the
// lines, or number of documents). A series whose module is off or not readable
// is left out and named, so an empty chart is never read as zero. An older
// backend falls back to scraping product/stats/card.php.
// "By popularity" is product/fapi/popularity.php (see ProductPopularityPanel.tsx).
export function ProductStatisticsPage({ type: initialType }: { type: 0 | 1; title?: string }) {
  const currentYear = new Date().getFullYear()
  const [tab, setTab] = useState<'chart' | 'popularity'>('chart')
  const [type, setType] = useState<0 | 1>(initialType)
  const [draft, setDraft] = useState<{ categoryId: number; year: number }>({ categoryId: 0, year: currentYear })
  const [filters, setFilters] = useState<ProductStatsFilters>({ mode: 'byunit', year: currentYear, categoryId: 0 })
  const { data, isLoading, isError, error, refetch, isFetching } = useProductStatistics(type, filters)
  const { data: categories } = useCategories(0)
  const years = Array.from({ length: 11 }, (_, i) => currentYear - i)
  // the live list is sorted by name, with "- Without tag/category -" last
  const tagOptions = [...(categories?.items ?? [])].sort((a, b) => a.fullLabel.localeCompare(b.fullLabel))
  const series = data?.series
  // The charts share the height left under the pinned filters, so the page does not scroll on a desktop screen. Each chart gets a pixel height
  // (recharts needs one to draw in); a phone keeps 140px charts and scrolls.
  const areaRef = useRef<HTMLDivElement>(null)
  const [area, setArea] = useState({ h: 0, w: 0 })
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setArea({ h: Math.floor(e.contentRect.height), w: Math.floor(e.contentRect.width) }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [series?.length])
  const rows = Math.ceil((series?.length ?? 0) / 2)
  const CARD_CHROME = 42 // card padding (4px in the app themes) + title line + its gap
  const chartHeight = area.w >= 720 && rows > 0 && area.h > 0 ? Math.max(72, Math.floor((area.h - 12 * (rows - 1)) / rows) - CARD_CHROME) : 140

  return (
    // the page fits the screen: the filters stay pinned at the top, the charts share the height left (they scroll only on a small screen)
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-1 border-b border-border">
        {(
          [
            ['chart', 'Chart'],
            ['popularity', 'Products/Services by popularity'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-2 text-sm -mb-px border-b-2 ${tab === key ? 'border-brand text-brand font-medium' : 'border-transparent text-text-muted hover:text-text'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'popularity' ? (
        <ProductPopularityPanel />
      ) : (
        <>
          {/* -top-6 / -mx-6 cancel the page padding so the bar sticks flush to the top of the scrolling area */}
          <div className="sticky -top-6 z-10 -mx-6 shrink-0 space-y-2 bg-surface px-6 pb-2 pt-1">
          <Card className="!h-auto">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] items-end gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-text-faint">Products and Services</span>
                <select value={type} onChange={(e) => setType(Number(e.target.value) as 0 | 1)} className={selectCls}>
                  <option value={0}>Product</option>
                  <option value={1}>Service</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-text-faint">Tags/categories</span>
                <select value={draft.categoryId} onChange={(e) => setDraft({ ...draft, categoryId: Number(e.target.value) })} className={selectCls}>
                  <option value={0} />
                  {tagOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullLabel}
                    </option>
                  ))}
                  <option value={-2}>- Without tag/category -</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-text-faint">Year</span>
                <select value={draft.year} onChange={(e) => setDraft({ ...draft, year: Number(e.target.value) })} className={selectCls}>
                  {/* the live first choice is blank; here it reads the API without a year (the twelve months ending this month) */}
                  <option value={0} />
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setFilters({ ...filters, year: draft.year, categoryId: draft.categoryId })}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-brand bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover"
              >
                <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} /> Refresh
              </button>
            </div>
          </Card>

          <div className="flex flex-wrap items-center gap-3 text-sm">
            {(
              [
                ['byunit', 'Statistics for sum of qty of products/services'],
                ['bynumber', 'Statistics in number of referring entities (no. of invoice, or order…)'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilters({ ...filters, mode })}
                className={filters.mode === mode ? 'font-medium text-text!' : 'text-brand hover:underline'}
              >
                {label}
              </button>
            ))}
          </div>

          {data && (
            <p className="flex items-center gap-1.5 text-xs text-text-faint">
              <Info size={13} className="shrink-0" />
              Period: {data.periodLabel}
              {data.covers !== null && ` · covers ${data.covers} ${type === 1 ? 'service' : 'product'}${data.covers === 1 ? '' : 's'}`}
            </p>
          )}
          </div>

          {isError && <LegacyErrorCard title="Couldn't load statistics" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
          {isLoading && <LegacyLoadingCard label="Loading statistics…" />}
          {data && data.skipped.length > 0 && (
            <div className="flex shrink-0 items-start gap-2 rounded-md border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning-fg">
              <Info size={15} className="mt-0.5 shrink-0" />
              <p>Not shown (module off or no permission — not a zero): {data.skipped.join(', ')}.</p>
            </div>
          )}

          {series &&
            (series.length === 0 ? (
              <Card className="items-center justify-center py-10 text-center">
                <p className="text-sm text-text-faint">No usage data for this selection.</p>
              </Card>
            ) : (
              <div ref={areaRef} data-no-stat-shrink className="min-h-0 md:min-h-[440px] md:flex-1">
                {/* data-no-stat-shrink: short chart cards in a grid would otherwise be taken by the theme for headline-number tiles, which shrinks
                    every svg inside them to icon size (PageBanner findStatCards) and hid the charts' month labels */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[...series].sort((a, b) => rank(a.key) - rank(b.key)).map((s, i) => (
                    <StatMiniChart key={s.key ?? s.label} series={s} title={s.key ? TITLES[filters.mode]?.[s.key] : undefined} labels={data?.labels} height={chartHeight} color={`var(--color-chart-${(i % 8) + 1})`} />
                  ))}
                </div>
              </div>
            ))}
        </>
      )}
    </div>
  )
}
