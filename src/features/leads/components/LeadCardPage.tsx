import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Archive,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Handshake,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  PhoneCall,
  RotateCcw,
  Send,
  StickyNote,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { ROUTES } from '../../../routes'
import { GHOST_BTN, PRIMARY_BTN } from '../../fixedAsset/assetUiHelpers'
import { useActivities, useLead } from '../leads.data'
import { activitySpec, archiveLeadSpec, assignSpec, leadFormSpec, openConvert, runQuiet, statusSpec, type ActivityOpen } from '../leadsDialogs'
import { customerPath, daysSince, dealPath, fmtDate, fmtDt, isOpenActivity, leadPath, money, waDigits } from '../leadsHelpers'
import type { Activity, Lead } from '../leadsModels'
import { useLeadsWorkspace, type LeadsWorkspace } from '../useLeadsWorkspace'
import { ActivityIcon, ActivityItem, ColorBadge, EmptyBox, LeadsShell, Panel, QueryBox, ScoreBadge } from './LeadsUi'

// #lead/ID[/tab] of leads/index.php (lead-card.js): the lead record. Overview = profile on the left, the activity timeline in the centre,
// quick actions and "Up next" on the right; Activities = open / closed calls, meetings and tasks; History = changes + assignment history.
// Reads leads_ajax.php?action=get&id= and activities_ajax.php?action=list&origin=lead&id=.

const TABS: Array<[string, string]> = [
  ['overview', 'Overview'],
  ['activities', 'Activities'],
  ['history', 'History'],
]

const FILTERS: Array<[string, string]> = [
  ['all', 'All'],
  ['call', 'Calls'],
  ['meeting', 'Meetings'],
  ['task', 'Tasks'],
  ['email', 'Emails'],
  ['whatsapp', 'WhatsApp'],
  ['note', 'Notes'],
  ['audit', 'Changes'],
]

const byEffDate = (x: Activity, y: Activity) => String(x.eff_date || '9').localeCompare(String(y.eff_date || '9'))

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '' || children === false) return null
  return (
    <div className="flex gap-2.5 border-b border-border py-1.5 last:border-b-0">
      <span className="w-[110px] flex-none text-xs text-text-muted">{label}</span>
      <span className="min-w-0 break-words text-[13px] text-text">{children}</span>
    </div>
  )
}

function Profile({ lead }: { lead: Lead }) {
  const tags = (lead.tags ?? '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  const wa = waDigits(lead.phone_mobile || lead.phone)
  return (
    <div className="grid gap-3.5">
      <Panel title="Contact">
        <Row label="First name">{lead.firstname}</Row>
        <Row label="Last name">{lead.lastname}</Row>
        <Row label="Job title">{lead.position}</Row>
        <Row label="Email">
          {lead.email && (
            <a href={`mailto:${lead.email}`} className="text-brand hover:underline">
              {lead.email}
            </a>
          )}
        </Row>
        <Row label="Mobile">
          {lead.phone_mobile && (
            <span className="inline-flex items-center gap-1.5">
              <a href={`tel:${lead.phone_mobile}`} className="text-brand hover:underline">
                {lead.phone_mobile}
              </a>
              {wa.length >= 9 && (
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" title="Open in WhatsApp">
                  <MessageCircle size={13} color="#16a34a" />
                </a>
              )}
            </span>
          )}
        </Row>
        <Row label="Phone">
          {lead.phone && (
            <a href={`tel:${lead.phone}`} className="text-brand hover:underline">
              {lead.phone}
            </a>
          )}
        </Row>
        <Row label="Alt. phone">{lead.phone_alt}</Row>
      </Panel>
      <Panel title="Company">
        <Row label="Company">{lead.company}</Row>
        <Row label="Website">
          {lead.url && (
            <a href={lead.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
              {lead.url}
            </a>
          )}
        </Row>
        <Row label="Industry">{lead.industry}</Row>
        <Row label="Size">{lead.size}</Row>
        <Row label="Address">{[lead.address, lead.town, lead.state, lead.country].filter(Boolean).join(', ')}</Row>
        {lead.soc_id > 0 && (
          <Row label="Customer">
            <Link to={customerPath(lead.soc_id)} className="text-brand hover:underline">
              {lead.soc_nom || `#${lead.soc_id}`}
            </Link>
          </Row>
        )}
        {lead.deal_id > 0 && (
          <Row label="Deal">
            <Link to={dealPath(lead.deal_id)} className="text-brand hover:underline">
              {lead.deal_ref || `#${lead.deal_id}`}
            </Link>
          </Row>
        )}
      </Panel>
      <Panel title="Qualification">
        <Row label="Status">
          <ColorBadge color={lead.status_color} label={lead.status} />
        </Row>
        <Row label="Score">
          <ScoreBadge score={lead.score} />
        </Row>
        <Row label="Source">{lead.source}</Row>
        <Row label="Campaign">{lead.campaign}</Row>
        <Row label="External ref">{lead.external_source ? `${lead.external_source}${lead.external_id ? ` #${lead.external_id}` : ''}` : ''}</Row>
        <Row label="Product">{lead.product}</Row>
        <Row label="Service">{lead.service_interest}</Row>
        <Row label="Expected close">{fmtDate(lead.expected_close)}</Row>
        <Row label="Lost reason">{lead.lost_reason}</Row>
        <Row label="Owner">{lead.owner || 'Unassigned'}</Row>
        <Row label="Team">{lead.team}</Row>
        <Row label="Created by">{lead.creator}</Row>
        <Row label="Last contact">{fmtDate(lead.date_contact) || '-'}</Row>
        <Row label="First response">{lead.date_first_response ? fmtDt(lead.date_first_response) : 'Not contacted yet'}</Row>
        <Row label="Tags">
          {tags.length > 0 && (
            <span className="flex flex-wrap gap-1">
              {tags.map((t) => (
                <span key={t} className="rounded-full bg-surface-hover px-2 py-0.5 text-xs">
                  {t}
                </span>
              ))}
            </span>
          )}
        </Row>
        {lead.note && <div className="mt-2 whitespace-pre-wrap text-[12.5px] text-text">{lead.note}</div>}
      </Panel>
    </div>
  )
}

function Btn({ icon: Icon, label, onClick, show }: { icon: LucideIcon; label: string; onClick: () => void; show: boolean }) {
  if (!show) return null
  return (
    <button type="button" className={`${GHOST_BTN} w-full justify-start`} onClick={onClick}>
      <Icon size={14} /> {label}
    </button>
  )
}

function QuickActions({ ws, lead, items }: { ws: LeadsWorkspace; lead: Lead; items: Activity[] }) {
  const R = ws.rights
  const phone = lead.phone_mobile || lead.phone || ''
  const wa = waDigits(phone)
  const act = (o: ActivityOpen) => {
    const s = activitySpec(ws.ctx, 'lead', lead.id, o, () => undefined)
    if (s) ws.open(s)
  }
  const up = items.filter((a) => !a.audit && isOpenActivity(a)).sort(byEffDate).slice(0, 5)
  return (
    <div className="grid gap-3.5">
      <Panel title="Quick actions">
        <div className="grid gap-1.5">
          <Btn icon={Phone} label="Schedule call" show={R.write} onClick={() => act({ kind: 'call', phone })} />
          <Btn icon={Users} label="Schedule meeting" show={R.write} onClick={() => act({ kind: 'meeting' })} />
          <Btn icon={CheckSquare} label="Create task" show={R.write} onClick={() => act({ kind: 'task', subtype: 'followup' })} />
          <Btn icon={PhoneCall} label="Log a call" show={R.write} onClick={() => act({ kind: 'call', phone, logged: true })} />
          <Btn icon={StickyNote} label="Add note" show={R.write} onClick={() => act({ kind: 'note', logged: true })} />
          <Btn icon={Mail} label="Log email" show={R.write} onClick={() => act({ kind: 'email', logged: true })} />
          <Btn icon={MessageCircle} label="Log WhatsApp" show={R.write} onClick={() => act({ kind: 'whatsapp', logged: true, phone })} />
          {wa.length >= 9 && (
            <a className={`${GHOST_BTN} w-full justify-start`} href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} /> Open WhatsApp chat
            </a>
          )}
          {lead.email && (
            <a className={`${GHOST_BTN} w-full justify-start`} href={`mailto:${lead.email}`}>
              <Send size={14} /> Write email
            </a>
          )}
          <Btn icon={ArrowLeftRight} label="Change status" show={R.write} onClick={() => ws.open(statusSpec(ws.ctx, lead.id, lead.status_id, () => undefined))} />
          <Btn icon={UserPlus} label="Assign employee" show={R.assign} onClick={() => ws.open(assignSpec(ws.ctx, 'leads_ajax.php', lead.id, () => undefined))} />
          <Btn icon={Pencil} label="Edit lead" show={R.write} onClick={() => ws.open(leadFormSpec(ws.ctx, lead, () => undefined))} />
          <Btn icon={Handshake} label="Convert to customer" show={R.convert && !lead.converted && !lead.archived} onClick={() => void openConvert(ws.ctx, lead.id)} />
          <Btn icon={Archive} label="Archive lead" show={R.delete && !lead.archived} onClick={() => ws.open(archiveLeadSpec(ws.ctx, lead.id, lead.ref, () => undefined))} />
          <Btn icon={RotateCcw} label="Restore lead" show={R.delete && !!lead.archived} onClick={() => void runQuiet(ws.ctx, 'leads_ajax.php', { action: 'restore', id: lead.id })} />
        </div>
      </Panel>
      <Panel title="Up next">
        {up.length ? (
          up.map((a) => (
            <div key={a.id} className="flex items-start gap-2 border-b border-border py-1.5 last:border-b-0">
              <ActivityIcon a={a} />
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-text">{a.subject}</div>
                <div className={`text-[11.5px] ${a.overdue ? 'text-danger' : 'text-text-muted'}`}>
                  {a.overdue ? 'Overdue · ' : ''}
                  {fmtDt(a.eff_date)} · {a.user}
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="text-[12.5px] text-text-muted">Nothing scheduled. Plan the next step so this lead does not go cold.</div>
        )}
      </Panel>
    </div>
  )
}

function Timeline({ ws, items }: { ws: LeadsWorkspace; items: Activity[] }) {
  const [filter, setFilter] = useState('all')
  const list = items.filter((a) => filter === 'all' || (filter === 'audit' ? !!a.audit : a.type === filter))
  return (
    <Panel
      title="Activity timeline"
      actions={
        <div role="group" aria-label="Filter the timeline" className="inline-flex flex-wrap rounded-lg border border-border bg-surface p-0.5">
          {FILTERS.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className={`rounded-md px-2 py-0.5 text-xs font-medium ${filter === v ? 'bg-brand text-white' : 'text-text-muted hover:text-text'}`}>
              {l}
            </button>
          ))}
        </div>
      }
    >
      {list.length ? list.map((a) => <ActivityItem key={a.id} a={a} ws={ws} />) : <EmptyBox title="Nothing here yet">Schedule a call or meeting, or add a note from Quick actions.</EmptyBox>}
    </Panel>
  )
}

function ActivitiesTab({ ws, lead, items }: { ws: LeadsWorkspace; lead: Lead; items: Activity[] }) {
  const acts = items.filter((a) => !a.audit)
  const open = acts.filter(isOpenActivity).sort(byEffDate)
  const overdue = open.filter((a) => a.overdue)
  const upcoming = open.filter((a) => !a.overdue)
  const closed = acts.filter((a) => a.status === 'done' || a.status === 'cancelled')
  const act = (o: ActivityOpen) => {
    const s = activitySpec(ws.ctx, 'lead', lead.id, o, () => undefined)
    if (s) ws.open(s)
  }
  const phone = lead.phone_mobile || lead.phone || ''
  const group = (title: string, list: Activity[], empty: string) => (
    <>
      <h4 className="mt-3 text-xs font-semibold text-text-muted">
        {title} ({list.length})
      </h4>
      {list.length ? list.map((a) => <ActivityItem key={a.id} a={a} ws={ws} />) : <div className="py-2 text-[12.5px] text-text-muted">{empty}</div>}
    </>
  )
  return (
    <Panel
      title="Calls, meetings and tasks"
      actions={
        ws.rights.write && (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'call', phone })}>
              <Phone size={13} /> Call
            </button>
            <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'meeting' })}>
              <Users size={13} /> Meeting
            </button>
            <button type="button" className={GHOST_BTN} onClick={() => act({ kind: 'task', subtype: 'followup' })}>
              <CheckSquare size={13} /> Task
            </button>
          </div>
        )
      }
    >
      {group('Overdue', overdue, 'Nothing overdue.')}
      {group('Upcoming and open', upcoming, 'Nothing scheduled.')}
      {group('Completed and cancelled', closed, 'Nothing completed yet.')}
    </Panel>
  )
}

function HistoryTab({ ws, lead, items }: { ws: LeadsWorkspace; lead: Lead; items: Activity[] }) {
  const audit = items.filter((a) => a.audit)
  const asg = lead.assignments ?? []
  return (
    <div className="grid gap-3.5">
      <Panel title="Changes">{audit.length ? audit.map((a) => <ActivityItem key={a.id} a={a} ws={ws} />) : <div className="text-sm text-text-muted">No changes recorded yet.</div>}</Panel>
      <Panel title="Assignment history">
        {asg.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase text-text-faint">
                  <th className="px-2 py-1.5">Date</th>
                  <th className="px-2">From</th>
                  <th className="px-2">To</th>
                  <th className="px-2">Method</th>
                  <th className="px-2">By</th>
                  <th className="px-2">Reason</th>
                </tr>
              </thead>
              <tbody>
                {asg.map((a, n) => (
                  <tr key={n} className="border-t border-border text-text">
                    <td className="px-2 py-1.5">{fmtDt(a.date)}</td>
                    <td className="px-2">{a.from || 'Unassigned'}</td>
                    <td className="px-2 font-semibold">{a.to || 'Unassigned'}</td>
                    <td className="px-2">{a.method}</td>
                    <td className="px-2">{a.by ?? ''}</td>
                    <td className="px-2">{a.reason ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-sm text-text-muted">No assignments recorded yet.</div>
        )}
      </Panel>
    </div>
  )
}

export function LeadCardPage() {
  const ws = useLeadsWorkspace()
  const params = useParams()
  const id = Number(params.id) || 0
  const tab = TABS.some(([k]) => k === params.tab) ? (params.tab as string) : 'overview'
  const leadQ = useLead(id)
  const actsQ = useActivities('lead', id)
  const lead = leadQ.data
  const items = actsQ.data ?? []
  const R = ws.rights
  const openCount = items.filter((a) => !a.audit && isOpenActivity(a)).length

  return (
    <LeadsShell
      ws={ws}
      active="leads"
      title={lead ? `${lead.ref ?? ''} — ${lead.name}` : 'Lead Management'}
      actions={
        <>
          <Link to={ROUTES.leadsLeads} className={GHOST_BTN}>
            <ArrowLeft size={14} /> Back
          </Link>
          {lead && R.convert && !lead.converted && !lead.archived && (
            <button type="button" className={PRIMARY_BTN} onClick={() => void openConvert(ws.ctx, lead.id)}>
              <ArrowLeftRight size={14} /> Convert to customer
            </button>
          )}
        </>
      }
    >
      <QueryBox loading={leadQ.isLoading || actsQ.isLoading} error={leadQ.error ?? actsQ.error} onRetry={() => void Promise.all([leadQ.refetch(), actsQ.refetch()])} what="this lead">
        {lead && (
          <div className="space-y-3.5">
            <Panel>
              <div className="flex flex-wrap items-start justify-between gap-3.5">
                <div className="min-w-[260px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold text-text!">{lead.name}</h2>
                    <ColorBadge color={lead.status_color} label={lead.status} />
                    <ScoreBadge score={lead.score} />
                    {lead.priority && lead.priority !== 'normal' && <ColorBadge color="#b45309" label={`${lead.priority.charAt(0).toUpperCase()}${lead.priority.slice(1)} priority`} />}
                    {!!lead.archived && (
                      <ColorBadge color="#475569" label="Archived">
                        <Archive size={10} />
                      </ColorBadge>
                    )}
                    {lead.converted && (
                      <ColorBadge color="#15803d" label="Converted">
                        <CheckCircle2 size={10} />
                      </ColorBadge>
                    )}
                  </div>
                  {lead.company && (
                    <div className="mt-0.5 text-text-muted">
                      {lead.company}
                      {lead.position ? ` - ${lead.position}` : ''}
                    </div>
                  )}
                  <div className="mt-1 text-xs text-text-muted">
                    {lead.ref ?? ''} · created {fmtDate(lead.datec) || '-'} ({daysSince(lead.datec)}d ago) · owner {lead.owner || 'unassigned'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-text-muted">ESTIMATED VALUE</div>
                  <b className="text-[17px] text-text">
                    {money(lead.value)} {lead.currency || ws.currency}
                  </b>
                </div>
              </div>
            </Panel>
            <nav aria-label="Lead record sections" className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-surface-alt p-1.5">
              {TABS.map(([k, l]) => (
                <Link key={k} to={leadPath(id, k)} data-keep-visible aria-current={tab === k ? 'page' : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-brand hover:bg-surface-hover'}`}>
                  {l}
                  {k === 'activities' && openCount > 0 && <span className="ml-1 rounded-full bg-surface-hover px-1.5 text-[10px] text-text">{openCount}</span>}
                </Link>
              ))}
            </nav>
            {tab === 'overview' ? (
              <div className="grid items-start gap-3.5 xl:grid-cols-[minmax(250px,300px)_minmax(0,1fr)_minmax(220px,260px)]">
                <Profile lead={lead} />
                <Timeline ws={ws} items={items} />
                <QuickActions ws={ws} lead={lead} items={items} />
              </div>
            ) : tab === 'activities' ? (
              <ActivitiesTab ws={ws} lead={lead} items={items} />
            ) : (
              <HistoryTab ws={ws} lead={lead} items={items} />
            )}
          </div>
        )}
      </QueryBox>
    </LeadsShell>
  )
}
