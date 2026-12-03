import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeftRight,
  Ban,
  CalendarDays,
  Check,
  CheckSquare,
  Clock,
  Flag,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  RotateCcw,
  StickyNote,
  Trash2,
  User,
  UserRoundSearch,
  Users,
  Video,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { ROUTES } from '../../../routes'
import { NoticeStrip, PageHeading } from '../../fixedAsset/components/AssetUi'
import { GHOST_BTN } from '../../fixedAsset/assetUiHelpers'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { fetchActivity, useActivityDetail } from '../leads.data'
import { cancelActivitySpec, completeSpec, deleteActivitySpec, activitySpec, rescheduleSpec, runQuiet } from '../leadsDialogs'
import { ACTIVITY_STATUS, KIND_COLOR, fmtDt, initials, isOpenActivity, labelOf, originPath, scoreColor } from '../leadsHelpers'
import type { Activity } from '../leadsModels'
import type { LeadsWorkspace } from '../useLeadsWorkspace'
import { LeadFormDialog } from './LeadFormDialog'

// Building blocks of the Lead Management pages: the page shell (title, the module's tab strip, the notice line, the open dialog), the
// coloured badges of leads-common.js and the activity row of leads-ui.js (actItem) with its actions.

export type LeadsTab = 'dashboard' | 'leads' | 'deals' | 'activities' | 'calendar' | 'settings'

const TABS: Array<[LeadsTab, string, string]> = [
  ['dashboard', 'Dashboard', ROUTES.leadsDashboard],
  ['leads', 'Leads', ROUTES.leadsLeads],
  ['deals', 'Deals', ROUTES.leadsDeals],
  ['activities', 'Activities', ROUTES.leadsActivities],
  ['calendar', 'Calendar', ROUTES.leadsCalendar],
  ['settings', 'Settings', ROUTES.leadsSettings],
]

export function LeadsShell({ ws, active, title, actions, children }: { ws: LeadsWorkspace; active: LeadsTab; title?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <PageHeading icon={UserRoundSearch} title={title ?? 'Lead Management'} action={actions ? <div className="flex flex-wrap gap-2">{actions}</div> : undefined} inBanner>
        Capture, score, nurture and convert leads, then work deals through the pipeline.
      </PageHeading>
      <nav aria-label="Lead sections" className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface-alt p-1.5">
        {TABS.filter(([k]) => k !== 'settings' || ws.rights.settings).map(([key, text, to]) => (
          <Link key={key} to={to} data-keep-visible aria-current={active === key ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${active === key ? 'bg-brand text-white' : 'text-brand hover:bg-surface-hover'}`}>
            {text}
          </Link>
        ))}
      </nav>
      <NoticeStrip notice={ws.notice} />
      {ws.loading ? (
        <LegacyLoadingCard label="Loading the lead dictionaries…" />
      ) : ws.error ? (
        <LegacyErrorCard title="Could not load the lead dictionaries" message={ws.error instanceof Error ? ws.error.message : 'Unknown error.'} onRetry={ws.retry} />
      ) : (
        children
      )}
      {ws.dialog && <LeadFormDialog key={ws.dialog.key} spec={ws.dialog.spec} onClose={ws.close} />}
    </div>
  )
}

export function QueryBox({ loading, error, onRetry, what, children }: { loading: boolean; error: unknown; onRetry: () => void; what: string; children: ReactNode }) {
  if (loading) return <LegacyLoadingCard label={`Loading ${what}…`} />
  if (error) return <LegacyErrorCard title={`Couldn't load ${what}`} message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={onRetry} />
  return <>{children}</>
}

export function Panel({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-border bg-surface p-4 ${className}`}>
      {(title || actions) && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {title && <h3 className="text-sm font-bold text-text!">{title}</h3>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

// statusBadge of leads-common.js: the label on a tint of its own colour.
export function ColorBadge({ color, label, children }: { color?: string | null; label?: string | null; children?: ReactNode }) {
  const c = color || '#6b7280'
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: `${c}1a`, color: c, border: `1px solid ${c}55` }}>
      {children}
      {label || '-'}
    </span>
  )
}

export function ScoreBadge({ score }: { score: number | null | undefined }) {
  const s = Number(score) || 0
  return (
    <span title="Lead score">
      <ColorBadge color={scoreColor(s)} label={String(s)}>
        <Zap size={10} />
      </ColorBadge>
    </span>
  )
}

export function OwnerInitials({ name }: { name: string | null | undefined }) {
  if (!name) return <span className="text-text-faint">-</span>
  return (
    <span title={name} className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface-hover text-[10px] font-bold text-text">
      {initials(name)}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: string | null | undefined }) {
  if (!priority || priority === 'normal') return null
  return <ColorBadge color={priority === 'low' ? '#64748b' : '#b45309'} label={priority} />
}

const KIND_ICON: Record<string, LucideIcon> = { call: Phone, meeting: Users, task: CheckSquare, email: Mail, whatsapp: MessageCircle, note: StickyNote, status: ArrowLeftRight, system: History }

export function ActivityIcon({ a }: { a: Pick<Activity, 'type' | 'type_color'> }) {
  const col = a.type_color || KIND_COLOR[a.type] || '#6b7280'
  const Icon = KIND_ICON[a.type] ?? StickyNote
  return (
    <span aria-hidden="true" className="inline-flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full" style={{ background: `${col}1a`, color: col }}>
      <Icon size={13} />
    </span>
  )
}

function StatusPill({ a }: { a: Activity }) {
  if (a.audit) return null
  if (a.overdue) return <ColorBadge color="#dc2626" label="Overdue" />
  const [label, color] = ACTIVITY_STATUS[a.status] ?? ACTIVITY_STATUS.open
  return <ColorBadge color={color} label={label} />
}

const ICON_BTN = 'inline-flex items-center justify-center rounded-md border border-border p-1.5 text-text-muted hover:bg-surface-hover hover:text-text disabled:opacity-50'

function HistoryDialog({ activity, onClose }: { activity: Activity; onClose: () => void }) {
  const q = useActivityDetail(activity.id, true)
  const rows = q.data ? (q.data.reschedules ?? []) : null
  const err = q.error ? (q.error instanceof Error ? q.error.message : 'Could not load') : ''
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Reschedule history" className="w-full max-w-2xl rounded-2xl border border-border bg-surface-alt shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="text-base font-bold text-text!">Reschedule history - {activity.subject ?? ''}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-text-faint hover:bg-surface-hover">
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-auto px-5 py-4 text-sm">
          {err ? (
            <p className="text-danger">{err}</p>
          ) : rows === null ? (
            <p className="text-text-muted">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-text-muted">No reschedules recorded.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase text-text-faint">
                  <th className="py-1.5">Changed</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Owner</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((h, n) => (
                  <tr key={n} className="border-t border-border">
                    <td className="py-1.5">
                      {fmtDt(h.date)}
                      <br />
                      <span className="text-text-muted">{h.by}</span>
                    </td>
                    <td>{fmtDt(h.old_date)}</td>
                    <td className="font-semibold">{fmtDt(h.new_date)}</td>
                    <td>{h.old_user === h.new_user ? h.new_user : `${h.old_user} to ${h.new_user}`}</td>
                    <td>{h.reason ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="flex justify-end border-t border-border px-5 py-3.5">
          <button type="button" className={GHOST_BTN} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

// One activity as a timeline / queue row (actItem of leads-ui.js) with its buttons: Complete, Reschedule, Edit, Cancel, Reopen, Delete.
export function ActivityItem({ a, ws, showOrigin }: { a: Activity; ws: LeadsWorkspace; showOrigin?: boolean }) {
  const [history, setHistory] = useState(false)
  const m = ws.ctx.meta
  const canEdit = ws.rights.write && !a.audit
  const open = isOpenActivity(a)
  const done = () => undefined
  const result = a.result ? labelOf(m?.call_results, a.result) || labelOf(m?.meeting_results, a.result) : ''
  const struck = a.status === 'done' || a.status === 'cancelled'
  const canDelete = ws.ctx.cfg && (ws.ctx.cfg.isAdmin || a.creator_id === ws.ctx.cfg.userId)

  async function reschedule() {
    let full: Activity | null = null
    try {
      full = await fetchActivity(a.id)
    } catch (e) {
      ws.notify(e instanceof Error ? e.message : 'Could not load the activity', 'bad')
      return
    }
    ws.open(rescheduleSpec(ws.ctx, a, full, done))
  }

  const bits: ReactNode[] = []
  if (a.date_activity && !a.audit)
    bits.push(
      <span key="d" className="inline-flex items-center gap-1">
        <Clock size={10} /> {fmtDt(a.date_activity)}
        {a.date_end ? ` - ${String(a.date_end).slice(11, 16)}` : a.duration_min ? ` (${a.duration_min} min)` : ''}
        {a.timezone && <span className="text-text-faint"> {a.timezone}</span>}
      </span>,
    )
  if (a.due_date && a.type === 'task')
    bits.push(
      <span key="due" className="inline-flex items-center gap-1">
        <Flag size={10} /> due {fmtDt(a.due_date)}
      </span>,
    )
  if (a.user && !a.audit)
    bits.push(
      <span key="u" className="inline-flex items-center gap-1">
        <User size={10} /> {a.user}
      </span>,
    )
  if (a.attendees?.length)
    bits.push(
      <span key="att" className="inline-flex items-center gap-1">
        <Users size={10} /> {a.attendees.map((x) => x.name).join(', ')}
      </span>,
    )
  if (a.attendees_ext)
    bits.push(
      <span key="ext" className="inline-flex items-center gap-1">
        <Mail size={10} /> {a.attendees_ext}
      </span>,
    )
  if (a.location)
    bits.push(
      <span key="loc" className="inline-flex items-center gap-1">
        <MapPin size={10} /> {a.location}
      </span>,
    )
  if (a.meeting_link)
    bits.push(
      <a key="link" href={a.meeting_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
        <Video size={10} /> Join link
      </a>,
    )
  if (a.phone)
    bits.push(
      <a key="ph" href={`tel:${a.phone}`} className="inline-flex items-center gap-1 text-brand hover:underline">
        <Phone size={10} /> {a.phone}
      </a>,
    )
  if (a.call_direction) bits.push(<span key="dir">{labelOf(m?.directions, a.call_direction) + (a.call_purpose ? ` · ${labelOf(m?.call_purposes, a.call_purpose)}` : '')}</span>)

  return (
    <div className={`flex gap-2.5 border-b border-border py-2.5 last:border-b-0 ${a.status === 'cancelled' ? 'opacity-60' : ''}`}>
      <ActivityIcon a={a} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <b className={`text-[13px] text-text ${struck ? 'line-through decoration-text-faint' : ''}`}>{a.subject || a.type_label}</b>
          {!a.audit && <span className="text-[11px] text-text-muted">{a.type_label || a.type}</span>}
          <StatusPill a={a} />
          {a.priority && a.priority !== 'normal' && !a.audit && <ColorBadge color={a.priority === 'low' ? '#64748b' : '#b45309'} label={a.priority} />}
          {a.reschedule_count > 0 && (
            <button type="button" onClick={() => setHistory(true)} className="rounded border border-border px-1.5 text-[11px] text-text-muted hover:bg-surface-hover" title="Show the reschedule history">
              Rescheduled {a.reschedule_count}x
            </button>
          )}
          {!!a.audit && (
            <span className="text-[11px] text-text-muted">
              {fmtDt(a.date_activity)}
              {a.creator ? ` · ${a.creator}` : ''}
            </span>
          )}
        </div>
        {showOrigin && a.origin_id > 0 && (
          <Link to={originPath(a.origin, a.origin_id)} className="text-[11.5px] text-text-muted hover:underline">
            {`${a.origin_ref ?? ''} ${a.origin_name ?? ''}`}
            {a.origin_company ? ` · ${a.origin_company}` : ''}
          </Link>
        )}
        {bits.length > 0 && <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-text-muted">{bits}</div>}
        {!!a.audit && (a.old_value || a.new_value) && (
          <div className="mt-0.5 text-[11.5px]">
            <span className="text-text-muted">From</span> {a.old_value || '-'} <span className="text-text-muted">to</span> <b>{a.new_value || '-'}</b>
          </div>
        )}
        {a.details && <div className="mt-1 whitespace-pre-wrap text-[12.5px] text-text">{a.details}</div>}
        {(result || a.outcome) && (
          <div className="mt-1 rounded-md bg-surface-hover px-2 py-1.5 text-xs text-text">
            <b>{result || 'Outcome'}</b>
            {a.outcome ? `: ${a.outcome}` : ''}
            {a.date_done && <span className="text-text-muted"> · {fmtDt(a.date_done)}</span>}
          </div>
        )}
        {a.cancel_reason && <div className="mt-1 text-xs text-text-muted">Cancelled: {a.cancel_reason}</div>}
      </div>
      {canEdit && (
        <div className="flex max-w-[180px] flex-wrap items-start justify-end gap-1">
          {open && (
            <button type="button" className={ICON_BTN} title="Complete" aria-label="Complete" onClick={() => ws.open(completeSpec(ws.ctx, a, done))}>
              <Check size={13} />
            </button>
          )}
          {open && ['call', 'meeting', 'task'].includes(a.type) && (
            <button type="button" className={ICON_BTN} title="Reschedule" aria-label="Reschedule" onClick={() => void reschedule()}>
              <CalendarDays size={13} />
            </button>
          )}
          <button
            type="button"
            className={ICON_BTN}
            title="Edit"
            aria-label="Edit"
            onClick={() => {
              const s = activitySpec(ws.ctx, a.origin, a.origin_id, { activity: a }, done)
              if (s) ws.open(s)
            }}
          >
            <Pencil size={13} />
          </button>
          {open && (
            <button type="button" className={ICON_BTN} title="Cancel" aria-label="Cancel" onClick={() => ws.open(cancelActivitySpec(ws.ctx, a, done))}>
              <Ban size={13} />
            </button>
          )}
          {!open && (
            <button type="button" className={ICON_BTN} title="Reopen" aria-label="Reopen" onClick={() => void runQuiet(ws.ctx, 'activities_ajax.php', { action: 'done', id: a.id, done: 0 })}>
              <RotateCcw size={13} />
            </button>
          )}
          {canDelete && (
            <button type="button" className={`${ICON_BTN} text-danger`} title="Delete" aria-label="Delete" onClick={() => ws.open(deleteActivitySpec(ws.ctx, a, done))}>
              <Trash2 size={13} />
            </button>
          )}
        </div>
      )}
      {history && <HistoryDialog activity={a} onClose={() => setHistory(false)} />}
    </div>
  )
}

export function EmptyBox({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="status" className="px-4 py-8 text-center">
      <h3 className="text-base font-semibold text-text!">{title}</h3>
      {children && <div className="mt-1 text-sm text-text-muted">{children}</div>}
    </div>
  )
}
