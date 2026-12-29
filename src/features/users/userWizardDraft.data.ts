import { getSignedInUser } from '../auth/AuthContext'
import type { UserEditValues } from './userEdit.data'

// The five steps of the live user wizard (userprofile/list.php?create=1 and ?edit=, read 21 Dec 2026). "Complete" is only reached by a save.
export const WIZARD_STEPS = [
  { title: 'Basic details', subtitle: 'Identity' },
  { title: 'Professional Details', subtitle: 'Work profile' },
  { title: 'Social Media', subtitle: 'Links' },
  { title: 'Payroll', subtitle: 'Salary setup' },
  { title: 'Complete', subtitle: 'Summary' },
] as const

export const PAYROLL_STEP = 3
export const COMPLETE_STEP = 4

// Boxes saved by their own calls after the user is saved (round 20, 28 Dec 2026): Service Charge (userprofile/fapi/commission.php) and the Photo
// (user.php upload_photo / delete_photo), see saveUserExtras. Not sent anywhere yet: the whole Payroll step (shifts, salary template, grade, pay,
// contract and leave types), whose API is not connected.
export interface PendingValues {
  // null until the commission answer has been read
  serviceCharge: boolean | null
  photo: File | null
  deletePhoto: boolean
  shifts: string
  salaryTemplate: string
  grade: string
  basicSalary: string
  useTemplateBasic: boolean
  effectiveDate: string
  contractStart: string
  contractEnd: string
  otHours: string
  leaveTypes: string
}

export const blankPending = (): PendingValues => ({
  serviceCharge: null,
  photo: null,
  deletePhoto: false,
  shifts: '',
  salaryTemplate: '',
  grade: '',
  basicSalary: '',
  useTemplateBasic: false,
  effectiveDate: new Date().toISOString().slice(0, 10),
  contractStart: '',
  contractEnd: '',
  otHours: '0',
  leaveTypes: '',
})

// A new user: what the live "New user" wizard starts with (read 21 Dec 2026): Employee Yes, Internal, the colour 0f766e, and the supervisor and both
// validators already set to the signed-in user.
export function blankUserValues(): UserEditValues {
  const me = getSignedInUser()?.id
  const mine = me && Number(me) > 0 ? String(me) : ''
  return {
    civilityCode: '',
    firstName: '',
    lastName: '',
    admin: false,
    superAdmin: false,
    posUser: false,
    kotUser: false,
    login: '',
    password: '',
    apiKey: '',
    job: '',
    gender: '',
    employee: true,
    supervisorId: mine,
    expenseValidatorId: mine,
    holidayValidatorId: mine,
    address: '',
    zip: '',
    town: '',
    countryId: '',
    stateId: '',
    employeeId: '',
    mobile: '',
    email: '',
    deviceId: '',
    deviceUid: '',
    extraDevices: [],
    taxId: '',
    employeeNrc: '',
    color: '0f766e',
    defaultLang: '',
    note: '',
    signature: '',
    dateEmployment: '',
    dateEmploymentEnd: '',
    dateStartValidity: '',
    dateEndValidity: '',
    birth: '',
    social: {},
  }
}
