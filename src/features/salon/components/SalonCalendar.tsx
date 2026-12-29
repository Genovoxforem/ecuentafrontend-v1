import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Download, Layers, MessageCircle, Plus, Users } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { SalonBookingModal } from './SalonBookingModal'
import { useSalonRight } from './SalonPickers'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, ScreenHead, TD, TDR, TH, THR, WaPrompt, downloadCsv, money } from './SalonUi'
import { ApptStatusFooter, UndoStatusPanel, useReassign, useVisitRights } from './SalonVisitStatus'

// Salon & Spa > Calendar (classic #/calendar): the day grid (one column per team member plus "Unassigned"), the week grid (one column per day) and the
// month overview, from action=calendar (appointments and blocked time) and staffList. The appointment window (ApptView) is the live ApptDetail: status buttons (Cancel booking,
// No-show, Confirm / Check in / Start / Complete), "Undo status" (SalonVisitStatus.tsx, BUG-268), staff per service, Reschedule and Review; group booking and drag-to-move are not wired yet.
interface Line {
  id: number
  label: string
  staff_id?: number | null
  duration?: number
  price?: number
  resource?: string | null
}
export interface Appt {
  id: number
  identifier?: string
  date: string
  start: string
  end: string
  status: string
  total?: number
  client_name?: string | null
  lines?: Line[]
  // the booking's revision: appointmentReschedule refuses a stale one
  rev?: number
}
interface Blocked {
  date: string
  start: string
  end: string
  staff_id?: number | null
  reason?: string | null
}
export interface Staff {
  id: number
  name: string
  color?: string
  active?: boolean
  bookable?: boolean
  // dates the team member is absent / off (Clock in / out, whole-day time off)
  away?: string[]
}

const DAY_START = 8 * 60
const DAY_END = 20 * 60
const PX_PER_MIN = 56 / 60
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
const toMin = (t: string) => {
  const p = String(t || '0:0').split(':')
  return Number(p[0]) * 60 + (Number(p[1]) || 0)
}
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const todayStr = () => ymd(new Date())
const addDays = (ds: string, n: number) => {
  const d = new Date(`${ds}T00:00:00`)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
const weekStartOf = (ds: string) => {
  const d = new Date(`${ds}T00:00:00`)
  d.setDate(d.getDate() - d.getDay())
  return ymd(d)
}
const prettyDate = (ds: string) => new Date(`${ds}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const top = (t: string) => (toMin(t) - DAY_START) * PX_PER_MIN
const hgt = (s: string, e: string) => Math.max(18, (toMin(e) - toMin(s)) * PX_PER_MIN - 2)
// The column of an appointment: the staff of its first line that has one (0 = unassigned).
const colOf = (a: Appt) => (a.lines ?? []).find((l) => l.staff_id)?.staff_id ?? 0

// live ApptDetail (custom/salon/assets/app.js, read 28 Dec 2026). Also opened from Reception: the client name on a board card opens this window
// (live Reception openDetail). Rights as live: booking.edit = change who does a service + Reschedule + Review; visit.operate / visit.own = the status footer
// and Undo status; money (payment.take or report.view) = Total and Price. Writes (custom/salon/fapi, same actions as the session API):
//   appointmentLineStaff {line_id, staff_id}   appointmentReschedule {id, scheduled_date, start_time, rev[, allow_conflict]}   reviewInvite {appointment_id[, notify]}
// `onChanged(message, keep)`: keep = the window stays open (a staff change), otherwise it closes; the screen reloads either way.
const restaffNote = (d: { repriced?: { new: number; old: number }; price_kept?: string } | null | undefined) =>
  d?.repriced ? ` · price K${money(d.repriced.new)} (was K${money(d.repriced.old)})` : d?.price_kept === 'payment' ? ' · price kept (a payment is already on the bill)' : ''
// live pastInfo: no booking in the past (one minute of grace)
const pastInfo = (date: string, start: string) => {
  if (!date || !start) return null
  const now = new Date()
  const at = new Date(`${date}T${String(start).slice(0, 5)}:00`)
  if (isNaN(at.getTime()) || at >= new Date(now.getTime() - 60000)) return null
  return date < todayStr()
    ? `The date ${date.split('-').reverse().join('-')} has already passed. Choose a later date or time.`
    : `The start time ${String(start).slice(0, 5)} has already passed (it is now ${pad(now.getHours())}:${pad(now.getMinutes())}). Choose a later date or time.`
}
const errCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '')
const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)
const NO_PHONE = 'No phone number for this client: WhatsApp opens with the message and link ready - choose the chat, then press send.'
interface Invite {
  url?: string
  wa_url?: string
  wa_text?: string
  wa_pick?: boolean
  notify?: string
  already?: boolean
}

export function ApptView({ appt, staff, onClose, onChanged }: { appt: Appt; staff: Staff[]; onClose: () => void; onChanged: (message: string, keep?: boolean) => void }) {
  const can = useSalonRight()
  const r = useVisitRights(appt)
  const seeMoney = can('payment.take') || can('report.view')
  const bookable = staff.filter((s) => s.active !== false && s.bookable !== false)
  const awayOn = (s: Staff, d: string) => !!d && (s.away ?? []).includes(d)
  const name = (id?: number | string | null) => staff.find((s) => String(s.id) === String(id))?.name
  const closed = ['completed', 'cancelled', 'no_show'].includes(appt.status)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [lineStaff, setLineStaff] = useState<Record<number, string>>({})
  const [rd, setRd] = useState(appt.date)
  const [rt, setRt] = useState(appt.start)
  const [rconf, setRconf] = useState<string | null>(null)
  const [inv, setInv] = useState<Invite | null>(null)
  const [wa, setWa] = useState<{ url: string; sub?: string } | null>(null)
  const reassign = useReassign()
  // live: a change closes the window and reloads the calendar (a toast says what happened); a refusal keeps the window open with the message
  const done = (message: string, ok: boolean) => (ok ? onChanged(message) : setErr(message))
  const changeStaff = (l: Line, v: string) =>
    salonPost<{ repriced?: { new: number; old: number }; price_kept?: string }>('appointmentLineStaff', { line_id: l.id, staff_id: v })
      .then((d) => {
        setLineStaff((o) => ({ ...o, [l.id]: v }))
        setErr('')
        onChanged(`${l.label}: now ${name(v) || 'unassigned'}${restaffNote(d)}`, true)
      })
      .catch((e) => setErr(errMsg(e, 'Not changed.')))
  const move = async (allow: boolean): Promise<void> => {
    const past = pastInfo(rd, rt)
    if (past) return setErr(past)
    setBusy(true)
    setRconf(null)
    setErr('')
    try {
      await salonPost('appointmentReschedule', { id: appt.id, scheduled_date: rd, start_time: rt, rev: appt.rev ?? 0, ...(allow ? { allow_conflict: 1 } : {}) })
      onChanged('Rescheduled')
    } catch (e) {
      if (errCode(e) === 'staff_away') {
        const data = ((e as { data?: { staff_id?: number; date?: string; lines?: Array<{ id: number; label: string }> } }).data ?? {}) as { staff_id?: number; date?: string; lines?: Array<{ id: number; label: string }> }
        const sid = await reassign.ask(errMsg(e, 'The team member is away.'), data)
        if (sid) {
          try {
            for (const l of data.lines ?? []) await salonPost('appointmentLineStaff', { line_id: l.id, staff_id: sid })
            setBusy(false)
            return move(allow)
          } catch (x) {
            setErr(errMsg(x, 'Not changed.'))
          }
        }
      } else if (errCode(e) === 'conflict') setRconf(errMsg(e, 'That time clashes with another booking.'))
      else setErr(errMsg(e, 'Not moved.'))
    } finally {
      setBusy(false)
    }
  }
  // live invite: Send on WhatsApp / Get review link / Email
  const invite = (how: 'wa' | '' | 'email') => {
    setBusy(true)
    salonPost<Invite & { already_reviewed?: boolean }>('reviewInvite', { appointment_id: appt.id, notify: how === 'email' ? 'email' : '' })
      .then((d) => {
        if (d.already_reviewed) {
          setInv({ already: true })
          return onChanged('This visit has already been reviewed', true)
        }
        setInv(d)
        if (how === 'wa') {
          if (d.wa_url) setWa({ url: d.wa_url, sub: d.wa_pick ? NO_PHONE : undefined })
          else setErr('No phone number for this client. Copy the link and send it another way.')
        } else
          onChanged(how === 'email' ? (d.notify === 'queued' ? 'Review request queued for email' : 'Not emailed: the client has not agreed to email') : 'Review link ready', true)
      })
      .catch((e) => setErr(errMsg(e, 'Could not make the review link.')))
      .finally(() => setBusy(false))
  }
  const copy = (url: string) => {
    if (!navigator.clipboard) return setErr('Select the link and copy it.')
    navigator.clipboard.writeText(url).then(
      () => onChanged('Link copied', true),
      () => setErr('Select the link and copy it.'),
    )
  }
  const cards: Array<[string, string, boolean?]> = [
    ['Client', appt.client_name || 'Walk-in'],
    ['Time', `${appt.start}–${appt.end}`],
    ['Status', appt.status],
  ]
  if (seeMoney) cards.push(['Total', money(appt.total), true])
  return (
    <SalonModal title={appt.identifier || 'Appointment'} onClose={onClose} footer={<ApptStatusFooter appt={appt} onClose={onClose} onDone={done} reassign={reassign.ask} />}>
      {err && (
        <p role="alert" className="mb-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {err}
        </p>
      )}
      {reassign.dialog}
      {wa && <WaPrompt url={wa.url} title="Send review request" sub={wa.sub} onClose={() => setWa(null)} />}
      {!r.canEdit && !r.canOp && (
        <p className="mb-3 rounded-lg bg-surface-alt px-3 py-2 text-sm text-text-muted">
          View only. To change bookings, ask a manager to tick &quot;Create and edit bookings&quot; (and &quot;Operate reception and visits&quot; for check-in, cancel and no-show) on your user card.
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3">
        {cards.map(([k, v, gold]) => (
          <div key={k} className="rounded-xl border border-border p-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-text-muted">{k}</div>
            <div className={`mt-1 text-base font-bold ${gold ? 'text-warning-fg' : 'text-text!'}`}>{v}</div>
          </div>
        ))}
      </div>
      <Panel title="Services" overflowVisible>
        {(appt.lines ?? []).length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={TH}>Service</th>
                <th className={TH}>Staff</th>
                <th className={TH}>Duration</th>
                {seeMoney && <th className={THR}>Price</th>}
              </tr>
            </thead>
            <tbody>
              {(appt.lines ?? []).map((l) => {
                const cur = lineStaff[l.id] !== undefined ? lineStaff[l.id] : String(l.staff_id || '')
                const opts = bookable.filter((s) => !awayOn(s, appt.date) || String(s.id) === cur)
                return (
                  <tr key={l.id} className="border-b border-border last:border-0">
                    <td className={`${TD} normal-case`}>
                      {l.label}
                      {l.resource && (
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-text-muted">
                          <Layers size={12} /> {l.resource}
                        </div>
                      )}
                    </td>
                    <td className={`${TD} min-w-[190px]`}>
                      {!closed && r.canEdit ? (
                        <select className={`${SALON_INPUT} w-full`} aria-label={`Staff for ${l.label}`} value={cur} onChange={(e) => e.target.value !== cur && void changeStaff(l, e.target.value)}>
                          <option value="">Unassigned</option>
                          {opts.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                              {s.name}
                              {awayOn(s, appt.date) ? ' (away)' : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        (name(cur) ?? <span className="text-text-muted">Unassigned</span>)
                      )}
                    </td>
                    <td className={`${TD} normal-case text-text-muted`}>{l.duration}m</td>
                    {seeMoney && <td className={TDR}>{money(l.price)}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <Empty big="None" />
        )}
      </Panel>
      {!closed && r.canEdit && <p className="mt-2 px-0.5 text-sm text-text-muted">Change who does a service at any time before the visit is invoiced. In the day calendar you can also drag the booking to another staff column.</p>}
      <div className="mt-4">
        <UndoStatusPanel appt={appt} onDone={done} />
      </div>
      {r.canEdit && ['booked', 'confirmed', 'arrived'].includes(appt.status) && (
        <div className="mt-4">
          <Panel title="Reschedule">
            <div className="px-4 py-2.5">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Date">
                  <input type="date" className={`${SALON_INPUT} w-full`} min={todayStr()} value={rd} onChange={(e) => setRd(e.target.value)} />
                </Field>
                <Field label="Start">
                  <input type="time" className={`${SALON_INPUT} w-full`} value={rt} onChange={(e) => setRt(e.target.value)} />
                </Field>
              </div>
              <button type="button" className={`${SALON_BTN_PRIMARY} mt-3 w-full justify-center`} disabled={busy} onClick={() => void move(false)}>
                Move
              </button>
              {rconf && (
                <div role="alert" className="mt-3 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                  {rconf}
                  <div className="mt-2">
                    <button type="button" className={`${SALON_BTN} !px-2.5 !py-1 text-xs`} disabled={busy} onClick={() => void move(true)}>
                      Move anyway
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Panel>
        </div>
      )}
      {r.canEdit && appt.status === 'completed' && (
        <div className="mt-4">
          <Panel title="Review">
            <div className="px-4 py-2.5">
              {inv?.url ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <input readOnly aria-label="Review link" className={`${SALON_INPUT} min-w-[200px] flex-1`} value={inv.url} onFocus={(e) => e.target.select()} />
                    <button type="button" className={`${SALON_BTN} !px-2.5 !py-1 text-xs`} onClick={() => copy(inv.url as string)}>
                      Copy
                    </button>
                    <button
                      type="button"
                      className={`${SALON_BTN_PRIMARY} !px-2.5 !py-1 text-xs`}
                      onClick={() => setWa({ url: inv.wa_url || `https://api.whatsapp.com/send?text=${encodeURIComponent(inv.wa_text || inv.url || '')}`, sub: inv.wa_pick || !inv.wa_url ? NO_PHONE : undefined })}
                    >
                      <MessageCircle size={13} /> Send on WhatsApp
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-text-muted">
                    The client opens this link to rate their visit. It works once, for this visit only.{inv.wa_pick || !inv.wa_url ? ' No phone number is saved for this client, so choose the chat in WhatsApp.' : ''}
                  </p>
                </>
              ) : inv?.already ? (
                <p className="text-sm text-text-muted">A review has already been recorded for this visit.</p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => invite('wa')}>
                      <MessageCircle size={14} /> Send on WhatsApp
                    </button>
                    <button type="button" className={SALON_BTN} disabled={busy} onClick={() => invite('')}>
                      Get review link
                    </button>
                    <button type="button" className={SALON_BTN} disabled={busy} onClick={() => invite('email')}>
                      Email
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-text-muted">Send on WhatsApp opens WhatsApp with a thank-you message and the client&apos;s review link ready to send.</p>
                </>
              )}
            </div>
          </Panel>
        </div>
      )}
    </SalonModal>
  )
}

const nowStart = () => {
  const n = new Date()
  const m = Math.min(23 * 60 + 55, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 5) * 5)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function SalonCalendar() {
  const [staffF, setStaffF] = useState(() => {
    try {
      return localStorage.getItem('salon.calStaff') || ''
    } catch {
      return ''
    }
  })
  const pickStaff = (v: string) => {
    setStaffF(v)
    try {
      localStorage.setItem('salon.calStaff', v)
    } catch {
      /* storage blocked */
    }
  }
  const [date, setDate] = useState(todayStr())
  const [view, setView] = useState<'day' | 'week' | 'month'>('day')
  const [open, setOpen] = useState<Appt | null>(null)
  const [booking, setBooking] = useState(false)
  // what the last status change did (live shows it as a toast)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(t)
  }, [notice])
  const qc = useQueryClient()
  const can = useSalonRight()

  const wkStart = weekStartOf(date)
  const monthStart = `${date.slice(0, 8)}01`
  const mGridStart = weekStartOf(monthStart)
  const rangeStart = view === 'month' ? mGridStart : view === 'week' ? wkStart : date
  const rangeEnd = view === 'month' ? addDays(mGridStart, 41) : view === 'week' ? addDays(wkStart, 6) : date
  const staff = (useSalonQuery<{ staff: Staff[] }>('staffList').data?.staff ?? []).filter((s) => s.active !== false)
  const cal = useSalonQuery<{ appointments: Appt[]; blocked: Blocked[] }>('calendar', { start: rangeStart, end: rangeEnd })

  const appts = (cal.data?.appointments ?? []).filter((a) => !staffF || (staffF === 'none' ? colOf(a) === 0 : (a.lines ?? []).some((l) => String(l.staff_id) === staffF)))
  const blocks = cal.data?.blocked ?? []
  const hours: number[] = []
  for (let m = DAY_START; m < DAY_END; m += 60) hours.push(m)
  const nowD = new Date()
  const nowMin = nowD.getHours() * 60 + nowD.getMinutes()
  const showNow = (d: string) => d === todayStr() && nowMin >= DAY_START && nowMin < DAY_END
  const nowTop = (nowMin - DAY_START) * PX_PER_MIN
  const shiftMonth = (n: number) => {
    const d = new Date(`${date}T00:00:00`)
    d.setMonth(d.getMonth() + n)
    setDate(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`)
  }
  const step = (dir: -1 | 1) => (view === 'month' ? shiftMonth(dir) : setDate(addDays(date, dir * (view === 'week' ? 7 : 1))))

  const dayCols: Staff[] = staffF === 'none' ? [{ id: 0, name: 'Unassigned', color: 'var(--color-text-muted)' }] : staffF ? staff.filter((x) => String(x.id) === staffF) : [...staff, { id: 0, name: 'Unassigned', color: 'var(--color-text-muted)' }]
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(wkStart, i))
  const nCols = view === 'week' ? 7 : dayCols.length
  const gridCols = `58px ${Array(nCols).fill(view === 'week' ? 'minmax(130px,1fr)' : 'minmax(150px,1fr)').join(' ')}`
  const headTitle = view === 'month' ? new Date(`${monthStart}T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : view === 'week' ? `${prettyDate(wkStart)} – ${prettyDate(addDays(wkStart, 6))}` : prettyDate(date)
  const staffName = (id: number) => dayCols.find((c) => c.id === id)?.name ?? ''
  const exportSheet = () =>
    downloadCsv(
      `salon-day-sheet-${view === 'week' ? `${rangeStart}_to_${rangeEnd}` : date}.csv`,
      ['Date', 'Start', 'End', 'Client', 'Staff', 'Services', 'Status', 'Total'],
      [...appts]
        .sort((a, b) => `${a.date || ''}${a.start}`.localeCompare(`${b.date || ''}${b.start}`))
        .map((a) => [a.date || date, a.start, a.end, a.client_name || 'Walk-in', staffName(colOf(a)), (a.lines ?? []).map((l) => l.label).join('; '), a.status, a.total ?? 0]),
    )

  const apptBlock = (a: Appt) => (
    <button
      key={a.id}
      type="button"
      onClick={() => setOpen(a)}
      title={a.client_name ?? undefined}
      className="absolute left-1 right-1 overflow-hidden rounded-lg border border-brand/30 bg-brand/10 px-2 py-1 text-left text-xs text-text! hover:bg-brand/20"
      style={{ top: top(a.start), height: hgt(a.start, a.end) }}
    >
      <div className="font-semibold">
        {a.start}–{a.end}
      </div>
      <div>{a.client_name || 'Walk-in'}</div>
      {(a.lines ?? []).length > 0 && <div className="truncate opacity-75">{(a.lines ?? []).map((l) => l.label).join(', ')}</div>}
    </button>
  )
  const blockEl = (b: Blocked, i: number) => (
    <div key={i} className="absolute left-1 right-1 overflow-hidden rounded-lg bg-surface-hover px-2 py-1 text-xs text-text-muted" style={{ top: top(b.start), height: hgt(b.start, b.end) }}>
      {b.reason || 'Blocked'}
    </div>
  )
  const column = (key: string, ds: string, mine: (a: Appt) => boolean, myBlocks: Blocked[]) => (
    <div key={key} className="relative border-l border-border" style={{ height: hours.length * 56 }}>
      {hours.map((m) => (
        <div key={m} className="h-14 border-b border-border/60" />
      ))}
      {showNow(ds) && <div className="absolute left-0 right-0 z-[1] border-t-2 border-danger-fg" style={{ top: nowTop }} />}
      {myBlocks.map(blockEl)}
      {appts.filter(mine).map(apptBlock)}
    </div>
  )

  // The title and the controls stay put; only the grid below them scrolls (inside its own box).
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <ScreenHead title={headTitle} />
      {notice && (
        <p role="status" className="rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
          {notice}
        </p>
      )}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button type="button" className={SALON_BTN} aria-label="Previous" onClick={() => step(-1)}>
          <ChevronLeft size={14} />
        </button>
        <button type="button" className={SALON_BTN} onClick={() => setDate(todayStr())}>
          Today
        </button>
        <button type="button" className={SALON_BTN} aria-label="Next" onClick={() => step(1)}>
          <ChevronRight size={14} />
        </button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${SALON_INPUT} w-40`} aria-label="Date" />
        <div className="inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="View">
          {(['day', 'week', 'month'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`px-3 py-2 text-sm font-medium capitalize ${view === v ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
              {v}
            </button>
          ))}
        </div>
        <select value={staffF} onChange={(e) => pickStaff(e.target.value)} aria-label="Filter by staff" className={SALON_INPUT}>
          <option value="">All staff</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
          <option value="none">Unassigned only</option>
        </select>
        <span className="flex-1" />
        <button type="button" className={SALON_BTN} onClick={exportSheet} disabled={!appts.length} title={`Download this ${view === 'week' ? 'week' : 'day'}'s appointments as CSV`}>
          <Download size={14} /> Day sheet
        </button>
        {can('booking.edit') ? (
          <>
            <button type="button" className={SALON_BTN} disabled title="Group booking is not wired yet">
              <Users size={14} /> Group
            </button>
            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setBooking(true)}>
              <Plus size={14} /> New appointment
            </button>
          </>
        ) : (
          <span className="rounded-full bg-surface-hover px-2.5 py-1 text-xs font-medium text-text-muted" title="Ask a manager to tick 'Create and edit bookings' on your user card">
            View only
          </span>
        )}
      </div>
      {booking && (
        <SalonBookingModal
          prefill={{ staff_id: staffF && staffF !== 'none' ? staffF : '', date, start: nowStart() }}
          onClose={() => setBooking(false)}
          onSaved={() => {
            setBooking(false)
            void qc.invalidateQueries({ queryKey: ['salon'] })
          }}
        />
      )}

      {cal.isError ? (
        <Panel>
          <Empty big="Couldn't load the calendar" text={cal.error instanceof Error ? cal.error.message : 'Unknown error.'} />
        </Panel>
      ) : view === 'month' ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-[2] mb-1.5 grid grid-cols-7 bg-surface gap-1.5">
            {DOW.map((d) => (
              <div key={d} className="text-center text-sm font-bold uppercase tracking-wide text-text-muted">
                {d.slice(0, 3)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 42 }, (_, i) => {
              const ds = addDays(mGridStart, i)
              const inMonth = ds.slice(0, 7) === monthStart.slice(0, 7)
              const dayAppts = appts.filter((a) => a.date === ds)
              const val = dayAppts.reduce((s, a) => s + (a.total ?? 0), 0)
              return (
                <button
                  key={ds}
                  type="button"
                  onClick={() => {
                    setDate(ds)
                    setView('day')
                  }}
                  className={`min-h-22 rounded-xl border bg-surface p-2 text-left ${ds === todayStr() ? 'border-brand' : 'border-border'} ${inMonth ? '' : 'opacity-45'}`}
                >
                  <div className="text-sm font-bold text-text!">{ds.slice(8)}</div>
                  {dayAppts.length > 0 && (
                    <>
                      <div className="mt-1 text-xs text-text-muted">
                        {dayAppts.length} appt{dayAppts.length > 1 ? 's' : ''}
                      </div>
                      <div className="text-xs font-semibold text-warning-fg">{money(val)}</div>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      ) : (
        <div className={`min-h-0 flex-1 overflow-auto rounded-2xl border border-border bg-surface transition-opacity ${cal.isFetching ? 'opacity-70' : ''}`}>
          <div className="grid" style={{ gridTemplateColumns: gridCols }}>
            <div className="sticky top-0 z-[2] border-b border-border bg-surface-alt" />
            {view === 'week'
              ? weekDays.map((ds) => (
                  <div key={ds} className="sticky top-0 z-[2] border-b border-l border-border bg-surface-alt px-2 py-2">
                    <div className="text-sm font-bold text-text!">
                      {DOW[new Date(`${ds}T00:00:00`).getDay()].slice(0, 3)} {ds.slice(8)}
                    </div>
                    <div className="text-xs text-text-muted">{appts.filter((a) => a.date === ds).length} appt</div>
                  </div>
                ))
              : dayCols.map((c) => (
                  <div key={c.id} className="sticky top-0 z-[2] border-b border-l border-border bg-surface-alt px-2 py-2">
                    <div className="text-sm font-bold" style={{ color: c.color || undefined }}>
                      {c.name}
                    </div>
                    <div className="text-xs text-text-muted">{appts.filter((a) => colOf(a) === c.id).length} appt</div>
                  </div>
                ))}
            <div>
              {hours.map((m) => (
                <div key={m} className="h-14 border-b border-border/60 px-2 pt-1 text-xs text-text-muted">
                  {hhmm(m)}
                </div>
              ))}
            </div>
            {view === 'week'
              ? weekDays.map((ds) =>
                  column(
                    ds,
                    ds,
                    (a) => a.date === ds,
                    blocks.filter((b) => b.date === ds),
                  ),
                )
              : dayCols.map((c) =>
                  column(
                    String(c.id),
                    date,
                    (a) => colOf(a) === c.id,
                    blocks.filter((b) => (b.staff_id || 0) === c.id),
                  ),
                )}
          </div>
        </div>
      )}
      {open && (
        <ApptView
          appt={open}
          staff={staff}
          onClose={() => setOpen(null)}
          onChanged={(message, keep) => {
            if (!keep) setOpen(null)
            setNotice(message)
            void qc.invalidateQueries({ queryKey: ['salon'] })
          }}
        />
      )}
    </div>
  )
}
