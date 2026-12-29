import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  fetchContacts,
  fetchContact,
  fetchContactMeta,
  createContact,
  updateContact,
  type ContactRow as FapiContactRow,
  type ContactType,
  type CreateContactInput,
} from '../../api/contacts'

// Re-export for components that import from this module
export type ContactRow = FapiContactRow

export type ContactKind = 'customer' | 'vendor'

export interface ContactsPayload {
  items: ContactRow[]
  total: number
}

/**
 * Contacts list — uses the bearer-token-authenticated fapi endpoint:
 *   GET /contact/fapi/list.php
 *
 * Wraps the existing Dolibarr Contact business class (llx_socpeople).
 * Replaces the old /contact/contacts-addresses-list-ajax.php call which
 * required the DOLSESSID session cookie and only returned 6 columns.
 */
export function useContacts(kind: ContactKind, search: string, page: number, limit: number) {
  return useQuery({
    queryKey: ['contacts', kind, search, page, limit],
    queryFn: async (): Promise<ContactsPayload> => {
      const type: ContactType = kind === 'vendor' ? 'vendor' : 'customer'
      const { items, pagination } = await fetchContacts({
        type,
        search: search || undefined,
        page,
        limit,
        sort: 'lastname',
        direction: 'asc',
      })
      return { items, total: pagination.total }
    },
    placeholderData: (prev) => prev,
  })
}

/**
 * One contact by id — GET /contact/fapi/get.php. Carries everything the list
 * rows do plus the notes, entity and categories, so the detail page doesn't
 * have to find its contact inside the list's first page.
 */
export function useContact(id: string | undefined) {
  return useQuery({
    queryKey: ['contacts', 'detail', id],
    queryFn: () => fetchContact(Number(id)),
    enabled: !!id,
  })
}

export interface NewContactInput {
  companyId: string
  firstName?: string
  lastName?: string
  jobPosition?: string
  address?: string
  town?: string
  zip?: string
  email?: string
  phonePro?: string
  phoneMobile?: string
  phonePerso?: string
  fax?: string
  countryId?: string
  stateId?: string
  isPrivate?: boolean
  // Personal data, accepted by contact/fapi/create.php (civility code from meta.php, birthday as YYYY-MM-DD, social handles by network code).
  civility?: string
  birthday?: string
  socialNetworks?: Record<string, string>
  // The classic New contact form's Status (1 Enabled, 0 Disabled) and its two notes, sent only when they differ from the blank / Enabled default.
  status?: number
  notePublic?: string
  notePrivate?: string
  // ids of the contact tags chosen (categories/fapi/list.php?type=contact)
  categoryIds?: number[]
}

/**
 * Create contact — uses the bearer-token-authenticated fapi endpoint:
 *   POST /contact/fapi/create.php
 *
 * Wraps Contact::create() so hooks/triggers fire.
 */
export function useCreateContact() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: NewContactInput) => {
      const payload: CreateContactInput = {
        // as the live form: the last name as typed (it may be empty; live requires the first name only)
        lastname: input.lastName || '',
        firstname: input.firstName || '',
        poste: input.jobPosition || '',
        address: input.address || '',
        town: input.town || '',
        zip: input.zip || '',
        email: input.email || '',
        phone_pro: input.phonePro || '',
        phone_mobile: input.phoneMobile || '',
        phone_perso: input.phonePerso || '',
        fax: input.fax || '',
        country_id: input.countryId ? Number(input.countryId) : undefined,
        ...(input.stateId ? { state_id: Number(input.stateId) } : {}),
        priv: input.isPrivate ? 1 : 0,
        socid: input.companyId ? Number(input.companyId) : undefined,
        ...(input.civility ? { civility_code: input.civility } : {}),
        ...(input.birthday ? { birthday: input.birthday } : {}),
        ...(input.status === 0 ? { status: 0 } : {}),
        ...(input.notePublic?.trim() ? { note_public: input.notePublic.trim() } : {}),
        ...(input.notePrivate?.trim() ? { note_private: input.notePrivate.trim() } : {}),
        ...(input.categoryIds?.length ? { categories: input.categoryIds } : {}),
      }
      // Only the handles that were typed are sent (an empty one would be stored as an empty handle).
      const handles = Object.fromEntries(Object.entries(input.socialNetworks ?? {}).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]))
      if (Object.keys(handles).length > 0) payload.socialnetworks = handles
      const result = await createContact(payload)
      return { id: result.id }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contacts'] })
    },
  })
}

// contact/fapi/meta.php: civilities and social networks for the personal-data fields.
export function useContactMeta() {
  return useQuery({ queryKey: ['contacts', 'meta'], queryFn: fetchContactMeta, staleTime: 1000 * 60 * 10 })
}

// contact/fapi/update.php: personal data (civility, birthday, social networks). A birthday
// alert cannot be stored on this fork; the backend refuses it with a 422 rather than drop it.
export function useUpdateContact(id: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: Partial<CreateContactInput>) => {
      if (!id) throw new Error('Missing contact id.')
      return updateContact(Number(id), input)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts', 'detail', id] })
      void queryClient.invalidateQueries({ queryKey: ['contacts'] })
    },
  })
}
