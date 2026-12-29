import { useMemo } from 'react'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import {
  FILTER_CONTROL,
  StatsFilter,
  YearStatsWorkspace,
  statsYearOptions,
  useAppliedFilters,
  useStatsCustomerOptions,
} from '../../../shared/components/dashboard/YearStatsWorkspace'
import type { MonthlyStats } from '../../salesOrders/orderStats.queries'
import { useInvoicesSummary } from '../invoices.queries'
import type { InvoiceRow } from '../invoices.queries'

// compta/facture/stats/index.php ("Customers invoices statistics") as live (28 Dec 2026): filters Third-party and Year (Refresh / Reset).
// It has no JSON endpoint (compta/facture/fapi/stats.php answers 404 on newecuenta, 28 Dec 2026), so the figures are summed here from the
// sales invoice list. The rule gives exactly the live page's figures (checked 10 Dec and again 28 Dec 2026): standard invoices and credit
// notes (types 0 and 2; 1 replacement and 5 situation are the same class's other types, none on newecuenta), drafts included, amounts net of
// tax (total_ht). 28 Dec 2026: 126 invoices, 308,250, average 2,446 for 2026; months Sep-Dec 9 / 40 / 31 / 46, amounts 17 / 2,701 /
// 172,989 / 132,543 (live rounds the monthly amounts), monthly averages = amount / count (1.91, 67.53, 5,580.28, 2,881.36).
const STAT_TYPES = new Set([0, 1, 2, 5])

const DEFAULTS = { socid: '', year: String(new Date().getFullYear()) }

export function InvoiceStatisticsPage() {
  const { data } = useInvoicesSummary()
  const f = useAppliedFilters(DEFAULTS)
  const customers = useStatsCustomerOptions()
  const year = Number(f.applied.year)

  const stats = useMemo((): MonthlyStats | undefined => {
    if (!data) return undefined
    const rows = data.rows.filter((r: InvoiceRow) => STAT_TYPES.has(r.invoiceType) && (!f.applied.socid || String(r.socid) === f.applied.socid))
    const byYear = new Map<number, { count: number; total: number }>()
    const countByMonth: Record<string, number[]> = {}
    const amountByMonth: Record<string, number[]> = {}
    const averageByMonth: Record<string, number[]> = {}
    for (const y of [year - 1, year]) {
      countByMonth[y] = Array<number>(12).fill(0)
      amountByMonth[y] = Array<number>(12).fill(0)
    }
    for (const r of rows) {
      const y = Number(r.invoiceDate.slice(0, 4))
      if (!y) continue
      const cur = byYear.get(y) ?? { count: 0, total: 0 }
      cur.count += 1
      cur.total += r.totalHt
      byYear.set(y, cur)
      if (countByMonth[y]) {
        const m = Number(r.invoiceDate.slice(5, 7)) - 1
        countByMonth[y][m] += 1
        amountByMonth[y][m] += r.totalHt
      }
    }
    for (const y of [year - 1, year]) {
      averageByMonth[y] = amountByMonth[y].map((a, i) => (countByMonth[y][i] ? a / countByMonth[y][i] : 0))
      amountByMonth[y] = amountByMonth[y].map(Math.round)
    }
    const years = [...byYear.entries()].map(([y, v]) => ({ year: y, ...v, average: v.count ? v.total / v.count : 0 })).sort((a, b) => b.year - a.year)
    const sel = byYear.get(year) ?? { count: 0, total: 0 }
    return {
      year,
      countByMonth,
      amountByMonth,
      averageByMonth,
      years,
      summary: { count: sel.count, totalAmount: sel.total, averageAmount: sel.count ? sel.total / sel.count : 0 },
    }
  }, [data, f.applied.socid, year])

  return (
    <YearStatsWorkspace
      noun="invoices"
      subtitleNoun="Invoices"
      stats={stats}
      year={year}
      onYearClick={(y) => f.apply({ ...f.draft, year: String(y) })}
      onRefresh={f.refresh}
      onReset={f.reset}
      filters={
        <>
          <StatsFilter label="Third-party">
            <SearchableSelect value={f.draft.socid} onChange={(v) => f.set('socid', v)} options={customers} placeholder="" ariaLabel="Third-party" />
          </StatsFilter>
          <StatsFilter label="Year">
            <select value={f.draft.year} onChange={(e) => f.set('year', e.target.value)} className={FILTER_CONTROL}>
              {statsYearOptions(stats).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </StatsFilter>
        </>
      }
    />
  )
}
