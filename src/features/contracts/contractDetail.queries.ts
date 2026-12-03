import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { contractAction, deleteContract, fetchContract, updateContract, type ContractDetail, type ContractLine, type CreateContractInput } from '../../api/contracts'

// The contract and its lines: contrat/fapi/get.php (key-authenticated). The classic contrat/api/get_lines.php (session cookie only, so it failed
// from the deployed site) is no longer called (3 Dec 2026). Each line carries price_ttc, remise_percent and vat_src_code (SB-1, confirmed by the
// backend on its test clone against get_lines.php: 1160 / 10 % / "A"); a line without them shows "—". Not seen on newecuenta: it has no contract.

export interface ContractLineRow {
  rowid: number
  fk_product: number
  product_label: string
  description: string
  qty: number
  price_ht: number
  price_ttc: number | null
  tva_tx: string
  vat_src_code: string
  remise_percent: number | null
  statut: number
  date_start: string
  date_end: string
  date_start_real: string
  date_end_real: string
}

const numOrNull = (v: unknown) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))

export function mapContractLine(raw: ContractLine): ContractLineRow {
  const extra = raw as ContractLine & { price_ttc?: unknown; pu_ttc?: unknown; remise_percent?: unknown; vat_src_code?: unknown; product_label?: unknown }
  return {
    rowid: Number(raw.id),
    fk_product: Number(raw.product_id) || 0,
    product_label: String(raw.label || extra.product_label || ''),
    description: String(raw.description ?? ''),
    qty: Number(raw.qty) || 0,
    price_ht: Number(raw.pu_ht) || 0,
    price_ttc: numOrNull(extra.price_ttc ?? extra.pu_ttc),
    tva_tx: raw.tva_tx === null || raw.tva_tx === undefined ? '' : String(raw.tva_tx),
    vat_src_code: String(extra.vat_src_code ?? ''),
    remise_percent: numOrNull(extra.remise_percent),
    statut: Number(raw.status) || 0,
    date_start: raw.date_start ?? '',
    date_end: raw.date_end ?? '',
    date_start_real: raw.date_start_real ?? '',
    date_end_real: raw.date_end_real ?? '',
  }
}

// The lines come with the contract itself: the same query (and request) as useContractApiDetail, narrowed to the lines.
export function useContractLines(id: string | undefined) {
  return useQuery({
    queryKey: ['contracts', 'fapi-detail', id],
    queryFn: () => fetchContract(Number(id)),
    select: (contract: ContractDetail) => {
      const lines = (contract.lines ?? []).map(mapContractLine)
      return { contract_id: contract.id, lines, total_lines: lines.length }
    },
    enabled: !!id,
  })
}

export function useContractApiDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['contracts', 'fapi-detail', id],
    queryFn: () => fetchContract(Number(id)),
    enabled: !!id,
  })
}

export function useContractOperation(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ action, lineId }: { action: 'validate' | 'activate_line' | 'close_line'; lineId?: number }) => {
      if (!id) throw new Error('Missing contract id.')
      return contractAction(Number(id), action, lineId === undefined ? undefined : { line_id: lineId })
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['contracts', 'fapi-detail', id] }),
        queryClient.invalidateQueries({ queryKey: ['contracts'] }),
      ])
    },
  })
}

export function useDeleteContract(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => {
      if (!id) throw new Error('Missing contract id.')
      return deleteContract(Number(id))
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contracts'] }),
  })
}

export function useUpdateContract(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<CreateContractInput>) => {
      if (!id) throw new Error('Missing contract id.')
      return updateContract(Number(id), input)
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['contracts', 'fapi-detail', id] }),
        queryClient.invalidateQueries({ queryKey: ['contracts'] }),
      ])
    },
  })
}

export function contractLineStatusLabel(statut: number): string {
  if (statut === 4) return 'Running'
  if (statut === 5) return 'Closed'
  return 'Not Running'
}
