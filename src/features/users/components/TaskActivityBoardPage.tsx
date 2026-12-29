import { useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeftRight,
  Ban,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Columns3,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Filter,
  Flag,
  Handshake,
  Headset,
  Hourglass,
  List,
  ListChecks,
  Loader,
  Mail,
  Megaphone,
  MessageCircle,
  Monitor,
  Phone,
  PieChart,
  RotateCcw,
  StickyNote,
  Tag,
  Target,
  Trash2,
  TriangleAlert,
  Trophy,
  User,
  UserRoundSearch,
  UserX,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { formatMoney, formatNumber } from '../../../utils/format'
import { ROUTES } from '../../../routes'
import { ACTIVITY_STATUS, KIND_COLOR } from '../../leads/leadsHelpers'
import { ColorBadge, OwnerInitials, PriorityBadge, ScoreBadge } from '../../leads/components/LeadsUi'
import { useBoard, useBoardActivities, useBoardDicts, useBoardStats, useLeadActivities, type BoardActivity, type BoardColumn, type BoardFilters, type BoardLead } from '../taskActivityBoard.data'

// The live "Task / Activities" board (compta/resultat/task_activity-kanban.php + js/leads-board.js, 29 Dec 2026) on the key copies of its
// reads (taskActivityBoard.data.ts). Filters apply at once and are kept for the browser session; Board / List; the Statistics panel's rows
// set a filter or open the period's activities. The live writes (Change status, Schedule call / meeting, Add task, drag to another
// status, the drawer's Call / Meeting / Task / Note) are shown but not switched on: each is a write on the live server, not tested.
const NO_WRITE = 'Not switched on yet: a write on the live server, not tested (see the bug list)'
const STORE = 'ldBoardFilters'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// the live period buttons (RANGES of leads-board.js), worked out in the browser
function range(key: string): [string, string] {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  if (key === 'last_month') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]
  if (key === 'days30') return [iso(new Date(now.getTime() - 29 * 86400000)), iso(now)]
  if (key === 'quarter') {
    const q = Math.floor(m / 3) * 3
    return [iso(new Date(y, q, 1)), iso(new Date(y, q + 3, 0))]
  }
  if (key === 'year') return [iso(new Date(y, 0, 1)), iso(new Date(y, 11, 31))]
  if (key === 'all') return ['', '']
  return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))]
}
const RANGES: Array<[string, string]> = [
  ['month', 'This month'],
  ['last_month', 'Last month'],
  ['days30', 'Last 30 days'],
  ['quarter', 'This quarter'],
  ['year', 'This year'],
  ['all', 'All time'],
]
function defaults(): BoardFilters {
  const [from, to] = range('month')
  return { from, to, status: '', source: '', campaign: '', assigned: '', priority: '', q: '' }
}
function saved(): BoardFilters {
  try {
    const s = JSON.parse(sessionStorage.getItem(STORE) || 'null') as Partial<BoardFilters> | null
    if (s) return { ...defaults(), ...s }
  } catch {
    /* storage off */
  }
  return defaults()
}

// K.fmtDate on this page: "Dec 03, 2026"; LDUI.fmtDt adds the time unless it is midnight
function fmtDay(s: string | null | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? ''))
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[3]}, ${m[1]}` : ''
}
function fmtDt(s: string | null | undefined) {
  const t = String(s ?? '').slice(11, 16)
  return fmtDay(s) + (t && t !== '00:00' ? ` ${t}` : '')
}
const leadPath = (id: number) => ROUTES.leadDetail.replace(':id', String(id))

const inputCls = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const segBtn = (on: boolean) => `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-surface text-text! shadow-sm' : 'text-text-muted hover:text-text'}`
const ghostBtn = 'inline-flex h-7 w-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text disabled:cursor-not-allowed disabled:opacity-40'

function StatusPill({ status, overdue }: { status: string; overdue?: number | boolean }) {
  if (overdue) return <ColorBadge color="#dc2626" label="Overdue" />
  const [label, color] = ACTIVITY_STATUS[status] ?? ACTIVITY_STATUS.open
  return <ColorBadge color={color} label={label} />
}
function Chip({ icon: Icon, n, label }: { icon: LucideIcon; n: number; label: string }) {
  return (
    <span title={label} className="inline-flex items-center gap-1 rounded-full bg-surface-hover px-2 py-0.5 text-[11px] text-text-muted">
      <Icon size={11} /> {n}
    </span>
  )
}

function LeadCard({ l, col, onActivities }: { l: BoardLead; col: BoardColumn; onActivities: () => void }) {
  const nx = l.next
  const mails = l.counts.email + l.counts.whatsapp
  return (
    <article className={`mb-2 rounded-[10px] border border-border bg-surface p-2.5 ${l.overdue ? 'border-l-[3px] border-l-red-600' : ''}`}>
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <Link to={leadPath(l.id)} className="text-[13px] font-semibold text-brand">
            {l.name}
          </Link>
          <div className="truncate text-[11.5px] text-text-muted">
            {l.ref ?? ''}
            {l.company ? ` · ${l.company}` : ''}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <ScoreBadge score={l.score} />
          <PriorityBadge priority={l.priority} />
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {l.source ? (
          <ColorBadge color="#0369a1" label={l.source}>
            <Target size={10} />
          </ColorBadge>
        ) : (
          <ColorBadge color="#64748b" label="No source" />
        )}
        {l.campaign && <ColorBadge color="#6d28d9" label={l.campaign} />}
        {l.converted && (
          <ColorBadge color="#15803d" label={l.deal_status === 'won' ? 'Won' : l.deal_status === 'lost' ? 'Deal lost' : 'Converted'}>
            <CheckCircle2 size={10} />
          </ColorBadge>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <Chip icon={Phone} n={l.counts.call} label="Calls" />
        <Chip icon={Users} n={l.counts.meeting} label="Meetings" />
        <Chip icon={CheckSquare} n={l.counts.task} label="Tasks" />
        {mails > 0 && <Chip icon={MessageCircle} n={mails} label="Emails and WhatsApp" />}
      </div>
      {nx ? (
        <div className={`mt-1.5 flex items-start gap-1 text-[11.5px] ${nx.overdue ? 'text-red-600' : 'text-text-muted'}`}>
          {nx.overdue ? <TriangleAlert size={12} className="mt-0.5 shrink-0" /> : <Clock size={12} className="mt-0.5 shrink-0" />}
          <span>
            {nx.overdue ? 'Overdue: ' : 'Next: '}
            {nx.subject} · {fmtDt(nx.date)}
          </span>
        </div>
      ) : (
        !col.is_closed && (
          <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-amber-600">
            <AlertCircle size={12} /> No next step planned
          </div>
        )
      )}
      <div className="mt-2 flex items-center justify-between border-t border-border pt-1.5">
        <span className="whitespace-nowrap text-[11px] text-text-muted">{l.last_activity ? `Last activity ${fmtDay(l.last_activity)}` : `Created ${fmtDay(l.datec)}`}</span>
        <OwnerInitials name={l.owner} />
      </div>
      <div className="mt-1 flex justify-end gap-0.5">
        <button type="button" disabled title={`Change status — ${NO_WRITE}`} aria-label={`Change the status of ${l.name}`} className={ghostBtn}>
          <ArrowLeftRight size={14} />
        </button>
        <button type="button" onClick={onActivities} title="View activities" aria-label={`View activities of ${l.name}`} className={ghostBtn}>
          <Eye size={14} />
        </button>
        <button type="button" disabled title={`Schedule call — ${NO_WRITE}`} aria-label="Schedule a call" className={ghostBtn}>
          <Phone size={14} />
        </button>
        <button type="button" disabled title={`Schedule meeting — ${NO_WRITE}`} aria-label="Schedule a meeting" className={ghostBtn}>
          <Users size={14} />
        </button>
        <button type="button" disabled title={`Add task — ${NO_WRITE}`} aria-label="Add a task" className={ghostBtn}>
          <CheckSquare size={14} />
        </button>
      </div>
    </article>
  )
}

// on document.body, above the app's top bar (z-70) and the banner, like live's side drawer
function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex h-full w-[min(560px,96vw)] flex-col border-l border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h5 className="m-0 font-semibold text-text!">{title}</h5>
          <button type="button" onClick={onClose} aria-label="Close" className={ghostBtn}>
            <X size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
function DrawerEmpty({ title, text }: { title: string; text: string }) {
  return (
    <div role="status" className="py-8 text-center">
      <p className="font-semibold text-text!">{title}</p>
      <p className="text-sm text-text-muted">{text}</p>
    </div>
  )
}

// the eye button: the lead's activities (see useLeadActivities)
function LeadDrawer({ lead, statusLabel, onClose }: { lead: BoardLead; statusLabel: string; onClose: () => void }) {
  const { data, isLoading, error } = useLeadActivities(lead)
  return (
    <Drawer title={`${lead.ref ?? ''} ${lead.name}`.trim()} onClose={onClose}>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {[
          [Phone, 'Call'],
          [Users, 'Meeting'],
          [CheckSquare, 'Task'],
          [StickyNote, 'Note'],
        ].map(([Icon, label]) => {
          const I = Icon as LucideIcon
          return (
            <button key={label as string} type="button" disabled title={NO_WRITE} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text disabled:cursor-not-allowed disabled:opacity-50">
              <I size={12} /> {label as string}
            </button>
          )
        })}
        <Link to={leadPath(lead.id)} className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-text-muted hover:bg-surface-hover">
          <ExternalLink size={12} /> Open lead
        </Link>
      </div>
      <p className="mb-1.5 text-xs text-text-muted">
        {statusLabel} · {lead.source || 'No source'} · owner {lead.owner || 'unassigned'}
      </p>
      {isLoading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : error ? (
        <p className="text-sm text-danger-fg">{error instanceof Error ? error.message : 'Could not load the activities.'}</p>
      ) : data?.length ? (
        <ul className="divide-y divide-border">
          {data.map((a) => (
            <li key={a.id} className="flex gap-2.5 py-2">
              <span aria-hidden className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full" style={{ background: `${KIND_COLOR[a.type] ?? '#6b7280'}1a`, color: KIND_COLOR[a.type] ?? '#6b7280' }}>
                {kindIcon(a.type)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="text-sm text-text!">{a.subject}</b>
                  <span className="text-[11px] text-text-muted">{a.type_label}</span>
                  <StatusPill status={a.status} overdue={a.overdue} />
                </div>
                <div className="text-[11.5px] text-text-muted">
                  {fmtDt(a.due && a.type === 'task' ? a.due : a.date)}
                  {a.owner ? ` · ${a.owner}` : ''}
                  {a.result ? ` · ${a.result}` : ''}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {/* Live lists the lead's whole history here (activities_ajax.php list origin=lead, session only): its calls / meetings / tasks plus the
          stage changes, assignments and "Lead created" lines (LE00025 shows 3 on 29 Dec 2026). The key task_activity.php has no such read:
          board_activities sends only the calls / meetings / tasks (0 for LE00025), so an empty list here is not "no activity" (BUG-294). */}
      {!isLoading && !error && (
        <p className="mt-2 rounded-md border border-border px-2.5 py-2 text-xs text-text-muted" role="note">
          {data?.length ? 'Stage changes and assignments of this lead are not available yet.' : 'The history of this lead (stage changes, assignments, creation) is not available yet.'}
        </p>
      )}
    </Drawer>
  )
}
function kindIcon(type: string) {
  const I = ({ call: Phone, meeting: Users, task: CheckSquare, email: Mail, whatsapp: MessageCircle, note: StickyNote, demo: Monitor } as Record<string, LucideIcon>)[type] ?? StickyNote
  return <I size={12} />
}

// a Statistics row: the activities of the period for one kind
function ActivitiesDrawer({ filters, kind, title, onClose }: { filters: BoardFilters; kind: string; title: string; onClose: () => void }) {
  const { data, isLoading, error } = useBoardActivities(filters, kind)
  return (
    <Drawer title={title} onClose={onClose}>
      {isLoading ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : error ? (
        <p className="text-sm text-danger-fg">{error instanceof Error ? error.message : 'Could not load the activities.'}</p>
      ) : data?.length ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-muted">
              <th className="py-1.5 pr-2">Activity</th>
              <th className="py-1.5 pr-2">Lead</th>
              <th className="py-1.5 pr-2">When</th>
              <th className="py-1.5 pr-2">Owner</th>
              <th className="py-1.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.map((a: BoardActivity) => (
              <tr key={a.id} className="border-t border-border align-top">
                <td className="py-1.5 pr-2">
                  <b>{a.subject}</b>
                  <br />
                  <span className="text-[11.5px] text-text-muted">{a.type_label}</span>
                </td>
                <td className="py-1.5 pr-2">
                  <Link to={leadPath(a.lead_id)} className="text-brand">
                    {a.lead}
                  </Link>
                  {a.company && (
                    <>
                      <br />
                      <span className="text-[11.5px] text-text-muted">{a.company}</span>
                    </>
                  )}
                </td>
                <td className={`py-1.5 pr-2 ${a.overdue ? 'text-red-600' : ''}`}>{fmtDt(a.due && a.type === 'task' ? a.due : a.date)}</td>
                <td className="py-1.5 pr-2">{a.owner}</td>
                <td className="py-1.5">
                  <StatusPill status={a.status} overdue={a.overdue} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <DrawerEmpty title="Nothing here" text="No activities match these filters and period." />
      )}
    </Drawer>
  )
}

function StatItem({ icon: Icon, color, label, value, sub, onClick, active }: { icon: LucideIcon; color: string; label: string; value: number; sub?: string; onClick?: () => void; active?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`flex w-full items-center gap-2 border-b border-border px-0.5 py-[7px] text-left last:border-b-0 ${active ? 'bg-surface-hover' : ''}`}>
      <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `${color}1a`, color }}>
        <Icon size={12} />
      </span>
      <span className="flex-1 text-[12.5px] font-semibold text-text">
        {label}
        {sub && <span className="block text-[11px] font-normal text-text-muted">{sub}</span>}
      </span>
      <strong className="tabular-nums" style={{ color }}>
        {formatNumber(value)}
      </strong>
    </button>
  )
}
function StatSection({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <Card className="!h-auto mb-3 !p-3">
      <h3 className="m-0 mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-text!">
        <Icon size={13} /> {title}
      </h3>
      {children}
    </Card>
  )
}

export function TaskActivityBoardPage() {
  const [f, setF] = useState<BoardFilters>(saved)
  const [qDraft, setQDraft] = useState(f.q)
  const qTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [view, setView] = useState<'board' | 'list'>('board')
  const [leadOpen, setLeadOpen] = useState<{ lead: BoardLead; status: string } | null>(null)
  const [actsOpen, setActsOpen] = useState<{ kind: string; title: string } | null>(null)

  const dicts = useBoardDicts()
  const board = useBoard(f)
  const stats = useBoardStats(f)
  const currency = board.data?.currency ?? stats.data?.currency ?? ''

  const apply = (next: BoardFilters) => {
    setF(next)
    try {
      sessionStorage.setItem(STORE, JSON.stringify(next))
    } catch {
      /* storage off */
    }
  }
  const set = (k: keyof BoardFilters, v: string) => apply({ ...f, [k]: v })
  const toggle = (k: keyof BoardFilters, v: string) => apply({ ...f, [k]: f[k] === v ? '' : v })
  const statusId = (code: string) => String(dicts.data?.statuses.find((s) => s.code === code)?.id ?? '')

  const rows = useMemo(() => (board.data?.columns ?? []).flatMap((c) => c.leads.map((l) => ({ c, l }))), [board.data])
  const total = board.data?.total ?? 0
  const summary = board.data
    ? `${total} lead${total === 1 ? '' : 's'}${board.data.truncated ? ` (showing the ${board.data.shown} most recently changed)` : ''}${f.from || f.to ? ` created ${f.from ? fmtDay(f.from) : '…'} to ${f.to ? fmtDay(f.to) : '…'}` : ''}`
    : ''

  // live: Export CSV downloads leads_ajax.php?format=csv (classic session only); the app writes the List view's columns instead (not
  // compared with the live file)
  const exportCsv = () => {
    const head = ['Ref', 'Lead', 'Company', 'Status', 'Source', 'Owner', 'Calls', 'Meetings', 'Tasks', 'Next step', 'Next step date', 'Last activity']
    const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const body = rows.map(({ c, l }) => [l.ref, l.name, l.company, c.label, l.source, l.owner || 'Unassigned', l.counts.call, l.counts.meeting, l.counts.task, l.next?.subject, l.next?.date, l.last_activity].map(cell).join(','))
    const url = URL.createObjectURL(new Blob([[head.map(cell).join(','), ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'task-activities.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const sel = (k: keyof BoardFilters, label: string, blank: string, opts: Array<[string, string]>) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-text-faint">{label}</span>
      <select value={f[k]} onChange={(e) => set(k, e.target.value)} aria-label={label} className={inputCls}>
        <option value="">{blank}</option>
        {opts.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  )
  const d = dicts.data
  const S = stats.data

  return (
    <div className="space-y-3">
      <BannerNote>Every lead with its calls, meetings and tasks, the next step, and the statistics for the period.</BannerNote>
      <InBanner>
        <div className="ml-auto flex gap-2">
          <Link to={ROUTES.leadsLeads} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            <Tag size={14} /> Lead Management
          </Link>
          <Link to={ROUTES.leadsCalendar} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            <CalendarDays size={14} /> Calendar
          </Link>
        </div>
      </InBanner>

      <Card className="!h-auto !p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <b className="flex items-center gap-1.5 text-sm text-text!">
            <Filter size={14} /> Filters
          </b>
          <div role="group" aria-label="Period" className="flex flex-wrap gap-0.5 rounded-lg border border-border bg-surface-hover/60 p-0.5">
            {RANGES.map(([k, label]) => {
              const [a, b] = range(k)
              return (
                <button key={k} type="button" aria-pressed={a === f.from && b === f.to} onClick={() => apply({ ...f, from: a, to: b })} className={segBtn(a === f.from && b === f.to)}>
                  {label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-text-faint">Created from</span>
            <input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} aria-label="Created from" className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-text-faint">Created to</span>
            <input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} aria-label="Created to" className={inputCls} />
          </label>
          {sel('status', 'Status', 'All statuses', (d?.statuses ?? []).map((s) => [String(s.id), s.label]))}
          {sel('source', 'Lead source', 'All sources', (d?.sources ?? []).map((s) => [String(s.id), s.label]))}
          {sel('campaign', 'Campaign', d?.campaigns.length ? 'All campaigns' : 'No campaigns yet', (d?.campaigns ?? []).map((s) => [String(s.id), s.label]))}
          {sel('assigned', 'Owner', 'All owners', (d?.owners ?? []).map((o) => [String(o.id), o.name]))}
          {sel('priority', 'Priority', 'All priorities', (d?.priorities ?? []).map((p) => [p.id, p.label]))}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-text-faint">Search</span>
            <input
              value={qDraft}
              placeholder="Name, company, phone, ref"
              aria-label="Search"
              onChange={(e) => {
                const v = e.target.value
                setQDraft(v)
                clearTimeout(qTimer.current)
                qTimer.current = setTimeout(() => apply({ ...f, q: v.trim() }), 350)
              }}
              className={inputCls}
            />
          </label>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div role="group" aria-label="View" className="flex gap-0.5 rounded-lg border border-border bg-surface-hover/60 p-0.5">
            <button type="button" aria-pressed={view === 'board'} onClick={() => setView('board')} className={`${segBtn(view === 'board')} inline-flex items-center gap-1.5`}>
              <Columns3 size={14} /> Board
            </button>
            <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')} className={`${segBtn(view === 'list')} inline-flex items-center gap-1.5`}>
              <List size={14} /> List
            </button>
          </div>
          <span className="text-[12.5px] text-text-muted">{summary}</span>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => {
              const next = defaults()
              setQDraft('')
              apply(next)
            }}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-text hover:bg-surface-hover"
          >
            <RotateCcw size={14} /> Reset
          </button>
          <button type="button" onClick={exportCsv} disabled={!rows.length} className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50">
            <FileSpreadsheet size={14} /> Export CSV
          </button>
        </div>
      </Card>

      <div className="grid items-start gap-3 min-[1100px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {board.isLoading ? (
            <Card className="!h-auto p-4 text-sm text-text-muted">Loading leads…</Card>
          ) : board.error ? (
            <Card className="!h-auto border-danger/40 !bg-danger-bg p-3 text-sm text-danger-fg">{board.error instanceof Error ? board.error.message : 'Could not load the leads.'}</Card>
          ) : !total ? (
            <Card className="!h-auto">
              <div role="status" className="py-8 text-center">
                <p className="font-semibold text-text!">No leads for these filters</p>
                <p className="text-sm text-text-muted">
                  Widen the period or clear filters, or add leads in{' '}
                  <Link to={ROUTES.leadsLeads} className="text-brand">
                    Lead Management
                  </Link>
                  .
                </p>
              </div>
            </Card>
          ) : view === 'list' ? (
            <Card className="!h-auto overflow-x-auto !p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-text-muted">
                    <th className="px-3 py-2">Lead</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Source</th>
                    <th className="px-3 py-2">Owner</th>
                    <th className="px-3 py-2 text-right">Calls</th>
                    <th className="px-3 py-2 text-right">Meetings</th>
                    <th className="px-3 py-2 text-right">Tasks</th>
                    <th className="px-3 py-2">Next step</th>
                    <th className="px-3 py-2">Last activity</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ c, l }) => (
                    <tr key={l.id} className="border-t border-border align-top">
                      <td className="px-3 py-2">
                        <Link to={leadPath(l.id)} className="font-semibold text-brand">
                          {l.name}
                        </Link>
                        <br />
                        <span className="text-[11.5px] text-text-muted">
                          {l.ref ?? ''}
                          {l.company ? ` · ${l.company}` : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <ColorBadge color={c.color} label={c.label} />
                      </td>
                      <td className="px-3 py-2">{l.source || '-'}</td>
                      <td className="px-3 py-2">{l.owner || 'Unassigned'}</td>
                      <td className="px-3 py-2 text-right">{l.counts.call}</td>
                      <td className="px-3 py-2 text-right">{l.counts.meeting}</td>
                      <td className="px-3 py-2 text-right">{l.counts.task}</td>
                      <td className={`px-3 py-2 text-xs ${l.next?.overdue ? 'text-red-600' : ''}`}>
                        {l.next ? (
                          <>
                            {l.next.subject}
                            <br />
                            {fmtDt(l.next.date)}
                          </>
                        ) : (
                          <span className="text-text-muted">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2">{l.last_activity ? fmtDay(l.last_activity) : '-'}</td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => setLeadOpen({ lead: l, status: c.label })} aria-label="View activities" className={ghostBtn}>
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <div className="flex items-start gap-2.5 overflow-x-auto pb-2">
              {(board.data?.columns ?? []).map((c) => (
                <section key={c.id} aria-label={c.label} className="w-[270px] flex-none rounded-xl border border-border bg-surface-hover/40 p-2">
                  <header className="mb-2 flex items-center justify-between px-1 pb-2" style={{ borderBottom: `2px solid ${c.color || '#94a3b8'}` }}>
                    <b className="text-[12.5px] text-text!">{c.label}</b>
                    <span className="text-[11.5px] text-text-muted">
                      {c.count}
                      {c.sum ? ` · ${formatMoney(c.sum)}` : ''}
                    </span>
                  </header>
                  {c.leads.length ? c.leads.map((l) => <LeadCard key={l.id} l={l} col={c} onActivities={() => setLeadOpen({ lead: l, status: c.label })} />) : <div className="px-1 py-2.5 text-xs text-text-muted">No leads</div>}
                </section>
              ))}
            </div>
          )}
        </div>

        <aside aria-label="Statistics">
          {stats.isLoading || !S ? (
            <Card className="!h-auto p-4 text-sm text-text-muted">{stats.error ? (stats.error instanceof Error ? stats.error.message : 'Could not load the statistics.') : 'Loading statistics…'}</Card>
          ) : (
            <>
              <StatSection title="Statistics" icon={PieChart}>
                <StatItem icon={Tag} color="#2563eb" label="Leads" value={S.leads.total} sub={`${formatMoney(S.leads.value)} ${currency} estimated`} onClick={() => set('status', '')} />
                <StatItem icon={UserRoundSearch} color="#64748b" label="Prospects" value={S.leads.prospects} onClick={() => toggle('status', statusId('PROSPECT'))} active={!!f.status && f.status === statusId('PROSPECT')} />
                <StatItem icon={Headset} color="#0284c7" label="Contacted" value={S.leads.contacted} onClick={() => toggle('status', statusId('CONTACTED'))} active={!!f.status && f.status === statusId('CONTACTED')} />
                <StatItem icon={CheckCircle2} color="#16a34a" label="Qualified" value={S.leads.qualified} onClick={() => toggle('status', statusId('QUALIFIED'))} active={!!f.status && f.status === statusId('QUALIFIED')} />
                <StatItem icon={ArrowLeftRight} color="#0d9488" label="Converted" value={S.leads.converted} sub={`${S.leads.conversion_rate}% conversion rate`} />
                <StatItem icon={UserX} color="#b45309" label="Unassigned" value={S.leads.unassigned} onClick={() => toggle('assigned', 'none')} active={f.assigned === 'none'} />
                <StatItem icon={Hourglass} color="#dc2626" label="Not contacted yet" value={S.leads.not_contacted} sub={S.leads.avg_response_hours != null ? `Average first response ${S.leads.avg_response_hours} h` : 'No responses recorded yet'} />
              </StatSection>
              <StatSection title="Activities in the period" icon={ListChecks}>
                {(
                  [
                    [Phone, '#0ea5e9', 'Calls', S.activities.calls, 'call'],
                    [Users, '#f59e0b', 'Meetings', S.activities.meetings, 'meeting'],
                    [Monitor, '#8b5cf6', 'Demos', S.activities.demos, 'demo'],
                    [CheckSquare, '#14b8a6', 'Tasks', S.activities.tasks, 'task'],
                    [Mail, '#6366f1', 'Emails', S.activities.emails, 'email'],
                    [MessageCircle, '#16a34a', 'WhatsApp', S.activities.whatsapp, 'whatsapp'],
                    [Flag, '#15803d', 'Completed', S.activities.completed, 'completed'],
                    [CalendarClock, '#7c3aed', 'Rescheduled', S.activities.rescheduled, 'rescheduled'],
                    [TriangleAlert, '#dc2626', 'Overdue now', S.activities.overdue, 'overdue'],
                    [Clock, '#2563eb', 'Upcoming', S.activities.upcoming, 'upcoming'],
                  ] as Array<[LucideIcon, string, string, number, string]>
                ).map(([icon, color, label, value, kind]) => (
                  <StatItem key={kind} icon={icon} color={color} label={label} value={value} onClick={() => setActsOpen({ kind, title: label })} />
                ))}
              </StatSection>
              <StatSection title="Outcomes" icon={Flag}>
                <StatItem icon={Trophy} color="#16a34a" label="Won" value={S.outcomes.won} sub={S.outcomes.won ? `${formatMoney(S.outcomes.won_value)} ${currency}` : 'Deals won from these leads'} />
                <StatItem icon={Handshake} color="#0ea5e9" label="Open deals" value={S.outcomes.open_deals} />
                <StatItem icon={Loader} color="#2563eb" label="In progress" value={S.outcomes.in_progress} />
                <StatItem icon={XCircle} color="#dc2626" label="Lost" value={S.outcomes.lost + S.outcomes.deals_lost} sub={S.outcomes.deals_lost ? `${S.outcomes.deals_lost} lost as deals` : undefined} onClick={() => toggle('status', statusId('LOST'))} active={!!f.status && f.status === statusId('LOST')} />
                <StatItem icon={Ban} color="#64748b" label="Unqualified" value={S.outcomes.unqualified} onClick={() => toggle('status', statusId('UNQUALIFIED'))} active={!!f.status && f.status === statusId('UNQUALIFIED')} />
                <StatItem icon={Trash2} color="#94a3b8" label="Junk" value={S.outcomes.junk} onClick={() => toggle('status', statusId('JUNK'))} active={!!f.status && f.status === statusId('JUNK')} />
              </StatSection>
              <StatSection title="Lead sources" icon={Target}>
                {S.sources.length ? (
                  S.sources.map((x) => <StatItem key={String(x.id)} icon={Target} color="#0369a1" label={x.label} value={x.count} sub={x.converted ? `${x.converted} converted` : undefined} onClick={() => toggle('source', String(x.id))} active={f.source === String(x.id)} />)
                ) : (
                  <p className="text-xs text-text-muted">No sources configured.</p>
                )}
              </StatSection>
              {S.campaigns.length > 0 && (
                <StatSection title="Campaigns" icon={Megaphone}>
                  {S.campaigns.map((x) => (
                    <StatItem key={x.id} icon={Megaphone} color="#6d28d9" label={x.label} value={x.count} onClick={() => toggle('campaign', String(x.id))} active={f.campaign === String(x.id)} />
                  ))}
                </StatSection>
              )}
              <StatSection title="Owners" icon={User}>
                {S.owners.length ? (
                  S.owners.map((x) => <StatItem key={String(x.id ?? 'none')} icon={User} color="#334155" label={x.name} value={x.count} sub={x.converted ? `${x.converted} converted` : undefined} onClick={() => toggle('assigned', String(x.id ?? 'none'))} active={f.assigned === String(x.id ?? 'none')} />)
                ) : (
                  <p className="text-xs text-text-muted">No leads.</p>
                )}
              </StatSection>
            </>
          )}
        </aside>
      </div>

      {leadOpen && <LeadDrawer lead={leadOpen.lead} statusLabel={leadOpen.status} onClose={() => setLeadOpen(null)} />}
      {actsOpen && <ActivitiesDrawer filters={f} kind={actsOpen.kind} title={actsOpen.title} onClose={() => setActsOpen(null)} />}
    </div>
  )
}
