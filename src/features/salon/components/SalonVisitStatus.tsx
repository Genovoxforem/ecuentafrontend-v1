import { useEffect, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { salonGet, salonPost } from '../salon.api'
import { useSalonBoot } from '../salon.queries'
import { useSalonRight } from './SalonPickers'
import { Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, STATUS_NAME, money } from './SalonUi'

// BUG-268: moving a visit through its statuses, as the live Salon app does (custom/salon/assets/app.js, read 28 Dec 2026: salonSetStatus, markNoShow,
// revertStatus, ReassignHost, and the footer of the appointment window ApptDetail). Writes go to custom/salon/fapi (same actions as the session API):
//   appointmentStatus {id, status[, allow_busy]}   staff_busy -> "start anyway?" (allow_busy=1); staff_away -> choose another team member first
//   noShowInfo {appointment_id} (GET)              the online deposit kept as the no-show fee
//   appointmentRevertOptions {id} (GET) / appointmentRevert {id, to}   "Undo status", before any payment
//   appointmentLineStaff {line_id, staff_id}       the reassignment of the away stylist's services

// live STATUS_FLOW / STATUS_LABEL / OWN_TO / REVERT_LABEL
export const STATUS_FLOW: Record<string, string> = { booked: 'confirmed', confirmed: 'arrived', arrived: 'in_progress', in_progress: 'completed' }
export const STATUS_LABEL: Record<string, string> = { booked: 'Booked', confirmed: 'Confirm', arrived: 'Check in', in_progress: 'Start', completed: 'Complete', no_show: 'No-show', cancelled: 'Cancel' }
// what "Operate own assigned visits only" may do
export const OWN_TO = ['arrived', 'in_progress', 'completed']
export const REVERT_LABEL: Record<string, string> = { booked: 'Back to Booked', arrived: 'Back to Arrived', in_progress: 'Back to In service' }

export class StatusCancelled extends Error {
  code = 'cancelled'
}

interface AwayData {
  staff_id?: number | string
  date?: string
  lines?: Array<{ id: number; label: string }>
}
type Reassign = (message: string, data: AwayData) => Promise<number | null>

const errCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '')
const errData = (e: unknown): AwayData => ((e && typeof e === 'object' && 'data' in e ? (e as { data: unknown }).data : null) as AwayData) ?? {}

// live salonSetStatus: a stylist who is away (absent / off that day) -> choose who does it instead, move the services, then try again; a stylist who is
// busy with another client -> "OK = start anyway (the stylist serves two clients)".
export async function setVisitStatus(id: number, status: string, reassign: Reassign, extra: Record<string, string | number> = {}): Promise<{ forfeited?: number }> {
  try {
    return await salonPost<{ forfeited?: number }>('appointmentStatus', { id, status, ...extra })
  } catch (e) {
    if (errCode(e) === 'staff_away') {
      const data = errData(e)
      const sid = await reassign(e instanceof Error ? e.message : 'The team member is away.', data)
      if (!sid) throw new StatusCancelled('Not changed')
      for (const l of data.lines ?? []) await salonPost('appointmentLineStaff', { line_id: l.id, staff_id: sid })
      return setVisitStatus(id, status, reassign, extra)
    }
    if (errCode(e) !== 'staff_busy') throw e
    // the guest already has a booking, so no waitlist entry: they stay Arrived ("Waiting for stylist")
    if (window.confirm(`${e instanceof Error ? e.message : ''}\n\nOK = start anyway (the stylist serves two clients)\nCancel = keep the guest waiting until the stylist is free`))
      return setVisitStatus(id, status, reassign, { allow_busy: 1 })
    throw new StatusCancelled('Not started')
  }
}

// live markNoShow: says what happens to a deposit paid online before marking
export async function markNoShow(id: number, who: string, reassign: Reassign, note = ''): Promise<{ forfeited?: number }> {
  const info = await salonGet<{ deposit?: number }>('noShowInfo', { appointment_id: id }).catch(() => ({ deposit: 0 }))
  const dep = Number(info?.deposit) || 0
  const text = `Mark ${who || 'this booking'} as No-show?\n\n${note ? `${note}\n\n` : ''}${dep > 0 ? `The deposit of K${money(dep)} paid online is kept as the no-show fee.` : 'No deposit was paid for this booking, so there is no fee to keep.'}`
  if (!window.confirm(text)) throw new StatusCancelled('Not marked')
  return setVisitStatus(id, 'no_show', reassign)
}

// live revertStatus: a status moved on by mistake, before any payment
export async function revertStatus(id: number, to: string, who: string): Promise<{ status: string }> {
  const label = (REVERT_LABEL[to] ?? to).toLowerCase()
  if (!window.confirm(`Put ${who || 'this visit'} ${label}?${to === 'booked' ? '\n\nThe check-in is undone; an open bill with nothing paid is set aside.' : ''}`)) throw new StatusCancelled('Not changed')
  return salonPost<{ status: string }>('appointmentRevert', { id, to })
}

// What the signed-in user may do with a visit (live ApptDetail: canOpAll, canOp, canCancel, canNoShow, showNext).
export function useVisitRights(appt: { status: string; lines?: Array<{ staff_id?: number | null }> }) {
  const can = useSalonRight()
  const myStaff = ((useSalonBoot().data?.user as { staff_ids?: number[] } | undefined)?.staff_ids ?? []).map(Number)
  const canOpAll = can('visit.operate')
  const canOp = canOpAll || (can('visit.own') && (appt.lines ?? []).some((l) => myStaff.includes(Number(l.staff_id))))
  const next = STATUS_FLOW[appt.status]
  return {
    canOpAll,
    canOp,
    canEdit: can('booking.edit'),
    // not once the service has started
    canCancel: can('booking.cancel') && ['booked', 'confirmed', 'arrived'].includes(appt.status),
    canNoShow: canOpAll && ['booked', 'confirmed'].includes(appt.status),
    next,
    showNext: canOp && !!next && (canOpAll || OWN_TO.includes(next)),
  }
}

interface StaffRow {
  id: number
  name: string
  active?: boolean
  bookable?: boolean
  away?: string[]
}

// live ReassignHost: "Choose another team member" - the bookable team members who are not away that day, the away one left out.
export function useReassign(): { ask: Reassign; dialog: ReactNode } {
  const [q, setQ] = useState<{ msg: string; data: AwayData; res: (v: number | null) => void } | null>(null)
  const [pick, setPick] = useState('')
  const [list, setList] = useState<StaffRow[] | null>(null)
  const ask: Reassign = (msg, data) =>
    new Promise((res) => {
      setQ({ msg, data, res })
      setPick('')
      setList(null)
      salonGet<{ staff: StaffRow[] }>('staffList')
        .then((d) => setList((d.staff ?? []).filter((s) => s.active && s.bookable !== false)))
        .catch(() => setList([]))
    })
  const done = (v: number | null) => {
    q?.res(v)
    setQ(null)
  }
  const opts = (list ?? []).filter((s) => String(s.id) !== String(q?.data.staff_id) && !(q?.data.date && (s.away ?? []).includes(q.data.date)))
  const dialog = q ? (
    <SalonModal
      title="Choose another team member"
      onClose={() => done(null)}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={() => done(null)}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={!pick} onClick={() => done(Number(pick))}>
            Reassign and continue
          </button>
        </>
      }
    >
      <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
        {q.msg}
      </p>
      {(q.data.lines ?? []).length > 0 && <p className="mt-2.5 text-sm text-text-muted">Services to move: {(q.data.lines ?? []).map((l) => l.label).join(', ')}</p>}
      <div className="mt-3">
        <Field label="Who does it instead">
          {list === null ? (
            <span className="text-sm text-text-muted">Loading…</span>
          ) : opts.length ? (
            <select className={`${SALON_INPUT} w-full`} aria-label="Who does it instead" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Choose a team member…</option>
              {opts.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-sm text-text-muted">Nobody else is free that day.</span>
          )}
        </Field>
      </div>
    </SalonModal>
  ) : null
  return { ask, dialog }
}

interface ApptLike {
  id: number
  status: string
  client_name?: string | null
  lines?: Array<{ staff_id?: number | null }>
}

// The footer of the live appointment window: Cancel booking (asks first), No-show, and the next step (Confirm / Check in / Start / Complete);
// Close when the user may do none of them. `onDone(message)` is told what happened (live: a toast), then the screen reloads.
export function ApptStatusFooter({ appt, onClose, onDone, reassign }: { appt: ApptLike; onClose: () => void; onDone: (message: string, ok: boolean) => void; reassign: Reassign }) {
  const r = useVisitRights(appt)
  const [busy, setBusy] = useState(false)
  const [askCx, setAskCx] = useState(false)
  const who = appt.client_name || ''
  const run = (p: Promise<{ forfeited?: number }>, okText: string) => {
    setBusy(true)
    p.then((d) => onDone(d?.forfeited ? `${okText} · deposit K${money(d.forfeited)} kept as the no-show fee` : okText, true))
      .catch((e) => {
        if (!(e instanceof StatusCancelled)) onDone(e instanceof Error ? e.message : 'Not changed.', false)
      })
      .finally(() => setBusy(false))
  }
  if (!r.canCancel && !r.canNoShow && !r.showNext)
    return (
      <button type="button" className={SALON_BTN} onClick={onClose}>
        Close
      </button>
    )
  if (askCx)
    return (
      <>
        <span className="mr-auto self-center text-sm text-text!">Cancel {who || 'this booking'}&apos;s booking?</span>
        <button type="button" className={`${SALON_BTN} !border-danger-fg !text-danger-fg`} disabled={busy} onClick={() => { setAskCx(false); run(setVisitStatus(appt.id, 'cancelled', reassign), 'Updated') }}>
          Yes, cancel it
        </button>
        <button type="button" className={SALON_BTN} onClick={() => setAskCx(false)}>
          Keep
        </button>
      </>
    )
  return (
    <>
      {r.canCancel && (
        <button type="button" className={SALON_BTN} disabled={busy} onClick={() => setAskCx(true)}>
          Cancel booking
        </button>
      )}
      {r.canNoShow && (
        <button type="button" className={SALON_BTN} disabled={busy} onClick={() => run(markNoShow(appt.id, who, reassign), `${who || 'Booking'}: No-show`)}>
          No-show
        </button>
      )}
      {r.showNext && r.next && (
        <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => run(setVisitStatus(appt.id, r.next as string, reassign), 'Updated')}>
          {STATUS_LABEL[r.next]}
        </button>
      )}
    </>
  )
}

// live "Undo status" panel (appointmentRevertOptions -> {targets, blocked, walkin}) for an Arrived / In service / Completed visit.
export function UndoStatusPanel({ appt, onDone }: { appt: ApptLike; onDone: (message: string, ok: boolean) => void }) {
  const { canOp } = useVisitRights(appt)
  const [rv, setRv] = useState<{ targets: string[]; blocked?: string | null; walkin?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const active = canOp && ['arrived', 'in_progress', 'completed'].includes(appt.status)
  useEffect(() => {
    if (!active) return
    let live = true
    salonGet<{ targets?: string[]; blocked?: string | null; walkin?: boolean }>('appointmentRevertOptions', { id: appt.id })
      .then((d) => live && setRv({ targets: d.targets ?? [], blocked: d.blocked, walkin: d.walkin }))
      .catch(() => live && setRv(null))
    return () => {
      live = false
    }
  }, [active, appt.id, appt.status])
  if (!active || !rv || (!rv.targets.length && !rv.blocked)) return null
  const doRevert = (to: string) => {
    setBusy(true)
    revertStatus(appt.id, to, appt.client_name || '')
      .then((r) => onDone(`${appt.client_name || 'Visit'}: ${STATUS_NAME[r.status] ?? r.status}`, true))
      .catch((e) => {
        if (!(e instanceof StatusCancelled)) onDone(e instanceof Error ? e.message : 'Not changed.', false)
      })
      .finally(() => setBusy(false))
  }
  return (
    <Panel title="Undo status">
      <div className="px-4 py-2.5">
        {rv.blocked ? (
          <p className="text-sm text-text-muted">{rv.blocked}</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {rv.targets.map((t) => (
                <button key={t} type="button" className={`${SALON_BTN} !px-2.5 !py-1 text-xs`} disabled={busy} onClick={() => doRevert(t)}>
                  <RefreshCw size={13} /> {REVERT_LABEL[t] ?? t}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-text-muted">
              For a status moved on by mistake, before any payment.{rv.walkin ? ' This was a direct arrival (walk-in), so it cannot go back to Booked.' : ''}
            </p>
          </>
        )}
      </div>
    </Panel>
  )
}
