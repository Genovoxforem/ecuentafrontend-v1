import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

// The project's Stock Consumptions tab on key-authenticated custom/consumption/fapi/card.php?type=project&id=N (API #523, 4 Dec 2026),
// replacing custom/consumption/card.php:
//   GET                the movements of the project (filtered by the project ref, like the tab badge; newest first) and the count
//   POST action=conso  declares a consumption (Consumption::correct_stock: negative = input, positive = output, origin = the project);
//                      201 with the movement; 409 for a project that is not validated (the classic hides the form); 422 before any write.
// The backend compared the list (4/4 rows) and the declaration (identical stock movement rows) with the classic tab on its whtest clone.
// newecuenta holds no project (4 Dec 2026): no list seen on live data, no declaration sent.

export interface ProjectConsumptionRow {
  id: number
  date: string
  productRef: string
  productLabel: string
  warehouse: string
  inventoryCode: string
  label: string
  origin: string
  qty: number
}

interface FapiMovement {
  id: number
  date?: string | null
  product_ref?: string | null
  product_label?: string | null
  warehouse?: string | null
  inventorycode?: string | null
  label?: string | null
  origin?: string | null
  qty?: number | string | null
}

// "2026-12-04T06:38:22Z" -> "2026-12-04 06:38" (UTC, as the API gives it).
const shortDate = (v: string | null | undefined) => (v ? v.replace('T', ' ').replace(/(:\d{2})?(\.\d+)?Z$/, '').slice(0, 16) : '')

export function mapConsumptionRow(m: FapiMovement): ProjectConsumptionRow {
  return {
    id: m.id,
    date: shortDate(m.date),
    productRef: m.product_ref ?? '',
    productLabel: m.product_label ?? '',
    warehouse: m.warehouse ?? '',
    inventoryCode: m.inventorycode ?? '',
    label: m.label ?? '',
    origin: m.origin ?? '',
    qty: Number(m.qty) || 0,
  }
}

const PATH = '/custom/consumption/fapi/card.php'
const listKey = (projectId: number | undefined) => ['projects', 'detail', projectId, 'consumption']

export function useProjectConsumptions(projectId: number | undefined) {
  return useQuery({
    queryKey: listKey(projectId),
    queryFn: async ({ signal }) => {
      const d = await fapiGet<{ items?: FapiMovement[]; count?: number }>(PATH, { type: 'project', id: projectId }, signal)
      return { rows: (d.items ?? []).map(mapConsumptionRow), count: d.count ?? 0 }
    },
    enabled: !!projectId,
    retry: false,
  })
}

export function useDeclareProjectConsumption(projectId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { productId: string; warehouseId: string; qty: number; label: string; eatBy?: string; sellBy?: string }) =>
      fapiPost(
        PATH,
        {
          action: 'conso',
          product: Number(input.productId),
          id_entrepot: Number(input.warehouseId),
          nbpiece: input.qty,
          label: input.label,
          ...(input.eatBy ? { eatby: input.eatBy } : {}),
          ...(input.sellBy ? { sellby: input.sellBy } : {}),
        },
        { type: 'project', id: projectId },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: listKey(projectId) }),
  })
}
