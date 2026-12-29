import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import {
  FILTER_CONTROL,
  StatsFilter,
  YearStatsWorkspace,
  statsYearOptions,
  useAppliedFilters,
  useStatsCustomerOptions,
  useStatsUserOptions,
} from '../../../shared/components/dashboard/YearStatsWorkspace'
import { useQuotationStats } from '../quotationStats.queries'

// comm/propal/stats/index.php as live (28 Dec 2026): filters Third-party, User, Year (Refresh / Reset; the live page has no Status
// filter any more), figures from comm/propal/fapi/stats.php (PropaleStats; 0 proposals on newecuenta, as live).
const DEFAULTS = { socid: '', userid: '', year: String(new Date().getFullYear()) }

export function QuotationStatistics() {
  const f = useAppliedFilters(DEFAULTS)
  const { socid, userid, year } = f.applied
  const { data: stats } = useQuotationStats(Number(year), { socid, userid })
  const customers = useStatsCustomerOptions()
  const users = useStatsUserOptions()

  return (
    <YearStatsWorkspace
      noun="proposals"
      subtitleNoun="Proposals created"
      stats={stats}
      year={Number(year)}
      onYearClick={(y) => f.apply({ ...f.draft, year: String(y) })}
      onRefresh={f.refresh}
      onReset={f.reset}
      filters={
        <>
          <StatsFilter label="Third-party">
            <SearchableSelect value={f.draft.socid} onChange={(v) => f.set('socid', v)} options={customers} placeholder="" ariaLabel="Third-party" />
          </StatsFilter>
          <StatsFilter label="User">
            <select value={f.draft.userid} onChange={(e) => f.set('userid', e.target.value)} className={FILTER_CONTROL}>
              <option value="">Select a users</option>
              {users.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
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
