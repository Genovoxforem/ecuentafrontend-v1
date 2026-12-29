import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { resolveBackendAsset } from '../../api/backends'
import { clearUserDirectory } from './userDirectory.data'

// Editing a user (classic userprofile wizard in edit mode): the fields are read from userprofile/fapi/user.php?id= and saved with action=update on the
// same endpoint, in the classic wizard's basic / professional / social shape. A save replaces the fields it is sent, so everything that was read goes back.
// The labels of two fields follow the classic form, not the column names: office_fax is "Employee Id" and accountancy_code is "Employee NRC".
// office_phone is not on the form and goes back as it was read. Round 20 (28 Dec 2026, BUG-263): user.php returns tax_id and device_uids, read on
// newecuenta. They are saved the way the live wizard's script does (userprofile/assets/js/components/user-wizard.js, read 28 Dec 2026): TPIN as
// basic.tax_id; every time sheet device row with a device and a UID as basic.device_uids [{device_id, uid}], the first one also as device / uid.
// Service Charge: GET userprofile/fapi/commission.php?id= {percent, enabled, apply}; the box is shown and saved only when apply is 1, as on live;
// the save is POST {action: 'save', id, enabled}. Photo: multipart action=upload_photo id photo, and action=delete_photo id. None of these
// writes was run on newecuenta (live server).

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
  tax_id?: string | null
  device_uids?: Array<{ device_id: number | string; uid: string }> | null
  photo?: string | null
  photo_name?: string | null
}

export interface DeviceRow {
  deviceId: string
  uid: string
}

export interface UserEditValues {
  civilityCode: string
  firstName: string
  lastName: string
  admin: boolean
  superAdmin: boolean
  posUser: boolean
  kotUser: boolean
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
  mobile: string
  email: string
  deviceId: string
  deviceUid: string
  // the time sheet devices after the first one (live: "Add device")
  extraDevices: DeviceRow[]
  taxId: string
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
  const rows: DeviceRow[] = (u.device_uids ?? []).map((d) => ({ deviceId: id(d.device_id), uid: text(d.uid) }))
  return {
    civilityCode: text(u.civility_code),
    firstName: text(u.firstname),
    lastName: text(u.lastname),
    admin: Number(u.admin) === 1,
    superAdmin: Number(u.superadmin) === 1,
    posUser: !!u.is_pos_user || u.idpers1 === 2,
    kotUser: !!u.is_kot_user || u.idpers1 === 3,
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
    mobile: text(u.user_mobile),
    email: text(u.email),
    deviceId: rows[0]?.deviceId ?? unset(String(u.device ?? '')),
    deviceUid: rows[0]?.uid ?? unset(String(u.uid || u.device_uid || '')),
    extraDevices: rows.slice(1),
    taxId: text(u.tax_id),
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

// live: the rows with both a device and a UID
export function deviceRows(v: Pick<UserEditValues, 'deviceId' | 'deviceUid' | 'extraDevices'>) {
  return [{ deviceId: v.deviceId, uid: v.deviceUid }, ...v.extraDevices]
    .map((r) => ({ device_id: Number(r.deviceId) || 0, uid: r.uid.trim() }))
    .filter((r) => r.device_id > 0 && r.uid !== '')
}

export function toUpdateBody(u: EditableUser, v: UserEditValues) {
  const num = (x: string) => Number(x) || 0
  const rows = deviceRows(v)
  // live: the first device row is also device / uid. With no complete row the device is sent back as it was read ("-1" for none) unless another one
  // was picked.
  const device = rows.length ? rows[0].device_id : v.deviceId === unset(String(u.device ?? '')) ? (u.device ?? 0) : num(v.deviceId)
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
    uid: rows.length ? rows[0].uid : v.deviceUid,
  }
  return {
    basic: {
      firstname: v.firstName,
      lastname: v.lastName,
      civility_code: v.civilityCode,
      gender: v.gender,
      email: v.email,
      user_mobile: v.mobile,
      office_phone: text(u.office_phone),
      office_fax: v.employeeId,
      tax_id: v.taxId,
      device_uids: rows,
      employee: v.employee ? 1 : 0,
      admin: v.admin ? 1 : 0,
      // live: Super Administrator is unticked and locked when Admin is No or the user is a POS / KOT user
      superadmin: v.admin && v.superAdmin && !v.posUser && !v.kotUser ? 1 : 0,
      // The classic wizard sends the login details for an admin only; an empty password or API key keeps the current one.
      login: v.admin ? v.login : '',
      password: v.admin ? v.password : '',
      api_key: v.admin ? v.apiKey : '',
      // live: POS and KOT can be ticked while Admin is Yes (one or the other); with Admin No they are locked and go back as they are
      is_pos_user: v.posUser ? 1 : 0,
      is_kot_user: v.kotUser ? 1 : 0,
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

// Service Charge of a user (userprofile/fapi/commission.php, read 28 Dec 2026: {id, installed, percent, enabled, apply, can_edit}). With no id it answers
// the defaults for a new user (id null).
export interface UserCommission {
  id: number | null
  installed: boolean
  percent: number | null
  enabled: number
  apply: number
  can_edit: boolean
}

export function useUserCommission(userId?: string | number) {
  return useQuery({
    queryKey: ['users', 'commission', userId ?? 'new'],
    queryFn: () => fapiGet<UserCommission>('/userprofile/fapi/commission.php', userId ? { id: Number(userId) } : undefined),
    staleTime: 0,
    refetchOnWindowFocus: false,
  })
}

// What the wizard sends after the user itself is saved (live does the same, one call after another, and reports a failure without undoing the save).
export interface UserExtras {
  serviceCharge?: boolean
  photo?: File | null
  deletePhoto?: boolean
}

export async function saveUserExtras(userId: number, extras: UserExtras): Promise<string[]> {
  const failed: string[] = []
  const why = (e: unknown) => (e instanceof Error ? e.message : String(e))
  if (extras.serviceCharge !== undefined) {
    try {
      await fapiPost('/userprofile/fapi/commission.php', { action: 'save', id: userId, enabled: extras.serviceCharge ? 1 : 0, confirm: true })
    } catch (e) {
      failed.push(`Service Charge update failed: ${why(e)}`)
    }
  }
  if (extras.deletePhoto) {
    try {
      await fapiPost('/userprofile/fapi/user.php', { action: 'delete_photo', id: userId, confirm: true })
    } catch (e) {
      failed.push(`photo removal failed: ${why(e)}`)
    }
  }
  if (extras.photo) {
    try {
      const fd = new FormData()
      fd.append('action', 'upload_photo')
      fd.append('id', String(userId))
      fd.append('photo', extras.photo)
      const res = await fapi.post<{ success?: boolean; message?: string }>('/userprofile/fapi/user.php', fd)
      if (res.data && res.data.success === false) throw new Error(res.data.message || 'upload refused')
    } catch (e) {
      failed.push(`photo upload failed: ${why(e)}`)
    }
  }
  return failed
}

export const userPhotoUrl = (u: Pick<EditableUser, 'photo'>) => (u.photo ? resolveBackendAsset(u.photo) : '')
