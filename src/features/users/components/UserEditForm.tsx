import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, LoaderCircle, UserPen, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell, WizardStepper } from '../../../shared/components/layout/StickyFormShell'
import { inputClasses } from '../../../shared/components/forms/StepFormFields'
import { toEditValues, useEditableUser, useUpdateUser, type EditableUser, type UserEditValues } from '../userEdit.data'
import { useLanguageOptions, useUsersSummary, useUserStateOptions, useUserWizardOptions } from '../users.queries'
import { LanguageSelect } from '../../../shared/components/forms/LanguageSelect'

// The classic "Edit user" wizard: Basic details, Professional Details, Social Media. Not here: the photo, the sales commission and the payroll step,
// which the classic page saves through other endpoints.

const STEPS = [{ title: 'Basic details' }, { title: 'Professional Details' }, { title: 'Social Media' }]

type Option = { value: string; label: string }

function Labelled({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-xs font-medium text-text-muted">
        {label}
        {required && <span className="text-danger ml-0.5">*</span>}
      </span>
      {children}
    </label>
  )
}

function Text({ label, value, onChange, type = 'text', required }: { label: string; value: string; onChange: (v: string) => void; type?: 'text' | 'email' | 'date'; required?: boolean }) {
  return (
    <Labelled label={label} required={required}>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses} />
    </Labelled>
  )
}

// A value the lists do not (yet) hold stays selected under its own text, so saving never blanks it.
function Select({ label, value, onChange, options, empty, required, unknown }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; empty?: string; required?: boolean; unknown?: string }) {
  const known = !value || options.some((o) => o.value === value)
  return (
    <Labelled label={label} required={required}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClasses}>
        {empty !== undefined && <option value="">{empty}</option>}
        {!known && <option value={value}>{unknown || value}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Labelled>
  )
}

const YES_NO: Option[] = [
  { value: '0', label: 'No' },
  { value: '1', label: 'Yes' },
]
const GENDERS: Option[] = [
  { value: 'man', label: 'Man' },
  { value: 'woman', label: 'Woman' },
  { value: 'other', label: 'Other' },
]
const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-3'
// The saved colour is hex without the "#"; anything else (the admin has "1") shows the classic default and is saved unchanged unless a colour is picked.
const swatch = (color: string) => (/^#?[0-9a-f]{6}$/i.test(color) ? `#${color.replace(/^#/, '')}` : '#0f766e')

function EditWizard({ userId, user }: { userId: string; user: EditableUser }) {
  const navigate = useNavigate()
  const { data: options } = useUserWizardOptions()
  const { data: summary } = useUsersSummary()
  const { data: languages } = useLanguageOptions()
  const update = useUpdateUser(userId)
  const [step, setStep] = useState(0)
  const [values, setValues] = useState<UserEditValues>(() => toEditValues(user))
  const [error, setError] = useState('')
  const { data: states } = useUserStateOptions(Number(values.countryId) || undefined)

  const set =
    <K extends keyof UserEditValues>(key: K) =>
    (value: UserEditValues[K]) =>
      setValues((prev) => ({ ...prev, [key]: value }))

  const people = (summary?.users ?? []).map((u) => ({ value: String(u.id), label: u.name || u.login }))
  const back = ROUTES.userDetail.replace(':id', userId)
  const isLast = step === STEPS.length - 1

  function save() {
    setError('')
    const missing = !values.firstName.trim() ? 'First name' : !values.lastName.trim() ? 'Last name' : !values.email.trim() ? 'Email' : !values.job.trim() ? 'Designation' : ''
    if (missing) {
      setError(`${missing} is required`)
      setStep(0)
      return
    }
    update.mutate(
      { user, values },
      {
        onSuccess: () => navigate(back),
        onError: (e) => setError(e instanceof Error ? e.message : 'Save failed'),
      },
    )
  }

  const button = 'flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors'
  const primary = 'flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 transition-colors'

  return (
    <StickyFormShell
      headerClassName="pt-1.5 pb-2.5"
      header={
        <>
          <div className="flex items-center gap-3">
            <span className="flex items-center justify-center w-11 h-10 rounded-xl bg-brand/10 text-brand shrink-0">
              <UserPen size={22} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-text!">Edit user</h2>
              <p className="text-xs text-text-faint">{user.login}</p>
            </div>
          </div>
          <WizardStepper steps={STEPS} step={step} onStep={setStep} />
        </>
      }
      footerLeft={
        <Link to={back} className={button}>
          <X size={14} /> Cancel
        </Link>
      }
      footerRight={
        <>
          {step > 0 && (
            <button type="button" onClick={() => setStep((s) => s - 1)} className={button}>
              <ChevronLeft size={14} /> Back
            </button>
          )}
          {isLast ? (
            <button type="button" disabled={update.isPending} onClick={save} className={primary}>
              {update.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Save user
            </button>
          ) : (
            <button type="button" onClick={() => setStep((s) => s + 1)} className={primary}>
              Next <ChevronRight size={14} />
            </button>
          )}
        </>
      }
    >
      <Card className="!h-auto flex-1 min-h-0">
        {step === 0 && (
          <div className={GRID}>
            <Select label="Title" value={values.civilityCode} onChange={set('civilityCode')} empty="Select a title" options={(options?.civilities ?? []).map((c) => ({ value: String(c.id), label: c.name }))} />
            <Text label="First name" required value={values.firstName} onChange={set('firstName')} />
            <Text label="Last name" required value={values.lastName} onChange={set('lastName')} />
            <Select label={`Is Admin User ? (Used: ${options?.tokens.activeUsed ?? 0} / Total: ${options?.tokens.activeTotal ?? 0})`} value={values.admin ? '1' : '0'} onChange={(v) => set('admin')(v === '1')} options={YES_NO} />
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-text-muted">
                POS/KOT User Token (Used: {options?.tokens.posUsed ?? 0} / Total: {options?.tokens.posTotal ?? 0})
              </span>
              <div className="flex h-[34px] items-center gap-4 text-sm text-text-muted">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled checked={!!user.is_pos_user || user.idpers1 === 2} readOnly /> POS User
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" disabled checked={!!user.is_kot_user || user.idpers1 === 3} readOnly /> KOT User
                </label>
              </div>
            </div>
            {values.admin && (
              <>
                <Text label="Login" value={values.login} onChange={set('login')} />
                <Text label="Password (empty keeps the current one)" value={values.password} onChange={set('password')} />
                <Text label="Key for API (empty keeps the current one)" value={values.apiKey} onChange={set('apiKey')} />
              </>
            )}
            <Select label="Designation" required value={values.job} onChange={set('job')} empty="Select a designation" options={(options?.designations ?? []).map((d) => ({ value: d, label: d }))} />
            <Select label="Gender" value={values.gender} onChange={set('gender')} empty="—" options={GENDERS} />
            <Select label="Employee" value={values.employee ? '1' : '0'} onChange={(v) => set('employee')(v === '1')} options={YES_NO} />
            <Select label="Supervisor" value={values.supervisorId} onChange={set('supervisorId')} empty="Select a user" options={people} />
            <Select label="Force expense report validator" value={values.expenseValidatorId} onChange={set('expenseValidatorId')} empty="Select a user" options={people} />
            <Select label="Force leave request validator" value={values.holidayValidatorId} onChange={set('holidayValidatorId')} empty="Select a user" options={people} />
            <Text label="Address" value={values.address} onChange={set('address')} />
            <Text label="Zip Code" value={values.zip} onChange={set('zip')} />
            <Text label="City" value={values.town} onChange={set('town')} />
            <Select
              label="Country"
              value={values.countryId}
              onChange={(v) => setValues((prev) => ({ ...prev, countryId: v, stateId: '' }))}
              empty="Select Country"
              options={(options?.countries ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
            />
            <Select label="State" value={values.stateId} onChange={set('stateId')} empty="Select a state" unknown={values.stateId === String(user.state_id) ? (user.state_label ?? undefined) : undefined} options={(states ?? []).map((s) => ({ value: String(s.id), label: s.name }))} />
            <Text label="Employee Id" value={values.employeeId} onChange={set('employeeId')} />
            <Text label="Tpin/Aadhar" value={values.tpin} onChange={set('tpin')} />
            <Text label="Mobile" value={values.mobile} onChange={set('mobile')} />
            <Text label="EMail" type="email" required value={values.email} onChange={set('email')} />
            <Select label="Time Sheet Device" value={values.deviceId} onChange={set('deviceId')} empty="— Select device —" options={(options?.devices ?? []).map((d) => ({ value: String(d.id), label: d.name }))} />
            <Text label="Device UID" value={values.deviceUid} onChange={set('deviceUid')} />
          </div>
        )}
        {step === 1 && (
          <div className={GRID}>
            <Text label="Employee NRC" value={values.employeeNrc} onChange={set('employeeNrc')} />
            <Labelled label="Color of the user">
              <input type="color" value={swatch(values.color)} onChange={(e) => set('color')(e.target.value)} className="h-[34px] w-full rounded-md border border-input-border bg-input-bg p-1" />
            </Labelled>
            <Labelled label="Language default">
              <LanguageSelect
                ariaLabel="Language default"
                value={values.defaultLang}
                onChange={set('defaultLang')}
                first={{ value: '', label: 'Select a language' }}
                languages={(languages ?? []).map((l) => ({ value: l.code, label: l.label }))}
              />
            </Labelled>
            <Text label="Note" value={values.note} onChange={set('note')} />
            <Text label="Signature" value={values.signature} onChange={set('signature')} />
            <Text label="Date of birth" type="date" value={values.birth} onChange={set('birth')} />
            <Text label="Employment from" type="date" value={values.dateEmployment} onChange={set('dateEmployment')} />
            <Text label="Employment to" type="date" value={values.dateEmploymentEnd} onChange={set('dateEmploymentEnd')} />
            <Text label="Login valid from" type="date" value={values.dateStartValidity} onChange={set('dateStartValidity')} />
            <Text label="Login valid to" type="date" value={values.dateEndValidity} onChange={set('dateEndValidity')} />
          </div>
        )}
        {step === 2 && (
          <div className={GRID}>
            {(options?.socialNetworks ?? []).map((n) => (
              <Text key={n.key} label={n.label} value={values.social[n.key] ?? ''} onChange={(v) => setValues((prev) => ({ ...prev, social: { ...prev.social, [n.key]: v } }))} />
            ))}
          </div>
        )}
      </Card>

      {error && <p className="text-sm text-danger">{error}</p>}
    </StickyFormShell>
  )
}

export function UserEditForm() {
  const { id } = useParams()
  const { data, isLoading, error } = useEditableUser(id)
  if (isLoading) return <p className="text-sm text-text-faint">Loading user…</p>
  if (error || !data || !id) return <p className="text-sm text-danger">{error instanceof Error ? error.message : 'Failed to load user'}</p>
  if (!data.can_edit) return <p className="text-sm text-danger">You do not have the right to edit this user.</p>
  return <EditWizard key={id} userId={id} user={data.user} />
}
