import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, LoaderCircle, UserPen, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell, WizardStepper } from '../../../shared/components/layout/StickyFormShell'
import { saveUserExtras, toEditValues, useEditableUser, useUpdateUser, useUserCommission, userPhotoUrl, type EditableUser, type UserEditValues } from '../userEdit.data'
import { blankPending, COMPLETE_STEP, PAYROLL_STEP, WIZARD_STEPS, type PendingValues } from '../userWizardDraft.data'
import { UserWizardComplete, UserWizardCompleteActions, UserWizardSteps } from './UserWizardSteps'

// The classic "Edit user" wizard (userprofile/list.php?edit=, read 21 Dec 2026): fields, labels and order follow the live page, and are the same
// fields as New user (UserWizardSteps). Steps 1-3 are saved by userprofile/fapi/user.php (TPIN and every device row included); Service Charge and the
// photo are saved after it by their own calls, as live does. The Payroll step is drawn and can be filled in but is not sent: its API is not connected.

function EditWizard({ userId, user }: { userId: string; user: EditableUser }) {
  const update = useUpdateUser(userId)
  const [step, setStep] = useState(0)
  const [values, setValues] = useState<UserEditValues>(() => toEditValues(user))
  const [pending, setPending] = useState<PendingValues>(blankPending)
  const [error, setError] = useState('')
  const [extrasNote, setExtrasNote] = useState('')
  const [done, setDone] = useState(false)
  const commission = useUserCommission(userId)
  const showServiceCharge = !!commission.data?.installed && Number(commission.data?.apply) === 1
  const serviceCharge = pending.serviceCharge ?? Number(commission.data?.enabled) === 1

  const isLast = step === PAYROLL_STEP
  const profile = ROUTES.userDetail.replace(':id', userId)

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
        onSuccess: () => {
          setDone(true)
          setStep(COMPLETE_STEP)
          setExtrasNote('')
          void saveUserExtras(Number(userId), { serviceCharge: showServiceCharge ? serviceCharge : undefined, photo: pending.photo, deletePhoto: pending.deletePhoto }).then((failed) => {
            if (failed.length) setExtrasNote(`Saved, but ${failed.join('; ')}`)
            setPending((prev) => ({ ...prev, photo: null, deletePhoto: false }))
          })
        },
        onError: (e) => setError(e instanceof Error ? e.message : 'Save failed'),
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
                <UserPen size={22} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-text!">Edit user</h2>
                {/* live wording, also on the edit page (21 Dec 2026) */}
                <p className="text-xs text-text-faint">Create an internal user — same fields as the classic user card.</p>
              </div>
            </div>
            <Link to={ROUTES.usersDashboard} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-text hover:bg-surface-hover">
              <ArrowLeft size={14} /> Back to list
            </Link>
          </div>
          <WizardStepper steps={WIZARD_STEPS} step={step} onStep={setStep} canGoTo={() => !done} />
        </>
      }
      footerLeft={
        done ? undefined : step > 0 ? (
          <button type="button" onClick={() => setStep((s) => s - 1)} className={button}>
            <ChevronLeft size={14} /> Back
          </button>
        ) : (
          <Link to={profile} className={button}>
            <X size={14} /> Cancel
          </Link>
        )
      }
      footerRight={
        done ? (
          <UserWizardCompleteActions
            profileId={Number(userId)}
            onUpdate={() => {
              setDone(false)
              setStep(0)
            }}
          />
        ) : isLast ? (
          <button type="button" disabled={update.isPending} onClick={save} className={primary}>
            {update.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Save user
          </button>
        ) : (
          <button type="button" onClick={() => setStep((s) => s + 1)} className={primary}>
            Next <ChevronRight size={14} />
          </button>
        )
      }
    >
      <Card className="!h-auto flex-1 min-h-0">
        {step === COMPLETE_STEP ? (
          <UserWizardComplete
            info={{
              mode: 'edit',
              profileId: Number(userId),
              login: values.login,
              password: '',
              passwordChanged: !!values.password,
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
            avatarName={fullName || user.login}
            showServiceCharge={showServiceCharge}
            photoUrl={userPhotoUrl(user)}
            currentState={user.state_id ? { id: String(user.state_id), label: user.state_label ?? String(user.state_id) } : undefined}
          />
        )}
      </Card>

      {error && <p className="text-sm text-danger">{error}</p>}
      {extrasNote && <p className="text-sm text-danger">{extrasNote}</p>}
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
