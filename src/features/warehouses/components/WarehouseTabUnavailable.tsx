import { useParams } from 'react-router-dom'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { WarehouseTabs, warehouseTabLabel, type WarehouseTab } from './WarehouseTabs'

// A tab of the live Warehouse Workspace the app has no screen for yet.
export function WarehouseTabUnavailable() {
  const { tab = '' } = useParams()
  return (
    <div className="space-y-3">
      <WarehouseTabs view={tab as WarehouseTab} />
      <Card className="!h-auto items-center py-10 text-center">
        <p data-banner-keep className="font-semibold text-text!">{warehouseTabLabel(tab)}</p>
        <p className="mt-1 text-sm text-text-muted">Not available in this app yet.</p>
      </Card>
    </div>
  )
}
