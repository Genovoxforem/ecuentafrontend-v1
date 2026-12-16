import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchThirdParties } from '../../api/customers'

// The real fourn/facture/asycudapurchase.php page sources its Vendor dropdown
// from Dolibarr's own select_company($societe->id, 'socid', 's.fournisseur=1
// AND s.fk_pays != 239', ...) — a server-rendered <select>, no JSON API of
// its own. /societe/fapi/list.php?type=vendor returns the same vendor rows
// (fournisseur=1) as clean JSON via the bearer-token-auth'd fapi instance,
// so we filter client-side to non-Zambia (country_code != 'ZM') to match the
// real page's own "fk_pays != 239" condition (239 = Zambia's rowid in
// llx_c_country).
export interface AsycudaVendorOption {
  id: number
  name: string
  tpin: string
  country: string
}

export function useAsycudaVendorOptions() {
  return useQuery({
    queryKey: ['zra', 'asycuda-purchase', 'vendors'],
    queryFn: async (): Promise<AsycudaVendorOption[]> => {
      const { items } = await fetchThirdParties({ type: 'vendor', limit: 100 })
      return items
        .filter((row) => row.country_code !== 'ZM')
        .map((row) => ({ id: row.id, name: row.name, tpin: row.tpin ?? '', country: row.country }))
    },
    staleTime: 1000 * 60,
  })
}

// fourn/facture/fapi/asycudapurchase.php?action=declarations[&socid=] (Z-1, API #541, 5 Dec 2026) is the "Select Declaration/Task Code" list of the classic
// page: the taskcode groups of llx_asycudaimport of the entity, newest first, labelled "DECL-REF - Taskcode: N". Like the classic page it does not filter by
// supplier; socid only adds the supplier card (TPIN, branch, phone, currency). newecuenta has 0 declarations (7 Dec 2026), so the list is empty there.
export interface AsycudaDeclarationOption {
  value: string
  label: string
  declRef: string
  taskCode: string
}
interface FapiAsycudaDeclarations {
  items?: Array<{ value: string | number; decl_ref?: string; task_code?: string | number; label?: string }>
}

export function useAsycudaDeclarations(socid: number | undefined) {
  return useQuery({
    queryKey: ['zra', 'asycuda-purchase', 'declarations', socid ?? null],
    queryFn: async ({ signal }): Promise<AsycudaDeclarationOption[]> => {
      const d = await fapiGet<FapiAsycudaDeclarations>('/fourn/facture/fapi/asycudapurchase.php', { action: 'declarations', socid }, signal)
      return (d.items ?? []).map((i) => ({
        value: String(i.value),
        label: i.label ?? `${i.decl_ref ?? ''} - Taskcode: ${i.task_code ?? ''}`,
        declRef: i.decl_ref ?? '',
        taskCode: String(i.task_code ?? ''),
      }))
    },
    staleTime: 1000 * 60,
  })
}
