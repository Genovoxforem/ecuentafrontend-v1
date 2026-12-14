import { UserRoundSearch } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { formatMoney } from '../../../utils/format'
import { ThirdPartyList, type ThirdPartyStatSpec } from '../../../shared/components/thirdParty/ThirdPartyList'
import { THIRD_PARTY_SEGMENTS } from '../../../shared/components/thirdParty/thirdPartySegments'
import type { ProspectsSummary } from '../prospects.queries'

// Laid out like the server's Prospect List (societe/list.php?type=p): same description, card captions, clickable country cards.
export function ProspectsList({
  summary,
  isLoading = false,
  statusMessage,
  countryFilter = null,
  onCountryFilterChange,
  segment = '',
  onSegmentChange,
}: {
  summary?: ProspectsSummary
  isLoading?: boolean
  statusMessage?: string
  countryFilter?: 'default' | 'other' | null
  onCountryFilterChange?: (filter: 'default' | 'other' | null) => void
  segment?: string
  onSegmentChange?: (value: string) => void
}) {
  const stats: ThirdPartyStatSpec[] = [
    { label: 'Total Prospects', value: summary?.totalCustomers ?? '—', caption: 'All prospects records', tip: 'Number of prospect records' },
    { label: 'Created This Month', value: summary?.createdThisMonth ?? '—', caption: 'New Prospects', tip: 'Prospects created since the 1st of this month' },
    {
      label: 'Outstanding Balance',
      value: summary?.outstandingBalance != null ? `${summary.outstandingCurrency} ${formatMoney(summary.outstandingBalance)}` : '—',
      caption: 'Open balance',
      tip: 'Total still to be paid, as the server sends it (on 4 Dec 2026 it is the customers\' total for every type, BUG-159)',
    },
    { label: 'Default Prospects', value: summary?.defaultCountryCustomers ?? '—', caption: 'Default country', filterKey: 'default', tip: 'Show only Default country' },
    { label: 'Other Country Prospects', value: summary?.otherCountryCustomers ?? '—', caption: 'Foreign', filterKey: 'other', tip: 'Show only Foreign' },
  ]

  return (
    <ThirdPartyList
      icon={UserRoundSearch}
      title="Prospect List"
      description="Prospects with outstanding balances, sales reps and ZRA sync status."
      newPath={ROUTES.prospectsCreate}
      newLabel="New Third Party"
      stats={stats}
      rows={summary?.customers ?? []}
      isLoading={isLoading}
      statusMessage={statusMessage}
      emptyMessage={statusMessage ? 'Prospect records could not be loaded.' : undefined}
      activeStatFilter={countryFilter}
      onStatFilterChange={onCountryFilterChange}
      normalizePhoneSearch
      segments={onSegmentChange ? THIRD_PARTY_SEGMENTS : undefined}
      segment={segment}
      onSegmentChange={onSegmentChange}
    />
  )
}
