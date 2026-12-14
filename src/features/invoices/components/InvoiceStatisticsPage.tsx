import { useMemo, useState } from 'react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BarChartCard } from '../../../shared/components/dashboard/SalesStatsPage'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { useCustomerOptions } from '../../customers/customerOptions'
import { useInvoicesSummary } from '../invoices.queries'
import type { InvoiceRow } from '../invoices.queries'

const CURRENT_YEAR = new Date().getFullYear()

// compta/facture/stats/index.php has no JSON endpoint (compta/facture/fapi/stats.php is 404 on newecuenta, 10 Dec 2026), so the figures are
// summed here from the sales invoice list. The rule was checked against the live page on 10 Dec 2026: standard invoices and credit notes
// (types 0 and 2; 1 replacement and 5 situation are the same class's other types, none on newecuenta), drafts included, amounts net of tax
// (total_ht) — 75 + 5 rows = "80" and "175,707.0629" for 2026, exactly as the live page shows.
const STAT_TYPES = new Set([0, 1, 2, 5])

// The live page prints amounts with up to four decimals ("175,707.0629", "2,196.3383").
const fmt = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })

// Its "%" cells are a bare number, green, "0" when there is no older year to compare with.
function Diff({ value, previous }: { value: number; previous: number | undefined }) {
  const pct = previous ? Math.round(((value - previous) / previous) * 100) : 0
  return <td className={`py-2 pr-2 tabular-nums ${pct < 0 ? 'text-danger' : 'text-success-fg'}`}>{pct}</td>
}

export function InvoiceStatisticsPage() {
  const { data } = useInvoicesSummary()
  const { data: customers } = useCustomerOptions()
  // The live form applies its Third-party and Year choices on "More Details".
  const [draft, setDraft] = useState({ socid: '', year: String(CURRENT_YEAR) })
  const [applied, setApplied] = useState(draft)

  const rows = useMemo(
    () => (data?.rows ?? []).filter((r: InvoiceRow) => STAT_TYPES.has(r.invoiceType) && (!applied.socid || String(r.socid) === applied.socid)),
    [data, applied.socid],
  )

  const years = useMemo(() => {
    const map = new Map<number, { count: number; total: number }>()
    for (const r of rows) {
      const y = Number(r.invoiceDate.slice(0, 4))
      if (!y) continue
      const cur = map.get(y) ?? { count: 0, total: 0 }
      cur.count += 1
      cur.total += r.totalHt
      map.set(y, cur)
    }
    return [...map.entries()].map(([year, v]) => ({ year, ...v, average: v.count ? v.total / v.count : 0 })).sort((a, b) => b.year - a.year)
  }, [rows])

  // The charts show the chosen year and the one before it, oldest first ("2025", "2026").
  const series = useMemo(() => {
    const y = Number(applied.year)
    return [y - 1, y].map((year) => {
      const count = Array<number>(12).fill(0)
      const amount = Array<number>(12).fill(0)
      for (const r of rows) {
        if (Number(r.invoiceDate.slice(0, 4)) !== year) continue
        const m = Number(r.invoiceDate.slice(5, 7)) - 1
        count[m] += 1
        amount[m] += r.totalHt
      }
      // the live chart's amounts are whole numbers (2026: 17, 2701, 172989)
      return { label: String(year), count, amount: amount.map(Math.round) }
    })
  }, [rows, applied.year])

  const yearOptions = [...new Set([CURRENT_YEAR, Number(draft.year), ...years.map((y) => y.year)])].sort((a, b) => b - a)
  const customerOptions = useMemo(() => (customers ?? []).map((c) => ({ value: c.id, label: c.name })), [customers])

  return (
    <div className="space-y-4">
      <Card className="!h-auto gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex w-72 flex-col gap-1">
            <span className="text-sm text-text">Third-party</span>
            <SearchableSelect value={draft.socid} onChange={(socid) => setDraft((d) => ({ ...d, socid }))} options={customerOptions} placeholder="Select…" />
          </label>
          <label className="flex w-72 flex-col gap-1">
            <span className="text-sm text-text">Year</span>
            <select value={draft.year} onChange={(e) => setDraft((d) => ({ ...d, year: e.target.value }))} className={inputClasses}>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => setApplied(draft)} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            More Details
          </button>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold text-text-faint capitalize border-b border-border">
              <th className="font-medium py-2 pr-2">Year</th>
              <th className="font-medium py-2 pr-2">No. of invoices</th>
              <th className="font-medium py-2 pr-2">%</th>
              <th className="font-medium py-2 pr-2">Total amount</th>
              <th className="font-medium py-2 pr-2">%</th>
              <th className="font-medium py-2 pr-2">Average amount</th>
              <th className="font-medium py-2 pr-2">%</th>
            </tr>
          </thead>
          <tbody>
            {!data && (
              <tr>
                <td colSpan={7} className="py-3 text-text-muted" role="status">
                  Loading…
                </td>
              </tr>
            )}
            {years.map((y, i) => {
              const prev = years[i + 1]
              return (
                <tr key={y.year} className="border-b border-border last:border-0">
                  <td className="py-2 pr-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...draft, year: String(y.year) }
                        setDraft(next)
                        setApplied(next)
                      }}
                      className="font-medium text-brand hover:underline"
                    >
                      {y.year}
                    </button>
                  </td>
                  <td className="py-2 pr-2 tabular-nums">{y.count}</td>
                  <Diff value={y.count} previous={prev?.count} />
                  <td className="py-2 pr-2 tabular-nums">{fmt(y.total)}</td>
                  <Diff value={y.total} previous={prev?.total} />
                  <td className="py-2 pr-2 tabular-nums">{fmt(y.average)}</td>
                  <Diff value={y.average} previous={prev?.average} />
                </tr>
              )
            })}
          </tbody>
        </table>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BarChartCard title="No. of invoices per month" series={series.map((s) => ({ label: s.label, values: s.count }))} format={(v) => String(v)} />
        <BarChartCard title="Amount of invoices by month (net of tax)" series={series.map((s) => ({ label: s.label, values: s.amount }))} format={(v) => v.toLocaleString('en-US')} />
      </div>
    </div>
  )
}
