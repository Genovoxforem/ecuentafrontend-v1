import { useState } from 'react'
import { Download } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, QueryGate, SALON_BTN, TD, TH, downloadCsv, money } from './SalonUi'

// Salon & Spa > Messaging (classic #/messaging, "Messaging & waitlist"): Reminders (notification queue), Reviews, Campaigns and Waitlist, and
// Salon & Spa > Online (classic #/online, "Online booking & portal"): pending online booking requests. Each tab reads the classic action
// (notificationList, reviewList + reviewStats, campaignList, waitlistList, requestList). Read-only here: queueing reminders, consent switches, moderation,
// saving / sending campaigns, adding to the waitlist, confirming / rejecting requests and the client portal link are not wired yet.
const BADGE = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium'
const ON = `${BADGE} bg-success-bg text-success-fg`
const OFF = `${BADGE} bg-surface-hover text-text-muted`
const GOLD = `${BADGE} bg-warning-bg text-warning-fg`
const SOON = `${BADGE} bg-brand/10 text-brand`

function Rows({ head, rows, empty, children }: { head: string[]; rows: unknown[] | undefined; empty: string; children: React.ReactNode }) {
  if (!rows) return <Empty big="Loading…" />
  if (!rows.length) return <Empty big={empty} />
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border bg-surface-alt">
          {head.map((h) => (
            <th key={h} className={TH}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

function RemindersTab() {
  const q = useSalonQuery<{ sending_enabled: boolean; notifications: Array<{ id: number; template: string; channel: string; appointment_id?: number | null; state: string; created_at: string }> }>('notificationList')
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Notification queue" action={q.data && !q.data.sending_enabled ? <span className={SOON}>sending off</span> : undefined}>
        <Rows head={['Template', 'Channel', 'Appt', 'State', 'When']} rows={q.data?.notifications} empty="Queue is empty.">
          {(q.data?.notifications ?? []).map((n) => (
            <tr key={n.id} className="border-b border-border last:border-0">
              <td className={TD}>{n.template}</td>
              <td className={TD}>
                <span className={GOLD}>{n.channel}</span>
              </td>
              <td className={`${TD} text-text-muted`}>{n.appointment_id ? `#${n.appointment_id}` : '—'}</td>
              <td className={TD}>{n.state === 'SENT' ? <span className={ON}>Sent</span> : n.state === 'QUEUED' ? <span className={SOON}>Queued</span> : <span className={OFF}>{n.state}</span>}</td>
              <td className={`${TD} text-xs text-text-muted`}>{n.created_at}</td>
            </tr>
          ))}
        </Rows>
      </Panel>
    </QueryGate>
  )
}

interface Review {
  id: number
  rating?: number | null
  client?: string | null
  service?: string | null
  staff?: string | null
  comment?: string | null
  status: string
}
interface ReviewStats {
  average: number
  count: number
  pending_moderation: number
  distribution: Record<string, number>
  by_staff: Array<{ staff_id: number; staff?: string | null; avg: number; count?: number }>
}
const stars = (n?: number | null) => (n ? '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n) : '—')

function ReviewsTab() {
  const [status, setStatus] = useState('')
  const list = useSalonQuery<{ reviews: Review[] }>('reviewList', { status })
  const stats = useSalonQuery<ReviewStats>('reviewStats').data
  const dist = stats?.distribution ?? {}
  const maxd = Math.max(1, ...[5, 4, 3, 2, 1].map((k) => dist[k] || 0))
  const rows = list.data?.reviews
  const FILTERS: Array<[string, string]> = [['', 'All'], ['PENDING', 'Pending'], ['PUBLISHED', 'Published'], ['HIDDEN', 'Hidden'], ['INVITED', 'Invited']]
  return (
    <div className="space-y-4">
      <Panel title="Ratings">
        <div className="flex flex-wrap items-center gap-8 p-4">
          <div className="text-center">
            <div className="text-4xl font-extrabold text-text!">{stats ? stats.average.toFixed(1) : '—'}</div>
            <div className="tracking-widest text-warning-fg">{stats ? stars(Math.round(stats.average)) : ''}</div>
            <div className="text-xs text-text-muted">{stats ? `${stats.count} review${stats.count === 1 ? '' : 's'}` : ''}</div>
          </div>
          <div className="min-w-52 flex-1">
            {[5, 4, 3, 2, 1].map((k) => (
              <div key={k} className="my-0.5 flex items-center gap-2 text-xs text-text-muted">
                <span className="w-2.5">{k}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-hover">
                  <div className="h-full rounded-full bg-warning-fg" style={{ width: `${((dist[k] || 0) / maxd) * 100}%` }} />
                </div>
                <span className="w-6 text-right">{dist[k] || 0}</span>
              </div>
            ))}
          </div>
          {stats && stats.pending_moderation > 0 && <span className={SOON}>{stats.pending_moderation} awaiting moderation</span>}
        </div>
      </Panel>
      {stats && stats.by_staff.length > 0 && (
        <Panel title="By team member">
          <Rows head={['Team', 'Avg', 'Reviews']} rows={stats.by_staff} empty="">
            {stats.by_staff.map((s) => (
              <tr key={s.staff_id} className="border-b border-border last:border-0">
                <td className={TD}>{s.staff || '—'}</td>
                <td className={`${TD} text-warning-fg`}>{s.avg.toFixed(1)}</td>
                <td className={TD}>{s.count ?? ''}</td>
              </tr>
            ))}
          </Rows>
        </Panel>
      )}
      <Panel
        title="Reviews"
        action={
          <div className="flex items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-lg border border-border">
              {FILTERS.map(([v, l]) => (
                <button key={v} type="button" onClick={() => setStatus(v)} aria-pressed={status === v} className={`px-3 py-1.5 text-xs font-medium ${status === v ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                  {l}
                </button>
              ))}
            </div>
            <button type="button" className={SALON_BTN} disabled={!rows?.length} onClick={() => rows && downloadCsv('salon-reviews.csv', ['Rating', 'Client', 'Service', 'Staff', 'Comment', 'Status'], rows.map((r) => [r.rating ?? '', r.client ?? '', r.service ?? '', r.staff ?? '', r.comment ?? '', r.status]))}>
              <Download size={13} /> CSV
            </button>
          </div>
        }
      >
        <Rows head={['Rating', 'Client', 'Service / team', 'Comment', 'Status']} rows={rows} empty="No reviews yet.">
          {(rows ?? []).map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={`${TD} whitespace-nowrap tracking-wider text-warning-fg`}>{stars(r.rating)}</td>
              <td className={TD}>{r.client || '—'}</td>
              <td className={`${TD} text-xs text-text-muted`}>{[r.service, r.staff].filter(Boolean).join(' · ') || '—'}</td>
              <td className={`${TD} max-w-72`}>{r.comment || <span className="text-text-muted">—</span>}</td>
              <td className={TD}>{r.status === 'PUBLISHED' ? <span className={ON}>Published</span> : r.status === 'HIDDEN' ? <span className={OFF}>Hidden</span> : r.status === 'PENDING' ? <span className={SOON}>Pending</span> : <span className={OFF}>Invited</span>}</td>
            </tr>
          ))}
        </Rows>
      </Panel>
    </div>
  )
}

const SEGMENT: Record<string, string> = { all: 'All clients', lapsed: 'Lapsed', new: 'New', tag: 'Tag' }
function CampaignsTab() {
  const q = useSalonQuery<{ sending_enabled: boolean; campaigns: Array<{ id: number; name: string; segment: string; seg_param?: string | null; state: string; queued?: number | null }> }>('campaignList')
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Campaigns">
        <Rows head={['Name', 'Audience', 'State', 'Queued']} rows={q.data?.campaigns} empty="No campaigns yet.">
          {(q.data?.campaigns ?? []).map((c) => (
            <tr key={c.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <b>{c.name}</b>
              </td>
              <td className={`${TD} text-text-muted`}>
                {SEGMENT[c.segment] || c.segment}
                {c.seg_param ? ` · ${c.seg_param}` : ''}
              </td>
              <td className={TD}>{c.state === 'SENT' ? <span className={ON}>Sent</span> : <span className={SOON}>Draft</span>}</td>
              <td className={`${TD} text-text-muted`}>{c.queued || '—'}</td>
            </tr>
          ))}
        </Rows>
        {q.data && !q.data.sending_enabled && <p className="border-t border-border px-4 py-3 text-xs text-text-muted">Delivery is off (SALON_NOTIFICATIONS) — campaigns queue but won&apos;t send until it&apos;s enabled and a WhatsApp session is connected.</p>}
      </Panel>
    </QueryGate>
  )
}

function WaitlistTab() {
  const q = useSalonQuery<{ waitlist: Array<{ id: number; client_name: string; notes?: string | null; preferred_date?: string | null; state: string }> }>('waitlistList', { state: 'WAITING' })
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Waiting">
        <Rows head={['Client', 'Preferred', 'State']} rows={q.data?.waitlist} empty="Waitlist is empty.">
          {(q.data?.waitlist ?? []).map((w) => (
            <tr key={w.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <b>{w.client_name}</b>
                {w.notes && <div className="text-xs text-text-muted">{w.notes}</div>}
              </td>
              <td className={`${TD} text-text-muted`}>{w.preferred_date || 'any'}</td>
              <td className={TD}>{w.state === 'OFFERED' ? <span className={GOLD}>Offered</span> : <span className={SOON}>{w.state}</span>}</td>
            </tr>
          ))}
        </Rows>
      </Panel>
    </QueryGate>
  )
}

export function SalonMessaging() {
  const [tab, setTab] = useState('notifications')
  const tabs: Array<[string, string]> = [['notifications', 'Reminders'], ['reviews', 'Reviews'], ['campaigns', 'Campaigns'], ['waitlist', 'Waitlist']]
  return (
    <div className="space-y-4">
      <div className="inline-flex overflow-hidden rounded-lg border border-border" role="tablist">
        {tabs.map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm font-medium ${tab === t ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'notifications' ? <RemindersTab /> : tab === 'reviews' ? <ReviewsTab /> : tab === 'campaigns' ? <CampaignsTab /> : <WaitlistTab />}
    </div>
  )
}

export function SalonOnline() {
  const q = useSalonQuery<{ requests: Array<{ id: number; reference: string; name: string; staff?: string | null; deposit?: number; notes?: string | null; phone?: string | null; email?: string | null; date?: string | null; time?: string | null }> }>('requestList', { state: 'PENDING' })
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Online booking requests">
        <Rows head={['Ref', 'Name', 'Contact', 'When']} rows={q.data?.requests} empty="No pending requests.">
          {(q.data?.requests ?? []).map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={`${TD} text-text-muted`}>{r.reference}</td>
              <td className={TD}>
                <b>{r.name}</b>
                {r.staff && <span className="text-xs text-text-muted"> · prefers {r.staff}</span>}
                {(r.deposit ?? 0) > 0 && <span className={`${GOLD} ml-2`}>deposit {money(r.deposit)}</span>}
                {r.notes && <div className="text-xs text-text-muted">{r.notes}</div>}
              </td>
              <td className={`${TD} text-text-muted`}>{r.phone || r.email || '—'}</td>
              <td className={`${TD} text-text-muted`}>{`${r.date || 'any'} ${r.time || ''}`}</td>
            </tr>
          ))}
        </Rows>
      </Panel>
    </QueryGate>
  )
}
