/**
 * Centralized Contracts API client.
 * Uses bearer-token-authenticated fapi endpoints that wrap the
 * existing Dolibarr Contrat business class.
 */

import { fapi } from './axios'

export interface ContractRow {
  id: number
  ref: string
  ref_customer: string
  ref_supplier: string
  fk_soc: number
  third_party_name: string
  third_party_code: string
  date_contrat: string | null
  date_valid: string | null
  date_creation: string | null
  total_ht: number
  total_vat: number
  total_ttc: number
  statut: number
  status_label: string
  fk_user_author: number
  author_login: string
  note_private: string | null
  note_public: string | null
}

export interface ContractLine {
  id: number
  product_id: number | null
  label: string
  description: string
  qty: number
  pu_ht: number
  tva_tx: number
  total_ht: number
  total_tva: number
  total_ttc: number
  date_start: string | null
  date_end: string | null
  date_start_real: string | null
  date_end_real: string | null
  status: number
  fk_unit: number | null
}

export interface ContractDetail extends ContractRow {
  lines: ContractLine[]
  actions: {
    can_edit: number
    can_delete: number
    can_validate: number
    can_activate: number
    can_close_line: number
  }
}

export interface ContractStatsData {
  currency: string
  year: number
  summary: {
    total: number
    draft: number
    validated: number
    running: number
    expired: number
    closed: number
    without_lines: number
    total_amount: number
    total_amount_ht: number
  }
  by_status: Array<{ status: number; label: string; count: number }>
  by_month: Array<{ month: string; count: number }>
  top_customers: Array<{ id: number; name: string; count: number }>
}

export interface Pagination {
  page: number
  limit: number
  total: number
  pages: number
}

interface FapiSuccess<T> {
  success: true
  data: T
  message: string | null
  errors: []
}

interface FapiListResponse<T> {
  success: true
  data: { items: T[]; pagination: Pagination }
  message: string | null
  errors: []
}

export interface ContractListParams {
  page?: number
  limit?: number
  search?: string
  socid?: number
  sort?: string
  direction?: 'asc' | 'desc'
}

/** One row of contrat/fapi/list.php. A contract has no totals or validation date
 *  of its own in this fork; its state is the per-status service counters. */
export interface ContractListItem {
  id: number
  ref: string
  ref_customer: string
  ref_supplier: string
  fk_soc: number
  third_party_name: string
  third_party_code: string
  sales_reps: Array<{ id: number; name: string }>
  date_contrat: number | null
  date_creation: number | null
  date_end: number | null
  nb_initial: number
  nb_running: number
  nb_expired: number
  nb_late: number
  nb_closed: number
  statut: number
  status_label: string
  author_login: string
}

export interface ContractListParams2 extends ContractListParams {
  status?: number | string
  // the classic report's filters, accepted since round 20 (BUG-270): the user contact, a product tag and the technical representative
  search_user?: number
  search_product_category?: number
  commercial_techsup_id?: number
}

export async function fetchContracts(params: ContractListParams2 = {}, signal?: AbortSignal): Promise<{
  items: ContractListItem[]
  pagination: Pagination
}> {
  const res = await fapi.get<FapiListResponse<ContractListItem>>('/contrat/fapi/list.php', { params, signal })
  return res.data.data
}

export async function fetchContract(id: number): Promise<ContractDetail> {
  const res = await fapi.get<FapiSuccess<ContractDetail>>('/contrat/fapi/get.php', { params: { id } })
  return res.data.data
}

export async function fetchContractStats(params: { year?: number; socid?: number; userid?: number } = {}, signal?: AbortSignal): Promise<ContractStatsData> {
  const res = await fapi.get<FapiSuccess<ContractStatsData>>('/contrat/fapi/stats.php', { params, signal })
  return res.data.data
}

export interface CreateContractInput {
  socid: number
  date_contrat?: string
  note_private?: string
  note_public?: string
  ref_customer?: string
  project_id?: number
  commercial_id?: number
}

export async function createContract(input: CreateContractInput): Promise<{ id: number; ref: string }> {
  const res = await fapi.post<FapiSuccess<{ id: number; ref: string }>>('/contrat/fapi/create.php', input)
  return res.data.data
}

export async function updateContract(id: number, input: Partial<CreateContractInput>): Promise<{ id: number; ref: string }> {
  const res = await fapi.post<FapiSuccess<{ id: number; ref: string }>>('/contrat/fapi/update.php', input, { params: { id } })
  return res.data.data
}

export async function deleteContract(id: number): Promise<{ id: number }> {
  const res = await fapi.delete<FapiSuccess<{ id: number }>>('/contrat/fapi/delete.php', { params: { id } })
  return res.data.data
}

export type ContractAction = 'validate' | 'activate_line' | 'close_line'

export async function contractAction(
  id: number,
  action: ContractAction,
  extra?: { line_id?: number; date_start?: string; date_end?: string; comment?: string },
): Promise<{ id: number; ref?: string; line_id?: number }> {
  const res = await fapi.post<FapiSuccess<{ id: number; ref?: string; line_id?: number }>>(
    '/contrat/fapi/actions.php', { id, action, ...extra },
  )
  return res.data.data
}
