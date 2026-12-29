import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Clock, RefreshCw, Search, User, UserPlus, Users, X } from 'lucide-react'
import { salonGet } from '../salon.api'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { ApptView, type Appt, type Staff } from './SalonCalendar'
import { SalonBookingModal } from './SalonBookingModal'
import { useSalonRight } from './SalonPickers'
import { Empty, QueryGate, SALON_BTN, SALON_BTN_PRIMARY, STATUS_COLOR, STATUS_NAME, money } from './SalonUi'
import { OWN_TO, STATUS_FLOW, STATUS_LABEL, StatusCancelled, markNoShow, revertStatus, setVisitStatus, useReassign } from './SalonVisitStatus'

// Salon & Spa > Reception (classic #/reception): today's board from action=todayBoard, one column per stage of the visit, with the day's chips, "Find a guest",
// the late / waiting / over-time flags, the visit stamps, "Waiting for stylist", and "Waitlist today" (action=waitlistList, open entries wanted today).
// The stage buttons of each card are the live ones (BUG-268, SalonVisitStatus.tsx): Check in + Confirm on Booked, then Check in / Start / Complete, the links
// Undo check-in / Undo start / No-show, and Reopen on a finished visit not yet paid. Book now / Remove on the waitlist and opening a booking from a card are not
// wired yet. The card fields come from the classic app's own code (no booking is on today's board on newecuenta to read them from).
interface BoardAppt {
  id: number
  identifier?: string
  client_name?: string | null
  start: string
  end: string
  total?: number
  status?: string
  services?: string[]
  staff?: string[]
  arrived_at?: string | null
  started_at?: string | null
  completed_at?: string | null
  busy_with?: Array<{ staff: string; with: string }>
  // read by the live board's buttons: the stylists of the visit, a direct arrival, and the bill (a paid / invoiced / tendered bill cannot be undone)
  staff_ids?: number[]
  walkin?: boolean
  vip?: boolean
  bill?: { paid?: number | boolean; invoice_id?: number | null; state?: string } | null
}
// live DONE: what the toast says after each step
const DONE: Record<string, string> = { confirmed: ' confirmed', arrived: ' checked in', in_progress: ' started', completed: ' completed' }
const paidBill = (a: BoardAppt) => !!(a.bill && (a.bill.paid || a.bill.invoice_id || a.bill.state === 'TENDERED'))
interface WaitEntry {
  id: number
  client_name: string
  notes?: string | null
  state: string
  preferred_date?: string | null
  created_at?: string | null
}
const ORDER: Array<[string, string]> = [['booked', 'Booked'], ['confirmed', 'Confirmed'], ['arrived', 'Arrived'], ['in_progress', 'In service'], ['completed', 'Completed']]
const DONE_SHOWN = 6
const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const mins = (t?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '')
  return m ? +m[1] * 60 + +m[2] : null
}
const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ''}`.trim() : `${m}m`)
// The visit stamps are UTC timestamps; show and measure them on this device's clock.
const loc = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null
  return d && !isNaN(d.getTime()) ? hhmm(d) : ''
}
const ago = (iso?: string | null) => {
  const t = iso ? Date.parse(iso) : NaN
  return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 60000))
}
const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function Flag({ a, nowMin }: { a: BoardAppt; nowMin: number }) {
  const since = (from?: string | null) => {
    const m = mins(from)
    return m == null ? 0 : nowMin - m
  }
  if ((a.status === 'booked' || a.status === 'confirmed') && since(a.start) > 5) return <span className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2 py-0.5 text-xs font-medium text-danger-fg">Late {dur(since(a.start))}</span>
  if (a.status === 'arrived' && a.arrived_at && ago(a.arrived_at) >= 15) return <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg">Waiting {dur(ago(a.arrived_at))}</span>
  if (a.status === 'in_progress' && since(a.end) > 0) return <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg">Over by {dur(since(a.end))}</span>
  return null
}

export function SalonReception() {
  const q = useSalonQuery<{ date: string; board: Record<string, BoardAppt[]> }>('todayBoard')
  const wlq = useSalonQuery<{ waitlist: WaitEntry[] }>('waitlistList', { state: 'open', date_from: todayStr(), date_to: todayStr() })
  const [find, setFind] = useState('')
  const [allDone, setAllDone] = useState(false)
  const [walkin, setWalkin] = useState(false)
  const qc = useQueryClient()
  const can = useSalonRight()
  const myStaff = ((useSalonBoot().data?.user as { staff_ids?: number[] } | undefined)?.staff_ids ?? []).map(Number)
  const canOp = can('visit.operate')
  // live money_ = seeMoney(): the amounts only for users who take payments or see reports
  const seeMoney = can('payment.take') || can('report.view')
  // "Operate own assigned visits only": the user's own stylist is on the visit
  const opA = (a: BoardAppt) => canOp || (can('visit.own') && (a.staff_ids ?? []).some((id) => myStaff.includes(Number(id))))
  const reassign = useReassign()
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null)
  const after = (p: Promise<unknown>, a: BoardAppt, okText: (r: unknown) => string) => {
    setBusyId(a.id)
    p.then((r) => {
      setNotice({ text: okText(r), ok: true })
      void qc.invalidateQueries({ queryKey: ['salon'] })
    })
      .catch((e) => {
        if (!(e instanceof StatusCancelled)) setNotice({ text: e instanceof Error ? e.message : 'Not changed.', ok: false })
      })
      .finally(() => setBusyId(null))
  }
  const who = (a: BoardAppt) => a.client_name || 'Walk-in'
  // live openDetail: the client name opens the booking window (action=calendar for the visit's day, then the visit by id)
  const staffList = (useSalonQuery<{ staff: Staff[] }>('staffList').data?.staff ?? []).filter((s) => s.active !== false)
  const [opening, setOpening] = useState<number | null>(null)
  const [detail, setDetail] = useState<Appt | null>(null)
  const openDetail = (a: BoardAppt) => {
    const d = q.data?.date || todayStr()
    setOpening(a.id)
    salonGet<{ appointments?: Appt[] }>('calendar', { start: d, end: d })
      .then((r) => {
        const x = (r?.appointments ?? []).find((y) => y.id === a.id)
        if (x) setDetail(x)
        else setNotice({ text: 'This booking could not be opened. Refresh the board and try again.', ok: false })
      })
      .catch((e) => setNotice({ text: e instanceof Error ? e.message : 'This booking could not be opened.', ok: false }))
      .finally(() => setOpening(null))
  }
  const nameButton = (a: BoardAppt, className: string, vip = false) => (
    <button type="button" className={`${className} inline-flex min-w-0 items-center gap-0.5 text-left hover:underline`} aria-label={`Open booking for ${who(a)}`} aria-busy={opening === a.id} title="Open the booking" onClick={() => openDetail(a)}>
      <span className="truncate">{who(a)}</span>
      {vip && a.vip && (
        <span className="ml-1 rounded-full bg-warning-bg px-1.5 text-[10px] font-semibold text-warning-fg" title="VIP client">
          VIP
        </span>
      )}
      <ChevronRight size={14} className="shrink-0 text-text-faint" />
    </button>
  )
  const setTo = (a: BoardAppt, to: string) => after(setVisitStatus(a.id, to, reassign.ask), a, () => `${who(a)}${DONE[to] ?? ''}`)
  const noShow = (a: BoardAppt) => {
    const m = mins(a.start)
    const early = m != null && nowMin - m < 0 ? `Their appointment is at ${a.start} and that time has not come yet.` : ''
    after(markNoShow(a.id, who(a), reassign.ask, early), a, (r) => {
      const f = Number((r as { forfeited?: number } | undefined)?.forfeited) || 0
      return `${who(a)}: No-show${f > 0 ? ` · deposit K${money(f)} kept as the no-show fee` : ''}`
    })
  }
  const undo = (a: BoardAppt, to: string) => after(revertStatus(a.id, to, a.client_name || ''), a, (r) => `${who(a)}: ${STATUS_NAME[(r as { status: string }).status] ?? (r as { status: string }).status}`)
  const board = q.data?.board ?? {}
  const nowMin = (() => {
    const n = new Date()
    return n.getHours() * 60 + n.getMinutes()
  })()
  const t = find.trim().toLowerCase()
  const match = (a: { client_name?: string | null; identifier?: string; services?: string[]; staff?: string[] }) => !t || [a.client_name || 'Walk-in', a.identifier || ''].concat(a.services ?? [], a.staff ?? []).join(' ').toLowerCase().includes(t)
  const all = ORDER.reduce((n, [k]) => n + (board[k] ?? []).length, 0)
  const waiting = (board.booked ?? []).length + (board.confirmed ?? []).length
  const wlToday = (wlq.data?.waitlist ?? []).filter((w) => (w.state === 'WAITING' || w.state === 'OFFERED') && w.preferred_date === todayStr())
  const wlShown = wlToday.filter((w) => match({ client_name: w.client_name, services: [w.notes || ''] }))
  const chip = 'rounded-full border border-border px-2.5 py-1 text-xs font-medium text-text-muted'
  const stamp = (a: BoardAppt) => (a.status === 'arrived' && a.arrived_at ? `Arrived ${loc(a.arrived_at)}` : a.status === 'in_progress' && a.started_at ? `Started ${loc(a.started_at)}` : a.status === 'completed' && a.completed_at ? `Done ${loc(a.completed_at)}` : '')
  return (
    <QueryGate q={q} label="Loading…">
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 flex-wrap items-center gap-2" role="status">
          <b className="text-sm text-text!">Today</b>
          <span className={chip}>{`${all} visit${all === 1 ? '' : 's'}`}</span>
          <span className={chip}>{`${waiting} to arrive`}</span>
          <span className={chip}>{`${(board.arrived ?? []).length} checked in`}</span>
          {wlToday.length > 0 && <span className={`${chip} bg-warning-bg text-warning-fg`}>{`${wlToday.length} on waitlist`}</span>}
          <span className={chip}>{`${(board.in_progress ?? []).length} in service`}</span>
          <span className={`${chip} bg-success-bg text-success-fg`}>{`${(board.completed ?? []).length} done`}</span>
          <span className="flex-1" />
          <label className="relative w-64">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Find a guest…" title="Search by guest, service or stylist" aria-label="Find a guest on the board" value={find} onChange={(e) => setFind(e.target.value)} className="h-9 w-full rounded-lg border border-input-border bg-input-bg pl-9 pr-3 text-sm text-text outline-none focus:border-brand" />
          </label>
          {can('booking.edit') && (
            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setWalkin(true)}>
              <UserPlus size={14} /> Walk-in
            </button>
          )}
          <span className="text-xs text-text-muted">{q.dataUpdatedAt ? `Updated ${hhmm(new Date(q.dataUpdatedAt))}` : 'Loading…'}</span>
          <button type="button" className={SALON_BTN} disabled={q.isFetching} onClick={() => { void q.refetch(); void wlq.refetch() }} aria-label="Refresh the board">
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        {notice && (
          <p role={notice.ok ? 'status' : 'alert'} className={`shrink-0 rounded-lg px-3 py-2 text-sm ${notice.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {notice.text}
          </p>
        )}
        {reassign.dialog}
        {detail && (
          <ApptView
            appt={detail}
            staff={staffList}
            onClose={() => setDetail(null)}
            onChanged={(message, keep) => {
              if (!keep) setDetail(null)
              setNotice({ text: message, ok: true })
              void qc.invalidateQueries({ queryKey: ['salon'] })
            }}
          />
        )}
        {walkin && (
          <SalonBookingModal
            prefill={{ walkin: true }}
            onClose={() => setWalkin(false)}
            onSaved={() => {
              setWalkin(false)
              void qc.invalidateQueries({ queryKey: ['salon'] })
            }}
          />
        )}
        {wlToday.length > 0 && (
          <section className="shrink-0 rounded-2xl border border-border bg-surface" aria-label={`Waitlist today, ${wlToday.length} guest${wlToday.length === 1 ? '' : 's'}`}>
            <header className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-alt px-4 py-2.5">
              <Users size={14} />
              <b className="text-sm text-text!">Waitlist today</b>
              <span className="rounded-full bg-surface-hover px-2 text-xs font-semibold text-text-muted">{t ? `${wlShown.length}/${wlToday.length}` : wlToday.length}</span>
              <span className="text-xs text-text-muted">Waiting for a free stylist. Book them in when someone is free.</span>
            </header>
            {wlShown.length ? (
              <ul role="list" className="grid max-h-40 gap-2 overflow-y-auto p-3 md:grid-cols-3 xl:grid-cols-5">
                {wlShown.map((w) => (
                  <li key={w.id} className="rounded-xl border border-border p-3">
                    <div className="text-sm font-semibold text-text!">{w.client_name}</div>
                    {w.notes && <div className="text-xs text-text-muted">{w.notes}</div>}
                    {w.created_at && (
                      <div className="text-xs text-text-faint">
                        Added {loc(w.created_at)}
                        {ago(w.created_at) >= 1 ? ` · waiting ${dur(ago(w.created_at))}` : ''}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-text-muted">No match</p>
            )}
          </section>
        )}
        <div className="grid min-h-80 flex-1 auto-rows-[minmax(0,1fr)] gap-3 md:grid-cols-3 xl:grid-cols-5">
          {ORDER.map(([key, label]) => {
            const total = (board[key] ?? []).length
            let items = (board[key] ?? []).filter(match)
            const isDone = key === 'completed'
            if (isDone) items = items.slice().sort((x, y) => String(y.completed_at || y.end).localeCompare(String(x.completed_at || x.end)))
            const shown = isDone && !allDone && !t ? items.slice(0, DONE_SHOWN) : items
            return (
              <section key={key} className="flex min-h-0 flex-col rounded-2xl border border-border bg-surface" aria-label={`${label}, ${total} guest${total === 1 ? '' : 's'}`} style={{ borderTop: `3px solid ${STATUS_COLOR[key]}` }}>
                <header className="flex shrink-0 items-center justify-between border-b border-border bg-surface-alt px-3 py-2.5">
                  <h3 className="text-sm font-bold text-text!">{label}</h3>
                  <span className="rounded-full bg-surface-hover px-2 text-xs font-semibold text-text-muted">{t ? `${items.length}/${total}` : total}</span>
                </header>
                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2">
                  {shown.length ? (
                    shown.map((a) =>
                      isDone ? (
                        <div key={a.id} className="rounded-xl border border-border p-3">
                          {/* live doneRow: name, amount and Reopen on one line; "Done hh:mm · services · staff" under it */}
                          <div className="flex items-center gap-2">
                            {nameButton(a, 'min-w-0 text-sm font-bold text-text!', true)}
                            {seeMoney && <span className="shrink-0 text-xs font-semibold text-text!">K{money(a.total)}</span>}
                            {canOp && !paidBill(a) && (
                              <button type="button" className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs text-brand hover:underline disabled:opacity-50" disabled={busyId === a.id} title="Completed by mistake? Put it back to In service (nothing is paid yet)" onClick={() => undo(a, 'in_progress')}>
                                <RefreshCw size={12} /> Reopen
                              </button>
                            )}
                          </div>
                          <div className="text-xs text-text-muted">{[a.completed_at ? `Done ${loc(a.completed_at)}` : a.end].concat(a.services ?? [], a.staff ?? []).filter(Boolean).join(' · ')}</div>
                        </div>
                      ) : (
                        <div key={a.id} className="rounded-xl border border-border p-3">
                          <div className="flex items-center justify-between gap-2 text-xs text-text-muted">
                            <span className="font-semibold text-text!">
                              {a.start}
                              <span className="font-normal text-text-muted">–{a.end}</span>
                            </span>
                            {seeMoney && <span className="font-semibold text-text!">K{money(a.total)}</span>}
                          </div>
                          {nameButton(a, 'max-w-full text-sm font-semibold text-text!')}
                          <Flag a={{ ...a, status: key }} nowMin={nowMin} />
                          {!!a.services?.length && <div className="text-xs text-text-muted">{a.services.join(' · ')}</div>}
                          <div className="mt-1 flex items-center gap-1 text-xs text-text-muted">
                            <User size={12} />
                            {a.staff?.length ? a.staff.join(', ') : <em>No stylist yet</em>}
                          </div>
                          {stamp({ ...a, status: key }) && <div className="text-xs text-text-faint">{stamp({ ...a, status: key })}</div>}
                          {!!a.busy_with?.length && (
                            <div className="mt-1 flex items-start gap-1 text-xs text-warning-fg" role="status">
                              <Clock size={12} className="mt-0.5 shrink-0" />
                              <span>
                                <b>Waiting for stylist</b> · {a.busy_with.map((b) => `${b.staff} is with ${b.with}`).join('; ')}
                              </span>
                            </div>
                          )}
                          {(() => {
                            // live card(): a guest who simply turns up is checked in from Booked (Confirm is the second choice); the others move one step on
                            const acts: Array<[string, boolean]> = key === 'booked' ? [['arrived', true], ['confirmed', false]] : STATUS_FLOW[key] ? [[STATUS_FLOW[key], STATUS_FLOW[key] !== 'completed']] : []
                            const allowed = opA(a) ? acts.filter(([to]) => canOp || OWN_TO.includes(to)) : []
                            const canUndo = opA(a) && (key === 'arrived' || key === 'in_progress') && !paidBill(a) && (key === 'in_progress' || !a.walkin)
                            const canNoShow = canOp && (key === 'booked' || key === 'confirmed')
                            return (
                              <>
                                {allowed.length > 0 && (
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {allowed.map(([to, primary], n) => {
                                      const wait = to === 'in_progress' && !!a.busy_with?.length
                                      return (
                                        <button
                                          key={to}
                                          type="button"
                                          className={`${wait || !primary ? SALON_BTN : SALON_BTN_PRIMARY} !px-2.5 !py-1 text-xs`}
                                          disabled={busyId === a.id}
                                          title={wait ? 'The stylist is still with another client' : undefined}
                                          aria-label={`${wait ? 'Start anyway' : STATUS_LABEL[to]} ${who(a)}`}
                                          onClick={() => setTo(a, to)}
                                        >
                                          {busyId === a.id && n === 0 ? 'Saving…' : wait ? 'Start anyway' : STATUS_LABEL[to]}
                                        </button>
                                      )
                                    })}
                                  </div>
                                )}
                                {(canUndo || canNoShow) && (
                                  <div className="mt-1.5 flex flex-wrap gap-3 border-t border-border pt-1.5">
                                    {canUndo && (
                                      <button type="button" className="inline-flex items-center gap-1 text-xs text-brand hover:underline disabled:opacity-50" disabled={busyId === a.id} onClick={() => undo(a, key === 'in_progress' ? 'arrived' : 'booked')}>
                                        <RefreshCw size={12} /> {key === 'in_progress' ? 'Undo start' : 'Undo check-in'}
                                      </button>
                                    )}
                                    {canNoShow && (
                                      <button type="button" className="inline-flex items-center gap-1 text-xs text-danger-fg hover:underline disabled:opacity-50" disabled={busyId === a.id} title="The guest did not come" aria-label={`Mark ${who(a)} as No-show`} onClick={() => noShow(a)}>
                                        <X size={12} /> No-show
                                      </button>
                                    )}
                                  </div>
                                )}
                              </>
                            )
                          })()}
                        </div>
                      ),
                    )
                  ) : (
                    <Empty big={t && total ? 'No match' : 'No guests'} />
                  )}
                  {isDone && !t && items.length > DONE_SHOWN && (
                    <button type="button" className={`${SALON_BTN} w-full justify-center`} aria-expanded={allDone} onClick={() => setAllDone(!allDone)}>
                      {allDone ? `Show the latest ${DONE_SHOWN}` : `Show all ${items.length}`}
                    </button>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </QueryGate>
  )
}
