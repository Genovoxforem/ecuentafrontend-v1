import { Users2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { ThirdPartyList, type ThirdPartyStatSpec } from '../../../shared/components/thirdParty/ThirdPartyList'
import { THIRD_PARTY_SEGMENTS } from '../../../shared/components/thirdParty/thirdPartySegments'
import { formatMoney } from '../../../utils/format'
import type { VendorsSummary } from '../vendors.queries'

// The live Vendor List (societe/list.php?type=f) is the same list as Customers: the status tabs, one search, and the two clickable country cards.
export function VendorsList({
  summary,
  countryFilter = null,
  onCountryFilterChange,
  segment = '',
  onSegmentChange,
}: {
  summary: VendorsSummary
  countryFilter?: 'default' | 'other' | null
  onCountryFilterChange?: (filter: 'default' | 'other' | null) => void
  segment?: string
  onSegmentChange?: (value: string) => void
}) {
  // Card wording and the "ZMW 0.00" figure as the live societe/list.php?type=f shows them (newecuenta, 10 Dec 2026).
  const stats: ThirdPartyStatSpec[] = [
    { label: 'Total Vendors', value: summary.totalVendors, caption: 'All vendors records' },
    { label: 'Created This Month', value: summary.createdThisMonth, caption: 'New Vendors' },
    { label: 'Outstanding Balance', value: `ZMW ${formatMoney(summary.outstandingBalance)}`, caption: 'Open balance' },
    { label: 'Default Vendors', value: summary.defaultCountryVendors, caption: 'Default country', filterKey: 'default', tip: 'Show only Default country' },
    { label: 'Other Country Vendors', value: summary.otherCountryVendors, caption: 'Foreign', filterKey: 'other', tip: 'Show only Foreign' },
  ]

  return (
    <ThirdPartyList
      icon={Users2}
      title="Vendor List"
      description="Vendors with outstanding balances, sales reps and ZRA sync status."
      newPath={ROUTES.vendorCreate}
      newLabel="New Vendor"
      stats={stats}
      rows={summary.vendors}
      activeStatFilter={countryFilter}
      onStatFilterChange={onCountryFilterChange}
      segments={onSegmentChange ? THIRD_PARTY_SEGMENTS : undefined}
      segment={segment}
      onSegmentChange={onSegmentChange}
    />
  )
}
