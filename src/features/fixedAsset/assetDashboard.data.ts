import { useQuery } from '@tanstack/react-query'
import { assetGet } from './assetService'
import { ASSET_KEY } from './assetList.data'

// The asset dashboard of the classic module (asset/index.php#/dashboard, asset/js/dashboard.js): asset/fapi/dashboard.php, one GET with the API key
// (FA-1, 9 Dec 2026; the same JSON as the session-only asset/api/dashboard.php, checked key by key). Shape read live on newecuenta, 4 Dec 2026.
export interface AssetBreakdownRow {
  id: number
  label: string
  count: number
  cost: number
  accumulated: number
  nbv: number
  pct: number
}

export interface AssetDashboard {
  totals: { count: number; cost: number; opening: number; accumulated: number; nbv: number; residual: number }
  lifecycle: { draft?: number; in_service?: number; disposed?: number }
  by_year: Array<{ year: number; acquired: number; additions: number; depreciation: number; planned: number; accumulated: number }>
  by_type: AssetBreakdownRow[]
  by_group: AssetBreakdownRow[]
  runs: Array<{ period: string; assets: number; amount: number; posted: string | null }>
  insurance: { policies?: number; expiring?: number; uninsured?: number; covered?: number }
  disposals: { count?: number; proceeds?: number; this_year?: number }
}

export function useAssetDashboard() {
  return useQuery({
    queryKey: [...ASSET_KEY, 'dashboard'],
    queryFn: () => assetGet<AssetDashboard>('dashboard.php', {}),
  })
}
