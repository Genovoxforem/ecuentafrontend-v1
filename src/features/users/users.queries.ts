import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { formatDateTimeAmPm, formatServerDateTime } from '../../utils/format'
import { clearUserDirectory, loadUserDirectory } from './userDirectory.data'

export interface LanguageOption {
  code: string
  label: string
}

// core/fapi/languages.php (key API): every locale the backend supports with the label the backend prints for it
// ("English (United States)", "French"), so the New User / third party / Display / PDF language lists show the classic
// wording (98 on newecuenta, 28 Dec 2026). The old classic GET /api/languages/ fallback is no longer called.
async function fetchLanguages(): Promise<LanguageOption[]> {
  const d = await fapiGet<{ items?: LanguageOption[] }>('/core/fapi/languages.php')
  return (d.items ?? []).map((l) => ({ code: l.code, label: l.label }))
}

export function useLanguageOptions() {
  return useQuery({
    queryKey: ['languages', 'options'],
    queryFn: async (): Promise<LanguageOption[]> => (await fetchLanguages()).sort((a, b) => a.label.localeCompare(b.label)),
    staleTime: 1000 * 60 * 60,
  })
}

export interface UserRow {
  id: number
  login: string
  name: string
  employee: boolean
  phone: string
  email: string
  gender: string
  designation: string
  lastLogin: string
  // the raw timestamp, for sorting (lastLogin is the printed MM/DD/YYYY text)
  lastLoginRaw?: string
  status: 'Enabled' | 'Disabled'
  isAdmin: boolean
  isSuperAdmin: boolean
  // the POS or KOT role of the account (core/fapi/users.php pos_role), null for none
  posRole?: 'pos' | 'kot' | null
}

export interface UsersSummary {
  totalUsers: number
  admins: number
  superAdmins: number
  activeUsers: number
  todayLoginUsers: number
  // Split of the admin count shown by the classic card ("4 | POS: 1 | KOT: 2"); absent when the backend does not return them.
  posUsers?: number
  kotUsers?: number
  users: UserRow[]
}

// core/fapi/users.php (the list) and user_meta.php?action=stats (the stat cards), replacing the session-only userprofile/api/users.php.
// Captured from newecuenta on 23 Oct 2026 (tests/fixtures/users-fapi.json, users-stats.json). The list carries name, login, email, job and
// status, and since the 9 Dec 2026 check also phone, gender, lastlogin (a time the server wrote, printed as it is) and pos_role ("pos" / "kot" / null).
export interface RawUserItem {
  id: number
  login: string
  fullname: string
  admin: boolean
  super_admin: boolean
  employee: boolean
  email: string | null
  job: string | null
  status: 'Enabled' | 'Disabled'
  phone?: string | null
  gender?: string | null
  lastlogin?: string | null
  pos_role?: string | null
}

const QUERY_KEY = ['users', 'summary'] as const

export function toRow(item: RawUserItem): UserRow {
  return {
    id: item.id,
    login: item.login,
    name: item.fullname ?? '',
    employee: !!item.employee,
    phone: item.phone ?? '',
    email: item.email ?? '',
    gender: item.gender ?? '',
    designation: item.job ?? '',
    lastLogin: item.lastlogin ? formatServerDateTime(item.lastlogin) : '',
    lastLoginRaw: item.lastlogin ?? '',
    status: item.status,
    isAdmin: !!item.admin,
    isSuperAdmin: !!item.super_admin,
    posRole: item.pos_role === 'pos' || item.pos_role === 'kot' ? item.pos_role : null,
  }
}

// includeDisabled: the Users list page. core/fapi/users.php answers only the enabled users unless it is sent status=all (checked 21 Dec 2026: 5 rows
// without it, 6 with it, the sixth being the disabled user E2E5; the stat cards already count 6), so without it the "All" and "Disabled" tabs of the
// list left the disabled user out. The pickers (supervisor, validators, payroll forms) keep the shared enabled-only directory.
export function useUsersSummary(options: { includeDisabled?: boolean } = {}) {
  const includeDisabled = !!options.includeDisabled
  return useQuery({
    queryKey: includeDisabled ? [...QUERY_KEY, 'fapi', 'all'] : [...QUERY_KEY, 'fapi'],
    queryFn: async (): Promise<UsersSummary> => {
      const [stats, list] = await Promise.all([
        fapiGet<{ stats: { total_users: number; admins: number; superadmins: number; active_users: number; today_login_users: number; pos_users?: number; kot_users?: number } }>('/core/fapi/user_meta.php', { action: 'stats' }),
        includeDisabled
          ? fapiGet<{ items?: RawUserItem[] }>('/core/fapi/users.php', { limit: 500, status: 'all' }).then((d) => ({ items: d.items ?? [] }))
          : loadUserDirectory().then((items) => ({ items: items as unknown as RawUserItem[] })),
      ])
      return {
        totalUsers: stats.stats.total_users,
        admins: stats.stats.admins,
        superAdmins: stats.stats.superadmins,
        activeUsers: stats.stats.active_users,
        todayLoginUsers: stats.stats.today_login_users,
        posUsers: stats.stats.pos_users,
        kotUsers: stats.stats.kot_users,
        users: list.items.map(toRow),
      }
    },
    staleTime: 1000 * 60,
  })
}

// There is no GET /api/users/:id (/api/users/ and /api/users/detail/ both
// 404 on the active backend, the same dead-old-REST-namespace pattern as
// /api/orders/), but userprofile/api/user.php?id=X is the JSON API behind
// the newer userprofile/index.php SPA page (see userPermissions.queries.ts).
// It returns everything useUser and useUserDetail below need for one
// arbitrary user id, in one call, so both hooks share a single query
// instead of firing two separate requests for data from the same endpoint.
interface RawUserProfileWorkProfile {
  office_phone: string | null
  office_fax: string | null
  address: string | null
  zip: string | null
  town: string | null
  country_id: number
  state_id: number
  datelastlogin: string | null
  datepreviouslogin: string | null
  dateemployment: string | null
  dateemploymentend: string | null
  datestartvalidity: string | null
  dateendvalidity: string | null
  birth: string | null
  thm: number | null
  tjm: number | null
  weeklyhours: number | null
  accountancy_code: string | null
  color: string | null
  default_lang: string | null
}

// {id, name, login} — every "who" field on this endpoint (supervisor,
// expense/holiday validators) is resolved server-side by the shared
// up_api_user_brief() helper, never a bare id/name string. Treating any of
// these as a primitive (as the old code did for `supervisor`, via
// `String(data.supervisor)`) produces the literal text "[object Object]".
interface RawUserBrief {
  id: number
  name: string
  login: string
}

interface RawUserSocialLink {
  key: string
  label: string
  value: string
  url: string
}

interface RawUserDevice {
  id: number
  name: string
  brand: string
}

interface RawUserProfileUser {
  id: number
  login: string
  firstname: string
  lastname: string
  fullname: string
  email: string | null
  office_phone: string | null
  office_fax: string | null
  user_mobile: string | null
  personal_mobile: string | null
  job: string | null
  gender: string | null
  employee: number
  admin: number
  statut: number
  // the entity the user belongs to (0 = shared by all entities)
  entity?: number
  socid: number
  address: string | null
  zip: string | null
  town: string | null
  signature: string | null
  photo: string | null
  photo_name: string | null
  groups: string[]
  group_ids: number[]
  nb_rights: number
  // the canonical rights count (same as the Permissions tab); absent on a server that predates it
  nb_granted?: number
  // set when the country was derived from the state (user has a state but no country and the states dictionary links to one)
  country_derived_from_state?: boolean
  contact_phone: string
  device: string | null
  device_uid: string | null
  timesheet_device: RawUserDevice | null
  supervisor: RawUserBrief | null
  expense_validator: RawUserBrief | null
  holiday_validator: RawUserBrief | null
  employee_nrc: string | null
  birth: string | null
  dateemployment: string | null
  dateemploymentend: string | null
  social_links: RawUserSocialLink[]
  work_profile: RawUserProfileWorkProfile
  // userprofile/fapi/user.php fills these (the older core/fapi/user.php answered none of them)
  country_label?: string | null
  state_label?: string | null
  created_at?: string | null
  creator_login?: string | null
  note?: string | null
  salary?: number | null
}

interface RawUserProfileGroup {
  id: number
  name: string
}

interface RawUserProfileResponse {
  ok: boolean
  can_edit: boolean
  actions: {
    can_email: boolean
    can_whatsapp: boolean
    can_disable: boolean
    can_enable: boolean
    can_delete: boolean
    is_self: boolean
  }
  urls: {
    email: string
    whatsapp: string
    classic_card: string
    linked_objects: string
  }
  modules: {
    expensereport: boolean
    holiday: boolean
  }
  user: RawUserProfileUser
  all_groups: RawUserProfileGroup[]
}

// userprofile/fapi/user.php?id= is the card of core/fapi/user.php plus the country and state names, the creation date and creator, the
// note and the salary (captured 26 Oct 2026, tests/fixtures/users-profile.json).
const profileQuery = (numericId: number | undefined) => ({
  queryKey: ['users', 'profile', numericId],
  queryFn: async (): Promise<RawUserProfileResponse> => ({ ok: true, ...(await fapiGet<Omit<RawUserProfileResponse, 'ok'>>('/userprofile/fapi/user.php', { id: numericId })) }),
})

// The mobile number of each of these users, for the list's Phone column: the list read does not carry it, so each user's card is read (and kept,
// so opening that user is then instant).
export function useUserMobiles(ids: number[]) {
  const queryClient = useQueryClient()
  const cards = useQueries({ queries: ids.map((id) => ({ ...profileQuery(id), staleTime: 1000 * 60 * 5 })) })
  const mobileOf = (card: RawUserProfileResponse | undefined) => card?.user.user_mobile ?? ''
  const mobiles = new Map(ids.map((id, i) => [id, mobileOf(cards[i]?.data)]))
  const loadMobiles = async (all: number[]) => new Map(await Promise.all(all.map(async (id) => [id, mobileOf(await queryClient.query({ ...profileQuery(id), staleTime: 1000 * 60 * 5 }))] as const)))
  return { mobiles, loadMobiles }
}

function useUserProfileQuery(id: string | number | undefined) {
  const numericId = typeof id === 'string' ? Number(id) : id
  return useQuery({
    ...profileQuery(numericId),
    enabled: numericId !== undefined && !Number.isNaN(numericId),
  })
}

export function useUser(id: string | number | undefined) {
  const { data: envelope, isLoading, isError, error } = useUserProfileQuery(id)
  const data = envelope?.user
  const user: UserRow | undefined = data
    ? {
        id: data.id,
        login: data.login,
        name: data.fullname || `${data.firstname} ${data.lastname}`.trim(),
        employee: !!data.employee,
        phone: data.contact_phone || data.office_phone || data.user_mobile || data.personal_mobile || '',
        email: data.email ?? '',
        gender: data.gender ?? '',
        designation: data.job ?? '',
        lastLogin: data.work_profile.datelastlogin ? formatDateTimeAmPm(data.work_profile.datelastlogin) : '',
        status: data.statut === 1 ? 'Enabled' : 'Disabled',
        isAdmin: !!data.admin,
        // No distinct super-admin signal in this endpoint's response (that's
        // a multi-company/entity=0 concept this single-user API doesn't
        // expose) — false rather than a guess.
        isSuperAdmin: false,
      }
    : undefined
  return { user, isLoading, isError, error }
}

export interface UserBriefRef {
  id: number
  name: string
  login: string
}

export interface UserDetailData {
  id: number
  login: string
  name: string
  admin: boolean
  superAdmin: boolean
  employee: boolean
  gender: string | null
  job: string | null
  address: string | null
  zip: string | null
  town: string | null
  countryLabel: string | null
  stateLabel: string | null
  mobile: string | null
  officePhone: string | null
  officeFax: string | null
  email: string | null
  enabled: boolean
  lastLogin: string | null
  previousLogin: string | null
  entity: number | null
  defaultLang: string | null
  color: string | null
  signature: string | null
  createdAt: string | null
  creatorLogin: string | null
  note: string | null
  dateEmployment: string | null
  dateEmploymentEnd: string | null
  dateStartValidity: string | null
  dateEndValidity: string | null
  birth: string | null
  supervisor: UserBriefRef | null
  expenseValidator: UserBriefRef | null
  holidayValidator: UserBriefRef | null
  employeeNrc: string | null
  salary: number | null
  hourlyCost: number | null
  dailyCost: number | null
  weeklyHours: number | null
  photo: string | null
  groups: string[]
  groupIds: number[]
  nbRights: number
  socialLinks: Array<{ key: string; label: string; value: string; url: string }>
  timesheetDevice: { id: number; name: string; brand: string } | null
  canEdit: boolean
  actions: {
    canEmail: boolean
    canWhatsapp: boolean
    canDisable: boolean
    canEnable: boolean
    canDelete: boolean
    isSelf: boolean
  }
  urls: {
    email: string
    whatsapp: string
    classicCard: string
    linkedObjects: string
  }
  modules: {
    expensereport: boolean
    holiday: boolean
  }
  allGroups: Array<{ id: number; name: string }>
}

function toBrief(brief: RawUserBrief | null): UserBriefRef | null {
  return brief ? { id: brief.id, name: brief.name, login: brief.login } : null
}

// countryLabel/stateLabel, createdAt/creatorLogin, note and salary come from userprofile/fapi/user.php (null when it has none).
export function useUserDetail(id: string | number | undefined) {
  const { data: envelope, isLoading, isError, error } = useUserProfileQuery(id)
  const data = envelope?.user
  const detail: UserDetailData | undefined =
    data && envelope
      ? {
          id: data.id,
          login: data.login,
          name: data.fullname || `${data.firstname} ${data.lastname}`.trim(),
          admin: !!data.admin,
          superAdmin: false,
          employee: !!data.employee,
          gender: data.gender,
          job: data.job,
          address: data.work_profile.address || data.address,
          zip: data.work_profile.zip || data.zip,
          town: data.work_profile.town || data.town,
          countryLabel: data.country_label || null,
          stateLabel: data.state_label || null,
          mobile: data.user_mobile || data.personal_mobile,
          officePhone: data.work_profile.office_phone || data.office_phone,
          officeFax: data.work_profile.office_fax || data.office_fax,
          email: data.email,
          enabled: data.statut === 1,
          lastLogin: data.work_profile.datelastlogin,
          previousLogin: data.work_profile.datepreviouslogin,
          entity: data.entity ?? null,
          defaultLang: data.work_profile.default_lang || null,
          color: data.work_profile.color || null,
          signature: data.signature || null,
          createdAt: data.created_at ?? null,
          creatorLogin: data.creator_login ?? null,
          note: data.note || null,
          dateEmployment: data.dateemployment || data.work_profile.dateemployment,
          dateEmploymentEnd: data.dateemploymentend || data.work_profile.dateemploymentend,
          dateStartValidity: data.work_profile.datestartvalidity,
          dateEndValidity: data.work_profile.dateendvalidity,
          birth: data.birth || data.work_profile.birth,
          supervisor: toBrief(data.supervisor),
          expenseValidator: toBrief(data.expense_validator),
          holidayValidator: toBrief(data.holiday_validator),
          employeeNrc: data.employee_nrc,
          salary: data.salary ?? null,
          hourlyCost: data.work_profile.thm,
          dailyCost: data.work_profile.tjm,
          weeklyHours: data.work_profile.weeklyhours,
          photo: data.photo,
          groups: data.groups,
          groupIds: data.group_ids,
          nbRights: data.nb_granted ?? data.nb_rights,
          socialLinks: data.social_links,
          timesheetDevice: data.timesheet_device,
          canEdit: envelope.can_edit,
          actions: {
            canEmail: envelope.actions.can_email,
            canWhatsapp: envelope.actions.can_whatsapp,
            canDisable: envelope.actions.can_disable,
            canEnable: envelope.actions.can_enable,
            canDelete: envelope.actions.can_delete,
            isSelf: envelope.actions.is_self,
          },
          urls: {
            email: envelope.urls.email,
            whatsapp: envelope.urls.whatsapp,
            classicCard: envelope.urls.classic_card,
            linkedObjects: envelope.urls.linked_objects,
          },
          modules: envelope.modules,
          allGroups: envelope.all_groups,
        }
      : undefined
  return { detail, isLoading, isError, error }
}

// GET /api/customers/list/'s creatorName (see customers.queries.ts) is a
// display name, not a user id — there's no creator-id field on that
// endpoint to link against directly. This resolves it against the real
// users list on a best-effort basis: only returns an id when exactly one
// user matches that name, so a duplicate display name (there are a couple
// in this dataset — see users.queries.ts's toRow) never links to the wrong
// profile. Returns undefined (renders as plain text, not a broken link)
// whenever the match isn't unambiguous.
export function useUserIdByName(name: string | undefined) {
  return useUserByName(name)?.id
}

// The whole user row behind useUserIdByName (same unambiguous-match rule), for a hover card that shows the login, email and status.
export function useUserByName(name: string | undefined): UserRow | undefined {
  const { data } = useUsersSummary()
  if (!name || !data) return undefined
  const normalizedName = name.trim().replace(/\s+/g, ' ').toLowerCase()
  const matches = data.users.filter((u) => [u.name, u.login].some((value) => value.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedName))
  return matches.length === 1 ? matches[0] : undefined
}

// Used by payroll.queries.ts — count of users flagged as employees.
// Doesn't include the logged-in admin (they're not a UserRow at all, just
// the account the app is authenticated as); callers that want that counted
// too add 1 themselves. 0 while the summary is still loading, same
// placeholder reasoning as payroll's own money fields.
export function useEmployeeCount() {
  const { data } = useUsersSummary()
  return data?.users.filter((u) => u.employee).length ?? 0
}

// GET userprofile/api/users.php?action=wizard_options — real, confirmed by
// reading that file directly: this is the exact data source behind the
// real "New user" wizard (designations, devices, supervisors, civilities,
// countries, languages, social network keys, and the real POS/admin token
// quota counts shown as "Used: X / Total: Y" on the real page). Session-
// cookie authenticated like userprofile/api/user.php elsewhere in this file.
export interface UserWizardOptions {
  canCreate: boolean
  // kitchen_enabled: the classic wizard shows the KOT User box only when it is on
  kitchenEnabled: boolean
  designations: string[]
  devices: Array<{ id: number; name: string; brand: string | null }>
  civilities: Array<{ id: string; name: string }>
  countries: Array<{ id: number; name: string; code: string }>
  socialNetworks: Array<{ key: string; label: string }>
  tokens: { activeUsed: number; activeTotal: number; posUsed: number; posTotal: number }
}
interface RawWizardOptions {
  can_create: boolean
  kitchen_enabled?: boolean
  designations: string[]
  devices: Array<{ id: number; device_name?: string; name?: string; brand: string | null }>
  civilities: Array<{ id: string; name: string }>
  countries: Array<{ id: number; name: string; code: string }>
  social_networks: Array<{ key: string; label: string }>
  tokens: { active_used: number; active_total: number; pos_used: number; pos_total: number }
}
export function useUserWizardOptions() {
  return useQuery({
    queryKey: ['users', 'wizard-options'],
    queryFn: async (): Promise<UserWizardOptions> => {
      // core/fapi/user_meta.php?action=wizard_options (captured 23 Oct 2026, tests/fixtures/users-wizard-options.json)
      const data = await fapiGet<RawWizardOptions>('/core/fapi/user_meta.php', { action: 'wizard_options' })
      return {
        canCreate: data.can_create,
        kitchenEnabled: !!data.kitchen_enabled,
        designations: data.designations ?? [],
        devices: (data.devices ?? []).map((d) => ({ id: d.id, name: d.device_name ?? d.name ?? '', brand: d.brand })),
        civilities: data.civilities ?? [],
        countries: data.countries ?? [],
        socialNetworks: data.social_networks ?? [],
        tokens: {
          activeUsed: data.tokens?.active_used ?? 0,
          activeTotal: data.tokens?.active_total ?? 0,
          posUsed: data.tokens?.pos_used ?? 0,
          posTotal: data.tokens?.pos_total ?? 0,
        },
      }
    },
    staleTime: 1000 * 60,
  })
}

// GET userprofile/api/users.php?action=states&country_id=X — real, confirmed
// by reading that file directly (up_users_fetch_states, llx_c_departements
// joined to llx_c_regions).
export interface StateOption {
  id: number
  name: string
  code: string
}
export function useUserStateOptions(countryId: number | undefined) {
  return useQuery({
    queryKey: ['users', 'states', countryId ?? 0],
    queryFn: async (): Promise<StateOption[]> => {
      const data = await fapiGet<{ states: StateOption[] }>('/core/fapi/user_meta.php', { action: 'country_states', country_id: countryId })
      return data.states ?? []
    },
    enabled: !!countryId,
    staleTime: 1000 * 60,
  })
}

export interface NewUserInput {
  firstname: string
  lastname: string
  email: string
  civilityCode?: string
  gender?: string
  userMobile?: string
  officeFax?: string
  employee: boolean
  isAdmin: boolean
  superAdmin?: boolean
  login?: string
  password?: string
  employeeNrc?: string
  job: string
  deviceId?: number
  uid?: string
  // live: every device row with a device and a UID, and the TPIN (round 20, BUG-263)
  deviceUids?: Array<{ device_id: number; uid: string }>
  taxId?: string
  address?: string
  zip?: string
  town?: string
  countryId?: number
  stateId?: number
  supervisorId?: number
  expenseValidatorId?: number
  holidayValidatorId?: number
  isPosUser?: boolean
  isKotUser?: boolean
  apiKey?: string
  color?: string
  defaultLang?: string
  note?: string
  signature?: string
  dateEmployment?: string
  dateEmploymentEnd?: string
  dateStartValidity?: string
  dateEndValidity?: string
  birth?: string
  social?: Record<string, string>
}

interface CreateUserResponse {
  ok: boolean
  error?: string
  id?: number
  login?: string
  password?: string
  executed?: boolean
  dry_run?: boolean
}

// The 3-step "New user" wizard's create (basic / professional / social, the classic field names).
// Body checked against the live wizard's create call (userprofile/list.php?create=1 -> api/users.php, captured and aborted 21 Dec 2026):
// job also in basic, POS / KOT as 0 / 1, superadmin (0 unless an admin is ticked Super Administrator), login and password (empty = the server makes them),
// accountancy_code (Employee NRC), the leave validator, the colour without "#". Live sends TPIN as basic.tax_id and no office_phone; round 20
// (28 Dec 2026) made user.php read tax_id and device_uids, so both are sent as live sends them.
export function useCreateUserReal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: NewUserInput) => {
      const body = {
        basic: {
          firstname: input.firstname,
          lastname: input.lastname,
          email: input.email,
          civility_code: input.civilityCode ?? '',
          gender: input.gender ?? '',
          user_mobile: input.userMobile ?? '',
          office_fax: input.officeFax ?? '',
          employee: input.employee ? 1 : 0,
          admin: input.isAdmin ? 1 : 0,
          superadmin: input.isAdmin && input.superAdmin && !input.isPosUser && !input.isKotUser ? 1 : 0,
          login: input.login ?? '',
          password: input.password ?? '',
          is_pos_user: input.isPosUser ? 1 : 0,
          is_kot_user: input.isKotUser ? 1 : 0,
          job: input.job,
          device: input.deviceId ?? 0,
          uid: input.uid ?? '',
          device_uids: input.deviceUids ?? [],
          tax_id: input.taxId ?? '',
          address: input.address ?? '',
          zip: input.zip ?? '',
          town: input.town ?? '',
          country_id: input.countryId ?? 0,
          state_id: input.stateId ?? 0,
          fk_user: input.supervisorId ?? 0,
          fk_user_expense_validator: input.expenseValidatorId ?? 0,
          fk_user_holiday_validator: input.holidayValidatorId ?? 0,
          api_key: input.apiKey ?? '',
        },
        professional: {
          accountancy_code: input.employeeNrc ?? '',
          job: input.job,
          color: (input.color ?? '').replace(/^#/, ''),
          default_lang: input.defaultLang ?? '',
          note: input.note ?? '',
          signature: input.signature ?? '',
          dateemployment: input.dateEmployment ?? '',
          dateemploymentend: input.dateEmploymentEnd ?? '',
          datestartvalidity: input.dateStartValidity ?? '',
          dateendvalidity: input.dateEndValidity ?? '',
          birth: input.birth ?? '',
        },
        social: input.social ?? {},
      }
      // userprofile/fapi/user.php action=create (API document, 4 Dec 2026): the classic wizard endpoint's create, real, 201 {id, login, password};
      // 422 for names / e-mail / job / a login in use. The backend compared it with the classic endpoint on whtest (identical llx_user rows); not
      // run on newecuenta. It replaces core/fapi/user.php?action=create, which was read from code and never run.
      // confirm: the userprofile fapi writers answer a dry run ({executed: false}) without it (API list 4 Dec 2026), which is not a saved user.
      const data = await fapiPost<Omit<CreateUserResponse, 'ok'> | null>('/userprofile/fapi/user.php', { action: 'create', confirm: true, ...body })
      if (data?.executed === false || data?.dry_run) throw new Error('The server did not create the user (it answered a dry run).')
      if (!data?.id) throw new Error('The server did not return the new user id, so the user may not have been created.')
      return { ok: true, ...data } as CreateUserResponse
    },
    onSuccess: () => {
      clearUserDirectory()
      queryClient.invalidateQueries({ queryKey: QUERY_KEY })
    },
  })
}
