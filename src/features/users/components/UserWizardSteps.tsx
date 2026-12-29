import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { Link } from 'react-router-dom'
import { Barcode, Bookmark, Briefcase, Building2, Calculator, Calendar, Check, Copy, FileText, History, IdCard, Layers, Lock, Mail, MessageCircle, Phone, Plane, Plus, RefreshCw, Repeat, Save, Trash2, User, Users, Wallet, Wrench, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Avatar } from '../../../shared/components/Avatar'
import { inputClasses } from '../../../shared/components/forms/StepFormFields'
import { LanguageSelect } from '../../../shared/components/forms/LanguageSelect'
import type { UserEditValues } from '../userEdit.data'
import type { PendingValues } from '../userWizardDraft.data'
import { useLanguageOptions, useUsersSummary, useUserStateOptions, useUserWizardOptions } from '../users.queries'

// The fields of the live user wizard (userprofile/list.php?create=1 and ?edit=, read 21 Dec 2026), shared by New user and Edit user so the two pages
// cannot drift apart. Steps 1-3 are saved by userprofile/fapi/user.php (TPIN and the device rows included, round 20); Service Charge and the Photo by
// their own calls after it (saveUserExtras). Step 4 (Payroll) is drawn as on the live page and can be filled in, but nothing is sent for it yet.

type Option = { value: string; label: string }

const FIELD = `${inputClasses} disabled:cursor-not-allowed disabled:opacity-60`
const na = (what: string) => `Not connected yet: ${what}`
const GRID = 'grid grid-cols-1 gap-4 sm:grid-cols-3'

function Labelled({ label, required, children, className = '' }: { label: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-0.5 ${className}`}>
      <span className="text-xs font-medium text-text-muted">
        {label}
        {required && <span className="text-danger ml-0.5">*</span>}
      </span>
      {children}
    </label>
  )
}

function Text({ label, value, onChange, type = 'text', required }: { label: string; value: string; onChange: (v: string) => void; type?: 'text' | 'email' | 'date' | 'number'; required?: boolean }) {
  return (
    <Labelled label={label} required={required}>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className={FIELD} />
    </Labelled>
  )
}

function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Labelled label={label}>
      {/* one line high like the live boxes; inline because the themed shell gives every textarea min-height 5rem (index.css) */}
      <textarea rows={1} value={value} onChange={(e) => onChange(e.target.value)} style={{ minHeight: '2.25rem', height: '2.25rem' }} className={`${FIELD} resize-y`} />
    </Labelled>
  )
}

// Two dates in one field, "from — to", as the live page draws Employment and the login validity range.
function DateRange({ label, from, to, onFrom, onTo }: { label: string; from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-medium text-text-muted">{label}</span>
      <div className="flex items-center gap-2">
        <input type="date" aria-label={`${label} from`} value={from} onChange={(e) => onFrom(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
        <span className="text-text-faint">—</span>
        <input type="date" aria-label={`${label} to`} value={to} onChange={(e) => onTo(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
      </div>
    </div>
  )
}

// A value the lists do not (yet) hold stays selected under its own text, so saving never blanks it.
function Select({ label, value, onChange, options, empty, required, unknown, disabled, title }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; empty?: string; required?: boolean; unknown?: string; disabled?: boolean; title?: string }) {
  const known = !value || options.some((o) => o.value === value)
  return (
    <Labelled label={label} required={required}>
      <select value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} title={title} className={FIELD}>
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

// The live POS User / KOT User boxes are drawn as tiles that toggle.
function Tile({ label, on, disabled, title, onToggle }: { label: string; on: boolean; disabled: boolean; title?: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      title={disabled ? title : undefined}
      onClick={onToggle}
      className={`rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        on ? 'border-brand bg-brand/15 text-brand' : 'border-input-border bg-input-bg text-text hover:border-brand/50'
      }`}
    >
      {label}
    </button>
  )
}

function Section({ children }: { children: ReactNode }) {
  return <p className="sm:col-span-3 text-xs font-semibold text-brand">{children}</p>
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="sm:col-span-3 text-xs text-text-faint">{children}</p>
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
// The saved colour is hex without the "#"; anything else (the admin has "0") shows black like the live colour box, and is saved unchanged unless
// a colour is picked.
const swatch = (color: string) => (/^#?[0-9a-f]{6}$/i.test(color) ? `#${color.replace(/^#/, '')}` : '#000000')
// Same generator as the live "Generate" button next to Key for API.
const newApiKey = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)

const iconButton = 'flex h-[34px] w-[34px] items-center justify-center rounded-md border border-danger/50 text-danger hover:bg-danger/10'
const ghostButton = 'flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-text-muted disabled:cursor-not-allowed disabled:opacity-60'

export function UserWizardSteps({
  step,
  values,
  setValues,
  pending,
  setPending,
  avatarName,
  currentState,
  showServiceCharge = false,
  photoUrl = '',
}: {
  step: number
  values: UserEditValues
  setValues: Dispatch<SetStateAction<UserEditValues>>
  pending: PendingValues
  setPending: Dispatch<SetStateAction<PendingValues>>
  avatarName: string
  // live: the Service Charge box is drawn only when commission.php answers apply 1 (the setting is on)
  showServiceCharge?: boolean
  // the photo the user already has (edit)
  photoUrl?: string
  // the state the user already has, shown under its own name until the state list of the country has loaded
  currentState?: { id: string; label: string }
}) {
  const { data: options } = useUserWizardOptions()
  const { data: summary } = useUsersSummary()
  const { data: languages } = useLanguageOptions()
  const { data: states } = useUserStateOptions(Number(values.countryId) || undefined)

  const set =
    <K extends keyof UserEditValues>(key: K) =>
    (value: UserEditValues[K]) =>
      setValues((prev) => ({ ...prev, [key]: value }))
  const setP =
    <K extends keyof PendingValues>(key: K) =>
    (value: PendingValues[K]) =>
      setPending((prev) => ({ ...prev, [key]: value }))

  const people = (summary?.users ?? []).map((u) => ({ value: String(u.id), label: u.name || u.login }))

  // live: with no POS tokens left a box that is not already ticked is locked; with Admin No both are locked
  const tokens = options?.tokens
  const noPosToken = !!tokens && tokens.posTotal > 0 && tokens.posUsed >= tokens.posTotal
  const posLocked = !values.admin || (noPosToken && !values.posUser)
  const kotLocked = !values.admin || (noPosToken && !values.kotUser)
  const superLocked = values.posUser || values.kotUser
  // why a tile is locked (live locks them the same way: checked on live create 21 Dec 2026, disabled with Admin No, enabled with Admin Yes)
  const lockReason = !values.admin ? 'Set "Is Admin User ?" to Yes to choose POS / KOT' : 'No POS/KOT user tokens left'

  function setAdmin(admin: boolean) {
    // live: Admin No hides the login fields, empties them and unticks Super Administrator
    setValues((prev) => (admin ? { ...prev, admin } : { ...prev, admin, superAdmin: false, password: '', apiKey: '' }))
  }
  function toggleRole(role: 'posUser' | 'kotUser') {
    // live: POS and KOT exclude each other, and ticking either unticks Super Administrator
    setValues((prev) => {
      const on = !prev[role]
      if (!on) return { ...prev, [role]: false }
      return { ...prev, posUser: role === 'posUser', kotUser: role === 'kotUser', superAdmin: false }
    })
  }

  const deviceOptions = (options?.devices ?? []).map((d) => ({ value: String(d.id), label: d.name }))

  if (step === 0) {
    return (
      <div className={GRID}>
        <Select label="Title" value={values.civilityCode} onChange={set('civilityCode')} empty="Select a title" options={(options?.civilities ?? []).map((c) => ({ value: String(c.id), label: c.name }))} />
        <Text label="First name" required value={values.firstName} onChange={set('firstName')} />
        <Text label="Last name" required value={values.lastName} onChange={set('lastName')} />

        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-text-muted">
            Is Admin User ? (Used: {tokens?.activeUsed ?? 0} / Total: {tokens?.activeTotal ?? 0})
          </span>
          <div className="flex flex-wrap items-stretch gap-2">
            {/* min width + wrap: in a narrow column the Super Administrator box used to squeeze the select until its value was hidden */}
            <select aria-label="Is Admin User ?" value={values.admin ? '1' : '0'} onChange={(e) => setAdmin(e.target.value === '1')} className={`${FIELD} min-w-[6rem] flex-1`}>
              {YES_NO.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {values.admin && (
              <label title={superLocked ? 'Untick POS User / KOT User first (live: a POS or KOT user cannot be Super Administrator)' : undefined} className={`flex h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-input-border bg-input-bg px-2.5 text-sm text-text ${superLocked ? 'opacity-60' : ''}`}>
                <input type="checkbox" checked={values.superAdmin && !superLocked} disabled={superLocked} onChange={(e) => set('superAdmin')(e.target.checked)} />
                Super Administrator
              </label>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-text-muted">
            POS/KOT User Token (Used: {tokens?.posUsed ?? 0} / Total: {tokens?.posTotal ?? 0})
          </span>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="POS/KOT User Token">
            <Tile label="POS User" on={values.posUser} disabled={posLocked} title={lockReason} onToggle={() => toggleRole('posUser')} />
            {options?.kitchenEnabled && <Tile label="KOT User" on={values.kotUser} disabled={kotLocked} title={lockReason} onToggle={() => toggleRole('kotUser')} />}
          </div>
        </div>
        {values.admin && (
          <>
            <Text label="Login" value={values.login} onChange={set('login')} />
            <Text label="Password (auto if empty)" value={values.password} onChange={set('password')} />
            <Labelled label="Key for API">
              <span className="flex items-stretch gap-2">
                <input value={values.apiKey} onChange={(e) => set('apiKey')(e.target.value)} className={`${FIELD} min-w-0 flex-1`} />
                <button type="button" title="Generate" aria-label="Generate API key" onClick={() => set('apiKey')(newApiKey())} className="flex items-center rounded-md border border-input-border px-2.5 text-text-muted hover:text-brand">
                  <RefreshCw size={14} />
                </button>
              </span>
            </Labelled>
          </>
        )}
        <Select label="Designation" required value={values.job} onChange={set('job')} empty="Select a designation" options={(options?.designations ?? []).map((d) => ({ value: d, label: d }))} />

        <Select label="Gender" value={values.gender} onChange={set('gender')} empty="—" options={GENDERS} />
        <Select label="Employee" value={values.employee ? '1' : '0'} onChange={(v) => set('employee')(v === '1')} options={YES_NO} />
        {showServiceCharge && (
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-text-muted">Service Charge</span>
            <label className="flex h-[34px] items-center gap-1.5 text-sm text-text">
              <input type="checkbox" checked={!!pending.serviceCharge} onChange={(e) => setP('serviceCharge')(e.target.checked)} /> Enable
            </label>
          </div>
        )}

        <Select label="Supervisor" value={values.supervisorId} onChange={set('supervisorId')} empty="—" options={people} />
        <Select label="Force expense report validator" value={values.expenseValidatorId} onChange={set('expenseValidatorId')} empty="—" options={people} />
        <Select label="Force leave request validator" value={values.holidayValidatorId} onChange={set('holidayValidatorId')} empty="—" options={people} />

        {/* live: a locked select with the one choice "Internal" */}
        <Labelled label="External user ?">
          <select disabled value="0" className={FIELD}>
            <option value="0">Internal</option>
          </select>
        </Labelled>
        <TextArea label="Address" value={values.address} onChange={set('address')} />
        <Text label="Zip Code" value={values.zip} onChange={set('zip')} />

        <Text label="City" value={values.town} onChange={set('town')} />
        <Select
          label="Country"
          value={values.countryId}
          onChange={(v) => setValues((prev) => ({ ...prev, countryId: v, stateId: '' }))}
          empty="—"
          options={(options?.countries ?? []).map((c) => ({ value: String(c.id), label: c.name }))}
        />
        <Select label="State" value={values.stateId} onChange={set('stateId')} empty="—" unknown={currentState && values.stateId === currentState.id ? currentState.label : undefined} options={(states ?? []).map((s) => ({ value: String(s.id), label: s.name }))} />

        <Text label="Employee Id" value={values.employeeId} onChange={set('employeeId')} />
        <Text label="TPIN" value={values.taxId} onChange={set('taxId')} />
        <Text label="Mobile" value={values.mobile} onChange={set('mobile')} />

        <Text label="EMail" type="email" required value={values.email} onChange={set('email')} />

        <div className="flex flex-col gap-1 sm:col-span-3">
          <span className="text-xs font-medium text-text-muted">Time Sheet Devices &amp; UIDs</span>
          <div className="grid grid-cols-[minmax(0,6fr)_minmax(0,5fr)_auto] items-center gap-2">
            <select aria-label="Time sheet device" value={values.deviceId} onChange={(e) => set('deviceId')(e.target.value)} className={FIELD}>
              <option value="">— Select device —</option>
              {values.deviceId && !deviceOptions.some((d) => d.value === values.deviceId) && <option value={values.deviceId}>{values.deviceId}</option>}
              {deviceOptions.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
            <input aria-label="Device UID" placeholder="Device UID" value={values.deviceUid} onChange={(e) => set('deviceUid')(e.target.value)} className={FIELD} />
            <button type="button" title="Remove" aria-label="Remove device" onClick={() => setValues((prev) => ({ ...prev, deviceId: '', deviceUid: '' }))} className={iconButton}>
              <X size={15} />
            </button>
            {values.extraDevices.map((row, i) => (
              <div key={i} className="contents">
                <select aria-label={`Time sheet device ${i + 2}`} value={row.deviceId} onChange={(e) => setValues((prev) => ({ ...prev, extraDevices: prev.extraDevices.map((r, j) => (j === i ? { ...r, deviceId: e.target.value } : r)) }))} className={FIELD}>
                  <option value="">— Select device —</option>
                  {row.deviceId && !deviceOptions.some((d) => d.value === row.deviceId) && <option value={row.deviceId}>{row.deviceId}</option>}
                  {deviceOptions.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <input aria-label={`Device UID ${i + 2}`} placeholder="Device UID" value={row.uid} onChange={(e) => setValues((prev) => ({ ...prev, extraDevices: prev.extraDevices.map((r, j) => (j === i ? { ...r, uid: e.target.value } : r)) }))} className={FIELD} />
                <button type="button" title="Remove" aria-label={`Remove device ${i + 2}`} onClick={() => setValues((prev) => ({ ...prev, extraDevices: prev.extraDevices.filter((_, j) => j !== i) }))} className={iconButton}>
                  <X size={15} />
                </button>
              </div>
            ))}
          </div>
          <span className="self-start">
            <button type="button" onClick={() => setValues((prev) => ({ ...prev, extraDevices: [...prev.extraDevices, { deviceId: '', uid: '' }] }))} className={`${ghostButton} hover:bg-surface-hover`}>
              <Plus size={14} /> Add device
            </button>
          </span>
          <span className="text-xs text-text-faint">Map each biometric terminal to this employee&apos;s UID on that device.</span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-text-muted">Photo</span>
          <div className="flex items-center gap-2">
            <Avatar photo={pending.deletePhoto || pending.photo ? undefined : photoUrl || undefined} name={avatarName} size={34} className="text-xs" />
            <input
              type="file"
              accept="image/*"
              key={pending.photo?.name || 'no-photo'}
              aria-label="Photo"
              onChange={(e) => setPending((prev) => ({ ...prev, photo: e.target.files?.[0] ?? null }))}
              className={`${FIELD} min-w-0 flex-1`}
            />
            <button
              type="button"
              aria-label="Remove photo"
              title={pending.photo ? 'Remove the chosen file' : 'Remove the current photo on save'}
              disabled={!pending.photo && (!photoUrl || pending.deletePhoto)}
              onClick={() => setPending((prev) => (prev.photo ? { ...prev, photo: null } : { ...prev, deletePhoto: true }))}
              className={`${iconButton} disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <Trash2 size={15} />
            </button>
          </div>
          {pending.deletePhoto && !pending.photo && <span className="text-xs text-text-faint">The photo is removed when the user is saved.</span>}
        </div>
      </div>
    )
  }

  if (step === 1) {
    return (
      <div className={GRID}>
        <Text label="Employee NRC" value={values.employeeNrc} onChange={set('employeeNrc')} />
        <Labelled label="Color of the user">
          <input type="color" value={swatch(values.color)} onChange={(e) => set('color')(e.target.value)} className="h-[34px] w-full rounded-md border border-input-border bg-input-bg p-1" />
        </Labelled>
        <Labelled label="Language default">
          <LanguageSelect ariaLabel="Language default" value={values.defaultLang} onChange={set('defaultLang')} first={{ value: '', label: '—' }} languages={(languages ?? []).map((l) => ({ value: l.code, label: l.label }))} />
        </Labelled>
        <TextArea label="Note" value={values.note} onChange={set('note')} />
        <TextArea label="Signature" value={values.signature} onChange={set('signature')} />
        <DateRange label="Employment" from={values.dateEmployment} to={values.dateEmploymentEnd} onFrom={set('dateEmployment')} onTo={set('dateEmploymentEnd')} />
        <DateRange label="Date range of login validity" from={values.dateStartValidity} to={values.dateEndValidity} onFrom={set('dateStartValidity')} onTo={set('dateEndValidity')} />
        <Text label="Date of birth" type="date" value={values.birth} onChange={set('birth')} />
      </div>
    )
  }

  if (step === 2) {
    return (
      <div className={GRID}>
        {(options?.socialNetworks ?? []).map((n) => (
          <Text key={n.key} label={n.label} value={values.social[n.key] ?? ''} onChange={(v) => setValues((prev) => ({ ...prev, social: { ...prev.social, [n.key]: v } }))} />
        ))}
      </div>
    )
  }

  // Step 4: Payroll (Shift & Weekly Rotation, salary template, pay, contract, leave types) — the live labels and order. The lists (shifts, templates,
  // leave types) come from the Payroll API, which is not connected here yet, so they hold no choices and the action buttons are inactive.
  const payrollNa = na('the Payroll API (shifts, salary templates, leave types) is not connected')
  return (
    <div className={GRID}>
      <Section>Shift &amp; Weekly Rotation</Section>
      <div className="sm:col-span-3 rounded-md border border-border bg-surface-hover/40 p-3" title={payrollNa}>
        <p className="text-xs text-text-faint">Pick 1 shift for a fixed schedule, or 2 shifts (one day + one night) to rotate weekly between them.</p>
        <Select label="Shifts (pick 1 or 2)" value={pending.shifts} onChange={setP('shifts')} empty="" options={[]} disabled />
        <p className="mt-1 text-xs text-text-faint">
          Current: <b className="text-text">No shift assigned</b>
        </p>
      </div>
      <div className="sm:col-span-3 flex flex-wrap gap-2">
        <button type="button" disabled title={payrollNa} className={ghostButton}>
          <Repeat size={14} /> Swap Shift
        </button>
        <button type="button" disabled title={payrollNa} className={ghostButton}>
          Override Shift
        </button>
        <button type="button" disabled title={payrollNa} className={ghostButton}>
          <History size={14} /> Shift History
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <Select label="Salary template" value={pending.salaryTemplate} onChange={setP('salaryTemplate')} empty="—" options={[]} disabled title={payrollNa} />
        <span className="self-start">
          <button type="button" disabled title={payrollNa} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60">
            <Plus size={14} /> Create template
          </button>
        </span>
      </div>
      <Text label="Grade" value={pending.grade} onChange={setP('grade')} />
      <div className="flex flex-col gap-1">
        <Text label="Basic salary" type="number" value={pending.basicSalary} onChange={setP('basicSalary')} />
        <label className="flex items-center gap-1.5 text-xs text-text-muted">
          <input type="checkbox" checked={pending.useTemplateBasic} onChange={(e) => setP('useTemplateBasic')(e.target.checked)} /> Use template default
        </label>
      </div>

      <Text label="Effective date" type="date" value={pending.effectiveDate} onChange={setP('effectiveDate')} />
      <Text label="Contract start" type="date" value={pending.contractStart} onChange={setP('contractStart')} />
      <Text label="Contract end" type="date" value={pending.contractEnd} onChange={setP('contractEnd')} />

      <div className="flex flex-col gap-1.5">
        <Text label="OT hours (preview)" type="number" value={pending.otHours} onChange={setP('otHours')} />
      </div>
      <div className="sm:col-span-2 flex items-end gap-3">
        <button type="button" disabled title={payrollNa} className={ghostButton}>
          <Calculator size={14} /> Recalculate preview
        </button>
        <span className="pb-1.5 text-xs text-text-faint">The preview updates as you type.</span>
      </div>

      <Section>Leave types</Section>
      <div className="sm:col-span-3">
        <Select label="Leave types" value={pending.leaveTypes} onChange={setP('leaveTypes')} empty="" options={[]} disabled title={payrollNa} />
      </div>
      <Notice>Select a template and enter the pay (basic salary, or hourly rate for an hourly template) to preview gross / net.</Notice>
      <Notice>Not saved yet: the Payroll step is drawn as on the classic page; its lists and its save are not connected.</Notice>
    </div>
  )
}

// Step 5, "Complete / Summary": reached only by a save (layout from the design the owner gave on 21 Dec 2026): a success banner, "Login details" (username,
// password, welcome note, Copy details, Send welcome via WhatsApp) and "Basic Information" in two columns. What the live page itself prints on this step was
// not seen (a save cannot be run on newecuenta), so every value is what was entered / what the server answered. The Payroll step, which no key API
// carries yet, prints its typed values as "Not saved yet", or "—" when empty.
export interface CompleteInfo {
  mode: 'create' | 'edit'
  profileId: number
  login: string
  // create: the password the server made (returned only once); edit: empty, the box says "Unchanged" (or "Changed" when a new one was typed)
  password: string
  passwordChanged?: boolean
  name: string
  email: string
  mobile: string
  job: string
  role: string
  nrc: string
  employeeId: string
  employment: string
  dob: string
  tpin: string
  pending: PendingValues
}

const dash = '—'

function InfoRow({ icon: Icon, label, value, muted }: { icon: typeof User; label: string; value: string; muted?: boolean }) {
  return (
    <div className="grid grid-cols-[1.25rem_7rem_1fr] items-center gap-2 py-1.5 text-sm">
      <Icon size={15} className="text-text-muted" />
      <span className="font-medium text-text!">{label}</span>
      <span className={`min-w-0 break-words ${muted ? 'text-text-faint' : 'text-text!'}`}>{value || dash}</span>
    </div>
  )
}

function Band({ icon: Icon, title }: { icon: typeof User; title: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-brand/10 px-3 py-2 text-base font-bold text-text!">
      <Icon size={18} className="text-brand" /> {title}
    </div>
  )
}

export function UserWizardComplete({ info }: { info: CompleteInfo }) {
  const [banner, setBanner] = useState(true)
  const [note, setNote] = useState(`Hello ${info.name},`)
  const [copied, setCopied] = useState(false)
  const created = info.mode === 'create'
  const digits = info.mobile.replace(/\D/g, '')
  const details = [note, `Username: ${info.login}`, info.password ? `Password: ${info.password}` : ''].filter(Boolean).join('\n')
  const pend = (v: string | boolean) => (v ? 'Not saved yet' : '')
  const p = info.pending
  const filled = (v: string) => (v ? `${v} (not saved yet)` : '')

  async function copy() {
    try {
      await navigator.clipboard.writeText(details)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard blocked: nothing to do
    }
  }

  const actionBtn = 'flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors'
  return (
    <div className="flex flex-col gap-4" role="status">
      {banner && (
        <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success/10 px-4 py-2.5 text-sm font-semibold text-success">
          <Check size={18} className="rounded-full bg-success p-0.5 text-white" />
          <span className="flex-1">{created ? 'User created successfully.' : 'User updated successfully.'}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setBanner(false)} className="text-text-muted hover:text-text">
            <X size={15} />
          </button>
        </div>
      )}

      <section className="flex flex-col gap-3 rounded-lg border border-border p-3" aria-label="Login details">
        <Band icon={Wrench} title="Login details" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[3fr_2fr]">
          <label className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-text-muted">
              Username<span className="text-danger ml-0.5">*</span>
            </span>
            <span className="flex items-center gap-2 rounded-md border border-input-border bg-input-bg px-2.5">
              <User size={14} className="text-text-muted" />
              <input readOnly aria-label="Username" value={info.login} className="min-w-0 flex-1 bg-transparent py-2 text-sm text-text outline-none" />
            </span>
          </label>
          <label className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-text-muted">Password</span>
            <span className="flex items-center gap-2 rounded-md border border-input-border bg-input-bg px-2.5 opacity-80">
              <Lock size={14} className="text-text-muted" />
              <input readOnly aria-label="Password" value={created ? info.password || dash : info.passwordChanged ? 'Changed' : 'Unchanged'} className={`min-w-0 flex-1 bg-transparent py-2 text-sm outline-none ${created && info.password ? 'font-mono text-text' : 'italic text-text-muted'}`} />
            </span>
          </label>
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-text-muted">Welcome message / Note</span>
          <textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} style={{ minHeight: '2.5rem' }} className={`${FIELD} resize-y`} />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={copy} className={actionBtn}>
            <Copy size={14} /> {copied ? 'Copied' : 'Copy details'}
          </button>
          {digits ? (
            <a href={`https://wa.me/${digits}?text=${encodeURIComponent(details)}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-lg bg-success px-4 py-2.5 text-sm font-medium text-white hover:opacity-90">
              <MessageCircle size={14} /> Send welcome via WhatsApp
            </a>
          ) : (
            <button type="button" disabled title="Add a mobile number to send the welcome message" className="flex cursor-not-allowed items-center gap-1.5 rounded-lg bg-success px-4 py-2.5 text-sm font-medium text-white opacity-50">
              <MessageCircle size={14} /> Send welcome via WhatsApp
            </button>
          )}
        </div>
        {created && info.password && <p className="text-xs text-text-faint">Copy the password now: the server returns it only once.</p>}
      </section>

      <section className="flex flex-col gap-2 rounded-lg border border-border p-3" aria-label="Basic Information">
        <Band icon={User} title="Basic Information" />
        <div className="grid grid-cols-1 gap-x-8 md:grid-cols-2">
          <div>
            <InfoRow icon={User} label="Name" value={info.name} />
            <InfoRow icon={Mail} label="Email" value={info.email} />
            <InfoRow icon={Phone} label="Mobile" value={info.mobile} />
            <InfoRow icon={Briefcase} label="Job" value={info.job} />
            <InfoRow icon={Bookmark} label="Role" value={info.role} />
            <InfoRow icon={IdCard} label="NRC" value={info.nrc} />
            <InfoRow icon={Barcode} label="TPIN" value={info.tpin} />
            <InfoRow icon={Users} label="Employee Id" value={info.employeeId} />
          </div>
          <div className="md:border-l md:border-border md:pl-8">
            <InfoRow icon={Building2} label="Employment" value={info.employment} />
            <InfoRow icon={Calendar} label="DOB" value={info.dob} />
            <InfoRow icon={Wallet} label="Payroll" value={pend(!!(p.salaryTemplate || p.basicSalary || p.grade || p.shifts || p.leaveTypes))} muted />
            <InfoRow icon={FileText} label="Template" value={filled(p.salaryTemplate)} muted={!!p.salaryTemplate} />
            <InfoRow icon={Layers} label="Shift" value={filled(p.shifts)} muted={!!p.shifts} />
            <InfoRow icon={Wallet} label="Basic salary" value={filled(p.basicSalary)} muted={!!p.basicSalary} />
            <InfoRow icon={Plane} label="Leave types" value={filled(p.leaveTypes)} muted={!!p.leaveTypes} />
          </div>
        </div>
      </section>

    </div>
  )
}

// The buttons of the Complete step, drawn in the form's sticky footer (right side, where Next / Save user are): Update user (edit only: back to step 1 to
// change something and save again), Open profile, Back to list.
export function UserWizardCompleteActions({ profileId, onUpdate }: { profileId: number; onUpdate?: () => void }) {
  const outline = 'flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors'
  const solid = 'flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover transition-colors'
  return (
    <>
      <Link to={ROUTES.usersDashboard} className={outline}>
        Back to list
      </Link>
      <Link to={ROUTES.userDetail.replace(':id', String(profileId))} className={onUpdate ? outline : solid}>
        Open profile
      </Link>
      {onUpdate && (
        <button type="button" onClick={onUpdate} className={solid}>
          <Save size={14} /> Update user
        </button>
      )}
    </>
  )
}
