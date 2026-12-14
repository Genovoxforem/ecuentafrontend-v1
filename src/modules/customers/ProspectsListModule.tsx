import { useState } from 'react'
import { useProspectsSummary } from '../../features/customers/prospects.queries'
import { ProspectsList } from '../../features/customers/components/ProspectsList'
import { isBackendUnavailable } from '../../shared/components/BackendUnavailable'
import { NoDataToast } from '../../shared/components/NoDataToast'

export function ProspectsListModule() {
  const [countryFilter, setCountryFilter] = useState<'default' | 'other' | null>(null)
  // the live page's status tab (see thirdPartySegments.ts): shown and kept here, never sent to the API, which answers 422 to search_status
  const [segment, setSegment] = useState('')
  const { data: summary, isError, isLoading, error } = useProspectsSummary(countryFilter ?? undefined)

  const dataUnavailable = isError && isBackendUnavailable(error)
  const statusMessage = isError
    ? dataUnavailable
      ? 'Prospect page is ready, but prospect data is not available from this backend yet.'
      : 'Could not load prospect data. The page is still available; please try again later.'
    : undefined

  return (
    <>
      {dataUnavailable && <NoDataToast message="Prospect data is not available on this backend yet." />}
      <ProspectsList
        summary={summary}
        isLoading={!summary && (isLoading || dataUnavailable)}
        statusMessage={statusMessage}
        countryFilter={countryFilter}
        onCountryFilterChange={(filter) => setCountryFilter((current) => (current === filter ? null : filter))}
        segment={segment}
        onSegmentChange={setSegment}
      />
    </>
  )
}
