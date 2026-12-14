import { useWarehouseSummary } from '../../features/warehouses/warehouses.queries'
import { WarehouseOverview } from '../../features/warehouses/components/WarehouseOverview'
import { BackendUnavailableSkeleton } from '../../shared/components/BackendUnavailable'

export function WarehousesModule() {
  const { data: summary, isError, isLoading } = useWarehouseSummary()

  // The summary reads as zeros until it has arrived: drawn like that, the page showed false zeros and then grew.
  if (isLoading) return <BackendUnavailableSkeleton feature="Warehouse dashboard" />

  return (
    <>
      {isError && <p className="text-sm text-danger">Could not load the warehouse dashboard.</p>}
      {!summary && !isError && <p className="text-sm text-text-muted">Loading…</p>}
      {summary && <WarehouseOverview summary={summary} />}
    </>
  )
}
