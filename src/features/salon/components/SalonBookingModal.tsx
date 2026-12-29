import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { salonGet, salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { ClientPick, ServicePick, type PickedClient, type PickedService } from './SalonPickers'
import { Field, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, money } from './SalonUi'

// "New appointment" and "Walk-in guest" (classic BookingModal, action=appointmentCreate): client (existing, or a new client with phone and TPIN that is saved first with
// customerCreate), services (each with its option / variation), branch, staff, room, date, start, repeat. A walk-in is booked for today and checked in at once
// (appointmentStatus arrived). When the stylist is busy the server answers "conflict": the dialog then offers "Put on waitlist" and "Book anyway".
// Not built here: the client's packages / vouchers / membership, selling a package, and service add-ons (the live dialog has them).
export interface BookingPrefill {
  branch_id?: number | string
  staff_id?: number | string
  date?: string
  start?: string
  walkin?: boolean
  soc?: PickedClient | null
  client_name?: string
  svc?: PickedService | null
  notes?: string
  wl?: number
}
interface Line {
  id: number
  label: string
  price: number
  duration: number
  variation_id: string
  variations: Array<{ id: number; label: string; price: number; duration_minutes: number; active: boolean }> | null
}
const pad = (n: number) => String(n).padStart(2, '0')
const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const nowSlot = () => {
  const n = new Date()
  const m = Math.min(23 * 60 + 55, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 5) * 5)
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}
const toMin = (t: string) => {
  const [h, m] = t.split(':')
  return +h * 60 + +m
}
const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`
const MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function SalonBookingModal({ prefill, onClose, onSaved }: { prefill: BookingPrefill; onClose: () => void; onSaved: (appointmentId?: number) => void }) {
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches').data?.branches ?? []
  const staff = (useSalonQuery<{ staff: Array<{ id: number; name: string; active?: boolean; bookable?: boolean; away?: string[] }> }>('staffList').data?.staff ?? []).filter((s) => s.active !== false && s.bookable !== false)
  const resources = (useSalonQuery<{ resources: Array<{ id: number; label: string; active: boolean }> }>('resourceList').data?.resources ?? []).filter((r) => r.active)
  const isWalk = !!prefill.walkin
  const [soc, setSoc] = useState<PickedClient | null>(prefill.soc ?? null)
  const [name, setName] = useState(prefill.soc ? '' : prefill.client_name ?? '')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [tpin, setTpin] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [branch, setBranch] = useState(String(prefill.branch_id ?? ''))
  const [staffId, setStaffId] = useState(String(prefill.staff_id ?? ''))
  const [resourceId, setResourceId] = useState('')
  const [date, setDate] = useState(prefill.date || todayStr())
  const [start, setStart] = useState(prefill.start || nowSlot())
  const [repeat, setRepeat] = useState('')
  const [occ, setOcc] = useState('4')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [conflict, setConflict] = useState('')
  const branchId = branch || String(branches[0]?.id ?? '')

  const addSvc = (p: PickedService) => {
    if (lines.some((l) => l.id === p.id)) return setErr(`${p.label} is already on this booking.`)
    setErr('')
    setLines((ls) => [...ls, { id: p.id, label: p.label, price: p.price ?? 0, duration: p.duration || 60, variation_id: '', variations: null }])
    salonGet<{ variations: Line['variations'] }>('serviceVariationList', { service_id: p.id })
      .then((d) => setLines((ls) => ls.map((l) => (l.id === p.id ? { ...l, variations: (d.variations ?? []).filter((v) => v.active && +v.price > 0) } : l))))
      .catch(() => undefined)
  }
  // A service carried over from a waitlist entry is on the booking from the start.
  useEffect(() => {
    if (prefill.svc) addSvc(prefill.svc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const eff = (l: Line) => {
    const v = l.variation_id ? l.variations?.find((x) => String(x.id) === l.variation_id) : null
    return v ? { price: +v.price, duration: +v.duration_minutes } : { price: l.price, duration: l.duration }
  }
  const totalDur = lines.reduce((a, l) => a + (eff(l).duration || 60), 0)
  const total = lines.reduce((a, l) => a + eff(l).price, 0)

  const goWaitlist = async () => {
    const nm = soc ? soc.name : name.trim()
    if (!nm) return setErr('Enter the customer name first.')
    const st = staff.find((x) => String(x.id) === staffId)
    setBusy(true)
    try {
      await salonPost('waitlistAdd', {
        branch_id: branchId,
        soc_id: soc ? soc.id : '',
        client_name: nm,
        service_id: lines[0]?.id ?? '',
        staff_id: staffId,
        preferred_date: date,
        preferred_time: start,
        notes: `Wanted ${start}${st ? ` with ${st.name}` : ''} · ${lines.map((x) => x.label).join(', ')}${phone ? ` · ${phone}` : ''}`,
      })
      onSaved()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }
  const submit = async (allow: boolean) => {
    setErr('')
    setConflict('')
    if (!branchId) return setErr('Pick a branch.')
    const at = new Date(`${date}T${start.slice(0, 5)}:00`)
    if (!Number.isNaN(at.getTime()) && at.getTime() < Date.now() - 60000) return setErr(date < todayStr() ? `The date ${date.split('-').reverse().join('-')} has already passed. Choose a later date or time.` : `The start time ${start.slice(0, 5)} has already passed. Choose a later date or time.`)
    if (!lines.length) return setErr('Add at least one service.')
    if (!soc) {
      if (!name.trim()) return setErr('Choose a client or enter a walk-in name.')
      if (phone.replace(/\D/g, '').length < 9) return setErr('Enter the new client’s phone number — it is used for the reminder.')
      if (tpin.length !== 10) return setErr(tpin ? 'TPIN must be exactly 10 digits.' : 'Enter the client’s 10-digit TPIN. It is required for a new client.')
      if (email && !MAIL.test(email)) return setErr('That email address does not look right.')
    }
    setBusy(true)
    try {
      let so = soc
      if (!so) {
        const c = await salonPost<{ id?: number; customer?: { id: number } }>('customerCreate', { name: name.trim(), phone, email, tpin, tpin_optional: 0, use_existing: 0 })
        so = { id: Number(c.id ?? c.customer?.id), name: name.trim() }
        setSoc(so)
      }
      const d = await salonPost<{ id?: number; series?: number }>('appointmentCreate', {
        branch_id: branchId,
        scheduled_date: date,
        start_time: start,
        staff_id: staffId,
        service_ids: lines.map((l) => l.id).join(','),
        variation_ids: lines.map((l) => l.variation_id || 0).join(','),
        resource_id: resourceId,
        soc_id: so.id,
        client_name: so.name,
        client_phone: '',
        ...(allow ? { allow_conflict: 1 } : {}),
        ...(prefill.wl && prefill.notes ? { notes: `From the waitlist: ${prefill.notes}` } : {}),
        ...(repeat ? { repeat, occurrences: occ } : {}),
      })
      if (isWalk && d.id) {
        try {
          await salonPost('appointmentStatus', { id: d.id, status: 'arrived' })
        } catch (e2) {
          setErr(`Booked, but not checked in: ${e2 instanceof Error ? e2.message : ''}`)
          onSaved(d.id)
          return
        }
      }
      onSaved(d.id)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'conflict' || code === 'resource_conflict') setConflict(e instanceof Error ? e.message : 'The stylist is busy at that time.')
      else setErr(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }
  const sel = `${SALON_INPUT} w-full`
  return (
    <SalonModal
      wide
      title={isWalk ? 'Walk-in guest' : 'New appointment'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void submit(false)}>
            {busy ? 'Saving…' : `${isWalk ? 'Check in' : 'Book'} · ${money(total)}`}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {isWalk && <p className="rounded-lg bg-surface-alt px-3 py-2 text-sm text-text-muted">The guest is booked for today from the start time below and checked in straight away (Arrived on Reception).</p>}
        {prefill.wl && prefill.notes && (
          <p className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
            <b>Waitlist note:</b> {prefill.notes} <span className="opacity-80">It is saved on the booking.</span>
          </p>
        )}
        <Field label="Client">
          <ClientPick value={soc} onPick={setSoc} />
        </Field>
        {!soc && (
          <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-2">
            <div className="sm:col-span-2 text-sm">
              <b>New client / walk-in</b> <span className="text-text-muted">Not in the list? Enter their details.</span>
            </div>
            <div className="sm:col-span-2">
              <Field label="Name *">
                <input className={sel} aria-label="Walk-in name" autoComplete="name" placeholder="Client name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
            </div>
            <Field label="Phone *">
              <input className={sel} aria-label="Walk-in phone" type="tel" placeholder="e.g. 0977 123 456" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <Field label="Email (optional)">
              <input className={sel} aria-label="Walk-in email" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value.trim())} />
            </Field>
            <Field label="TPIN *">
              <input className={sel} aria-label="Walk-in TPIN" inputMode="numeric" maxLength={10} placeholder="10 digits" value={tpin} onChange={(e) => setTpin(e.target.value.replace(/\D/g, '').slice(0, 10))} />
            </Field>
            <p className="self-end text-xs text-text-muted sm:col-span-1">{tpin && tpin.length !== 10 ? <b className="text-danger-fg">TPIN must be 10 digits ({tpin.length} entered).</b> : 'Phone is for the reminder. The TPIN is required: the client is saved and invoiced in their name for ZRA.'}</p>
          </div>
        )}
        <Field label="Services">
          <ServicePick value={null} onPick={(s) => s && addSvc(s)} placeholder="Add a service…" />
        </Field>
        {lines.length > 0 && (
          <div className="rounded-xl border border-border" role="list" aria-label="Services on this booking">
            {lines.map((l) => {
              const e = eff(l)
              return (
                <div key={l.id} role="listitem" className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-2 last:border-0">
                  <b className="min-w-0 flex-1 text-sm">{l.label}</b>
                  {l.variations && l.variations.length > 0 && (
                    <select aria-label={`Option for ${l.label}`} className={`${SALON_INPUT} w-56`} value={l.variation_id} onChange={(ev) => setLines((ls) => ls.map((x) => (x.id === l.id ? { ...x, variation_id: ev.target.value } : x)))}>
                      <option value="">{`Standard · K${money(l.price)} · ${l.duration} min`}</option>
                      {l.variations.map((v) => (
                        <option key={v.id} value={v.id}>{`${v.label} · K${money(v.price)} · ${v.duration_minutes} min`}</option>
                      ))}
                    </select>
                  )}
                  <span className="text-sm text-text-muted">{e.duration} min</span>
                  <span className="w-20 text-right text-sm font-semibold">K{money(e.price)}</span>
                  <button type="button" aria-label={`Remove ${l.label}`} className="grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-surface-hover" onClick={() => setLines((ls) => ls.filter((x) => x.id !== l.id))}>
                    <X size={14} />
                  </button>
                </div>
              )
            })}
            <div className="flex flex-wrap justify-between gap-2 bg-surface-alt px-3 py-2 text-sm">
              <span>
                <b>{lines.length} service{lines.length === 1 ? '' : 's'} · {totalDur} min</b> · ends {hhmm(toMin(start || '00:00') + totalDur)}
              </span>
              <span>
                Total <small className="text-text-muted">(incl. tax)</small> <b>K{money(total)}</b>
              </span>
            </div>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {branches.length > 1 && (
            <Field label="Branch">
              <select className={sel} value={branchId} onChange={(e) => setBranch(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Staff">
            <select aria-label="Staff" className={sel} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Unassigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.away?.includes(date) ? ' (away)' : ''}
                </option>
              ))}
            </select>
          </Field>
          {resources.length > 0 && (
            <Field label="Room / equipment (optional)">
              <select aria-label="Resource (optional)" className={sel} value={resourceId} onChange={(e) => setResourceId(e.target.value)}>
                <option value="">None</option>
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date">
            <input type="date" aria-label="Date" min={todayStr()} className={sel} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Start">
            <input type="time" aria-label="Start" className={sel} value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          {!isWalk && (
            <Field label="Repeat">
              <select aria-label="Repeat" className={sel} value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                <option value="">Does not repeat</option>
                <option value="weekly">Weekly</option>
                <option value="biweekly">Every 2 weeks</option>
                <option value="monthly">Monthly</option>
              </select>
            </Field>
          )}
          {!isWalk && repeat && (
            <Field label="Occurrences (incl. first)">
              <input type="number" min={2} max={12} className={sel} value={occ} onChange={(e) => setOcc(e.target.value)} />
            </Field>
          )}
        </div>
        {conflict && (
          <div role="alert" className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
            {conflict}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void goWaitlist()}>
                <Plus size={14} /> Put on waitlist
              </button>
              <button type="button" className={SALON_BTN} disabled={busy} onClick={() => void submit(true)}>
                Book anyway
              </button>
            </div>
          </div>
        )}
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err}
          </p>
        )}
      </div>
    </SalonModal>
  )
}
