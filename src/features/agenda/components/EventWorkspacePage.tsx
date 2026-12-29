import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, Check, Eraser, FileSpreadsheet, Filter, Layers, LoaderCircle, Plus, Trash2, Users, X } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { ACWS_BTN, ACWS_CONTROL, ACWS_PRIMARY, ACWS_TONE } from '../../zra/acwsStyles'
import { ROUTES } from '../../../routes'
import { saveBlob } from '../../../utils/download'
import { useAuth } from '../../auth/AuthContext'
import { useProjectsList } from '../../projects/projects.queries'
import { useContactsByCompany, useCreateEvent } from '../calendarApi.queries'
import {
  apiUser,
  DEFAULT_TYPE,
  EMPTY_LIST_FILTERS,
  FORM_STATUSES,
  LIST_LIMITS,
  LIST_STATUSES,
  LIST_TYPES_EXTRA,
  LIVE_TYPES,
  listCsv,
  matchesListFilters,
  quarterHour,
  WHOSE,
  wsDateTime,
  wsStatus,
  wsWhen,
  useWorkspaceEvents,
  useWorkspaceLookups,
  type ListFilters,
  type WsEvent,
} from '../eventWorkspace.data'
import { EventDetailModal } from './EventDetailModal'

export type WorkspaceTab = 'recent' | 'list' | 'new'

const AGENDA = ROUTES.agenda
const NO_MASS = 'Not available: comm/fapi/calendar.php has no status-change or delete action'
const NO_GROUP = 'Not available: comm/fapi/calendar.php action=list has no user-group filter'
const NO_CLASSIC = 'Classic page only (no React page or key API yet)'

function StatusBadge({ p }: { p: number }) {
  const s = wsStatus(p)
  const tone = s.tone === 'neutral' ? 'bg-surface-hover text-text-muted' : ACWS_TONE[s.tone]
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>{s.text}</span>
}

function Field({ label, span, children }: { label: string; span?: 2 | 'all'; children: ReactNode }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${span === 2 ? 'sm:col-span-2' : span === 'all' ? 'col-span-full' : ''}`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</span>
      {children}
    </label>
  )
}

function FormField({ label, span, hidden, children }: { label: string; span?: 2 | 'all'; hidden?: boolean; children: ReactNode }) {
  if (hidden) return null
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${span === 2 ? 'sm:col-span-2' : span === 'all' ? 'col-span-full' : ''}`}>
      <span className="text-sm font-medium text-text">{label}</span>
      {children}
    </label>
  )
}

// Live's tab row: Recent events, All events, My to do, My done, New event, then Calendar, Per user and Per type. Per user / Per type open
// the classic peruser.php / pertype.php pages, which have no React page or key API, so they are shown but disabled.
function WorkspaceNav({ active }: { active: string }) {
  const tabs = [
    { k: 'recent', l: 'Recent events', to: `${AGENDA}?view=recent` },
    { k: 'list', l: 'All events', to: `${AGENDA}?view=list` },
    { k: 'list-todo', l: 'My to do', to: `${AGENDA}?view=list&status=todo&scope=mine` },
    { k: 'list-done', l: 'My done', to: `${AGENDA}?view=list&status=done&scope=mine` },
    { k: 'new', l: 'New event', to: `${AGENDA}?new=1` },
  ]
  const cls = (on: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`
  return (
    <nav role="tablist" aria-label="Event workspace" className="flex flex-wrap items-center gap-1 self-start rounded-lg border border-border bg-surface p-1">
      {tabs.map((t) => (
        <Link key={t.k} to={t.to} role="tab" aria-current={t.k === active ? 'page' : undefined} className={cls(t.k === active)}>
          {t.l}
        </Link>
      ))}
      <Link to={`${AGENDA}?view=calendar`} role="tab" className={cls(false)}>
        <CalendarDays size={14} /> Calendar
      </Link>
      <span role="tab" aria-disabled="true" title={NO_CLASSIC} className={`${cls(false)} cursor-not-allowed opacity-50`}>
        <Users size={14} /> Per user
      </span>
      <span role="tab" aria-disabled="true" title={NO_CLASSIC} className={`${cls(false)} cursor-not-allowed opacity-50`}>
        <Layers size={14} /> Per type
      </span>
    </nav>
  )
}

/* ── Recent events (#/) ─────────────────────────────────────────────── */
function RecentView({ onOpen }: { onOpen: (id: number) => void }) {
  const { rows, isLoading, isFetching, error, refetch } = useWorkspaceEvents(0)
  const columns: DataColumn<WsEvent>[] = [
    {
      key: 'label',
      header: 'Event',
      value: (e) => e.label,
      cell: (e) => (
        <button type="button" onClick={() => onOpen(e.id)} className="text-left text-brand hover:underline">
          {e.label || `#${e.id}`}
        </button>
      ),
    },
    { key: 'when', header: 'When', fit: true, value: (e) => wsWhen(e) },
    { key: 'thirdparty', header: 'Third party', value: (e) => e.thirdparty },
    { key: 'status', header: 'Status', fit: true, value: (e) => wsStatus(e.percentage).text, cell: (e) => <StatusBadge p={e.percentage} /> },
  ]
  return (
    <DataTable
      mode="client"
      columns={columns}
      rows={rows}
      loading={isLoading}
      fetching={isFetching}
      error={error}
      onRetry={() => void refetch()}
      getRowId={(e) => String(e.id)}
      initialQuery={{ per: 25 }}
      perPageOptions={[25]}
      searchPlaceholder="Search title, location, third party"
      searchMatch={(e, q) => `${e.label} ${e.location} ${e.thirdparty}`.toLowerCase().includes(q.trim().toLowerCase())}
      emptyTitle="No events found"
      emptyText="Create the first one with “New event”."
      actions={
        <Link to={`${AGENDA}?new=1`} className={ACWS_PRIMARY}>
          <Plus size={14} /> New event
        </Link>
      }
    />
  )
}

/* ── All events (#/list) ────────────────────────────────────────────── */
function listFiltersFrom(params: URLSearchParams): ListFilters {
  const scope = params.get('scope')
  const status = params.get('status') ?? ''
  return { ...EMPTY_LIST_FILTERS, status: LIST_STATUSES.some((s) => s.v === status) ? status : '', filter: scope === 'mine' ? 'mine' : '', user: scope === 'all' ? '-1' : '' }
}

function ListView({ initial, onOpen }: { initial: ListFilters; onOpen: (id: number) => void }) {
  const { user } = useAuth()
  const meId = Number(user?.id) || 0
  const { users, socOptions, options } = useWorkspaceLookups()
  const { data: projects } = useProjectsList('all')
  const [draft, setDraft] = useState<ListFilters>(initial)
  const [applied, setApplied] = useState<ListFilters>(initial)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const { rows, isLoading, isFetching, error, refetch } = useWorkspaceEvents(apiUser(applied, meId))
  const shown = useMemo(() => rows?.filter((e) => matchesListFilters(e, applied, meId)), [rows, applied, meId])

  const set = <K extends keyof ListFilters>(k: K, v: ListFilters[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const apply = (ev: FormEvent) => {
    ev.preventDefault()
    setApplied(draft)
    setSelected(new Set())
  }
  const clear = () => {
    setDraft(EMPTY_LIST_FILTERS)
    setApplied(EMPTY_LIST_FILTERS)
    setSelected(new Set())
  }
  const toggle = (id: number, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s)
      if (on) n.add(id)
      else n.delete(id)
      return n
    })
  const allOn = !!shown?.length && shown.every((e) => selected.has(e.id))

  const userOpts = [{ v: '', l: 'Default (me)' }, { v: '-1', l: 'All users' }, ...[...users].map(([id, name]) => ({ v: String(id), l: name }))]
  const typeOpts = [...LIST_TYPES_EXTRA, ...LIVE_TYPES.map((t) => ({ v: t.code, l: t.label }))]
  const projectOpts = (projects?.items ?? []).map((p) => ({ value: String(p.id), label: `${p.ref} - ${p.title}` }))
  const groupOpts = options?.usergroups ?? []

  const columns: DataColumn<WsEvent>[] = [
    {
      key: 'ck',
      header: <input type="checkbox" aria-label="Select all" checked={allOn} onChange={(e) => setSelected(e.target.checked ? new Set(shown?.map((r) => r.id)) : new Set())} />,
      fit: true,
      cell: (e) => <input type="checkbox" aria-label={`Select event ${e.ref}`} checked={selected.has(e.id)} onChange={(x) => toggle(e.id, x.target.checked)} />,
    },
    {
      key: 'ref',
      header: 'Ref',
      sort: true,
      fit: true,
      value: (e) => e.id,
      cell: (e) => (
        <button type="button" onClick={() => onOpen(e.id)} className="text-brand hover:underline">
          {e.ref}
        </button>
      ),
    },
    { key: 'owner', header: 'Owner', sort: true, value: (e) => e.owner },
    { key: 'type', header: 'Type', sort: true, value: (e) => e.typeLabel },
    {
      key: 'label',
      header: 'Title',
      sort: true,
      value: (e) => e.label,
      cell: (e) => (
        <button type="button" onClick={() => onOpen(e.id)} className="text-left text-brand hover:underline">
          {e.label || `#${e.id}`}
        </button>
      ),
    },
    { key: 'start', header: 'Start', sort: true, fit: true, value: (e) => e.start, cell: (e) => wsDateTime(e.start, e.fullday) },
    { key: 'end', header: 'End', sort: true, fit: true, value: (e) => e.end ?? 0, cell: (e) => wsDateTime(e.end, e.fullday) },
    {
      key: 'thirdparty',
      header: 'Third party',
      sort: true,
      value: (e) => e.thirdparty,
      cell: (e) =>
        e.socid && e.thirdparty ? (
          <Link to={ROUTES.customerDetail.replace(':id', String(e.socid))} className="text-brand hover:underline">
            {e.thirdparty}
          </Link>
        ) : (
          e.thirdparty
        ),
    },
    { key: 'status', header: 'Status', sort: true, fit: true, value: (e) => e.percentage, cell: (e) => <StatusBadge p={e.percentage} /> },
  ]

  const exportCsv = () => saveBlob(new Blob([listCsv(shown ?? [])], { type: 'text/csv;charset=utf-8' }), 'events.csv')

  // flex-1 (no min-h-0): the table grows to fill the page, so its pager sits in the footer like every other list; a long list scrolls the page
  return (
    <div className="flex flex-1 flex-col gap-3">
      <form onSubmit={apply} aria-label="Event filters" className="rounded-xl border border-border bg-surface p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8">
          <Field label="Search">
            <input type="search" value={draft.q} onChange={(e) => set('q', e.target.value)} placeholder="Title, location, third party" className={ACWS_CONTROL} />
          </Field>
          <Field label="Status">
            <select value={draft.status} onChange={(e) => set('status', e.target.value)} className={ACWS_CONTROL}>
              {LIST_STATUSES.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Whose events">
            <select value={draft.filter} onChange={(e) => set('filter', e.target.value)} className={ACWS_CONTROL}>
              {WHOSE.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Assigned user">
            <select value={draft.user} onChange={(e) => set('user', e.target.value)} className={ACWS_CONTROL}>
              {userOpts.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="User group">
            <select value="" disabled title={NO_GROUP} className={`${ACWS_CONTROL} cursor-not-allowed opacity-60`}>
              <option value="">Any group</option>
              {groupOpts.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Type">
            <select value={draft.type} onChange={(e) => set('type', e.target.value)} className={ACWS_CONTROL}>
              {typeOpts.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Third party">
            <SearchableSelect value={draft.socid} onChange={(v) => set('socid', v)} options={[{ value: '', label: '— select —' }, ...socOptions]} placeholder="— select —" ariaLabel="Third party" />
          </Field>
          <Field label="Project">
            <SearchableSelect value={draft.projectid} onChange={(v) => set('projectid', v)} options={[{ value: '', label: '— select —' }, ...projectOpts]} placeholder="— select —" ariaLabel="Project" />
          </Field>
          <Field label="Start from">
            <input type="date" value={draft.ds_from} onChange={(e) => set('ds_from', e.target.value)} className={ACWS_CONTROL} />
          </Field>
          <Field label="Start to">
            <input type="date" value={draft.ds_to} onChange={(e) => set('ds_to', e.target.value)} className={ACWS_CONTROL} />
          </Field>
          <Field label="End from">
            <input type="date" value={draft.de_from} onChange={(e) => set('de_from', e.target.value)} className={ACWS_CONTROL} />
          </Field>
          <Field label="End to">
            <input type="date" value={draft.de_to} onChange={(e) => set('de_to', e.target.value)} className={ACWS_CONTROL} />
          </Field>
          <Field label="Ref">
            <input value={draft.ref} onChange={(e) => set('ref', e.target.value)} className={ACWS_CONTROL} />
          </Field>
          <Field label="Description contains">
            <input value={draft.note} onChange={(e) => set('note', e.target.value)} className={ACWS_CONTROL} />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="submit" className={ACWS_PRIMARY}>
            <Filter size={14} /> Apply filters
          </button>
          <button type="button" onClick={clear} className={ACWS_BTN}>
            <Eraser size={14} /> Clear filters
          </button>
          <span className="flex-1" />
          <button type="button" onClick={exportCsv} disabled={!shown?.length} className={ACWS_BTN}>
            <FileSpreadsheet size={14} /> Export CSV
          </button>
          <Link to={`${AGENDA}?new=1`} className={ACWS_PRIMARY}>
            <Plus size={14} /> New event
          </Link>
        </div>
      </form>

      {selected.size > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm">
          <b>{selected.size}</b>&nbsp;selected
          <button type="button" disabled title={NO_MASS} className={`${ACWS_BTN} cursor-not-allowed`}>
            <Check size={13} /> Mark done
          </button>
          <button type="button" disabled title={NO_MASS} className={`${ACWS_BTN} cursor-not-allowed`}>
            In progress
          </button>
          <button type="button" disabled title={NO_MASS} className={`${ACWS_BTN} cursor-not-allowed`}>
            Mark to do
          </button>
          <button type="button" disabled title={NO_MASS} className={`${ACWS_BTN} cursor-not-allowed text-danger-fg`}>
            <Trash2 size={13} /> Delete
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className={ACWS_BTN}>
            Clear selection
          </button>
        </div>
      )}

      <DataTable
        mode="client"
        columns={columns}
        rows={shown}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        getRowId={(e) => String(e.id)}
        initialQuery={{ per: 25, sort: 'start', dir: 'desc' }}
        perPageOptions={LIST_LIMITS}
        resetKey={JSON.stringify(applied)}
        emptyTitle="No events match these filters"
        emptyText="Change or clear the filters."
      />
    </div>
  )
}

/* ── New event (#/new) ──────────────────────────────────────────────── */
function ChipUsers({ options, selected, onChange, placeholder }: { options: { id: number; name: string }[]; selected: number[]; onChange: (ids: number[]) => void; placeholder: string }) {
  const free = options.filter((o) => !selected.includes(o.id))
  return (
    <div className="flex min-h-[38px] flex-wrap items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-2 py-1">
      {selected.map((id) => {
        const o = options.find((x) => x.id === id)
        return (
          <span key={id} className="inline-flex items-center gap-1 rounded bg-brand px-2 py-0.5 text-xs font-semibold text-white">
            <button type="button" aria-label="Remove" onClick={() => onChange(selected.filter((s) => s !== id))} className="opacity-80 hover:opacity-100">
              <X size={11} />
            </button>
            {o?.name ?? `#${id}`}
          </span>
        )
      })}
      <select value="" onChange={(e) => e.target.value && onChange([...selected, Number(e.target.value)])} className="min-w-[6rem] flex-1 bg-transparent text-sm text-text outline-none" aria-label={placeholder}>
        <option value="">{free.length ? placeholder : '—'}</option>
        {free.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </div>
  )
}

function NewEventForm({ onCreated }: { onCreated: (id: number | undefined) => void }) {
  const { user } = useAuth()
  const meId = Number(user?.id) || 0
  const { options, socOptions } = useWorkspaceLookups()
  const { data: projects } = useProjectsList('all')
  const create = useCreateEvent()
  const [start] = useState(() => quarterHour(0))
  const [end] = useState(() => quarterHour(60))
  const [type, setType] = useState(DEFAULT_TYPE)
  const [label, setLabel] = useState('')
  const [fullday, setFullday] = useState(false)
  const [datep, setDatep] = useState(start.date)
  const [timep, setTimep] = useState(start.time)
  const [datef, setDatef] = useState(end.date)
  const [timef, setTimef] = useState(end.time)
  const [status, setStatus] = useState('0')
  const [pct, setPct] = useState('')
  const [location, setLocation] = useState('')
  const [priority, setPriority] = useState('')
  const [busy, setBusy] = useState(true)
  // untouched: the signed-in user, as live's form opens with "me"
  const [userPick, setUserIds] = useState<number[] | null>(null)
  const userIds = userPick ?? (meId ? [meId] : [])
  const [socid, setSocid] = useState('')
  const [contactIds, setContactIds] = useState<number[]>([])
  const [projectId, setProjectId] = useState('')
  const [categoryIds, setCategoryIds] = useState<number[]>([])
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const { data: contacts } = useContactsByCompany(socid ? Number(socid) : null)

  // live: picking the automatic type moves the status to Not applicable, as the form opens with it
  const pickType = (code: string) => {
    setType(code)
    if (code === 'AC_OTH_AUTO') setStatus('-1')
  }
  const pickStatus = (v: string) => {
    setStatus(v)
    if (v === '50' && !pct) setPct('50')
  }
  const userOptions = (options?.users ?? []).map((u) => ({ id: u.id, name: `${u.name.replace(/\s+/g, ' ').trim()}` }))
  const projectOpts = (projects?.items ?? []).map((p) => ({ value: String(p.id), label: `${p.ref} - ${p.title}` }))
  const categories = options?.categories ?? []

  const save = () => {
    const errs: string[] = []
    if (!type) errs.push('Type is required.')
    if (!label.trim()) errs.push('Title is required.')
    if (!datep) errs.push('Start date is required.')
    if (!userIds.length) errs.push('Assigned users is required.')
    setErrors(errs)
    if (errs.length) return
    const percent = status === '50' ? Math.min(99, Math.max(1, Number(pct) || 50)) : Number(status)
    create.mutate(
      {
        actioncode: type,
        label: label.trim(),
        fullday,
        startDate: datep,
        startTime: timep || '00:00',
        endDate: datef,
        endTime: datef ? timef || timep || '00:00' : '',
        percent,
        priority: Number(priority) || 0,
        location,
        note,
        busy,
        socid: socid ? Number(socid) : undefined,
        contactIds,
        projectId: projectId ? Number(projectId) : undefined,
        assignedUserIds: userIds,
        categoryIds,
      },
      { onSuccess: (id) => onCreated(id) },
    )
  }

  const typeOpts = LIVE_TYPES
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <span className="rounded-lg border-l-4 border-brand bg-brand/10 px-4 py-2 text-lg font-semibold text-text">New event</span>
        <div className="flex items-center gap-2">
          <Link to={`${AGENDA}?view=recent`} className="px-3 py-1.5 text-sm font-medium text-brand hover:underline">
            Cancel
          </Link>
          <button type="button" onClick={save} disabled={create.isPending} className={ACWS_PRIMARY}>
            {create.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Create event
          </button>
        </div>
      </div>
      {(errors.length > 0 || create.error) && (
        <div role="alert" className="mb-3 rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
          {create.error && <div>{create.error instanceof Error ? create.error.message : 'Could not create the event.'}</div>}
        </div>
      )}
      <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-8">
        <FormField label="Type *">
          <select value={type} onChange={(e) => pickType(e.target.value)} className={ACWS_CONTROL}>
            <option value="">— select —</option>
            {typeOpts.map((t) => (
              <option key={t.code} value={t.code}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Title *" span={2}>
          <input value={label} maxLength={255} onChange={(e) => setLabel(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="All-day event">
          <span className="flex items-center gap-1.5 py-1.5 text-sm text-text">
            <input type="checkbox" checked={fullday} onChange={(e) => setFullday(e.target.checked)} /> Full day
          </span>
        </FormField>
        <FormField label="Start date *">
          <input type="date" value={datep} onChange={(e) => setDatep(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="Start time" hidden={fullday}>
          <input type="time" value={timep} onChange={(e) => setTimep(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="End date">
          <input type="date" value={datef} onChange={(e) => setDatef(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="End time" hidden={fullday}>
          <input type="time" value={timef} onChange={(e) => setTimef(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="Status">
          <select value={status} onChange={(e) => pickStatus(e.target.value)} className={ACWS_CONTROL}>
            {FORM_STATUSES.map((s) => (
              <option key={s.v} value={s.v}>
                {s.l}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Progress %">
          <input type="number" min={1} max={99} value={status === '50' ? pct : ''} disabled={status !== '50'} onChange={(e) => setPct(e.target.value)} className={`${ACWS_CONTROL} disabled:opacity-60`} />
        </FormField>
        <FormField label="Location">
          <input value={location} onChange={(e) => setLocation(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="Priority">
          <input type="number" min={0} value={priority} onChange={(e) => setPriority(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
        <FormField label="Busy">
          <span className="flex items-center gap-1.5 py-1.5 text-sm text-text">
            <input type="checkbox" checked={busy} onChange={(e) => setBusy(e.target.checked)} /> Show as busy
          </span>
        </FormField>

        <div className="col-span-full border-t border-border pt-3 text-sm font-semibold text-text">Participants</div>
        <FormField label="Assigned users * (first = owner)" span={2}>
          <ChipUsers options={userOptions} selected={userIds} onChange={setUserIds} placeholder="Add a user" />
        </FormField>
        <FormField label="Third party" span={2}>
          <SearchableSelect
            value={socid}
            onChange={(v) => {
              setSocid(v)
              setContactIds([])
            }}
            options={[{ value: '', label: '— select —' }, ...socOptions]}
            placeholder="— select —"
            ariaLabel="Third party"
          />
        </FormField>
        <FormField label="Contacts" span={2}>
          <ChipUsers options={contacts ?? []} selected={contactIds} onChange={setContactIds} placeholder={socid ? 'Add a contact' : '—'} />
        </FormField>
        <FormField label="Project" span={2}>
          <SearchableSelect value={projectId} onChange={setProjectId} options={[{ value: '', label: '— select —' }, ...projectOpts]} placeholder="— select —" ariaLabel="Project" />
        </FormField>
        {categories.length > 0 && (
          <FormField label="Tags / categories" span={2}>
            <ChipUsers options={categories} selected={categoryIds} onChange={setCategoryIds} placeholder="Add a tag" />
          </FormField>
        )}

        <div className="col-span-full border-t border-border pt-3 text-sm font-semibold text-text">Description</div>
        <FormField label="Description" span="all">
          <textarea rows={6} value={note} onChange={(e) => setNote(e.target.value)} className={ACWS_CONTROL} />
        </FormField>
      </div>
    </div>
  )
}

/* ── page ───────────────────────────────────────────────────────────── */
export function EventWorkspacePage({ tab }: { tab: WorkspaceTab }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const openId = Number(params.get('event')) || 0
  const open = (id: number) => {
    const n = new URLSearchParams(params)
    n.set('event', String(id))
    setParams(n)
  }
  const close = () => {
    const n = new URLSearchParams(params)
    n.delete('event')
    setParams(n, { replace: true })
  }
  const listKey = new URLSearchParams([...params].filter(([k]) => k !== 'event')).toString()
  const initial = listFiltersFrom(params)
  const scope = params.get('scope')
  const status = params.get('status')
  const active =
    tab === 'list' && scope === 'mine' && status === 'todo' ? 'list-todo' : tab === 'list' && scope === 'mine' && status === 'done' ? 'list-done' : tab

  // live keys: N opens New event, R reloads the view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        navigate(`${AGENDA}?new=1`)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navigate])

  // flex-1: lets the Recent / List tables fill the page so their pager sits at the bottom (the route content opts a page in this way)
  return (
    <div className="flex flex-1 flex-col gap-3">
      <BannerNote>Create, view and edit agenda events — one page.</BannerNote>
      <InBanner>
        <span className="text-xs text-text-muted">
          <kbd className="rounded border border-border px-1">N</kbd> new
        </span>
      </InBanner>
      <WorkspaceNav active={active} />
      {tab === 'recent' && <RecentView onOpen={open} />}
      {tab === 'list' && <ListView key={listKey} initial={initial} onOpen={open} />}
      {tab === 'new' && <NewEventForm onCreated={(id) => navigate(id ? `${AGENDA}?view=recent&event=${id}` : `${AGENDA}?view=recent`)} />}
      {openId > 0 && <EventDetailModal eventId={openId} onClose={close} />}
    </div>
  )
}
