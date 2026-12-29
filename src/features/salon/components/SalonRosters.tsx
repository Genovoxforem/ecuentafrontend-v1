import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Plus, Search, User, X } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { Empty, Field, Panel, QueryGate, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, TD, TDR, TH, THR, fmtD } from './SalonUi'

// Salon & Spa > Rosters & hours (classic #/rosters): the salon's business hours (action=scheduleList kind=branch), one team member's own weekly hours
// (kind=staff) and the time-off list (action=timeoffList); and Salon & Spa > Forms (classic #/forms, "Consultation forms"): the form templates
// (action=formList). Hours are saved with scheduleSave (kind branch | staff, rows as JSON; [] = the person follows the salon hours), time off is added with timeoffAdd and
// removed with timeoffDelete; forms can be created, edited, archived and activated.
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ON = 'inline-block rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg'
const OFF = 'inline-block rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium text-text-muted'

const mins = (t: string) => {
  const p = String(t || '0:0').split(':')
  return Number(p[0]) * 60 + (Number(p[1]) || 0)
}
const todayIso = () => new Date().toLocaleDateString('en-CA')

interface Day {
  open: boolean
  start: string
  end: string
}
type ScheduleRow = { weekday: number; start: string; end: string }

// The week as the editor shows it. The branch week has a switch per day (a day with no row is closed). A team member's week has no day switches: every day shows
// times, taken from their first row (their own day off is set in Payroll, as the live app says).
function weekOf(rows: ScheduleRow[], kind: 'branch' | 'staff'): Day[] {
  const w: Day[] = DOW.map(() => ({ open: false, start: '09:00', end: '19:30' }))
  rows.forEach((r) => {
    w[r.weekday] = { open: true, start: r.start, end: r.end }
  })
  if (kind === 'staff') {
    const f = rows[0]
    w.forEach((x, i) => {
      if (!x.open) w[i] = { open: true, start: f ? f.start : '09:00', end: f ? f.end : '19:30' }
    })
  }
  return w
}

// button[role=switch] is styled once for the whole app (index.css: one pill, one knob span), so the day name sits beside it.
function DaySwitch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span />
    </button>
  )
}

function WeekEditor({ kind, refId, staffName, others }: { kind: 'branch' | 'staff'; refId: string | number; staffName?: string; others?: Array<{ id: number; name: string }> }) {
  const qc = useQueryClient()
  const q = useSalonQuery<{ rows: ScheduleRow[] }>('scheduleList', { kind, ref: refId }, !!refId)
  const [edit, setEdit] = useState<Day[] | null>(null)
  const [copyTo, setCopyTo] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  if (!refId) {
    return (
      <div className="m-4 flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-4 text-sm text-text-muted">
        <User size={16} /> <span>Choose a team member to see or change their weekly hours.</span>
      </div>
    )
  }
  if (q.isError) return <Empty big="Couldn't load the hours" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
  if (!q.data) return <Empty big="Loading…" />
  const rows = q.data.rows ?? []
  const base = weekOf(rows, kind)
  const week = edit ?? base
  const any = rows.length > 0
  const set = (i: number, k: keyof Day, v: string | boolean) => setEdit(week.map((d, j) => (j === i ? { ...d, [k]: v } : d)))
  const bad = week.some((d) => d.open && mins(d.end) <= mins(d.start))
  const openDays = week.filter((d) => d.open).length
  const hours = week.reduce((a, d) => a + (d.open ? Math.max(0, mins(d.end) - mins(d.start)) : 0), 0) / 60
  const dirty = (!!edit && JSON.stringify(edit) !== JSON.stringify(base)) || copyTo.length > 0
  const preset = () => setEdit(DOW.map((_, i) => ({ open: i >= 1 && i <= 6, start: '09:00', end: '19:30' })))
  const copyFirst = () => {
    const f = week.find((d) => d.open)
    if (f) setEdit(week.map((d) => (d.open ? { ...d, start: f.start, end: f.end } : d)))
  }
  const save = async (useSalon = false) => {
    if (bad) return setMsg({ ok: false, text: 'A closing time is before its opening time.' })
    setBusy(true)
    setMsg(null)
    const payload = useSalon ? [] : week.map((d, i) => (d.open ? { weekday: i, start: d.start, end: d.end } : null)).filter(Boolean)
    const targets = useSalon ? [] : copyTo
    try {
      for (const id of [refId, ...targets]) await salonPost('scheduleSave', { kind, ref: id, rows: JSON.stringify(payload) })
      await qc.invalidateQueries({ queryKey: ['salon', 'scheduleList'] })
      setMsg({ ok: true, text: useSalon ? `${staffName || 'Staff'} now follows the salon hours` : targets.length ? `Hours saved for ${targets.length + 1} people` : 'Hours saved' })
      setEdit(null)
      setCopyTo([])
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3 p-4">
      {!any && (
        <p className="flex items-start gap-2 rounded-lg border border-warning-fg/40 bg-warning-bg px-3 py-2.5 text-sm text-warning-fg">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            {kind === 'staff' ? (
              <>
                <b>{staffName || 'This person'}</b> has no own hours — they follow the <b>Business hours</b>. Set times below only if their shift times are different. Their day off is set in Payroll → Staff pay &amp; PIN.
              </>
            ) : (
              <>
                <b>No hours saved yet.</b> Until you save, every day (Sunday too) counts as a working day 09:00–19:30 for payroll and bookings.
              </>
            )}
          </span>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {kind === 'branch' && (
          <span className="text-text-muted">
            <b className="text-text!">{openDays}</b> open day{openDays === 1 ? '' : 's'} · <b className="text-text!">{Math.round(hours * 10) / 10}</b> h / week
          </span>
        )}
        <span className="flex-1" />
        {kind === 'branch' && (
          <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-text-muted hover:bg-surface-hover" onClick={preset}>
            Mon–Sat, 9:00–19:30
          </button>
        )}
        <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-text-muted hover:bg-surface-hover disabled:opacity-50" disabled={!openDays} title="Copy the first open day's times to all open days" onClick={copyFirst}>
          Same times every day
        </button>
      </div>
      <ul role="list" className="divide-y divide-border overflow-hidden rounded-xl border border-border">
        {week.map((d, i) => {
          const wrong = d.open && mins(d.end) <= mins(d.start)
          return (
            <li key={DOW[i]} className="flex flex-wrap items-center gap-4 px-4 py-2.5">
              <span className="flex w-40 items-center gap-3 text-sm font-bold text-text!">
                {kind === 'branch' && <DaySwitch label={DOW[i]} on={d.open} onChange={(v) => set(i, 'open', v)} />}
                {DOW[i]}
              </span>
              {d.open ? (
                <span className="flex items-center gap-2 text-sm">
                  <input type="time" aria-label={`${DOW[i]} start`} className={`${SALON_INPUT} w-32`} value={d.start} onChange={(e) => set(i, 'start', e.target.value)} />
                  <span className="text-text-muted">to</span>
                  <input type="time" aria-label={`${DOW[i]} end`} aria-invalid={wrong} className={`${SALON_INPUT} w-32${wrong ? ' border-danger-fg' : ''}`} value={d.end} onChange={(e) => set(i, 'end', e.target.value)} />
                  <span className="text-text-muted">{wrong ? <span className="text-danger-fg">ends before it starts</span> : `${Math.round((mins(d.end) - mins(d.start)) / 6) / 10} h`}</span>
                </span>
              ) : (
                <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">Day off</span>
              )}
            </li>
          )
        })}
      </ul>
      {kind === 'staff' && (others ?? []).filter((o) => String(o.id) !== String(refId)).length > 0 && (
        <fieldset className="rounded-xl border border-border px-3 pb-3 pt-1">
          <legend className="px-1 text-xs font-semibold text-text-muted">Also use these times for</legend>
          <div className="flex flex-wrap gap-2">
            {(others ?? [])
              .filter((o) => String(o.id) !== String(refId))
              .map((o) => {
                const on = copyTo.includes(o.id)
                return (
                  <button key={o.id} type="button" aria-pressed={on} className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`} onClick={() => setCopyTo(on ? copyTo.filter((x) => x !== o.id) : [...copyTo, o.id])}>
                    {o.name}
                  </button>
                )
              })}
          </div>
        </fieldset>
      )}
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {msg.text}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        {kind === 'staff' && any && (
          <button type="button" className={SALON_BTN} disabled={busy} onClick={() => void save(true)}>
            Use salon hours instead
          </button>
        )}
        <span className="flex-1" />
        {dirty && <span className="text-xs text-text-muted">Unsaved changes</span>}
        <button type="button" className={SALON_BTN_PRIMARY} disabled={busy || !dirty || bad} onClick={() => void save()}>
          {busy ? 'Saving…' : copyTo.length ? `Save hours for ${copyTo.length + 1} people` : 'Save hours'}
        </button>
      </div>
    </div>
  )
}

const days = (a: string, b?: string | null) => Math.round((new Date(`${b || a}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 864e5) + 1

function Section({ title, sub, aside, children }: { title: string; sub: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-border bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 pt-4">
        <div className="max-w-2xl">
          <h2 className="text-lg font-bold text-text!">{title}</h2>
          <p className="text-sm text-text-muted">{sub}</p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

const hm = (t: string) => String(t || '').slice(0, 5)
const ownSummary = (rows: ScheduleRow[]) => {
  const g: Record<string, number[]> = {}
  rows.forEach((r) => {
    const k = `${hm(r.start)}–${hm(r.end)}`
    ;(g[k] = g[k] || []).push(r.weekday)
  })
  return Object.keys(g)
    .map((k) => `${g[k].length === 7 ? 'Every day' : g[k].map((i) => DOW[i].slice(0, 3)).join(', ')} ${k}`)
    .join(' · ')
}

export function SalonRosters() {
  const qc = useQueryClient()
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches').data?.branches ?? []
  const staff = useSalonQuery<{ staff: Array<{ id: number; name: string; active?: boolean }> }>('staffList').data?.staff ?? []
  const own = useSalonQuery<{ people: Array<{ staff_id: number; rows: ScheduleRow[] }> }>('scheduleList', { kind: 'staff', ref: 0 })
  const [stf, setStf] = useState('')
  const [text, setText] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const blank = { staff_id: '', start_date: todayIso(), end_date: todayIso(), reason: '' }
  const [tf, setTf] = useState(blank)
  const [adding, setAdding] = useState(false)
  const [confirmDel, setConfirmDel] = useState<number | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const to = useSalonQuery<{ timeoff: Array<{ id: number; staff?: string | null; staff_id: number; start_date: string; end_date: string; all_day?: boolean; reason?: string | null }> }>('timeoffList')
  const staffName = (id: string | number) => staff.find((s) => String(s.id) === String(id))?.name
  const rows = (to.data?.timeoff ?? []).filter((t) => !text || String(t.staff || '').toLowerCase().includes(text.toLowerCase()) || String(t.reason || '').toLowerCase().includes(text.toLowerCase()))
  const pages = Math.max(1, Math.ceil(rows.length / limit))
  const pg = Math.min(page, pages)
  const reloadTo = () => qc.invalidateQueries({ queryKey: ['salon', 'timeoffList'] })
  const nDays = days(tf.start_date, tf.end_date)
  const addTo = async () => {
    if (!tf.staff_id) return setNote({ ok: false, text: 'Choose who is off (or Everyone).' })
    if (tf.end_date && tf.end_date < tf.start_date) return setNote({ ok: false, text: '"To" cannot be before "From".' })
    setAdding(true)
    setNote(null)
    try {
      const r = await salonPost<{ staff?: number }>('timeoffAdd', { ...tf, all_day: 1 })
      await reloadTo()
      setTf({ ...blank })
      setNote({ ok: true, text: r.staff ? `Holiday added for ${r.staff} team members` : 'Time off added' })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setAdding(false)
    }
  }
  const delTo = async (id: number) => {
    setNote(null)
    try {
      await salonPost('timeoffDelete', { id })
      setConfirmDel(null)
      await reloadTo()
      setNote({ ok: true, text: 'Time off removed' })
    } catch (e) {
      setConfirmDel(null)
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not remove.' })
    }
  }
  const people = own.data?.people ?? []
  return (
    <div className="space-y-4">
      <Section title="Business hours" sub="When the salon is open. The closing time is the shift end for clock in / out and overtime; it is also used for lateness and bookings. A day switched off means the salon is closed. Each person’s weekly day off is set in Payroll.">
        <WeekEditor kind="branch" refId={branches[0]?.id ?? ''} />
      </Section>
      <Section
        title="Staff working hours"
        sub="Only for someone whose shift times differ from the salon — e.g. starts at 10:00 or works until 21:00."
        aside={
          <div className="w-72">
            <Field label="Team member">
              <select value={stf} onChange={(e) => setStf(e.target.value)} className={`${SALON_INPUT} w-full`} aria-label="Team member">
                <option value="">Choose a team member…</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        }
      >
        {people.length ? (
          <div className="px-4 pt-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Team member</th>
                  <th className={TH}>Shift times</th>
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.staff_id} className={`border-b border-border last:border-0 ${String(stf) === String(p.staff_id) ? 'bg-surface-hover' : ''}`}>
                    <td className={TD}>
                      <b>{staffName(p.staff_id) || `#${p.staff_id}`}</b>
                    </td>
                    <td className={TD}>{ownSummary(p.rows)}</td>
                    <td className={`${TD} text-right`}>
                      <button type="button" className="rounded-lg px-2 py-1 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setStf(String(p.staff_id))}>
                        Change
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 pt-3 text-sm text-text-muted">Nobody has their own hours yet — everyone follows the Business hours.</p>
        )}
        <WeekEditor key={stf} kind="staff" refId={stf} staffName={staffName(stf)} others={staff.filter((s) => s.active !== false).map((s) => ({ id: s.id, name: s.name }))} />
      </Section>
      <Section title="Time off" sub="Leave, sick days or a swapped day off for one person. These days are not counted as absent and are not offered for bookings. Public holidays are set in Payroll → NAPSA, NHIMA, PAYE & holidays.">
        <div className="grid items-end gap-3 px-4 pt-4 lg:grid-cols-[1.5fr_1fr_1fr_2fr_auto]">
          <Field label="Who">
            <select aria-label="Who is off" className={`${SALON_INPUT} w-full`} value={tf.staff_id} onChange={(e) => setTf({ ...tf, staff_id: e.target.value })}>
              <option value="">Choose who is off…</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="From">
            <input type="date" className={`${SALON_INPUT} w-full`} value={tf.start_date} onChange={(e) => { const v = e.target.value; setTf((x) => ({ ...x, start_date: v, end_date: x.end_date && x.end_date < v ? v : x.end_date })) }} />
          </Field>
          <Field label="To">
            <input type="date" min={tf.start_date} className={`${SALON_INPUT} w-full`} value={tf.end_date} onChange={(e) => setTf({ ...tf, end_date: e.target.value })} />
          </Field>
          <Field label="Reason (optional)">
            <input className={`${SALON_INPUT} w-full`} placeholder="e.g. Annual leave, Swap for Sunday" value={tf.reason} onChange={(e) => setTf({ ...tf, reason: e.target.value })} />
          </Field>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={adding || !tf.staff_id} onClick={() => void addTo()}>
            <Plus size={14} /> {adding ? 'Adding…' : 'Add time off'}
          </button>
        </div>
        {tf.start_date && (
          <p className="px-4 pt-2 text-xs text-text-muted">
            {staffName(tf.staff_id) || 'The selected person'} will be off {nDays} day{nDays === 1 ? '' : 's'}: {fmtD(tf.start_date)}
            {tf.end_date && tf.end_date !== tf.start_date ? ` – ${fmtD(tf.end_date)}` : ''}.
          </p>
        )}
        {note && (
          <p role={note.ok ? 'status' : 'alert'} className={`mx-4 mt-3 rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {note.text}
          </p>
        )}
        <div className="p-4">
          <label className="relative block w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Search name or reason…" aria-label="Search time off" value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-border bg-surface-alt">
              <th className={TH}>Who</th>
              <th className={TH}>Dates</th>
              <th className={THR}>Days</th>
              <th className={TH}>Reason</th>
              <th className={TH}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {to.isError ? (
              <tr>
                <td colSpan={5}>
                  <Empty big="Couldn't load the time off" text={to.error instanceof Error ? to.error.message : 'Unknown error.'} />
                </td>
              </tr>
            ) : !to.data ? (
              <tr>
                <td colSpan={5}>
                  <Empty big="Loading…" />
                </td>
              </tr>
            ) : !rows.length ? (
              <tr>
                <td colSpan={5}>
                  <Empty big={text ? 'Nothing matches the search.' : 'No time off in the last 3 months or ahead.'} />
                </td>
              </tr>
            ) : (
              rows.slice((pg - 1) * limit, pg * limit).map((t) => (
                <tr key={t.id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{t.staff || `#${t.staff_id}`}</b>
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {fmtD(t.start_date)}
                    {t.end_date !== t.start_date && (
                      <>
                        {' '}
                        <span className="text-text-muted">→</span> {fmtD(t.end_date)}
                      </>
                    )}
                    {t.all_day === false && <span className="ml-2 rounded-full border border-border px-2 text-xs text-text-muted">part day</span>}
                  </td>
                  <td className={TDR}>{days(t.start_date, t.end_date)}</td>
                  <td className={`${TD} text-text-muted`}>{t.reason || '—'}</td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    {confirmDel === t.id ? (
                      <>
                        <button type="button" className="rounded-lg bg-danger-bg px-2 py-1 text-sm font-medium text-danger-fg" onClick={() => void delTo(t.id)}>
                          Remove
                        </button>{' '}
                        <button type="button" className="rounded-lg px-2 py-1 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setConfirmDel(null)}>
                          Keep
                        </button>
                      </>
                    ) : (
                      <button type="button" aria-label={`Remove time off for ${t.staff || ''}`} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setConfirmDel(t.id)}>
                        <X size={13} /> Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {to.data && <SalonPager page={pg} pages={pages} limit={limit} total={rows.length} sizes={[10, 25, 50]} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} />}
      </Section>
    </div>
  )
}

interface FormField {
  key?: string
  label: string
  type: string
}
interface FormTemplate {
  id: number
  name: string
  active: boolean
  fields?: FormField[]
}
const FIELD_TYPES: Array<[string, string]> = [['text', 'Text'], ['textarea', 'Long text'], ['yesno', 'Yes / No'], ['number', 'Number'], ['date', 'Date']]
const slug = (v: string) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'f'

function FormModal({ form, onClose, onSaved }: { form: { id?: number; name: string; fields: FormField[] }; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(form.name)
  const [fields, setFields] = useState(form.fields)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (i: number, k: keyof FormField, v: string) => setFields((f) => f.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const save = async () => {
    if (!name.trim()) return setErr('Form name required.')
    setBusy(true)
    setErr('')
    try {
      const list = fields.filter((f) => f.label.trim()).map((f) => ({ key: slug(f.label), label: f.label.trim(), type: f.type }))
      await salonPost('formSave', { id: form.id || 0, name, fields: JSON.stringify(list) })
      onSaved()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }
  return (
    <SalonModal
      title={form.id ? 'Edit form' : 'New form'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save form'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Form name">
          <input className={`${SALON_INPUT} w-full`} placeholder="New-client consultation" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div>
          <div className="mb-1.5 text-xs font-semibold text-text-muted">Fields</div>
          <div className="space-y-2">
            {fields.map((fd, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field label={i === 0 ? 'Label' : ''}>
                    <input aria-label={`Field ${i + 1} label`} className={`${SALON_INPUT} w-full`} placeholder="e.g. Allergies" value={fd.label} onChange={(e) => set(i, 'label', e.target.value)} />
                  </Field>
                </div>
                <div className="w-36">
                  <Field label={i === 0 ? 'Type' : ''}>
                    <select aria-label={`Field ${i + 1} type`} className={`${SALON_INPUT} w-full`} value={fd.type} onChange={(e) => set(i, 'type', e.target.value)}>
                      {FIELD_TYPES.map(([k, l]) => (
                        <option key={k} value={k}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <button type="button" aria-label={`Remove field ${i + 1}`} className="grid h-9 w-9 place-items-center rounded-lg text-text-muted hover:bg-surface-hover" onClick={() => setFields((f) => f.filter((_, j) => j !== i))}>
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className={`${SALON_BTN} mt-2`} onClick={() => setFields((f) => [...f, { label: '', type: 'text' }])}>
            <Plus size={14} /> Add field
          </button>
        </div>
        {err && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err}
          </p>
        )}
      </div>
    </SalonModal>
  )
}

export function SalonForms() {
  const qc = useQueryClient()
  const q = useSalonQuery<{ forms: FormTemplate[] }>('formList')
  const forms = q.data?.forms ?? []
  const [edit, setEdit] = useState<{ id?: number; name: string; fields: FormField[] } | null>(null)
  const [note, setNote] = useState('')
  const reload = () => qc.invalidateQueries({ queryKey: ['salon', 'formList'] })
  const act = async (action: 'formDelete' | 'formActive', f: FormTemplate) => {
    setNote('')
    try {
      await salonPost(action, action === 'formDelete' ? { id: f.id } : { id: f.id, active: 1 })
      await reload()
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not save.')
    }
  }
  return (
    <QueryGate q={q} label="Loading…">
      <Panel
        title="Consultation form templates"
        action={
          <button type="button" className={SALON_BTN} onClick={() => setEdit({ name: '', fields: [{ label: '', type: 'text' }] })}>
            <Plus size={14} /> New form
          </button>
        }
      >
        {note && (
          <p role="alert" className="m-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {note}
          </p>
        )}
        {forms.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Name</th>
                <th className={TH}>Fields</th>
                <th className={TH}>Status</th>
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {forms.map((f) => (
                <tr key={f.id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{f.name}</b>
                  </td>
                  <td className={`${TD} text-text-muted`}>{(f.fields ?? []).length} field(s)</td>
                  <td className={TD}>{f.active ? <span className={ON}>Active</span> : <span className={OFF}>Archived</span>}</td>
                  <td className={`${TD} whitespace-nowrap text-right`}>
                    <button type="button" className={SALON_BTN} onClick={() => setEdit({ id: f.id, name: f.name, fields: (f.fields ?? []).map((x) => ({ label: x.label, type: x.type })) })}>
                      Edit
                    </button>{' '}
                    {f.active ? (
                      <button type="button" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text hover:bg-surface-hover" onClick={() => void act('formDelete', f)}>
                        Archive
                      </button>
                    ) : (
                      <button type="button" className={SALON_BTN_PRIMARY} onClick={() => void act('formActive', f)}>
                        Activate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty big="No forms yet." />
        )}
      </Panel>
      {edit && (
        <FormModal
          form={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null)
            void reload()
          }}
        />
      )}
    </QueryGate>
  )
}
