import { Users2, Users, CalendarPlus, Scale, Home, Globe } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { ThirdPartyList, type ThirdPartyStatSpec } from '../../../shared/components/thirdParty/ThirdPartyList'
import { formatMoney } from '../../../utils/format'
import type { CustomersSummary } from '../customers.queries'

export function CustomersList({
  summary,
  isLoading = false,
  statusMessage,
  countryFilter,
  onCountryFilterChange,
}: {
  summary?: CustomersSummary
  isLoading?: boolean
  statusMessage?: string
  countryFilter: 'default' | 'other' | null
  onCountryFilterChange: (filter: 'default' | 'other' | null) => void
}) {
  const stats: ThirdPartyStatSpec[] = [
    { label: 'Total Customers', value: summary?.totalCustomers ?? '—', caption: 'All customer records', icon: Users, color: 'blue' },
    { label: 'Created This Month', value: summary?.createdThisMonth ?? '—', caption: 'New Customers', icon: CalendarPlus, color: 'cyan' },
    { label: 'Outstanding Balance', value: summary?.outstandingBalance != null ? `${formatMoney(summary.outstandingBalance)} ${summary.outstandingCurrency}` : '—', caption: 'Open sales balance', icon: Scale, color: 'indigo' },
    { label: 'Default Customers', value: summary?.defaultCountryCustomers ?? '—', caption: 'Default country Customers', icon: Home, color: 'green', filterKey: 'default' },
    { label: 'Other Country Customers', value: summary?.otherCountryCustomers ?? '—', caption: 'Foreign Customers', icon: Globe, color: 'amber', filterKey: 'other' },
  ]

  return (
    <ThirdPartyList
      icon={Users2}
      title="Customer List"
      description="Manage your customers and track their information"
      bannerImage="/blue-metal-dashboard.jpg"
      newPath={ROUTES.customersCreate}
      newLabel="New Customer"
      stats={stats}
      rows={summary?.customers ?? []}
      isLoading={isLoading}
      statusMessage={statusMessage}
      showStatusFilters
      activeStatFilter={countryFilter}
      onStatFilterChange={onCountryFilterChange}
      normalizePhoneSearch
      emptyMessage={statusMessage ? 'Customer records could not be loaded.' : 'No Data Available In Table'}
    />
  )
}
