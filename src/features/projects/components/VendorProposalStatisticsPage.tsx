import { useMemo, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Filter } from 'lucide-react'
import { fapiGet } from '../../../api/fapiEnvelope'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { useVendorOptions } from '../../customers/customerOptions'
import { useThirdPartyFormOptions } from '../../customers/thirdPartyOptions.queries'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { StatsBarChart } from './StatsBarChart'

interface Series {
  series: Record<string, Array<{ month: number; month_label: string; value: number }>>
  totals: Record<string, number>
}
interface VendorProposalStats {
  year: number
  compare_year: number
  count: Series
  amount: Series
  average: Series
  by_year: Array<{ year: number; count: number; amount: number; average: number; count_change_pct: number | null; amount_change_pct?: number | null; average_change_pct?: number | null }>
  currency: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const control = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
// the live page prints 0 as "0"; other amounts with two decimals (no non-zero amount exists on newecuenta to compare)
const amount = (n: number | null | undefined) => (!Number(n) ? '0' : Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const pct = (n: number | null | undefined) => (n === null || n === undefined ? '' : `${n > 0 ? '+' : ''}${Math.round(n)}%`)

// Twelve values per year, in month order.
function monthly(s: Series | undefined, year: number): number[] {
  const out = Array<number>(12).fill(0)
  for (const r of s?.series?.[String(year)] ?? []) if (r.month >= 1 && r.month <= 12) out[r.month - 1] = Number(r.value) || 0
  return out
}

// The live Vendor proposals statistics (comm/propal/stats/index.php?mode=supplier, re-laid on newecuenta, read 29 Dec 2026): Third-party
// (vendors), User and Year, Refresh / Reset; four figures (the year's number, amount excl. tax and average, and "All years"); three charts
// (the year against the year before, "No data" when the period is empty); the By year table. Every figure comes from
// supplier_proposal/fapi/stats.php, the same PropaleStats class in supplier mode. The Year list is the current year plus the years of the
// By year table, as live (it shows "0": BUG-292).
export function VendorProposalStatisticsPage() {
  const [thisYear] = useState(() => new Date().getFullYear())
  const [form, setForm] = useState({ socid: '', userid: '', year: String(thisYear) })
  const [applied, setApplied] = useState(form)
  const { data: vendors } = useVendorOptions()
  const { data: options } = useThirdPartyFormOptions()
  const { data: d, isLoading, isError, error } = useQuery({
    queryKey: ['supplierProposals', 'stats', applied],
    queryFn: () => fapiGet<VendorProposalStats>('/supplier_proposal/fapi/stats.php', { year: applied.year, socid: applied.socid || undefined, userid: applied.userid || undefined }),
    placeholderData: keepPreviousData,
  })
  const year = d?.year ?? Number(applied.year)
  const prev = d?.compare_year ?? year - 1
  const years = useMemo(() => [...new Set([thisYear, Number(applied.year), ...(d?.by_year ?? []).map((r) => Number(r.year))])].sort((a, b) => b - a), [d, thisYear, applied.year])
  const charts = d
    ? [
        { key: 'count', title: 'Number of proposals', type: 'bar' as const, s: d.count },
        { key: 'amount', title: 'Amount of proposals (excl. tax)', type: 'line' as const, s: d.amount },
        { key: 'average', title: 'Average amount', type: 'bar' as const, s: d.average },
      ]
    : []

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-bold text-text!">Vendor proposals statistics</h2>
        <BannerNote>
          Proposals created per month, amounts and averages - {year} compared with {prev}.
        </BannerNote>
      </div>
      <Card className="!h-auto !p-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            setApplied(form)
          }}
        >
          <label className="flex min-w-[200px] max-w-xs flex-1 flex-col gap-1 text-xs font-semibold text-text">
            Third-party
            <select className={control} value={form.socid} onChange={(e) => setForm({ ...form, socid: e.target.value })}>
              <option value=""></option>
              {(vendors ?? []).map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[200px] max-w-xs flex-1 flex-col gap-1 text-xs font-semibold text-text">
            User
            <select className={control} value={form.userid} onChange={(e) => setForm({ ...form, userid: e.target.value })}>
              <option value="">Select a users</option>
              {(options?.salesReps ?? []).map((u) => (
                <option key={u.value} value={u.value}>{u.label}</option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[200px] max-w-xs flex-1 flex-col gap-1 text-xs font-semibold text-text">
            Year
            <select className={control} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })}>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button type="submit" className="flex h-9 items-center gap-1.5 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover">
              <Filter size={14} /> Refresh
            </button>
            <button
              type="button"
              className="h-9 rounded-md border border-border px-4 text-sm font-medium text-brand hover:bg-surface-hover"
              onClick={() => {
                const reset = { socid: '', userid: '', year: String(thisYear) }
                setForm(reset)
                setApplied(reset)
              }}
            >
              Reset
            </button>
          </div>
        </form>
      </Card>

      {isError && <Card className="!h-auto !bg-danger-bg border-danger/40 text-sm font-medium text-danger-fg">{error instanceof Error ? error.message : 'Failed to load the statistics.'}</Card>}
      {isLoading && <p className="text-sm text-text-muted">Loading…</p>}

      {d && (
        <>
          <ListKpiRow count={4}>
            <ListKpiCard label={`Number of proposals · ${year}`} value={String(d.count.totals[String(year)] ?? 0)} caption="" />
            <ListKpiCard label={`Amount of proposals (excl. tax) · ${year}`} value={amount(d.amount.totals[String(year)])} caption="" />
            <ListKpiCard label={`Average amount · ${year}`} value={amount(d.average.totals[String(year)])} caption="" />
            <ListKpiCard label="All years" value={String(d.by_year.length)} caption={`${d.by_year.length} year(s) with data`} />
          </ListKpiRow>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            {charts.map((c) => {
              const cur = monthly(c.s, year)
              const old = monthly(c.s, prev)
              const empty = ![...cur, ...old].some((v) => v)
              return (
                <Card key={c.key} className="!h-auto !p-3">
                  <p data-banner-keep className="mb-2 text-sm font-bold text-text!">{c.title}</p>
                  {empty ? (
                    <div className="flex h-[260px] flex-col items-center justify-center text-center">
                      <p className="font-semibold text-text">No data</p>
                      <p className="text-sm text-text-muted">Nothing recorded in this period.</p>
                    </div>
                  ) : (
                    <StatsBarChart chart={{ title: '', type: c.type, labels: MONTHS, datasets: [{ label: String(prev), data: old }, { label: String(year), data: cur }] }} />
                  )}
                </Card>
              )
            })}
          </div>

          <Card className="!h-auto !p-3">
            <p data-banner-keep className="mb-2 text-sm font-bold text-text!">By year</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wide text-text-muted">
                    <th className="border-b border-border px-3 py-2 text-left font-semibold">Year</th>
                    {['Number of proposals', '%', 'Amount of proposals (excl. tax)', '%', 'Average amount', '%'].map((h, i) => (
                      <th key={i} className="border-b border-border px-3 py-2 text-right font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.by_year.map((r) => (
                    <tr key={r.year} className="border-b border-border/70 last:border-0">
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="text-brand hover:underline"
                          onClick={() => {
                            const next = { ...applied, year: String(r.year) }
                            setForm(next)
                            setApplied(next)
                          }}
                        >
                          {r.year}
                        </button>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.count}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pct(r.count_change_pct)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{amount(r.amount)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pct(r.amount_change_pct)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{amount(r.average)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{pct(r.average_change_pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
