import { useEffect, useState } from 'react'
import { List, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../../shared/components/ConfirmDialog'
import { LegacyErrorCard, LegacyLoadingCard } from '../../../products/components/LegacyReportStates'
import { useDeleteSenderProfile, useSaveSenderProfile, useSenderProfileForm, useSenderProfiles, type SenderProfileInput } from '../../emails/emails.queries'
import type { SenderProfileRow } from '../../emails/senderProfilesParser'

const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const selectCls = inputCls + ' appearance-none'
const filterInputCls = 'h-7 px-2.5 rounded-md border border-input-border bg-input-bg text-text text-xs outline-none focus:ring-2 focus:ring-brand/30'
const filterSelectCls = filterInputCls + ' appearance-none'

const PROFILE_COLUMNS = [
  { key: 'environment', label: 'Environment' },
  { key: 'label', label: 'Label' },
  { key: 'email', label: 'Email' },
  { key: 'user', label: 'User' },
  { key: 'position', label: 'Position' },
  { key: 'creationDate', label: 'Creation Date' },
  { key: 'modificationDate', label: 'Modification Date' },
  { key: 'status', label: 'Status' },
] as const
type ProfileColumnKey = (typeof PROFILE_COLUMNS)[number]['key']
type VisibleProfileColumns = Record<ProfileColumnKey, boolean>

const INITIAL_VISIBLE_COLUMNS: VisibleProfileColumns = {
  environment: false,
  label: true,
  email: true,
  user: false,
  position: true,
  creationDate: false,
  modificationDate: false,
  status: true,
}

function ProfileForm({ target, onDone }: { target: string; onDone: () => void }) {
  const isNew = target === 'new'
  const { data, isLoading, isError, error, refetch } = useSenderProfileForm(target)
  const save = useSaveSenderProfile()
  const [form, setForm] = useState<SenderProfileInput>({ label: '', email: '', signature: '', user: '-1', position: '', active: '1' })
  const [missing, setMissing] = useState('')

  useEffect(() => {
    if (data) setForm({ label: data.label, email: data.email, signature: data.signature, user: data.user, position: data.position, active: data.active })
  }, [data])

  if (isLoading) return <LegacyLoadingCard label="Loading form…" />
  if (isError || !data) {
    return <LegacyErrorCard title="Couldn't load the sender profile form" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
  }

  const set = <K extends keyof SenderProfileInput>(key: K, value: SenderProfileInput[K]) => setForm((cur) => ({ ...cur, [key]: value }))

  function submit() {
    if (!form.label.trim()) return setMissing('Label is required.')
    setMissing('')
    save.mutate({ ...form, id: isNew ? null : target }, { onSuccess: onDone })
  }

  return (
    <Card className="!h-auto">
      <h3 className="text-base font-semibold text-text! mb-3">{isNew ? 'New sender profile' : 'Modify sender profile'}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
        <div>
          <label className="block text-xs text-text-faint mb-1">Label *</label>
          <input value={form.label} onChange={(e) => set('label', e.target.value)} className={inputCls + ' w-full'} />
        </div>
        <div>
          <label className="block text-xs text-text-faint mb-1">Email</label>
          <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} className={inputCls + ' w-full'} />
        </div>
        <div>
          <label className="block text-xs text-text-faint mb-1">Position</label>
          <input value={form.position} onChange={(e) => set('position', e.target.value)} inputMode="numeric" className={inputCls + ' w-full'} />
        </div>
        <div>
          <label className="block text-xs text-text-faint mb-1">User</label>
          <select value={form.user} onChange={(e) => set('user', e.target.value)} className={selectCls + ' w-full'}>
            {data.userOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-text-faint mb-1">Status</label>
          <select value={form.active} onChange={(e) => set('active', e.target.value)} className={selectCls + ' w-full'}>
            {data.activeOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mb-3">
        <label className="block text-xs text-text-faint mb-1">Signature</label>
        <textarea value={form.signature} onChange={(e) => set('signature', e.target.value)} rows={4} className={inputCls + ' w-full h-auto py-2'} />
      </div>
      {(missing || save.isError) && (
        <p role="alert" className="text-sm font-medium text-danger mb-2">
          {missing || (save.error instanceof Error ? save.error.message : 'The sender profile could not be saved.')}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={submit} disabled={save.isPending} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
          {save.isPending && <Loader2 size={14} className="animate-spin" />} Save
        </button>
        <button type="button" onClick={onDone} disabled={save.isPending} className="rounded-lg border border-input-border px-4 py-2 text-sm font-medium text-text hover:bg-surface-alt disabled:opacity-60">
          Cancel
        </button>
      </div>
    </Card>
  )
}

function ProfileRowView({
  row,
  visibleColumns,
  columnCount,
  onEdit,
}: {
  row: SenderProfileRow
  visibleColumns: VisibleProfileColumns
  columnCount: number
  onEdit: () => void
}) {
  const remove = useDeleteSenderProfile()
  const confirm = useConfirm()

  async function handleDelete() {
    if (!(await confirm({ title: 'Delete sender profile?', message: `Delete the sender profile "${row.label}"?`, confirmLabel: 'Delete' }))) return
    remove.mutate(row.id)
  }

  return (
    <>
      <tr className="border-b border-border last:border-0">
        {visibleColumns.environment && <td className="whitespace-nowrap px-2 py-1.5 text-xs text-text-muted">{row.environment}</td>}
        {visibleColumns.label && <td className="px-2 py-1.5 text-xs text-text!">{row.label}</td>}
        {visibleColumns.email && <td className="break-all px-2 py-1.5 text-xs text-text-muted">{row.email}</td>}
        {visibleColumns.user && <td className="whitespace-nowrap px-2 py-1.5 text-xs text-text-muted">{row.user}</td>}
        {visibleColumns.position && <td className="px-2 py-1.5 text-xs text-text-muted">{row.position}</td>}
        {visibleColumns.creationDate && <td className="whitespace-nowrap px-2 py-1.5 text-xs text-text-muted">{row.creationDate}</td>}
        {visibleColumns.modificationDate && <td className="whitespace-nowrap px-2 py-1.5 text-xs text-text-muted">{row.modificationDate}</td>}
        {visibleColumns.status && (
          <td className="whitespace-nowrap px-2 py-1.5">
            <span className={`rounded px-2 py-0.5 text-[10px] font-medium ${row.active ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>
              {row.active ? 'Enabled' : 'Disabled'}
            </span>
          </td>
        )}
        <td className="py-1.5 px-2">
          <div className="flex items-center gap-1 justify-end">
            <button type="button" title="Edit" disabled={remove.isPending} onClick={onEdit} className="p-1 rounded text-brand hover:bg-surface-alt disabled:opacity-50">
              <Pencil size={14} />
            </button>
            <button type="button" title="Delete" disabled={remove.isPending} onClick={handleDelete} className="p-1 rounded text-brand hover:bg-surface-alt disabled:opacity-50">
              {remove.isPending ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            </button>
          </div>
        </td>
      </tr>
      {remove.isError && (
        <tr>
          <td colSpan={columnCount} className="px-4 pb-2 text-sm text-danger-fg" role="alert">
            {remove.error instanceof Error ? remove.error.message : 'The sender profile could not be deleted.'}
          </td>
        </tr>
      )}
    </>
  )
}

// Emails setup > Emails sender profiles (admin/mails_senderprofile_list.php).
export function SenderProfilesTab() {
  const { data, isLoading, isError, error, refetch } = useSenderProfiles()
  // `null` = closed, 'new' = create form, otherwise the id being edited.
  const [target, setTarget] = useState<string | null>(null)
  const [draftFilters, setDraftFilters] = useState({ label: '', email: '', position: '', status: '' })
  const [filters, setFilters] = useState(draftFilters)
  const [visibleColumns, setVisibleColumns] = useState<VisibleProfileColumns>(INITIAL_VISIBLE_COLUMNS)
  const [columnMenuOpen, setColumnMenuOpen] = useState(false)

  const filteredRows = (data?.rows ?? []).filter((row) =>
    row.label.toLowerCase().includes(filters.label.trim().toLowerCase()) &&
    row.email.toLowerCase().includes(filters.email.trim().toLowerCase()) &&
    row.position.toLowerCase().includes(filters.position.trim().toLowerCase()) &&
    (!filters.status || (row.active ? '1' : '0') === filters.status),
  )
  const visibleColumnCount = PROFILE_COLUMNS.filter(({ key }) => visibleColumns[key]).length
  const filterCells = PROFILE_COLUMNS.filter(({ key }) => visibleColumns[key]).map(({ key, label }) => {
    if (key === 'label' || key === 'email' || key === 'position') {
      return (
        <th key={key} className="p-1.5">
          <input
            aria-label={`Filter by ${label.toLowerCase()}`}
            value={draftFilters[key]}
            onChange={(event) => setDraftFilters((current) => ({ ...current, [key]: event.target.value }))}
            className={filterInputCls + ' w-full'}
          />
        </th>
      )
    }
    if (key === 'status') {
      return (
        <th key={key} className="p-1.5">
          <select
            aria-label="Filter by status"
            value={draftFilters.status}
            onChange={(event) => setDraftFilters((current) => ({ ...current, status: event.target.value }))}
            className={filterSelectCls + ' w-full'}
          >
            <option value="">Select Status</option>
            <option value="1">Enabled</option>
            <option value="0">Disabled</option>
          </select>
        </th>
      )
    }
    return <th key={key} className="p-1.5" />
  })

  function clearFilters() {
    const empty = { label: '', email: '', position: '', status: '' }
    setDraftFilters(empty)
    setFilters(empty)
  }

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setTarget('new')}
          disabled={target === 'new'}
          className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-brand hover:bg-surface-alt disabled:opacity-60"
        >
          <Plus size={13} /> New
        </button>
      </div>

      {target !== null && <ProfileForm key={target} target={target} onDone={() => setTarget(null)} />}

      {isLoading ? (
        <LegacyLoadingCard label="Loading sender profiles…" />
      ) : isError || !data ? (
        <LegacyErrorCard title="Couldn't load the sender profiles" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
      ) : (
        <Card className="!h-auto !p-0 !rounded-none !border-0 !bg-transparent overflow-x-auto md:overflow-visible">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border">
                {filterCells}
                <th className="w-20 p-1.5">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      aria-label="Search sender profiles"
                      title="Search"
                      onClick={() => setFilters(draftFilters)}
                      className="flex h-7 w-7 items-center justify-center rounded border border-input-border bg-surface text-text-muted hover:bg-surface-alt hover:text-brand"
                    >
                      <Search size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label="Clear sender profile filters"
                      title="Clear"
                      onClick={clearFilters}
                      className="flex h-7 w-7 items-center justify-center rounded border border-input-border bg-surface text-text-muted hover:bg-surface-alt hover:text-brand"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </th>
              </tr>
              <tr className="border-b border-border text-left text-[11px] text-slate-700">
                {PROFILE_COLUMNS.filter(({ key }) => visibleColumns[key]).map(({ key, label }) => (
                  <th key={key} className="bg-slate-100 px-2 py-1.5 font-medium">
                    {label}
                  </th>
                ))}
                <th className="w-20 bg-slate-100 px-2 py-1.5 font-medium">
                  <div className="relative flex justify-end">
                    <button
                      type="button"
                      aria-label="Show or hide columns"
                      aria-expanded={columnMenuOpen}
                      onClick={() => setColumnMenuOpen((open) => !open)}
                      className="flex h-7 w-8 items-center justify-center rounded bg-surface-alt text-text hover:bg-surface-hover"
                    >
                      <List size={16} />
                    </button>
                    {columnMenuOpen && (
                      <div role="group" aria-label="Visible sender profile columns" className="absolute right-0 top-full z-30 mt-1 w-44 rounded-md border border-border bg-surface-alt p-2 text-left text-text shadow-xl">
                        {PROFILE_COLUMNS.map(({ key, label }) => (
                          <label key={key} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-sm hover:bg-surface-hover">
                            <input
                              type="checkbox"
                              checked={visibleColumns[key]}
                              onChange={(event) => setVisibleColumns((current) => ({ ...current, [key]: event.target.checked }))}
                              className="accent-brand"
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={visibleColumnCount + 1} className="py-4 px-2 text-text-faint italic">
                    {data.rows.length === 0 ? 'No sender profiles.' : 'No sender profiles match these filters.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <ProfileRowView
                    key={row.id}
                    row={row}
                    visibleColumns={visibleColumns}
                    columnCount={visibleColumnCount + 1}
                    onEdit={() => setTarget(row.id)}
                  />
                ))
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
