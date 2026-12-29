import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { SalonBookingModal, type BookingPrefill } from './SalonBookingModal'
import { ClientPick, ServicePick, useSalonRight, type PickedClient, type PickedService } from './SalonPickers'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonPager, TD, TH, Tag, fmtD, useDebounced, type TagTone } from './SalonUi'

// Salon & Spa > Waitlist (classic #/waitlist, its own menu since 2 Dec): "On the waitlist" with search, status, staff and preferred-date filters (action=waitlistList).
// "Add to waitlist" (waitlistAdd; a new client is saved first with customerCreate), Book (opens the booking form, then waitlistBook) and Remove (waitlistRemove).
interface WaitEntry {
  id: number
  client_name: string
  notes?: string | null
  staff?: string | null
  preferred_date?: string | null
  preferred_time?: string | null
  state: string
  soc_id?: number | null
  branch_id?: number | null
  staff_id?: number | null
  svc?: { id: number; label?: string; name?: string; price?: number; duration?: number } | null
}
interface WaitList {
  waitlist: WaitEntry[]
  pagination?: { page: number; limit: number; total: number; pages: number }
}
const WL_STATE: Record<string, [string, TagTone]> = { WAITING: ['Waiting', 'muted'], OFFERED: ['Offered', 'warn'], BOOKED: ['Booked', 'ok'], EXPIRED: ['Expired', 'bad'] }
const BLANK = { state: 'open', staff_id: '', date_from: '', date_to: '' }

const TODAY = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const ADD0 = { branch_id: '', staff_id: '', preferred_date: '', preferred_time: '', notes: '' }

// "Add to waitlist": pick a client or enter a new one, then service, branch, staff, preferred date / time and notes.
function AddToWaitlist() {
  const qc = useQueryClient()
  const staff = (useSalonQuery<{ staff: Array<{ id: number; name: string; active?: boolean }> }>('staffList').data?.staff ?? []).filter((x) => x.active !== false)
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches').data?.branches ?? []
  const [f, setF] = useState(ADD0)
  const [soc, setSoc] = useState<PickedClient | null>(null)
  const [svc, setSvc] = useState<PickedService | null>(null)
  const [nc, setNc] = useState({ name: '', phone: '', tpin: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')
  const add = async () => {
    setErr('')
    setOk('')
    if (!soc) {
      if (!nc.name.trim()) return setErr('Search for the client, or enter the new client’s name.')
      if (nc.phone.replace(/\D/g, '').length < 9) return setErr('Enter the new client’s phone number.')
      if (nc.tpin.length !== 10) return setErr(nc.tpin ? 'TPIN must be exactly 10 digits.' : 'Enter the new client’s 10-digit TPIN.')
    }
    if (f.preferred_time && !f.preferred_date) return setErr('Choose the preferred date for that time.')
    setBusy(true)
    try {
      let so = soc
      if (!so) {
        const c = await salonPost<{ id?: number; customer?: { id: number; name?: string } }>('customerCreate', { name: nc.name.trim(), phone: nc.phone.trim(), email: '', tpin: nc.tpin, tpin_optional: 0, use_existing: 0 })
        so = { id: Number(c.id ?? c.customer?.id), name: c.customer?.name || nc.name.trim() }
      }
      await salonPost('waitlistAdd', { ...f, branch_id: f.branch_id || (branches.length === 1 ? branches[0].id : ''), soc_id: so.id, client_name: so.name, service_id: svc?.id ?? '' })
      setOk(`${so.name || 'Client'} added to the waitlist`)
      setF(ADD0)
      setSoc(null)
      setSvc(null)
      setNc({ name: '', phone: '', tpin: '' })
      void qc.invalidateQueries({ queryKey: ['salon', 'waitlistList'] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      setBusy(false)
    }
  }
  const sel = `${SALON_INPUT} w-full`
  return (
    <Panel flat overflowVisible title="Add to waitlist">
      <div className="space-y-3 p-4">
        <Field label="Client">
          <ClientPick value={soc} onPick={(c) => { setSoc(c); setErr('') }} placeholder="Search name, phone or TPIN…" />
        </Field>
        {!soc && (
          <div className="grid gap-3 rounded-xl border border-border p-3 sm:grid-cols-3">
            <div className="text-sm sm:col-span-3">
              <b>New client</b> <span className="text-text-muted">Not found? Enter the details - the client is saved.</span>
            </div>
            <div className="sm:col-span-3">
              <Field label="Name *">
                <input className={sel} autoComplete="name" placeholder="Client name" value={nc.name} onChange={(e) => setNc({ ...nc, name: e.target.value })} />
              </Field>
            </div>
            <Field label="Phone *">
              <input className={sel} type="tel" placeholder="e.g. 0977 123 456" value={nc.phone} onChange={(e) => setNc({ ...nc, phone: e.target.value })} />
            </Field>
            <Field label="TPIN *">
              <input className={sel} inputMode="numeric" maxLength={10} placeholder="10 digits" value={nc.tpin} onChange={(e) => setNc({ ...nc, tpin: e.target.value.replace(/\D/g, '').slice(0, 10) })} />
            </Field>
          </div>
        )}
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Service (optional)">
            <ServicePick value={svc} onPick={setSvc} clearable />
          </Field>
          {branches.length > 1 && (
            <Field label="Branch">
              <select className={sel} value={f.branch_id} onChange={(e) => setF({ ...f, branch_id: e.target.value })}>
                <option value="">Select…</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Staff (optional)">
            <select className={sel} value={f.staff_id} onChange={(e) => setF({ ...f, staff_id: e.target.value })}>
              <option value="">Any staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Preferred date (optional)">
            <input type="date" min={TODAY()} className={sel} value={f.preferred_date} onChange={(e) => setF({ ...f, preferred_date: e.target.value })} />
          </Field>
          <Field label="Preferred time (optional)">
            <input type="time" step={900} className={sel} value={f.preferred_time} onChange={(e) => setF({ ...f, preferred_time: e.target.value })} />
          </Field>
          <Field label="Notes (optional)">
            <input className={sel} placeholder="Service, preferred time or stylist" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </Field>
        </div>
        <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void add()}>
          <Plus size={14} /> {busy ? 'Adding…' : 'Add'}
        </button>
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err}
          </p>
        )}
        {ok && (
          <p role="status" className="rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
            {ok}
          </p>
        )}
      </div>
    </Panel>
  )
}

export function SalonWaitlist() {
  const qc = useQueryClient()
  const can = useSalonRight()
  const [ask, setAsk] = useState<number | null>(null)
  const [book, setBook] = useState<BookingPrefill | null>(null)
  const [note, setNote] = useState('')
  const [f, setF] = useState(BLANK)
  const [qDraft, setQDraft] = useState('')
  const q = useDebounced(qDraft)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const staff = useSalonQuery<{ staff: Array<{ id: number; name: string }> }>('staffList').data?.staff ?? []
  const list = useSalonQuery<WaitList>('waitlistList', { ...f, q, page, limit })
  const rows = list.data?.waitlist
  const p = list.data?.pagination
  const filtered = !!q || f.state !== 'open' || !!f.staff_id || !!f.date_from || !!f.date_to
  const setFilter = (k: keyof typeof BLANK, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'date_from' && v && n.date_to && n.date_to < v) n.date_to = v
      if (k === 'date_to' && v && n.date_from && n.date_from > v) n.date_from = v
      return n
    })
    setPage(1)
  }
  const remove = async (id: number) => {
    setNote('')
    try {
      await salonPost('waitlistRemove', { id })
      setAsk(null)
      void qc.invalidateQueries({ queryKey: ['salon', 'waitlistList'] })
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not remove.')
    }
  }
  // Book a waiting client: the booking form opens with their details; once booked, the entry is marked Booked and linked to the new appointment.
  const startBook = (w: WaitEntry) => {
    const m = /Wanted (\d{2}:\d{2})(?: with ([^·]+))?/.exec(w.notes || '')
    const today = TODAY()
    const date = w.preferred_date && w.preferred_date >= today ? w.preferred_date : today
    const want = (w.staff_id && staff.find((x) => x.id === w.staff_id)) || (m?.[2] ? staff.find((x) => x.name.trim() === m[2].trim()) : undefined)
    const wt = w.preferred_time || m?.[1] || ''
    const now = new Date()
    const slot = (() => {
      const mm = Math.min(23 * 60 + 55, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5)
      return `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`
    })()
    setBook({
      wl: w.id,
      branch_id: w.branch_id ?? '',
      date,
      start: date === today ? (wt && wt > slot ? wt : slot) : wt || slot,
      staff_id: want ? want.id : '',
      soc: w.soc_id ? { id: w.soc_id, name: w.client_name } : null,
      client_name: w.client_name,
      svc: w.svc ? { id: w.svc.id, label: w.svc.label || w.svc.name || `#${w.svc.id}`, price: w.svc.price, duration: w.svc.duration } : null,
      notes: w.notes || '',
    })
  }
  const booked = (apptId?: number) => {
    const id = book?.wl
    setBook(null)
    void salonPost('waitlistBook', { id: id ?? 0, appointment_id: apptId ?? '' })
      .catch((e) => setNote(`Booked, but the waitlist entry was not updated: ${e instanceof Error ? e.message : ''}`))
      .finally(() => void qc.invalidateQueries({ queryKey: ['salon'] }))
  }
  return (
    <div className="space-y-4">
      {can('booking.edit') && <AddToWaitlist />}
      {book && <SalonBookingModal prefill={book} onClose={() => setBook(null)} onSaved={booked} />}
      {note && (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {note}
        </p>
      )}
    <Panel title="On the waitlist">
      <div className="space-y-2 border-b border-border px-4 py-3">
        <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-6">
          <div className="col-span-2">
            <Field label="Search">
              <input
                type="search"
                className={SALON_INPUT}
                placeholder="Search name, service or notes…"
                aria-label="Search the waitlist"
                value={qDraft}
                onChange={(e) => {
                  setQDraft(e.target.value)
                  setPage(1)
                }}
              />
            </Field>
          </div>
          <Field label="Status">
            <select className={SALON_INPUT} value={f.state} onChange={(e) => setFilter('state', e.target.value)}>
              <option value="open">Waiting & offered</option>
              <option value="WAITING">Waiting</option>
              <option value="OFFERED">Offered</option>
              <option value="BOOKED">Booked</option>
              <option value="EXPIRED">Expired</option>
              <option value="">All</option>
            </select>
          </Field>
          <Field label="Staff">
            <select className={SALON_INPUT} value={f.staff_id} onChange={(e) => setFilter('staff_id', e.target.value)}>
              <option value="">All staff</option>
              <option value="none">Any staff (no one chosen)</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Preferred from">
            <input type="date" className={SALON_INPUT} max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} />
          </Field>
          <Field label="Preferred to">
            <input type="date" className={SALON_INPUT} min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} />
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className={SALON_BTN}
            disabled={!filtered}
            onClick={() => {
              setF(BLANK)
              setQDraft('')
              setPage(1)
            }}
          >
            Clear filters
          </button>
          {(f.date_from || f.date_to) && <span className="text-xs text-text-muted">“Any day” entries are left out while a date is set.</span>}
        </div>
      </div>
      {list.isError ? (
        <Empty big="Couldn't load the waitlist" text={list.error instanceof Error ? list.error.message : undefined} />
      ) : !rows ? (
        <Empty big="Loading…" />
      ) : !rows.length ? (
        <Empty big={filtered ? 'Nobody matches these filters.' : 'Nobody is waiting.'} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              {['Client', 'Staff', 'Preferred date', 'Status'].map((h) => (
                <th key={h} className={TH}>
                  {h}
                </th>
              ))}
              <th className={TH}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => {
              const [label, tone] = WL_STATE[w.state] ?? [w.state, 'muted' as TagTone]
              return (
                <tr key={w.id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{w.client_name}</b>
                    {w.notes && <div className="text-xs text-text-muted">{w.notes}</div>}
                  </td>
                  <td className={TD}>{w.staff || <span className="text-text-muted">Any staff</span>}</td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {w.preferred_date ? fmtD(w.preferred_date) : <span className="text-text-muted">Any day</span>}
                    {w.preferred_time && <div className="text-xs text-text-muted">{w.preferred_time}</div>}
                  </td>
                  <td className={TD}>
                    <Tag tone={tone}>{label}</Tag>
                  </td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    {can('booking.edit') &&
                      (ask === w.id ? (
                        <span className="inline-flex items-center gap-2 text-sm">
                          Remove {w.client_name}?
                          <button type="button" className={SALON_BTN_PRIMARY} onClick={() => void remove(w.id)}>
                            Remove
                          </button>
                          <button type="button" className={SALON_BTN} onClick={() => setAsk(null)}>
                            Keep
                          </button>
                        </span>
                      ) : (
                        <>
                          {(w.state === 'WAITING' || w.state === 'OFFERED') && (
                            <button type="button" className={SALON_BTN_PRIMARY} onClick={() => startBook(w)}>
                              Book
                            </button>
                          )}{' '}
                          <button type="button" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text hover:bg-surface-hover" onClick={() => setAsk(w.id)}>
                            Remove
                          </button>
                        </>
                      ))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {p && <SalonPager page={p.page} pages={p.pages} limit={p.limit} total={p.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />}
    </Panel>
    </div>
  )
}
