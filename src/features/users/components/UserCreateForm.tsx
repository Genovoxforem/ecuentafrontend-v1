import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, LoaderCircle, UserRound, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell, WizardStepper } from '../../../shared/components/layout/StickyFormShell'
import { deviceRows, saveUserExtras, useUserCommission, type UserEditValues } from '../userEdit.data'
import { blankPending, blankUserValues, COMPLETE_STEP, PAYROLL_STEP, WIZARD_STEPS, type PendingValues } from '../userWizardDraft.data'
import { useCreateUserReal } from '../users.queries'
import { UserWizardComplete, UserWizardCompleteActions, UserWizardSteps } from './UserWizardSteps'

// The classic "New user" wizard (userprofile/list.php?create=1, read 21 Dec 2026): the same five steps and the same fields as Edit user
// (UserWizardSteps), starting from what live starts with (Employee Yes, Internal, supervisor and validators = the signed-in user). Steps 1-3 are
// saved by userprofile/fapi/user.php action=create (TPIN and every device row included); then Service Charge and the photo are saved by their own
// calls, as live does (saveUserExtras). The Payroll step is drawn and can be filled in but is not sent: its API is not connected.

const num = (v: string) => (Number(v) > 0 ? Number(v) : undefined)

export function UserCreateForm() {
  const createUser = useCreateUserReal()
  const [step, setStep] = useState(0)
  const [values, setValues] = useState<UserEditValues>(blankUserValues)
  const [pending, setPending] = useState<PendingValues>(blankPending)
  const [formError, setFormError] = useState('')
  const [extrasNote, setExtrasNote] = useState('')
  const commission = useUserCommission()
  const showServiceCharge = !!commission.data?.installed && Number(commission.data?.apply) === 1
  const serviceCharge = pending.serviceCharge ?? Number(commission.data?.enabled) === 1
  // the create answer: the new id and the login / password the server made (the password is shown once)
  const [created, setCreated] = useState<{ id: number; login: string; password: string } | null>(null)

  const isLastStep = step === PAYROLL_STEP

  function handleSubmit() {
    setFormError('')
    if (!values.firstName.trim() || !values.lastName.trim()) {
      setFormError('First name and last name are required.')
      setStep(0)
      return
    }
    if (!values.job.trim()) {
      setFormError('Designation is required.')
      setStep(0)
      return
    }
    if (!values.email.trim()) {
      setFormError('Email is required.')
      setStep(0)
      return
    }

    const rows = deviceRows(values)
    createUser.mutate(
      {
        firstname: values.firstName,
        lastname: values.lastName,
        email: values.email,
        civilityCode: values.civilityCode || undefined,
        gender: values.gender,
        userMobile: values.mobile,
        employee: values.employee,
        isAdmin: values.admin,
        superAdmin: values.superAdmin,
        login: values.admin ? values.login : '',
        password: values.admin ? values.password : '',
        job: values.job,
        // live: the first complete device row is also device / uid
        deviceId: rows.length ? rows[0].device_id : num(values.deviceId),
        uid: rows.length ? rows[0].uid : values.deviceUid,
        deviceUids: rows,
        // Employee Id is the office fax column; TPIN is tax_id (not office_phone)
        officeFax: values.employeeId,
        taxId: values.taxId,
        address: values.address,
        zip: values.zip,
        town: values.town,
        countryId: num(values.countryId),
        stateId: num(values.stateId),
        supervisorId: num(values.supervisorId),
        expenseValidatorId: num(values.expenseValidatorId),
        holidayValidatorId: num(values.holidayValidatorId),
        isPosUser: values.posUser,
        isKotUser: values.kotUser,
        apiKey: values.admin ? values.apiKey : undefined,
        color: values.color,
        defaultLang: values.defaultLang,
        employeeNrc: values.employeeNrc,
        note: values.note,
        signature: values.signature,
        dateEmployment: values.dateEmployment || undefined,
        dateEmploymentEnd: values.dateEmploymentEnd || undefined,
        dateStartValidity: values.dateStartValidity || undefined,
        dateEndValidity: values.dateEndValidity || undefined,
        birth: values.birth || undefined,
        social: values.social,
      },
      {
        onSuccess: (res) => {
          setCreated({ id: Number(res.id), login: res.login ?? '', password: res.password ?? '' })
          setStep(COMPLETE_STEP)
          void saveUserExtras(Number(res.id), { serviceCharge: showServiceCharge ? serviceCharge : undefined, photo: pending.photo }).then((failed) => {
            if (failed.length) setExtrasNote(`Saved, but ${failed.join('; ')}`)
          })
        },
        onError: (err) => setFormError(err instanceof Error ? err.message : 'Failed to create user.'),
      },
    )
  }

  const button = 'flex items-center gap-1.5 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover transition-colors'
  const primary = 'flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60 transition-colors'
  const fullName = `${values.firstName} ${values.lastName}`.trim()

  return (
    <StickyFormShell
      headerClassName="pt-1.5 pb-2.5"
      header={
        <>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-11 h-10 rounded-xl bg-brand/10 text-brand shrink-0">
                <UserRound size={22} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-text!">New user</h2>
                {/* live wording (21 Dec 2026), the same line as on Edit user */}
                <p className="text-xs text-text-faint">Create an internal user — same fields as the classic user card.</p>
              </div>
            </div>
            <Link to={ROUTES.usersDashboard} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-text hover:bg-surface-hover">
              Back to list
            </Link>
          </div>
          <WizardStepper steps={WIZARD_STEPS} step={step} onStep={setStep} canGoTo={() => !created} />
        </>
      }
      footerLeft={
        created ? undefined : step > 0 ? (
          <button type="button" onClick={() => setStep((s) => s - 1)} className={button}>
            <ChevronLeft size={14} /> Back
          </button>
        ) : (
          <Link to={ROUTES.usersDashboard} className={button}>
            <X size={14} /> Cancel
          </Link>
        )
      }
      footerRight={
        created ? (
          <UserWizardCompleteActions profileId={created.id} />
        ) : isLastStep ? (
          <button type="button" disabled={createUser.isPending} onClick={handleSubmit} className={primary}>
            {createUser.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Create user
          </button>
        ) : (
          <button type="button" onClick={() => setStep((s) => s + 1)} className={primary}>
            Next <ChevronRight size={14} />
          </button>
        )
      }
    >
      <Card className="!h-auto flex-1 min-h-0">
        {created ? (
          <UserWizardComplete
            info={{
              mode: 'create',
              profileId: created.id,
              login: created.login || values.login,
              password: created.password,
              name: fullName,
              email: values.email,
              mobile: values.mobile,
              job: values.job,
              role: values.admin ? 'Admin' : 'Standard',
              nrc: values.employeeNrc,
              employeeId: values.employeeId,
              employment: [values.dateEmployment, values.dateEmploymentEnd].filter(Boolean).join(' — '),
              dob: values.birth,
              tpin: values.taxId,
              pending,
            }}
          />
        ) : (
          <UserWizardSteps
            step={step}
            values={values}
            setValues={setValues}
            pending={{ ...pending, serviceCharge }}
            setPending={setPending}
            avatarName={fullName || 'New user'}
            showServiceCharge={showServiceCharge}
          />
        )}
      </Card>

      {formError && <p className="text-sm text-danger">{formError}</p>}
      {extrasNote && <p className="text-sm text-danger">{extrasNote}</p>}
    </StickyFormShell>
  )
}
