import { Users2 } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { ThirdPartyList, type ThirdPartyStatSpec } from '../../../shared/components/thirdParty/ThirdPartyList'
import { THIRD_PARTY_SEGMENTS } from '../../../shared/components/thirdParty/thirdPartySegments'
import { formatMoney } from '../../../utils/format'
import type { CustomersSummary } from '../customers.queries'


export function CustomersList({
  summary,
  isLoading = false,
  statusMessage,
  countryFilter,
  onCountryFilterChange,
  segment = '',
  onSegmentChange,
}: {
  summary?: CustomersSummary
  isLoading?: boolean
  statusMessage?: string
  countryFilter: 'default' | 'other' | null
  onCountryFilterChange: (filter: 'default' | 'other' | null) => void
  segment?: string
  onSegmentChange?: (value: string) => void
}) {
  const stats: ThirdPartyStatSpec[] = [
    { label: 'Total Customers', value: summary?.totalCustomers ?? '—', caption: 'All customers records', tip: 'Number of customer records' },
    { label: 'Created This Month', value: summary?.createdThisMonth ?? '—', caption: 'New Customers', tip: 'Customers created since the 1st of this month' },
    { label: 'Outstanding Balance', value: summary?.outstandingBalance != null ? `${summary.outstandingCurrency} ${formatMoney(summary.outstandingBalance)}` : '—', caption: 'Open balance', tip: 'Total still to be paid on customer invoices' },
    { label: 'Default Customers', value: summary?.defaultCountryCustomers ?? '—', caption: 'Default country', filterKey: 'default', tip: 'Show only Default country' },
    { label: 'Other Country Customers', value: summary?.otherCountryCustomers ?? '—', caption: 'Foreign', filterKey: 'other', tip: 'Show only Foreign' },
  ]

  return (
    <ThirdPartyList
      icon={Users2}
      title="Customer List"
      description="Customers with outstanding balances, sales reps and ZRA sync status."
      bannerImage="/blue-metal-dashboard.jpg"
      newPath={ROUTES.customersCreate}
      newLabel="New Customer"
      stats={stats}
      rows={summary?.customers ?? []}
      isLoading={isLoading}
      statusMessage={statusMessage}
      activeStatFilter={countryFilter}
      onStatFilterChange={onCountryFilterChange}
      normalizePhoneSearch
      segments={onSegmentChange ? THIRD_PARTY_SEGMENTS : undefined}
      segment={segment}
      onSegmentChange={onSegmentChange}
      emptyMessage={statusMessage ? 'Customer records could not be loaded.' : undefined}
    />
  )
}
