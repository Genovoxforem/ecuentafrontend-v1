import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Bell, Check, Download, ExternalLink, MessageCircle, RefreshCw, Users, X } from 'lucide-react'
import { getBackendUrl } from '../../../api/backends'
import { salonGet, salonPost } from '../salon.api'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { ClientPick, useSalonRight, type PickedClient } from './SalonPickers'
import { Empty, Field, Panel, QueryGate, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, TD, TH, downloadCsv, fmtDT, money } from './SalonUi'

// Salon & Spa > Messaging (classic #/messaging): Reminders (notification queue), Reviews and Campaigns (the Waitlist has its own menu since 2 Dec), and
// Salon & Spa > Online (classic #/online, "Online booking & portal"): pending online booking requests. Each tab reads the classic action
// (notificationList, reviewList + reviewStats, campaignList, requestList). Wired: the Reminders tab (queue reminders / review requests / rebooking nudge,
// consent switches, WhatsApp button) and Online (confirm / reject, client portal link). Reviews > Publish / Hide (reviewModerate) and Campaigns > New campaign (campaignAudience, campaignSave, campaignSend, campaignDelete) are wired as the live app has them (none run on the live salon).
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

interface Notification {
  id: number
  template: string
  channel: string
  client?: string | null
  appointment_id?: number | null
  state: string
  error?: string | null
  attempts?: number
  created_at: string
}
const MSG_NAMES: Record<string, string> = { reminder: 'Appointment reminder', receipt: 'Payment receipt', booking_confirm: 'Booking confirmation', review_request: 'Review request', rebooking: 'Rebooking nudge', campaign: 'Campaign', staff_alert: 'Staff alert' }
const msgName = (t: string) => MSG_NAMES[t] || (t ? t.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '—')
const CH_NAMES: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' }
const msgWhy = (e?: string | null) => (!e ? '' : /not_connected|unconfigured/.test(e) ? 'WhatsApp not connected' : e === 'no_phone' ? 'No phone number' : e === 'no_email' ? 'No email address' : /click-to-send/.test(e) ? 'Sent with the WhatsApp button instead' : e.replace(/_/g, ' '))
const msgResult = (d: { queued?: number; skipped_no_consent?: number; duplicate?: number }) => `${d.queued ? `${d.queued} queued` : 'Nothing new to queue'}${d.skipped_no_consent ? ` · ${d.skipped_no_consent} skipped (no consent or blocked)` : ''}${d.duplicate ? ` · ${d.duplicate} already queued` : ''}`
const dayPlus = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}
function MsgState({ n }: { n: Notification }) {
  return n.state === 'SENT' ? <span className={ON}>Sent</span> : n.state === 'QUEUED' ? <span className={GOLD}>Waiting</span> : n.state === 'SKIPPED' ? <span className={SOON}>Skipped</span> : n.state === 'DEAD' ? <span className={OFF}>Gave up</span> : <span className={OFF}>{n.state === 'FAILED' ? 'Failed' : n.state}</span>
}

// Messaging > Reminders as the live app has it: a sending status bar, "Appointment reminders" (queueReminders {date}), "Follow-up messages" (queueFollowups
// {type: review, date} and {type: rebooking, days: 30}), "Client message consent" (consentGet {soc_id} / consentSet {soc_id, channel, granted}) and the Message log
// (notificationList). The WhatsApp button of a review request asks reviewInvite {appointment_id} for the wa.me link and opens it.
function RemindersTab() {
  const qc = useQueryClient()
  const q = useSalonQuery<{ sending_enabled: boolean; notifications: Notification[] }>('notificationList')
  const [date, setDate] = useState(dayPlus(1))
  const [fbDate, setFbDate] = useState(dayPlus(-1))
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [manual, setManual] = useState<Array<{ appointment_id: number; client?: string | null }> | null>(null)
  const [soc, setSoc] = useState<PickedClient | null>(null)
  const [cons, setCons] = useState<Record<string, boolean> | null>(null)
  const rows = q.isError ? [] : q.data?.notifications
  const stuck = (rows ?? []).filter((n) => n.state === 'QUEUED' && /not_connected|unconfigured/.test(n.error || ''))
  const status: [boolean, string] | null = !q.data
    ? null
    : !q.data.sending_enabled
      ? [false, 'Sending is switched off. Messages are saved below, but nothing is sent to clients.']
      : stuck.length
        ? [false, `WhatsApp is not connected, so ${stuck.length} ${stuck.length > 1 ? 'messages are' : 'message is'} waiting. They go out automatically once WhatsApp reconnects.`]
        : [true, 'Sending is on. Waiting messages go out within a minute.']
  const run = async (key: string, action: string, params: Record<string, string | number>) => {
    setBusy(key)
    setNote(null)
    try {
      const d = await salonPost<{ queued?: number; skipped_no_consent?: number; duplicate?: number; manual?: Array<{ appointment_id: number; client?: string | null }> }>(action, params)
      setNote({ ok: true, text: msgResult(d) })
      if (key === 'review') setManual(d.manual ?? [])
      await qc.invalidateQueries({ queryKey: ['salon', 'notificationList'] })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not queue.' })
    } finally {
      setBusy('')
    }
  }
  const pick = async (c: PickedClient | null) => {
    if (!c) return
    setSoc(c)
    setCons(null)
    try {
      setCons((await salonGet<{ consent: Record<string, boolean> }>('consentGet', { soc_id: c.id })).consent)
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not load the choices.' })
    }
  }
  const toggle = async (ch: string) => {
    if (!soc || !cons) return
    try {
      await salonPost('consentSet', { soc_id: soc.id, channel: ch, granted: cons[ch] ? 0 : 1 })
      setNote({ ok: true, text: `${CH_NAMES[ch]} ${cons[ch] ? 'turned off for' : 'turned on for'} ${soc.name}` })
      setCons({ ...cons, [ch]: !cons[ch] })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    }
  }
  const wa = async (appointmentId: number) => {
    const w = window.open('', '_blank')
    try {
      const d = await salonPost<{ already_reviewed?: boolean; wa_url?: string; url?: string }>('reviewInvite', { appointment_id: appointmentId })
      if (d.already_reviewed) {
        w?.close()
        return setNote({ ok: true, text: 'This visit has already been reviewed' })
      }
      if (d.wa_url && w) w.location.href = d.wa_url
      else {
        w?.close()
        setNote({ ok: false, text: `No phone number. Link: ${d.url ?? ''}` })
      }
    } catch (e) {
      w?.close()
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not open WhatsApp.' })
    }
  }
  const dateRow = (label: string, v: string, set: (x: string) => void, button: ReactNode) => (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-48 flex-1">
        <Field label={label}>
          <input type="date" className={`${SALON_INPUT} w-full`} value={v} onChange={(e) => set(e.target.value)} />
        </Field>
      </div>
      {button}
    </div>
  )
  return (
    <div className="space-y-4">
      {status && (
        <p role="status" className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${status[0] ? 'border-success-fg/30 bg-success-bg text-success-fg' : 'border-warning-fg/30 bg-warning-bg text-warning-fg'}`}>
          {status[0] ? <Check size={15} /> : <AlertTriangle size={15} />} {status[1]}
        </p>
      )}
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {note.text}
        </p>
      )}
      <Panel flat title="Appointment reminders">
        <div className="space-y-3 p-4">
          {dateRow(
            'Appointments on',
            date,
            setDate,
            <button type="button" className={SALON_BTN_PRIMARY} disabled={busy === 'rem'} onClick={() => void run('rem', 'queueReminders', { date })}>
              <Bell size={14} /> {busy === 'rem' ? 'Queuing…' : 'Queue reminders'}
            </button>,
          )}
          <p className="max-w-3xl text-xs text-text-muted">Reminders are queued automatically every evening for the next day's bookings. Use this to queue them now for any date. Each appointment gets one reminder, and only clients who agreed to messages receive it.</p>
        </div>
      </Panel>
      <Panel flat title="Follow-up messages">
        <div className="space-y-3 p-4">
          {dateRow(
            'Ask for a review: visits completed on',
            fbDate,
            setFbDate,
            <button type="button" className={SALON_BTN_PRIMARY} disabled={busy === 'review'} onClick={() => void run('review', 'queueFollowups', { type: 'review', date: fbDate })}>
              {busy === 'review' ? 'Queuing…' : 'Queue review requests'}
            </button>,
          )}
          {manual && manual.length > 0 && (
            <div className="rounded-lg border border-border p-3 text-sm">
              <b>
                {manual.length} client{manual.length > 1 ? 's have' : ' has'} not agreed to automatic messages.
              </b>{' '}
              Send the review link yourself:
              <div className="mt-2 flex flex-wrap gap-2">
                {manual.map((m) => (
                  <button key={m.appointment_id} type="button" className={SALON_BTN} onClick={() => void wa(m.appointment_id)}>
                    <MessageCircle size={14} /> {m.client || `Visit #${m.appointment_id}`}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="max-w-3xl text-xs text-text-muted">
            Each client gets a thank-you message with their own review link for that visit. Visits already reviewed are skipped. If WhatsApp sending is off, press <b>WhatsApp</b> on the message below to send it yourself.
          </p>
          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <div className="min-w-64 flex-1">
              <b className="text-sm">Rebooking nudge</b>
              <p className="text-xs text-text-muted">Invites clients whose visit was 30 days ago to book again, with a link to the online booking page. Clients who already have a booking coming up are skipped.</p>
            </div>
            <button type="button" className={SALON_BTN} disabled={busy === 'rebooking'} onClick={() => void run('rebooking', 'queueFollowups', { type: 'rebooking', days: 30 })}>
              {busy === 'rebooking' ? 'Queuing…' : 'Queue rebooking nudge'}
            </button>
          </div>
        </div>
      </Panel>
      <Panel flat overflowVisible title="Client message consent">
        <div className="space-y-3 p-4">
          {soc ? (
            <>
              <div className="flex items-center gap-3">
                <b>{soc.name}</b>
                <button type="button" className="text-sm text-brand hover:underline" onClick={() => { setSoc(null); setCons(null) }}>
                  Change client
                </button>
              </div>
              {cons ? (
                <div role="group" aria-label={`Message channels for ${soc.name}`} className="flex flex-wrap gap-2">
                  {['whatsapp', 'sms', 'email'].map((ch) => (
                    <button key={ch} type="button" aria-pressed={!!cons[ch]} className={cons[ch] ? SALON_BTN_PRIMARY : SALON_BTN} onClick={() => void toggle(ch)}>
                      {cons[ch] ? <Check size={14} /> : <X size={14} />} {CH_NAMES[ch]}: {cons[ch] ? 'On' : 'Off'}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-text-muted">Loading…</p>
              )}
            </>
          ) : (
            <ClientPick value={null} onPick={(c) => void pick(c)} placeholder="Pick a client to see their choices…" />
          )}
          <p className="text-xs text-text-muted">Clients only receive messages on the channels switched on here.</p>
        </div>
      </Panel>
      <Panel
        title="Message log"
        action={
          <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => void q.refetch()}>
            <RefreshCw size={14} /> Refresh
          </button>
        }
      >
        <Rows head={['Message', 'Client', 'Channel', 'Status', 'Created']} rows={rows} empty={q.isError ? (q.error instanceof Error ? q.error.message : 'Could not load.') : 'No messages yet.'}>
          {(rows ?? []).map((n) => (
            <tr key={n.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <b>{msgName(n.template)}</b>
                {n.appointment_id ? <div className="text-xs text-text-muted">Appointment #{n.appointment_id}</div> : null}
              </td>
              <td className={TD}>{n.client || <span className="text-text-muted">—</span>}</td>
              <td className={TD}>{CH_NAMES[n.channel] || n.channel}</td>
              <td className={TD}>
                <MsgState n={n} />
                {n.state !== 'SENT' && msgWhy(n.error) ? (
                  <div className="text-xs text-text-muted">
                    {msgWhy(n.error)}
                    {n.state === 'QUEUED' && n.attempts ? ` · tried ${n.attempts} ${n.attempts > 1 ? 'times' : 'time'}` : ''}
                  </div>
                ) : null}
              </td>
              <td className={`${TD} whitespace-nowrap text-xs text-text-muted`}>
                {fmtDT(n.created_at)}
                {n.template === 'review_request' && n.appointment_id ? (
                  <button type="button" className={`${SALON_BTN} ml-2 py-1`} title="Open WhatsApp with this client's review link" onClick={() => void wa(n.appointment_id as number)}>
                    <MessageCircle size={13} /> WhatsApp
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </Rows>
      </Panel>
    </div>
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
  submitted_at?: string | null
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
  const qc = useQueryClient()
  const [status, setStatus] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const list = useSalonQuery<{ reviews: Review[] }>('reviewList', { status })
  const stats = useSalonQuery<ReviewStats>('reviewStats').data
  const dist = stats?.distribution ?? {}
  const maxd = Math.max(1, ...[5, 4, 3, 2, 1].map((k) => dist[k] || 0))
  const rows = list.data?.reviews
  const FILTERS: Array<[string, string]> = [['', 'All'], ['PENDING', 'Pending'], ['PUBLISHED', 'Published'], ['HIDDEN', 'Hidden'], ['INVITED', 'Invited']]
  const moderate = async (id: number, to: 'PUBLISHED' | 'HIDDEN') => {
    setNote(null)
    try {
      await salonPost('reviewModerate', { id, status: to })
      setNote({ ok: true, text: to === 'PUBLISHED' ? 'Review published' : 'Review hidden' })
      void qc.invalidateQueries({ queryKey: ['salon', 'reviewList'] })
      void qc.invalidateQueries({ queryKey: ['salon', 'reviewStats'] })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    }
  }
  const status3 = (r: Review) => (r.status === 'PUBLISHED' ? <span className={ON}>Published</span> : r.status === 'HIDDEN' ? <span className={SOON}>Hidden</span> : r.status === 'PENDING' ? <span className={GOLD}>Pending</span> : <span className={SOON}>Invited</span>)
  return (
    <div className="space-y-4">
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {note.text}
        </p>
      )}
      <Panel title="Ratings">
        <div className="flex flex-wrap items-center gap-8 p-4">
          <div className="text-center">
            <div className="text-4xl font-extrabold text-text!">{stats && stats.count ? stats.average.toFixed(1) : '—'}</div>
            {stats && stats.count > 0 && <div role="img" aria-label={`${Math.round(stats.average)} out of 5 stars`} className="tracking-widest text-warning-fg">{stars(Math.round(stats.average))}</div>}
            <div className="mt-1 text-xs text-text-muted">{stats ? `${stats.count} published` : ''}</div>
          </div>
          <div aria-label="Ratings by number of stars" className="min-w-52 flex-1">
            {[5, 4, 3, 2, 1].map((k) => (
              <div key={k} className="my-0.5 flex items-center gap-2 text-xs text-text-muted">
                <span className="w-6">{k}★</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-hover">
                  <div className="h-full rounded-full bg-warning-fg" style={{ width: `${((dist[k] || 0) / maxd) * 100}%` }} />
                </div>
                <span className="w-6 text-right">{dist[k] || 0}</span>
              </div>
            ))}
          </div>
          {stats && stats.pending_moderation > 0 && <span className={GOLD}>{stats.pending_moderation} waiting for approval</span>}
        </div>
      </Panel>
      {stats && stats.by_staff.length > 0 && (
        <Panel title="By team member">
          <Rows head={['Team member', 'Average', 'Reviews']} rows={stats.by_staff} empty="">
            {stats.by_staff.map((s) => (
              <tr key={s.staff_id} className="border-b border-border last:border-0">
                <td className={TD}>{s.staff || '—'}</td>
                <td className={`${TD} text-warning-fg`}>{s.avg.toFixed(2)}</td>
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
            <div role="tablist" aria-label="Filter reviews" className="inline-flex overflow-hidden rounded-lg border border-border">
              {FILTERS.map(([v, l]) => (
                <button key={v} type="button" role="tab" aria-selected={status === v} onClick={() => setStatus(v)} className={`px-3 py-1.5 text-xs font-medium ${status === v ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                  {l}
                </button>
              ))}
            </div>
            <button type="button" className={SALON_BTN} disabled={!rows?.length} onClick={() => rows && downloadCsv('salon-reviews.csv', ['Rating', 'Client', 'Service', 'Staff', 'Comment', 'Status', 'Submitted'], rows.map((r) => [r.rating ?? '', r.client ?? '', r.service ?? '', r.staff ?? '', r.comment ?? '', r.status, r.submitted_at ?? '']))}>
              <Download size={13} /> CSV
            </button>
          </div>
        }
      >
        <Rows head={['Rating', 'Client', 'Service / team member', 'Comment', 'Status', '']} rows={rows} empty="No reviews here yet.">
          {(rows ?? []).map((r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={`${TD} whitespace-nowrap`}>{r.rating ? <span role="img" aria-label={`${r.rating} out of 5 stars`} className="tracking-wider text-warning-fg">{stars(r.rating)}</span> : <span className="text-text-muted">Not rated yet</span>}</td>
              <td className={TD}>{r.client || '—'}</td>
              <td className={`${TD} text-xs text-text-muted`}>{[r.service, r.staff].filter(Boolean).join(' · ') || '—'}</td>
              <td className={`${TD} max-w-72`}>{r.comment || <span className="text-text-muted">—</span>}</td>
              <td className={TD}>{status3(r)}</td>
              <td className={`${TD} whitespace-nowrap text-right`}>
                <span className="inline-flex gap-2">
                  {r.rating && r.status !== 'PUBLISHED' ? (
                    <button type="button" className={SALON_BTN_PRIMARY} aria-label={`Publish the review of ${r.client || 'this client'}`} onClick={() => void moderate(r.id, 'PUBLISHED')}>
                      Publish
                    </button>
                  ) : null}
                  {r.rating && r.status !== 'HIDDEN' ? (
                    <button type="button" className={SALON_BTN} aria-label={`Hide the review of ${r.client || 'this client'}`} onClick={() => void moderate(r.id, 'HIDDEN')}>
                      Hide
                    </button>
                  ) : null}
                </span>
              </td>
            </tr>
          ))}
        </Rows>
      </Panel>
    </div>
  )
}

const SEGMENT: Record<string, string> = { all: 'All clients', lapsed: 'Lapsed clients', new: 'New clients', tag: 'Tag' }
interface Campaign {
  id: number
  name: string
  segment: string
  seg_param?: string | null
  state: string
  queued?: number | null
}
const BLANK_CAMPAIGN = { name: '', body: '', segment: 'all', seg_param: '' }
function CampaignsTab() {
  const qc = useQueryClient()
  const can = useSalonRight()
  const q = useSalonQuery<{ sending_enabled: boolean; campaigns: Campaign[] }>('campaignList')
  const [f, setF] = useState(BLANK_CAMPAIGN)
  const [aud, setAud] = useState<number | null>(null)
  const [ask, setAsk] = useState<string | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const reload = () => void qc.invalidateQueries({ queryKey: ['salon', 'campaignList'] })
  const run = async (fn: () => Promise<string>) => {
    setBusy(true)
    setNote(null)
    try {
      setNote({ ok: true, text: await fn() })
      reload()
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  const preview = async () => {
    setNote(null)
    try {
      const d = await salonGet<{ count: number }>('campaignAudience', { segment: f.segment, seg_param: f.seg_param })
      setAud(d.count)
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not count.' })
    }
  }
  const save = () => {
    if (!f.name.trim() || !f.body.trim()) return setNote({ ok: false, text: 'Enter a campaign name and a message.' })
    void run(async () => {
      await salonPost('campaignSave', { name: f.name, body: f.body, segment: f.segment, seg_param: f.seg_param })
      setF(BLANK_CAMPAIGN)
      setAud(null)
      return 'Draft saved'
    })
  }
  const send = (id: number) =>
    void run(async () => {
      const d = await salonPost<{ queued: number; audience: number; skipped_no_consent?: number }>('campaignSend', { id })
      setAsk(null)
      return `${d.queued} of ${d.audience} queued${d.skipped_no_consent ? ` · ${d.skipped_no_consent} skipped (no consent or blocked)` : ''}`
    })
  const del = (id: number) =>
    void run(async () => {
      await salonPost('campaignDelete', { id })
      setAsk(null)
      return 'Draft deleted'
    })
  const camps = q.data?.campaigns
  const segInput = (e: string) => setF({ ...f, seg_param: e })
  return (
    <div className="space-y-4">
      {q.data && !q.data.sending_enabled && (
        <div role="status" className="flex items-start gap-2 rounded-xl border border-warning-fg/40 bg-warning-bg px-4 py-3 text-sm text-warning-fg">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>Sending is switched off. Campaigns can be sent, but clients will only receive them once sending is switched on and WhatsApp is connected.</span>
        </div>
      )}
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {note.text}
        </p>
      )}
      {can('booking.edit') && (
        <Panel title="New campaign">
          <div className="space-y-4 p-4">
            <Field label="Campaign name">
              <input className={`${SALON_INPUT} w-full`} placeholder="e.g. Holiday offer" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-60 flex-1">
                <Field label="Audience">
                  <select className={`${SALON_INPUT} w-full`} value={f.segment} onChange={(e) => { setF({ ...f, segment: e.target.value, seg_param: '' }); setAud(null) }}>
                    <option value="all">All clients</option>
                    <option value="lapsed">Lapsed (no recent visit)</option>
                    <option value="new">New clients</option>
                    <option value="tag">By tag</option>
                  </select>
                </Field>
              </div>
              {f.segment === 'tag' ? (
                <Field label="Tag">
                  <input className={`${SALON_INPUT} w-48`} placeholder="e.g. vip" value={f.seg_param} onChange={(e) => { segInput(e.target.value); setAud(null) }} />
                </Field>
              ) : f.segment === 'lapsed' || f.segment === 'new' ? (
                <Field label={f.segment === 'lapsed' ? 'No visit in the last (days)' : 'Joined in the last (days)'}>
                  <input type="number" min="1" className={`${SALON_INPUT} w-48`} placeholder={f.segment === 'lapsed' ? '60' : '30'} value={f.seg_param} onChange={(e) => { segInput(e.target.value); setAud(null) }} />
                </Field>
              ) : null}
              <button type="button" className={SALON_BTN} onClick={() => void preview()}>
                <Users size={14} /> Count clients
              </button>
            </div>
            {aud != null && (
              <p role="status" className="text-sm text-text-muted">
                <b>{aud}</b> client{aud === 1 ? '' : 's'} match. Only those who agreed to WhatsApp messages will receive it.
              </p>
            )}
            <Field label="Message (WhatsApp)">
              <textarea rows={4} className={`${SALON_INPUT} h-auto w-full py-2`} placeholder="Hi! We miss you. Enjoy 15% off your next visit this month." value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={save}>
                Save draft
              </button>
              <span className="text-xs text-text-muted">You can review a draft before sending it.</span>
            </div>
          </div>
        </Panel>
      )}
      <QueryGate q={q} label="Loading…">
        <Panel title="Campaigns">
          <Rows head={['Name', 'Audience', 'Status', 'Queued', '']} rows={camps} empty="No campaigns yet. Create one above.">
            {(camps ?? []).map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{c.name}</b>
                </td>
                <td className={TD}>
                  {SEGMENT[c.segment] || c.segment}
                  {c.seg_param ? ` · ${c.seg_param}` : ''}
                </td>
                <td className={TD}>{c.state === 'SENT' ? <span className={ON}>Sent</span> : <span className={SOON}>Draft</span>}</td>
                <td className={`${TD} text-text-muted`}>{c.queued || '—'}</td>
                <td className={`${TD} text-right`}>
                  {c.state !== 'DRAFT' || !can('booking.edit') ? null : ask === `s${c.id}` ? (
                    <span className="inline-flex items-center gap-2 text-xs">
                      <span>Send to this audience now?</span>
                      <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => send(c.id)}>
                        Send
                      </button>
                      <button type="button" className={SALON_BTN} onClick={() => setAsk(null)}>
                        Cancel
                      </button>
                    </span>
                  ) : ask === `d${c.id}` ? (
                    <span className="inline-flex items-center gap-2 text-xs">
                      <span>Delete this draft?</span>
                      <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => del(c.id)}>
                        Delete
                      </button>
                      <button type="button" className={SALON_BTN} onClick={() => setAsk(null)}>
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <span className="inline-flex gap-2">
                      <button type="button" className={SALON_BTN_PRIMARY} aria-label={`Send ${c.name}`} onClick={() => setAsk(`s${c.id}`)}>
                        Send
                      </button>
                      <button type="button" className={SALON_BTN} aria-label={`Delete ${c.name}`} onClick={() => setAsk(`d${c.id}`)}>
                        Delete
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </Rows>
        </Panel>
      </QueryGate>
    </div>
  )
}

export function SalonMessaging() {
  // The classic app shows a tab only when its switch menu.messaging_<tab> is on (always on for menu_mode super).
  const rights = useSalonBoot().data?.rights as Record<string, unknown> | undefined
  const all: Array<[string, string]> = [['notifications', 'Reminders'], ['reviews', 'Reviews'], ['campaigns', 'Campaigns']]
  const tabs = rights ? all.filter(([t]) => rights.menu_mode === 'super' || !!rights[`menu.messaging_${t}`]) : all
  const [pick, setTab] = useState('notifications')
  const tab = tabs.some(([t]) => t === pick) ? pick : tabs[0]?.[0]
  if (!tabs.length) return <Empty big="You do not have permission for any Messaging section." />
  return (
    <div className="space-y-4">
      <div className="inline-flex overflow-hidden rounded-lg border border-border" role="tablist">
        {tabs.map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm font-medium ${tab === t ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'notifications' ? <RemindersTab /> : tab === 'reviews' ? <ReviewsTab /> : <CampaignsTab />}
    </div>
  )
}

type OnlineReq = { id: number; reference: string; name: string; staff?: string | null; deposit?: number; notes?: string | null; phone?: string | null; email?: string | null; date?: string | null; time?: string | null; service?: string | null; hold_until?: string | null }
const p2 = (n: number) => String(n).padStart(2, '0')
const locDT = (iso: string) => {
  const d = new Date(iso.replace(' ', 'T'))
  if (isNaN(d.getTime())) return ''
  const t = `${p2(d.getHours())}:${p2(d.getMinutes())}`
  return d.toDateString() === new Date().toDateString() ? t : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} ${t}`
}
const holdLeft = (r: OnlineReq) => {
  if (!r.hold_until) return ''
  const ms = new Date(r.hold_until.replace(' ', 'T')).getTime() - Date.now()
  if (ms <= 0) return 'hold over'
  const m = Math.ceil(ms / 60000)
  return m < 60 ? `${m} min left` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min left` : `${Math.floor(m / 1440)} d left`
}

const LINK_DAYS: Array<[string, string]> = [['1', '1 day'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '1 year']]

// "Client portal link" (portalLink {soc_id, days}): a private, expiring link to the client's own visits; shown with a Copy button.
function PortalLink() {
  const [days, setDays] = useState('30')
  const [link, setLink] = useState<{ url: string; exp: string } | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const make = async (c: PickedClient | null) => {
    if (!c) return
    setMsg(null)
    try {
      const d = await salonPost<{ url: string; expires_at?: string }>('portalLink', { soc_id: c.id, days })
      setLink({ url: d.url, exp: (d.expires_at ?? '').slice(0, 10) })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not make the link.' })
    }
  }
  return (
    <Panel flat overflowVisible title="Client portal link">
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-60 flex-1">
            <Field label="Client">
              <ClientPick value={null} onPick={(c) => void make(c)} placeholder="Select a client to make a booking link…" />
            </Field>
          </div>
          <Field label="Link valid for">
            <select className={`${SALON_INPUT} min-w-48`} value={days} onChange={(e) => setDays(e.target.value)}>
              {LINK_DAYS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {link && (
          <div className="rounded-lg border border-border p-3 text-sm">
            Share this private link with the client{link.exp ? ` (valid until ${link.exp})` : ''}:
            <div className="mt-2 flex gap-2">
              <input readOnly aria-label="Portal link" className={`${SALON_INPUT} flex-1`} value={link.url} onClick={(e) => e.currentTarget.select()} />
              <button type="button" className={SALON_BTN} onClick={() => void navigator.clipboard?.writeText(link.url).then(() => setMsg({ ok: true, text: 'Link copied' }), () => setMsg({ ok: false, text: 'Select the link and copy it.' }))}>
                Copy
              </button>
            </div>
          </div>
        )}
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {msg.text}
          </p>
        )}
        <p className="text-xs text-text-muted">Generates a private, expiring link to the client's own visits — no login required.</p>
      </div>
    </Panel>
  )
}

// Pending / Expired tabs as the classic screen has them. Confirm = requestConfirm {id} (books the request), reject = requestReject {id}; both need the right booking.edit.
export function SalonOnline() {
  const qc = useQueryClient()
  const right = useSalonRight()
  const [state, setState] = useState<'PENDING' | 'EXPIRED'>('PENDING')
  const [busy, setBusy] = useState<number | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const q = useSalonQuery<{ requests: OnlineReq[]; hold_label?: string }>('requestList', { state })
  const pending = state === 'PENDING'
  const act = async (r: OnlineReq, what: 'requestConfirm' | 'requestReject') => {
    setBusy(r.id)
    setNote(null)
    try {
      const d = await salonPost<{ identifier?: string }>(what, { id: r.id })
      if (what === 'requestConfirm') setNote({ ok: true, text: `Confirmed ${d.identifier ?? r.reference}` })
      await qc.invalidateQueries({ queryKey: ['salon'] })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(null)
    }
  }
  const canAct = pending && right('booking.edit')
  return (
    <div className="space-y-4">
    <Panel
      title="Online booking requests"
      action={
        <div className="flex items-center gap-3">
        <div role="tablist" aria-label="Requests" className="inline-flex overflow-hidden rounded-lg border border-border">
          {([['PENDING', 'Pending'], ['EXPIRED', 'Expired']] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={state === k} onClick={() => setState(k)} className={`px-3 py-1.5 text-sm font-medium ${state === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
              {l}
            </button>
          ))}
        </div>
        {/* The clients' own booking page (a public page of the salon module, not a screen of this app), as in the classic Online screen. */}
        <a href={`${getBackendUrl()}/custom/salon/book.php`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-text-muted hover:bg-surface-hover hover:text-text!">
          Public page <ExternalLink size={14} />
        </a>
        </div>
      }
    >
      <QueryGate q={q} label="Loading…">
        {q.data?.hold_label && (
          <p className="px-4 pt-2 text-xs text-text-muted">
            Each online request holds its time for <b>{q.data.hold_label}</b> (Salon setup → SALON_HOLD_MINUTES). Not confirmed by then, it moves to Expired and the time is offered to other clients again.
          </p>
        )}
        {note && (
          <p role={note.ok ? 'status' : 'alert'} className={`mx-4 mt-3 rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {note.text}
          </p>
        )}
        <Rows head={['Ref', 'Name', 'Contact', 'When', pending ? 'Held' : 'Expired', ...(canAct ? ['Actions'] : [])]} rows={q.data?.requests} empty={pending ? 'No pending requests.' : 'No expired requests.'}>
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
              <td className={`${TD} text-text-muted`}>
                {`${r.date || 'any'} ${r.time || ''}`}
                {r.service && <div className="text-xs">{r.service}</div>}
              </td>
              <td className={`${TD} whitespace-nowrap text-text-muted`}>
                {r.hold_until ? (
                  <>
                    {pending ? 'until ' : ''}
                    {locDT(r.hold_until)}
                    {pending && <div className="text-xs">{holdLeft(r)}</div>}
                  </>
                ) : (
                  '—'
                )}
              </td>
              {canAct && (
                <td className={`${TD} whitespace-nowrap text-right`}>
                  <button type="button" disabled={busy === r.id} className={SALON_BTN_PRIMARY} onClick={() => void act(r, 'requestConfirm')}>
                    Confirm
                  </button>
                  <button type="button" disabled={busy === r.id} className="ml-1 rounded-lg px-2 py-2 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => void act(r, 'requestReject')}>
                    reject
                  </button>
                </td>
              )}
            </tr>
          ))}
        </Rows>
      </QueryGate>
    </Panel>
    {right('customer.create') && <PortalLink />}
    </div>
  )
}
