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
import { useOrderStats } from '../orderStats.queries'

// commande/stats/index.php as live (28 Dec 2026): filters Third-party, User, Status, Year (Refresh / Reset), figures from
// commande/fapi/stats.php (CommandeStats, the class the live page builds; checked: 5 orders, 214, 43 for 2026 on both).
// The live Status choices, in its order (object_status):
const STATUS_OPTIONS = [
  { value: '0', label: 'Draft (needs to be validated)' },
  { value: '1', label: 'Validated' },
  { value: '2', label: 'Shipment in process' },
  { value: '3', label: 'Delivered' },
  { value: '-1', label: 'Canceled' },
]

const DEFAULTS = { socid: '', userid: '', status: '', year: String(new Date().getFullYear()) }

export function OrderStatistics() {
  const f = useAppliedFilters(DEFAULTS)
  const { socid, userid, status, year } = f.applied
  const { data: stats } = useOrderStats(Number(year), { socid, userid, status })
  const customers = useStatsCustomerOptions()
  const users = useStatsUserOptions()

  return (
    <YearStatsWorkspace
      noun="orders"
      subtitleNoun="Orders"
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
          <StatsFilter label="Status">
            <select value={f.draft.status} onChange={(e) => f.set('status', e.target.value)} className={FILTER_CONTROL}>
              <option value="" />
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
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
