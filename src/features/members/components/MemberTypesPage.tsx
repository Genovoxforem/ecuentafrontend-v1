import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { MemberTableList } from './MemberTableList'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { memberTypesTable, type MemberTypeRow } from '../membersApi.data'
import {
  EMPTY_MEMBER_TYPE,
  MEMBER_TYPE_NATURES,
  MEMBER_TYPE_UNITS,
  useCreateMemberType,
  useDeleteMemberType,
  useMemberTypes,
  useUpdateMemberType,
  type MemberTypeInput,
} from '../memberForms.data'

const inputOf = (t: MemberTypeRow): MemberTypeInput => ({
  label: t.label,
  status: t.status,
  morphy: t.morphy,
  subscription: t.subscription,
  vote: t.vote,
  durationValue: t.durationValue,
  durationUnit: t.durationUnit,
  comment: t.comment,
  mailValid: t.mailValid,
})

// The classic "New member type" / edit form (adherents/type.php?action=create / ?rowid=N&action=edit).
function TypeForm({ title, initial, saving, error, submitLabel, onSubmit, onCancel, extra }: {
  title: string
  initial: MemberTypeInput
  saving: boolean
  error: unknown
  submitLabel: string
  onSubmit: (v: MemberTypeInput) => void
  onCancel: () => void
  extra?: React.ReactNode
}) {
  const [form, setForm] = useState<MemberTypeInput>(initial)
  const set = <K extends keyof MemberTypeInput>(k: K, v: MemberTypeInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  return (
    <Card className="!h-auto">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit(form)
        }}
        className="space-y-4"
      >
        <h3 className="text-sm font-semibold text-text!">{title}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Label" required>
            <input className={inputClasses} value={form.label} onChange={(e) => set('label', e.target.value)} />
          </Field>
          <Field label="Status">
            <select className={inputClasses} value={form.status} onChange={(e) => set('status', e.target.value as MemberTypeInput['status'])}>
              <option value="0">Closed</option>
              <option value="1">Open</option>
            </select>
          </Field>
          <Field label="Nature of members">
            <select className={inputClasses} value={form.morphy} onChange={(e) => set('morphy', e.target.value as MemberTypeInput['morphy'])}>
              {MEMBER_TYPE_NATURES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Subscription required">
            <select className={inputClasses} value={form.subscription} onChange={(e) => set('subscription', e.target.value as MemberTypeInput['subscription'])}>
              <option value="1">Yes</option>
              <option value="0">No</option>
            </select>
          </Field>
          <Field label="Vote allowed">
            <select className={inputClasses} value={form.vote} onChange={(e) => set('vote', e.target.value as MemberTypeInput['vote'])}>
              <option value="1">Yes</option>
              <option value="0">No</option>
            </select>
          </Field>
          <Field label="Duration">
            <div className="flex gap-2">
              <input className={inputClasses} inputMode="numeric" value={form.durationValue} onChange={(e) => set('durationValue', e.target.value)} />
              <select className={inputClasses} value={form.durationUnit} onChange={(e) => set('durationUnit', e.target.value)}>
                {MEMBER_TYPE_UNITS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </Field>
          <Field label="Description">
            <textarea className={inputClasses} rows={3} value={form.comment} onChange={(e) => set('comment', e.target.value)} />
          </Field>
          <Field label="Welcome email">
            <textarea className={inputClasses} rows={3} value={form.mailValid} onChange={(e) => set('mailValid', e.target.value)} />
          </Field>
        </div>
        {Boolean(error) && <p className="text-sm text-danger whitespace-pre-line">{error instanceof Error ? error.message : 'The member type was not saved.'}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={saving} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
            {saving ? 'Saving…' : submitLabel}
          </button>
          <button type="button" onClick={onCancel} className="rounded-lg border border-border px-4 py-2 text-sm text-text">
            Cancel
          </button>
          {extra}
        </div>
      </form>
    </Card>
  )
}

// "Members types" (classic adherents/type.php) on adherents/fapi/types.php: the list, New member type, and the edit / delete of a type opened from
// its Ref. (M-3). A type that still has members cannot be deleted (409 from the backend, shown as it says).
export function MemberTypesPage() {
  const { data, isLoading, isError, error, refetch } = useMemberTypes()
  const create = useCreateMemberType()
  const update = useUpdateMemberType()
  const remove = useDeleteMemberType()
  const confirm = useConfirm()
  const [params, setParams] = useSearchParams()
  // ?new=1: the classic menu "New" (adherents/type.php?action=create) opens the new member type form straight away.
  const [open, setOpen] = useState(() => params.get('new') === '1')
  const editId = params.get('edit')
  const editing = editId ? data?.find((t) => t.id === editId) : undefined
  const closeEdit = () => {
    update.reset()
    remove.reset()
    setParams((p) => {
      p.delete('edit')
      return p
    })
  }

  return (
    <div className="space-y-4">
      <InBanner>
        <button
          type="button"
          onClick={() => {
            closeEdit()
            setOpen((o) => !o)
          }}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <Plus size={14} /> New member type
        </button>
      </InBanner>

      {open && !editing && (
        <TypeForm
          title="New member type"
          initial={EMPTY_MEMBER_TYPE}
          saving={create.isPending}
          error={create.error}
          submitLabel="Add"
          onSubmit={(v) => create.mutate(v, { onSuccess: () => setOpen(false) })}
          onCancel={() => {
            setOpen(false)
            create.reset()
          }}
        />
      )}

      {editing && (
        <TypeForm
          key={editing.id}
          title={`Member type ${editing.id} - ${editing.label}`}
          initial={inputOf(editing)}
          saving={update.isPending}
          error={update.error ?? remove.error}
          submitLabel="Save"
          onSubmit={(v) => update.mutate({ id: editing.id, before: inputOf(editing), after: v }, { onSuccess: closeEdit })}
          onCancel={closeEdit}
          extra={
            <button
              type="button"
              disabled={remove.isPending}
              onClick={async () => {
                if (await confirm({ title: 'Delete member type', message: `Delete the member type "${editing.label}"?`, confirmLabel: 'Delete' })) remove.mutate(editing.id, { onSuccess: closeEdit })
              }}
              className="ml-auto rounded-lg border border-danger/50 px-4 py-2 text-sm text-danger disabled:opacity-60"
            >
              {remove.isPending ? 'Deleting…' : 'Delete'}
            </button>
          }
        />
      )}
      {editId && data && !editing && <LegacyErrorCard title="Member type not found" message={`No member type has the id ${editId}.`} onRetry={closeEdit} />}

      {isLoading && <LegacyLoadingCard label="Loading member types…" />}
      {isError && <LegacyErrorCard title="Couldn't load member types" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {data && <MemberTableList table={memberTypesTable(data)} exportTitle="Members types" />}
    </div>
  )
}
