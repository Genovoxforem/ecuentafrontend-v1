import { useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, SalonModal, ScreenHead, StatusBadge, TD, TDR, TH, THR, downloadCsv, money } from './SalonUi'

// Salon & Spa > Calendar (classic #/calendar): the day grid (one column per team member plus "Unassigned"), the week grid (one column per day) and the
// month overview, from action=calendar (appointments and blocked time) and staffList. Read-only here: the booking form, group booking, drag-to-move
// and the status buttons of the appointment window are not wired yet.
interface Line {
  id: number
  label: string
  staff_id?: number | null
  duration?: number
  price?: number
}
interface Appt {
  id: number
  identifier?: string
  date: string
  start: string
  end: string
  status: string
  total?: number
  client_name?: string | null
  lines?: Line[]
}
interface Blocked {
  date: string
  start: string
  end: string
  staff_id?: number | null
  reason?: string | null
}
interface Staff {
  id: number
  name: string
  color?: string
  active?: boolean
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

function ApptView({ appt, staff, onClose }: { appt: Appt; staff: Staff[]; onClose: () => void }) {
  const name = (id?: number | null) => staff.find((s) => s.id === id)?.name
  return (
    <SalonModal title={appt.identifier || 'Appointment'} onClose={onClose} footer={<button type="button" className={SALON_BTN} onClick={onClose}>Close</button>}>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Client', appt.client_name || 'Walk-in'],
          ['Time', `${appt.start}–${appt.end}`],
          ['Status', <StatusBadge key="s" status={appt.status} />],
          ['Total', money(appt.total)],
        ].map(([k, v]) => (
          <div key={k as string} className="rounded-xl border border-border p-3">
            <div className="text-xs text-text-muted">{k}</div>
            <div className="mt-0.5 text-sm font-bold text-text!">{v}</div>
          </div>
        ))}
      </div>
      <Panel title="Services">
        {(appt.lines ?? []).length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={TH}>Service</th>
                <th className={TH}>Staff</th>
                <th className={TH}>Duration</th>
                <th className={THR}>Price</th>
              </tr>
            </thead>
            <tbody>
              {(appt.lines ?? []).map((l) => (
                <tr key={l.id} className="border-b border-border last:border-0">
                  <td className={TD}>{l.label}</td>
                  <td className={TD}>{name(l.staff_id) ?? <span className="text-text-muted">Unassigned</span>}</td>
                  <td className={`${TD} text-text-muted`}>{l.duration}m</td>
                  <td className={TDR}>{money(l.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty big="None" />
        )}
      </Panel>
    </SalonModal>
  )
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

  return (
    <div className="space-y-3">
      <ScreenHead title={headTitle} />
      <div className="flex flex-wrap items-center gap-2">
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
      </div>

      {cal.isError ? (
        <Panel>
          <Empty big="Couldn't load the calendar" text={cal.error instanceof Error ? cal.error.message : 'Unknown error.'} />
        </Panel>
      ) : view === 'month' ? (
        <div>
          <div className="mb-1.5 grid grid-cols-7 gap-1.5">
            {DOW.map((d) => (
              <div key={d} className="text-center text-[11px] font-bold uppercase tracking-wide text-text-muted">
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
        <div className={`overflow-auto rounded-2xl border border-border bg-surface ${cal.isFetching ? 'opacity-70' : ''}`}>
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
      {open && <ApptView appt={open} staff={staff} onClose={() => setOpen(null)} />}
    </div>
  )
}
