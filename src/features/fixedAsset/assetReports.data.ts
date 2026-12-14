import { useQuery } from '@tanstack/react-query'
import { assetGet } from './assetService'
import type { ForecastReport, InsuranceReport, ReconcileReport, RegisterReport, RollForwardReport } from './assetModels'
import { ASSET_KEY } from './assetList.data'

// asset/fapi/reports.php?action=register|rollforward|forecast|insurance|reconcile. Each report page is its own query, so only the open tab
// is read. Parameters (checked on newecuenta): register as_of, rollforward from + to, forecast months, insurance days.
export const useRegisterReport = (asOf: string) =>
  useQuery({ queryKey: [...ASSET_KEY, 'report', 'register', asOf], queryFn: () => assetGet<RegisterReport>('reports.php', { action: 'register', as_of: asOf }), enabled: !!asOf })

export const useRollForwardReport = (from: string, to: string) =>
  useQuery({ queryKey: [...ASSET_KEY, 'report', 'rollforward', from, to], queryFn: () => assetGet<RollForwardReport>('reports.php', { action: 'rollforward', from, to }), enabled: !!from && !!to })

export const useForecastReport = (months: number) =>
  useQuery({ queryKey: [...ASSET_KEY, 'report', 'forecast', months], queryFn: () => assetGet<ForecastReport>('reports.php', { action: 'forecast', months }), enabled: months > 0 })

export const useInsuranceReport = (days: number) =>
  useQuery({ queryKey: [...ASSET_KEY, 'report', 'insurance', days], queryFn: () => assetGet<InsuranceReport>('reports.php', { action: 'insurance', days }), enabled: days >= 0 })

export const useReconcileReport = () =>
  useQuery({ queryKey: [...ASSET_KEY, 'report', 'reconcile'], queryFn: () => assetGet<ReconcileReport>('reports.php', { action: 'reconcile' }) })
