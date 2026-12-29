import { useState } from 'react'
import { X, Pencil, CheckCircle2, UsersRound, Plus, PhoneCall, Clock, History, Eye, CalendarPlus, List } from 'lucide-react'
import { useActivitiesMeta, useActivities, useActivityTimeline, type ActivityItem, type ActivityMeta, type ActivityProcessType, type ActivitySubtabKey } from '../../userDetailTabs.queries'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { primaryBtn } from './UserDetailShared'
import { PROCESS_LABEL, accountingNeedsLabel } from './activitiesTab/activitiesTabShared'
import { ActivityForm } from './activitiesTab/activityForms'
import { ActivityPanelModal } from './activitiesTab/activityPanel'
export { PROCESS_LABEL, accountingNeedsLabel } from './activitiesTab/activitiesTabShared'
export { PROCESS_ICON, resolveUserNames, ActivityDetailView, ActivityScheduleForm, ActivityPanelModal } from './activitiesTab/activityPanel'
export { toDatetimeLocalInput, fromDatetimeLocalInput, activityToFormFields, FormRow, type FormFieldsProps, TaskFormFields, MeetingFormFields, CallFormFields, ActivityFormRenderer, ActivityForm } from './activitiesTab/activityForms'

// Live user profile Activities tab (read 21 Dec 2026, user 1): an "Activities | Timeline" switch; under Activities, Tasks, Meetings and Calls side by
// side, each with its count, "+ Add" and the All / Overdue / Open / Closed filters, "No matching activities" when nothing is left. The lists come from
// userprofile/fapi/activities.php?type= (open + closed). "Overdue" here = an open activity whose due date has passed: every user on newecuenta has
// 0 activities, so live's own overdue rule is not verified.
export const ACTIVITY_SUBTABS = [
  { key: 'tasks', label: 'Tasks', icon: CheckCircle2 },
  { key: 'meetings', label: 'Meetings', icon: UsersRound },
  { key: 'calls', label: 'Calls', icon: PhoneCall },
] as const

export type ActivitySubtab = (typeof ACTIVITY_SUBTABS)[number]['key']

const SUBTAB_PROCESS: Record<ActivitySubtab, ActivityProcessType> = { tasks: 'task', meetings: 'meeting', calls: 'calls' }

const FILTERS = ['All', 'Overdue', 'Open', 'Closed'] as const
type Filter = (typeof FILTERS)[number]

type PanelRequest = { kind: 'create'; processtype: ActivityProcessType } | { kind: 'panel'; activity: ActivityItem; initialPanel: 'view' | 'edit' | 'schedule' } | null

function isOverdue(a: ActivityItem, now: number): boolean {
  if (a.status !== 'open' || !a.dueDateRaw) return false
  const t = new Date(a.dueDateRaw.replace(' ', 'T')).getTime()
  return !isNaN(t) && t < now
}

export function ActivitiesTab({ userId }: { userId: string | undefined }) {
  const [view, setView] = useState<'activities' | 'timeline'>('activities')
  const { data: meta } = useActivitiesMeta(userId)
  const timeline = useActivityTimeline(userId, view === 'timeline')
  const [request, setRequest] = useState<PanelRequest>(null)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 border-b border-border" role="tablist" aria-label="Activities view">
        {([
          { key: 'activities', label: 'Activities', icon: List },
          { key: 'timeline', label: 'Timeline', icon: History },
        ] as const).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={view === t.key}
            onClick={() => setView(t.key)}
            className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold ${view === t.key ? 'border-brand text-brand' : 'border-transparent text-text-muted hover:text-text'}`}
          >
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {view === 'timeline' ? (
        timeline.isLoading ? (
          <LegacyLoadingCard label="Loading activities…" />
        ) : timeline.isError ? (
          <LegacyErrorCard title="Couldn't load activities" message={timeline.error instanceof Error ? timeline.error.message : 'Unknown error.'} onRetry={() => timeline.refetch()} />
        ) : (
          <ActivityTimelineView events={timeline.data ?? []} onSelect={(a) => setRequest({ kind: 'panel', activity: a, initialPanel: 'view' })} />
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {ACTIVITY_SUBTABS.map((t) => (
            <ActivityCard key={t.key} userId={userId} type={t.key} meta={meta} onRequest={setRequest} />
          ))}
        </div>
      )}

      {request?.kind === 'create' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setRequest(null)}>
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg bg-surface border border-border shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h3 className="text-sm font-semibold text-text!">Create {PROCESS_LABEL[request.processtype]}</h3>
              <button type="button" onClick={() => setRequest(null)} className="p-1 rounded-md text-text-faint hover:bg-surface-hover hover:text-text">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4">
              <ActivityForm userId={userId} processtype={request.processtype} activity={null} onDone={() => setRequest(null)} />
            </div>
          </div>
        </div>
      )}

      {request?.kind === 'panel' && (
        <ActivityPanelModal userId={userId} activity={request.activity} initialPanel={request.initialPanel} onClose={() => setRequest(null)} />
      )}
    </div>
  )
}

function ActivityCard({ userId, type, meta, onRequest }: { userId: string | undefined; type: ActivitySubtab; meta: ActivityMeta | undefined; onRequest: (r: PanelRequest) => void }) {
  const def = ACTIVITY_SUBTABS.find((t) => t.key === type)!
  const list = useActivities(userId, type as ActivitySubtabKey)
  const [filter, setFilter] = useState<Filter>('All')
  const all = [...(list.data?.open ?? []), ...(list.data?.closed ?? [])]
  // the moment the card opened decides "Overdue" (kept in state so a re-render does not move it)
  const [now] = useState(() => Date.now())
  const rows = all.filter((a) => (filter === 'All' ? true : filter === 'Open' ? a.status === 'open' : filter === 'Closed' ? a.status === 'closed' : isOverdue(a, now)))

  return (
    <section aria-label={def.label} className="rounded-xl border border-border bg-surface-alt">
      <header className="flex items-center justify-between gap-2 px-4 py-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-text!">
          <def.icon size={15} className="text-brand" /> {def.label} <span className="text-text-faint">{all.length}</span>
        </h3>
        <button type="button" onClick={() => onRequest({ kind: 'create', processtype: SUBTAB_PROCESS[type] })} className={primaryBtn}>
          <Plus size={13} /> Add
        </button>
      </header>
      <div className="flex flex-wrap gap-1 px-4 pb-2" role="group" aria-label={`${def.label} filter`}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium ${filter === f ? 'bg-brand/10 text-brand' : 'text-text-muted hover:bg-surface-hover'}`}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="px-4 pb-4">
        {list.isLoading ? (
          <p className="py-6 text-center text-sm text-text-faint">Loading…</p>
        ) : list.isError ? (
          <p className="py-6 text-center text-sm text-danger">{list.error instanceof Error ? list.error.message : 'Could not load.'}</p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-text-faint">No matching activities</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((a) => (
              <li key={a.id} className="flex items-start justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <button type="button" onClick={() => onRequest({ kind: 'panel', activity: a, initialPanel: 'view' })} className="block truncate text-left text-sm font-medium text-text! hover:text-brand">
                    {a.subject}
                  </button>
                  <p className="text-xs text-text-faint">
                    {a.dueDate || a.startDate || '—'}
                    {a.priority && <span className="capitalize"> · {a.priority}</span>}
                    {a.relatedTo && <span> · {accountingNeedsLabel(a.relatedTo, meta)}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${isOverdue(a, now) ? 'bg-danger-bg text-danger-fg' : a.status === 'open' ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>
                    {isOverdue(a, now) ? 'Overdue' : a.status === 'open' ? 'Open' : 'Closed'}
                  </span>
                  <button type="button" onClick={() => onRequest({ kind: 'panel', activity: a, initialPanel: 'view' })} title="View" className="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text">
                    <Eye size={13} />
                  </button>
                  {a.status === 'open' && (
                    <>
                      <button type="button" onClick={() => onRequest({ kind: 'panel', activity: a, initialPanel: 'edit' })} title="Edit" className="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text">
                        <Pencil size={13} />
                      </button>
                      <button type="button" onClick={() => onRequest({ kind: 'panel', activity: a, initialPanel: 'schedule' })} title="Schedule" className="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text">
                        <CalendarPlus size={13} />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

// Chronological view, grouped by month — matches the reference's own
// Timeline sub-tab layout. The subject genuinely opens the same real
// ActivityPanelModal as the table's Eye icon, since the timeline call
// already returns every field for every row.
function ActivityTimelineView({ events, onSelect }: { events: ActivityItem[]; onSelect: (event: ActivityItem) => void }) {
  const monthGroups = new Map<string, Map<string, ActivityItem[]>>()
  for (const e of [...events].sort((a, b) => (b.dueDateRaw || b.createdDate).localeCompare(a.dueDateRaw || a.createdDate))) {
    const raw = e.dueDateRaw || e.createdDate
    const d = raw ? new Date(raw.replace(' ', 'T')) : null
    const valid = d && !isNaN(d.getTime())
    const monthKey = valid ? d!.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'Unknown'
    const dateKey = valid ? d!.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit', year: 'numeric' }) : e.dueDate || e.createdDate || 'Unknown'
    if (!monthGroups.has(monthKey)) monthGroups.set(monthKey, new Map())
    const dateGroup = monthGroups.get(monthKey)!
    if (!dateGroup.has(dateKey)) dateGroup.set(dateKey, [])
    dateGroup.get(dateKey)!.push(e)
  }

  if (events.length === 0) return <p className="text-sm text-text-faint italic py-6 text-center">No activity recorded.</p>

  return (
    <div className="space-y-6">
      {Array.from(monthGroups.entries()).map(([month, dateGroups]) => {
        const total = Array.from(dateGroups.values()).reduce((sum, rows) => sum + rows.length, 0)
        return (
          <div key={month} className="relative pl-5 border-l-2 border-border space-y-4">
            <div className="flex items-center gap-2 -ml-[27px]">
              <span className="w-3.5 h-3.5 rounded-full bg-brand shrink-0" />
              <span className="text-sm font-semibold text-text!">{month}</span>
              <span className="rounded-full bg-neutral-bg text-neutral-fg text-xs px-2 py-0.5">{total} Entries</span>
            </div>
            {Array.from(dateGroups.entries()).map(([date, rows]) => (
              <div key={date} className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-brand text-white text-xs font-medium px-2.5 py-1">
                  <Clock size={11} /> {date}
                </span>
                <div className="flex flex-wrap gap-3">
                  {rows.map((e) => (
                    <div key={e.id} className="rounded-lg border border-border bg-surface p-3 w-full sm:w-64">
                      <p className="flex items-center gap-1.5 text-xs text-text-faint">
                        <Clock size={11} /> {PROCESS_LABEL[e.processtype].toLowerCase()}
                      </p>
                      <button type="button" onClick={() => onSelect(e)} className="block text-sm text-brand font-medium mt-1 text-left hover:underline">
                        {e.subject}
                      </button>
                      {e.description && <p className="text-xs text-text-faint mt-1 line-clamp-2">{e.description}</p>}
                      {e.creatorName && <p className="text-xs text-text-faint mt-1">- {e.creatorName}</p>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
