import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiPost } from '../../api/fapiEnvelope'
import { loadTagRows } from '../customers/tagTree.data'
import { loadMemberFormOptions, loadMemberStates, loadMemberTypes, saveMemberType, type ApiOption, type MemberTypeRow } from './membersApi.data'

// New / edit member type and New member, on adherents/fapi since 3 Dec 2026 (M-2, M-3). The classic adherents/type.php and card.php forms (token,
// form POST, toast reading) are no longer used:
//   - types.php POST {action: create|update|delete, ...}: 422 missing / duplicate label, 404 unknown id, 409 delete of a type that has members;
//   - create.php POST (JSON, #482) with the classic card.php fields: 201 {id, ref, member}; 422 per field (type, nature, last / first name, email,
//     state of the country, tags, ...); the social networks are saved (the classic add dropped them).
// With the Members module off every write answers 409 "Members module is disabled". The backend tested the writes on its whtest clone; none was
// run on newecuenta.

export type Option = ApiOption

// ---- Member types ----------------------------------------------------------------------------------------------------------------

export const MEMBER_TYPE_UNITS: Option[] = [
  { value: 's', label: 'Second' },
  { value: 'i', label: 'Minute' },
  { value: 'h', label: 'Hour' },
  { value: 'd', label: 'Day' },
  { value: 'w', label: 'Week' },
  { value: 'm', label: 'Month' },
  { value: 'y', label: 'Year' },
]
export const MEMBER_TYPE_NATURES: Option[] = [
  { value: '', label: 'Moral and Physical' },
  { value: 'phy', label: 'Physical' },
  { value: 'mor', label: 'Moral' },
]

export type MemberTypeInput = Omit<MemberTypeRow, 'id' | 'memberCount'>

export const EMPTY_MEMBER_TYPE: MemberTypeInput = { label: '', status: '1', morphy: '', subscription: '1', vote: '1', durationValue: '', durationUnit: 'y', comment: '', mailValid: '' }

export function useMemberTypes() {
  return useQuery({ queryKey: ['members', 'types'], queryFn: loadMemberTypes, staleTime: 1000 * 30 })
}

export function useCreateMemberType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (i: MemberTypeInput) => {
      if (!i.label.trim()) throw new Error("Field 'Label' is required")
      return saveMemberType('create', i)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}

// Sends only the fields that differ from the type as read (the backend keeps the fields not sent).
export function changedTypeFields(before: MemberTypeInput, after: MemberTypeInput): Partial<MemberTypeInput> {
  const out: Partial<MemberTypeInput> = {}
  for (const k of Object.keys(after) as Array<keyof MemberTypeInput>) if (after[k] !== before[k]) (out as Record<string, string>)[k] = after[k]
  return out
}

export function useUpdateMemberType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, before, after }: { id: string; before: MemberTypeInput; after: MemberTypeInput }) => {
      if (!after.label.trim()) throw new Error("Field 'Label' is required")
      return saveMemberType('update', { id, ...changedTypeFields(before, after) })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}

export function useDeleteMemberType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => saveMemberType('delete', { id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}

// ---- New member ------------------------------------------------------------------------------------------------------------------

export interface NewMemberOptions {
  moduleEnabled: boolean
  // the classic form prints "No member types defined" and leaves out the Member type select until a type exists
  noTypes: boolean
  types: Option[]
  natures: Option[]
  civilities: Option[]
  genders: Option[]
  countries: Option[]
  defaultCountry: string
  // the states of the country the form preselects (Zambia on newecuenta)
  defaultStates: Option[]
  tags: Option[]
  isPublic: Option[]
  isPublicDefault: string
  socialNetworks: Array<{ field: string; label: string }>
  loginRequired: boolean
  emailRequired: boolean
}

export function useNewMemberOptions() {
  return useQuery({
    queryKey: ['members', 'newMemberOptions'],
    // adherents/fapi/form_options.php; the tags: categories/fapi/list.php?type=member
    queryFn: async (): Promise<NewMemberOptions> => {
      // an unanswered tag feed leaves the tag list empty rather than blocking the form
      const [o, tags] = await Promise.all([
        loadMemberFormOptions(),
        loadTagRows('member')
          .then((rows) => rows.map((t) => ({ value: String(t.id), label: t.fullLabel })))
          .catch(() => [] as Option[]),
      ])
      return {
        moduleEnabled: o.moduleEnabled,
        noTypes: o.types.length === 0,
        types: o.types,
        natures: o.natures,
        civilities: o.civilities,
        genders: o.genders,
        countries: o.countries,
        defaultCountry: o.defaultCountry,
        defaultStates: o.states,
        tags,
        isPublic: o.publicOptions,
        isPublicDefault: o.publicDefault,
        socialNetworks: o.socialNetworks,
        loginRequired: o.loginRequired,
        emailRequired: o.emailRequired,
      }
    },
    staleTime: 0,
  })
}

// The states of a country other than the preselected one (form_options.php?country_id=).
export function useMemberStates(countryId: string | undefined) {
  return useQuery({ queryKey: ['members', 'states', countryId], queryFn: () => loadMemberStates(countryId!), enabled: !!countryId, staleTime: 1000 * 60 * 10 })
}

export interface NewMemberInput {
  typeid: string
  morphy: string
  login: string
  societe: string
  civility_id: string
  lastname: string
  firstname: string
  gender: string
  member_email: string
  address: string
  zipcode: string
  town: string
  country_id: string
  state_id: string
  phone: string
  phone_perso: string
  phone_mobile: string
  // yyyy-mm-dd from the date input, '' when empty
  birth: string
  public: string
  memcats: string[]
  // member_facebook, member_skype, ... (form_options.php social_networks[].field)
  social: Record<string, string>
}

export const EMPTY_NEW_MEMBER: NewMemberInput = {
  typeid: '',
  morphy: '',
  login: '',
  societe: '',
  civility_id: '',
  lastname: '',
  firstname: '',
  gender: '',
  member_email: '',
  address: '',
  zipcode: '',
  town: '',
  country_id: '',
  state_id: '0',
  phone: '',
  phone_perso: '',
  phone_mobile: '',
  birth: '',
  public: '1',
  memcats: [],
  social: {},
}

// The JSON body of create.php: the classic card.php field names, ids and flags as numbers, the tags as `categories`, the date as YYYY-MM-DD.
export function newMemberBody(i: NewMemberInput): Record<string, unknown> {
  const n = (v: string) => (v === '' ? undefined : Number(v))
  return {
    typeid: n(i.typeid),
    morphy: i.morphy,
    ...(i.login.trim() ? { login: i.login.trim() } : {}),
    societe: i.societe,
    civility_id: i.civility_id,
    lastname: i.lastname,
    firstname: i.firstname,
    gender: i.gender,
    member_email: i.member_email,
    address: i.address,
    zipcode: i.zipcode,
    town: i.town,
    country_id: n(i.country_id),
    state_id: Number(i.state_id) || 0,
    phone: i.phone,
    phone_perso: i.phone_perso,
    phone_mobile: i.phone_mobile,
    birth: i.birth,
    public: Number(i.public) || 0,
    categories: i.memcats.map(Number),
    ...i.social,
  }
}

export function useCreateMember() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (i: NewMemberInput) => fapiPost<{ id: number; ref: string }>('/adherents/fapi/create.php', newMemberBody(i)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['members'] }),
  })
}
