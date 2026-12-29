import { useEffect, useState } from 'react'
import { Plus, Bell, BellOff, Download, Trash2, Loader2, PhoneCall, Database, CloudUpload, Paperclip, FolderOpen, CalendarPlus, History } from 'lucide-react'
import { useUser, useUserDetail } from '../../users.queries'
import { useUserNotes, useSaveUserNotes, useUserDocuments, useUploadUserDocument, useDeleteUserDocument, useUserAgenda, useCreateUserAgendaEvent, useUserNotifications, useAddUserNotification, useDeleteUserNotification } from '../../userDetailTabs.queries'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { Field, inputCls, primaryBtn } from './UserDetailShared'
import { BackendFileLink } from '../../../../shared/components/BackendFileLink'

function ReadOnlyNote({ children }: { children: string }) {
  return <p className="text-xs text-text-faint italic mt-1">{children}</p>
}

// Real via userprofile/api/notes.php.
export function NotesTab({ userId }: { userId: string | undefined }) {
  const { data, isLoading, isError, error, refetch } = useUserNotes(userId)
  const save = useSaveUserNotes(userId)
  const [value, setValue] = useState('')

  useEffect(() => {
    if (data) setValue(data.note)
  }, [data])

  if (isLoading) return <LegacyLoadingCard label="Loading notes…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load notes" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-text!">Notes</h2>
        <p className="text-sm text-text-muted">Private notes about this employee. Remember to save.</p>
      </div>
      <textarea
        value={value}
        disabled={!data.can_edit}
        onChange={(e) => setValue(e.target.value)}
        rows={8}
        placeholder="No note recorded."
        className={`${inputCls} resize-y`}
      />
      {data.can_edit && (
        <button type="button" disabled={save.isPending} onClick={() => save.mutate(value)} className={primaryBtn}>
          {save.isPending && <Loader2 size={13} className="animate-spin" />} Save
        </button>
      )}
      {save.isError && <p className="text-sm text-danger">{save.error instanceof Error ? save.error.message : 'Failed to save note.'}</p>}
      {save.isSuccess && <p className="text-sm text-success-fg">Note saved.</p>}
    </div>
  )
}

// Documents tab laid out as the live user profile (read 21 Dec 2026): an "Upload documents" card (Contracts, ID copies, certificates…) with a
// drag-and-drop box that takes several files, then "Attached files" with the file count. Data and writes: userprofile/fapi/documents.php.
export function DocumentsTab({ userId }: { userId: string | undefined }) {
  const { data, isLoading, isError, error, refetch } = useUserDocuments(userId)
  const upload = useUploadUserDocument(userId)
  const del = useDeleteUserDocument(userId)
  const [dragging, setDragging] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [uploading, setUploading] = useState(0)

  if (isLoading) return <LegacyLoadingCard label="Loading documents…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load documents" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  async function uploadAll(files: FileList | File[] | null | undefined) {
    const list = files ? Array.from(files) : []
    if (list.length === 0) return
    setUploadError('')
    setUploading(list.length)
    try {
      for (const file of list) await upload.mutateAsync(file)
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed.')
    } finally {
      setUploading(0)
    }
  }

  return (
    <div className="space-y-4">
      {data.canEdit && (
        <section className="rounded-xl border border-border bg-surface-alt p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <CloudUpload size={15} className="text-brand" /> Upload documents
          </h3>
          <p className="text-xs text-text-faint">Contracts, ID copies, certificates…</p>
          <label
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              void uploadAll(e.dataTransfer.files)
            }}
            className={`mt-3 flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center ${dragging ? 'border-brand bg-brand/5' : 'border-border hover:border-brand/60'}`}
          >
            {uploading ? <Loader2 size={20} className="animate-spin text-brand" /> : <CloudUpload size={20} className="text-brand" />}
            <span className="text-sm font-semibold text-text!">{uploading ? `Uploading ${uploading} file${uploading === 1 ? '' : 's'}…` : 'Drag & drop files here, or click to upload'}</span>
            <span className="text-xs text-text-faint">You can pick several files at once.</span>
            <input
              type="file"
              multiple
              className="sr-only"
              aria-label="Upload documents"
              disabled={uploading > 0}
              onChange={(e) => {
                void uploadAll(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
          {uploadError && <p className="mt-2 text-sm text-danger">{uploadError}</p>}
        </section>
      )}

      <section className="rounded-xl border border-border bg-surface-alt p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <Paperclip size={15} className="text-brand" /> Attached files
          </h3>
          <span className="rounded-full bg-surface-hover px-2.5 py-0.5 text-xs font-semibold text-text-muted">
            {data.documents.length} {data.documents.length === 1 ? 'file' : 'files'}
          </span>
        </div>
        {data.documents.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-text-faint">
              <FolderOpen size={18} />
            </span>
            <p className="text-sm font-semibold text-text!">No documents attached</p>
            <p className="text-xs text-text-faint">Uploaded files will appear here.</p>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {data.documents.map((d) => (
              <li key={d.name} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate text-text!">{d.name}</span>
                <span className="flex shrink-0 items-center gap-3 text-xs text-text-muted">
                  <span>{d.size}</span>
                  <span className="whitespace-nowrap">{d.date}</span>
                  <BackendFileLink href={d.downloadUrl} target="_blank" rel="noreferrer" title="Download" className="text-text-faint hover:text-brand">
                    <Download size={14} />
                  </BackendFileLink>
                  {data.canEdit && (
                    <button type="button" title="Delete" onClick={() => del.mutate(d.name)} disabled={del.isPending} className="text-text-faint hover:text-danger">
                      <Trash2 size={14} />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

// "YYYY-MM-DD HH:MM:SS" (or ISO) -> the day it falls on, for grouping the Recent activity list by date
function agendaDay(raw: string): Date | null {
  if (!raw) return null
  const d = new Date(raw.replace(' ', 'T'))
  return isNaN(d.getTime()) ? null : d
}

// Agenda tab laid out as the live user profile (read 21 Dec 2026): "Quick add / Create an agenda event" (Title, Start date + time, End date + time,
// Notes, "Add event") beside "Recent activity" with the event count, grouped by day. userprofile/fapi/agenda.php lists and creates; it has no delete
// action, so the live red delete button on each event is not offered. Live prints these days with day and month swapped (BUG-181); here they are the
// real dates of the events.
export function AgendaTab({ userId, canEdit }: { userId: string | undefined; canEdit: boolean }) {
  const { data: events, isLoading, isError, error, refetch } = useUserAgenda(userId)
  const create = useCreateUserAgendaEvent(userId)
  const empty = { label: '', startDate: '', startTime: '', endDate: '', endTime: '', note: '' }
  const [form, setForm] = useState(empty)

  if (isLoading) return <LegacyLoadingCard label="Loading agenda…" />
  if (isError || !events) return <LegacyErrorCard title="Couldn't load agenda" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const at = (date: string, time: string) => (date ? `${date}T${time || '00:00'}` : '')
  const days = new Map<string, { day: Date | null; rows: typeof events }>()
  for (const e of events) {
    const d = agendaDay(e.dateRaw)
    const key = d ? d.toDateString() : e.date || 'Unknown'
    if (!days.has(key)) days.set(key, { day: d, rows: [] })
    days.get(key)!.rows.push(e)
  }
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(240px,0.35fr)_1fr] items-start">
      {canEdit && (
        <section className="rounded-xl border border-border bg-surface-alt p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <CalendarPlus size={15} className="text-brand" /> Quick add
          </h3>
          <p className="text-xs text-text-faint">Create an agenda event</p>
          <div className="mt-3 space-y-3 text-xs text-text-faint">
            <label className="block">
              Title
              <input value={form.label} onChange={set('label')} className={`${inputCls} mt-1`} />
            </label>
            <div>
              Start
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input type="date" aria-label="Start date" value={form.startDate} onChange={set('startDate')} className={inputCls} />
                <input type="time" aria-label="Start time" value={form.startTime} onChange={set('startTime')} className={inputCls} />
              </div>
            </div>
            <div>
              End
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input type="date" aria-label="End date" value={form.endDate} onChange={set('endDate')} className={inputCls} />
                <input type="time" aria-label="End time" value={form.endTime} onChange={set('endTime')} className={inputCls} />
              </div>
            </div>
            <label className="block">
              Notes
              <textarea rows={3} value={form.note} onChange={set('note')} className={`${inputCls} mt-1 resize-y`} />
            </label>
            <button
              type="button"
              disabled={create.isPending || !form.label || !form.startDate}
              onClick={() =>
                create.mutate(
                  { label: form.label, date: at(form.startDate, form.startTime), date_end: at(form.endDate, form.endTime), note: form.note },
                  { onSuccess: () => setForm(empty) },
                )
              }
              className={`${primaryBtn} w-full justify-center`}
            >
              {create.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Add event
            </button>
            {create.isError && <p className="text-sm text-danger">{create.error instanceof Error ? create.error.message : 'Failed to create event.'}</p>}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-border bg-surface-alt p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <History size={15} className="text-brand" /> Recent activity
          </h3>
          <span className="rounded-full bg-brand/10 px-2.5 py-0.5 text-xs font-semibold text-brand">
            {events.length} {events.length === 1 ? 'event' : 'events'}
          </span>
        </div>
        {events.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-faint">No events recorded.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {Array.from(days.entries()).map(([key, { day, rows }]) => (
              <div key={key} className="grid grid-cols-[4.5rem_1fr] gap-3 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="text-center">
                  {day ? (
                    <>
                      <p className="text-[11px] font-semibold uppercase text-brand">{day.toLocaleDateString('en-US', { weekday: 'short' })}</p>
                      <p className="text-xl font-bold leading-tight text-text!">{day.getDate()}</p>
                      <p className="text-[11px] text-text-faint">{day.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</p>
                    </>
                  ) : (
                    <p className="text-xs text-text-faint">{key}</p>
                  )}
                  <span className="mt-1 inline-block rounded-full bg-surface-hover px-2 text-[11px] text-text-muted">{rows.length}</span>
                </div>
                <ul className="divide-y divide-border">
                  {rows.map((e) => (
                    <li key={e.id} className="py-2">
                      <p className="text-sm font-semibold text-text!">{e.label}</p>
                      {e.note && <p className="text-xs text-text-faint line-clamp-2">{e.note}</p>}
                      <p className="text-[11px] text-text-faint">
                        {e.date}
                        {e.percent >= 0 && <span> · {e.percent}%</span>}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

// Notifications tab laid out as the live user profile (read 21 Dec 2026): "Auto notifications / E-mails this user receives automatically when
// business events happen" with the active count, "Add an event" picker + Add, and the subscriptions. Data and writes: userprofile/fapi/notify.php.
export function NotificationsTab({ userId }: { userId: string | undefined }) {
  const { data, isLoading, isError, error, refetch } = useUserNotifications(userId)
  const add = useAddUserNotification(userId)
  const del = useDeleteUserNotification(userId)
  const [selected, setSelected] = useState<number | ''>('')

  if (isLoading) return <LegacyLoadingCard label="Loading notifications…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load notifications" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  return (
    <section className="rounded-xl border border-border bg-surface-alt p-5 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
            <Bell size={15} className="text-brand" /> Auto notifications
          </h3>
          <p className="text-xs text-text-faint">E-mails this user receives automatically when business events happen</p>
        </div>
        <span className="shrink-0 rounded-full bg-surface-hover px-2.5 py-0.5 text-xs font-semibold text-text-muted">{data.assigned.length} active</span>
      </div>

      {data.canEdit && (
        <div className="mt-3">
          <label className="text-xs text-text-faint" htmlFor="notify-add">
            Add an event
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <select id="notify-add" value={selected} onChange={(e) => setSelected(e.target.value ? Number(e.target.value) : '')} className={`${inputCls} flex-1 min-w-48`}>
              <option value="">—</option>
              {data.available.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selected || add.isPending}
              onClick={() => {
                if (selected) add.mutate(selected, { onSuccess: () => setSelected('') })
              }}
              className={primaryBtn}
            >
              {add.isPending ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Add
            </button>
          </div>
          {add.isError && <p className="mt-1 text-sm text-danger">{add.error instanceof Error ? add.error.message : 'Failed to add.'}</p>}
        </div>
      )}

      {data.assigned.length === 0 ? (
        <div className="flex flex-col items-center gap-1 py-6 text-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-text-faint">
            <BellOff size={18} />
          </span>
          <p className="text-sm font-semibold text-text!">No automatic notifications</p>
          <p className="text-xs text-text-faint">Pick an event above to e-mail this user when it happens.</p>
        </div>
      ) : (
        <ul className="mt-3 space-y-1">
          {data.assigned.map((a) => (
            <li key={a.id} className="flex items-center justify-between rounded-md border border-border px-3 py-1.5">
              <span className="text-text!">{a.label}</span>
              {data.canEdit && (
                <button type="button" title="Remove" onClick={() => del.mutate(a.id)} disabled={del.isPending} className="text-text-faint hover:text-danger">
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function LdapTab({ user }: { user: NonNullable<ReturnType<typeof useUser>['user']> }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <Database size={16} className="text-brand" />
        <h3 className="font-semibold text-text!">LDAP Account</h3>
      </div>
      <div className="rounded-lg border border-border p-4 space-y-3 text-sm">
        <Field label="Username" value={user.login} />
        <Field label="Email Address" value={user.email} />
        <ReadOnlyNote>LDAP connection and synchronization controls are not exposed by the current user-profile API.</ReadOnlyNote>
      </div>
    </div>
  )
}

export function ClickToDialTab({ user, detail }: { user: NonNullable<ReturnType<typeof useUser>['user']>; detail: ReturnType<typeof useUserDetail>['detail'] }) {
  const phone = detail?.mobile || user.phone
  const officePhone = detail?.officePhone || ''

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <PhoneCall size={16} className="text-brand" />
        <h3 className="font-semibold text-text!">Click To Dial</h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[['Mobile', phone], ['Office Phone', officePhone]].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border p-4">
            <p className="text-xs text-text-faint">{label}</p>
            {value ? (
              <a href={`tel:${value}`} className="mt-1 inline-flex items-center gap-1.5 text-sm text-brand hover:underline">
                <PhoneCall size={14} /> {value}
              </a>
            ) : <p className="mt-1 text-sm text-text-faint">No phone number recorded.</p>}
          </div>
        ))}
      </div>
    </div>
  )
}
