import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { clearUserDirectory } from './userDirectory.data'

// Editing a user (classic userprofile wizard in edit mode): the fields are read from userprofile/fapi/user.php?id= and saved with action=update on the
// same endpoint, in the classic wizard's basic / professional / social shape. A save replaces the fields it is sent, so everything that was read goes back.
// The labels of three fields follow the classic form, not the column names: office_phone is "Tpin/Aadhar", office_fax is "Employee Id" and
// accountancy_code is "Employee NRC".

export interface EditableUser {
  id: number
  login: string
  firstname: string
  lastname: string
  civility_code: string | null
  gender: string | null
  email: string | null
  office_phone: string | null
  office_fax: string | null
  user_mobile: string | null
  employee: number
  admin: number
  superadmin: number
  is_pos_user: number
  is_kot_user: number
  idpers1: number
  job: string | null
  address: string | null
  zip: string | null
  town: string | null
  country_id: number
  state_id: number
  state_label?: string | null
  fk_user: number
  fk_user_expense_validator: number
  fk_user_holiday_validator: number
  accountancy_code: string | null
  note: string | null
  signature: string | null
  default_lang: string | null
  color: string | null
  device: string | number | null
  uid: string | null
  device_uid: string | null
  dateemployment: string | null
  dateemploymentend: string | null
  datestartvalidity: string | null
  dateendvalidity: string | null
  birth: string | null
  socialnetworks?: Record<string, string> | null
}

export interface UserEditValues {
  civilityCode: string
  firstName: string
  lastName: string
  admin: boolean
  superAdmin: boolean
  login: string
  password: string
  apiKey: string
  job: string
  gender: string
  employee: boolean
  supervisorId: string
  expenseValidatorId: string
  holidayValidatorId: string
  address: string
  zip: string
  town: string
  countryId: string
  stateId: string
  employeeId: string
  tpin: string
  mobile: string
  email: string
  deviceId: string
  deviceUid: string
  employeeNrc: string
  color: string
  defaultLang: string
  note: string
  signature: string
  dateEmployment: string
  dateEmploymentEnd: string
  dateStartValidity: string
  dateEndValidity: string
  birth: string
  social: Record<string, string>
}

const text = (v: string | null | undefined) => v ?? ''
const id = (v: number | string | null | undefined) => (Number(v) > 0 ? String(v) : '')
const day = (v: string | null | undefined) => (v ?? '').slice(0, 10)
const unset = (v: string) => (v === '0' || v === '-1' ? '' : v)

export function toEditValues(u: EditableUser): UserEditValues {
  return {
    civilityCode: text(u.civility_code),
    firstName: text(u.firstname),
    lastName: text(u.lastname),
    admin: Number(u.admin) === 1,
    superAdmin: Number(u.superadmin) === 1,
    login: text(u.login),
    password: '',
    apiKey: '',
    job: text(u.job),
    gender: text(u.gender),
    employee: Number(u.employee) === 1,
    supervisorId: id(u.fk_user),
    expenseValidatorId: id(u.fk_user_expense_validator),
    holidayValidatorId: id(u.fk_user_holiday_validator),
    address: text(u.address),
    zip: text(u.zip),
    town: text(u.town),
    countryId: id(u.country_id),
    stateId: id(u.state_id),
    employeeId: text(u.office_fax),
    tpin: text(u.office_phone),
    mobile: text(u.user_mobile),
    email: text(u.email),
    deviceId: unset(String(u.device ?? '')),
    deviceUid: unset(String(u.uid || u.device_uid || '')),
    employeeNrc: text(u.accountancy_code),
    color: text(u.color),
    defaultLang: text(u.default_lang),
    note: text(u.note),
    signature: text(u.signature),
    dateEmployment: day(u.dateemployment),
    dateEmploymentEnd: day(u.dateemploymentend),
    dateStartValidity: day(u.datestartvalidity),
    dateEndValidity: day(u.dateendvalidity),
    birth: day(u.birth),
    social: { ...(u.socialnetworks ?? {}) },
  }
}

export function toUpdateBody(u: EditableUser, v: UserEditValues) {
  const num = (x: string) => Number(x) || 0
  // The device is sent back as it was read ("-1" for none) unless another one was picked.
  const device = v.deviceId === unset(String(u.device ?? '')) ? (u.device ?? 0) : num(v.deviceId)
  const shared = {
    job: v.job,
    fk_user: num(v.supervisorId),
    fk_user_expense_validator: num(v.expenseValidatorId),
    fk_user_holiday_validator: num(v.holidayValidatorId),
    address: v.address,
    zip: v.zip,
    town: v.town,
    country_id: num(v.countryId),
    state_id: num(v.stateId),
    device,
    uid: v.deviceUid,
  }
  return {
    basic: {
      firstname: v.firstName,
      lastname: v.lastName,
      civility_code: v.civilityCode,
      gender: v.gender,
      email: v.email,
      user_mobile: v.mobile,
      office_phone: v.tpin,
      office_fax: v.employeeId,
      employee: v.employee ? 1 : 0,
      admin: v.admin ? 1 : 0,
      superadmin: v.superAdmin ? 1 : 0,
      // The classic wizard sends the login details for an admin only; an empty password or API key keeps the current one.
      login: v.admin ? v.login : '',
      password: v.admin ? v.password : '',
      api_key: v.admin ? v.apiKey : '',
      // The POS / KOT boxes are locked in the classic edit form: the role goes back as it is.
      is_pos_user: u.is_pos_user || (u.idpers1 === 2 ? 1 : 0),
      is_kot_user: u.is_kot_user || (u.idpers1 === 3 ? 1 : 0),
      ...shared,
    },
    professional: {
      accountancy_code: v.employeeNrc,
      color: v.color,
      default_lang: v.defaultLang,
      note: v.note,
      signature: v.signature,
      dateemployment: v.dateEmployment,
      dateemploymentend: v.dateEmploymentEnd,
      datestartvalidity: v.dateStartValidity,
      dateendvalidity: v.dateEndValidity,
      birth: v.birth,
      ...shared,
    },
    social: v.social,
  }
}

export function useEditableUser(userId: string | undefined) {
  return useQuery({
    queryKey: ['users', 'edit', userId],
    queryFn: async () => await fapiGet<{ can_edit: boolean; user: EditableUser }>('/userprofile/fapi/user.php', { id: Number(userId) }),
    enabled: !!userId,
    // Always the current values: a stale copy saved back would undo someone else's change.
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
  })
}

export function useUpdateUser(userId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ user, values }: { user: EditableUser; values: UserEditValues }) => {
      const params = { id: Number(userId), action: 'update' }
      // confirm: the userprofile writers answer a dry run without it.
      const answer = await fapiPost<{ executed?: boolean; dry_run?: boolean } | null>('/userprofile/fapi/user.php', { ...params, confirm: true, ...toUpdateBody(user, values) }, params)
      if (answer?.executed === false || answer?.dry_run) throw new Error('The server did not save the user (it answered a dry run).')
    },
    onSuccess: () => {
      clearUserDirectory()
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })
}
