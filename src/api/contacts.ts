/**
 * Centralized Contacts API client.
 * Uses bearer-token-authenticated fapi endpoints that wrap the
 * existing Dolibarr Contact business class.
 */

import { fapi } from './axios'

export interface ContactRow {
  id: number
  firstname: string
  lastname: string
  full_name: string
  email: string
  phone_pro: string
  phone_mobile: string
  phone_perso: string
  fax: string
  poste: string
  address: string
  zip: string
  town: string
  country: string
  country_code: string
  status: number
  priv: number
  no_email: number
  date_creation: string | null
  date_update: string | null
  third_party_id: number | null
  third_party_name: string | null
  third_party_code: string | null
  photo: string | null
  stcomm: string | null
  prospect_level: string | null
}

export interface ContactDetail extends ContactRow {
  entity: number
  // Added to get/create/update on 15 Oct 2026. birthday_alert cannot be stored on this fork.
  civility_code?: string | null
  birthday?: string | null
  // Added on 11 Nov 2026: the state / province id (c_departements) and its resolved name and code; null when none is set.
  state_id?: number | null
  state?: string | null
  state_code?: string | null
  socialnetworks?: Record<string, string> | null
  note_public: string | null
  note_private: string | null
  categories: Array<{ id: number; label: string; color: string }>
  actions: { can_edit: number; can_delete: number }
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

export type ContactType = 'customer' | 'prospect' | 'vendor' | 'other' | 'all'

export interface ContactListParams {
  page?: number
  limit?: number
  search?: string
  type?: ContactType
  sort?: string
  direction?: 'asc' | 'desc'
  status?: number
  socid?: number
}

export async function fetchContacts(params: ContactListParams = {}): Promise<{
  items: ContactRow[]
  pagination: Pagination
}> {
  const res = await fapi.get<FapiListResponse<ContactRow>>('/contact/fapi/list.php', { params })
  return res.data.data
}

export async function fetchContact(id: number): Promise<ContactDetail> {
  const res = await fapi.get<FapiSuccess<ContactDetail>>('/contact/fapi/get.php', { params: { id } })
  return res.data.data
}

export async function searchContacts(
  q: string,
  type: ContactType = 'all',
  limit = 20,
): Promise<Array<{ id: number; full_name: string; email: string; third_party_name: string | null }>> {
  const res = await fapi.get<FapiSuccess<{ items: any[] }>>('/contact/fapi/search.php', {
    params: { q, type, limit },
  })
  return res.data.data.items
}

export interface CreateContactInput {
  lastname?: string
  firstname?: string
  email?: string
  phone_pro?: string
  phone_mobile?: string
  phone_perso?: string
  fax?: string
  poste?: string
  address?: string
  zip?: string
  town?: string
  country_id?: number
  // state / province (alias fk_departement); create refuses an id that is not in c_departements with a 422 before anything is written
  state_id?: number
  socid?: number
  status?: number
  priv?: number
  note_public?: string
  note_private?: string
  civility_code?: string
  birthday?: string
  socialnetworks?: Record<string, string>
  // Tags/categories (llx_categorie type contact), as listed by categories/fapi/list.php?type=contact; contact/fapi/meta.php says create accepts them
  categories?: number[]
}

export async function createContact(input: CreateContactInput): Promise<{ id: number }> {
  const res = await fapi.post<FapiSuccess<{ id: number }>>('/contact/fapi/create.php', input)
  return res.data.data
}

export async function updateContact(id: number, input: Partial<CreateContactInput>): Promise<{ id: number }> {
  const res = await fapi.post<FapiSuccess<{ id: number }>>('/contact/fapi/update.php', input, { params: { id } })
  return res.data.data
}

export async function deleteContact(id: number): Promise<{ id: number }> {
  const res = await fapi.delete<FapiSuccess<{ id: number }>>('/contact/fapi/delete.php', { params: { id } })
  return res.data.data
}

// contact/fapi/meta.php: the option lists behind the personal-data fields.
export interface ContactMeta {
  civilities: Array<{ code: string; label: string }>
  social_networks: Array<{ code: string; label: string }>
  // the contact tags the live New contact form lists (empty on newecuenta, 28 Dec 2026)
  categories?: Array<{ id: number; label: string }>
  // false = the column is missing from llx_socpeople on this server, so the field cannot be saved
  supports?: Partial<Record<'civility_code' | 'birthday' | 'birthday_alert' | 'socialnetworks' | 'phone_perso' | 'categories', boolean>>
}

export async function fetchContactMeta(): Promise<ContactMeta> {
  const res = await fapi.get<FapiSuccess<ContactMeta>>('/contact/fapi/meta.php')
  return res.data.data
}
