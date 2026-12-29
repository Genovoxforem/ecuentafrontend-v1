import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonRight } from './SalonPickers'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonPager, TD, TH, downloadCsv, fmtD } from './SalonUi'

// Salon & Spa > Clock in / out (classic #/attendance): the "Mark attendance" day sheet (action=ecAttendanceDay) and, for users with the
// attendance report menu, the "Report" tab (action=ecAttendanceReport, date wise / month wise). Marking, bulk marking and "Fill unmarked as Present" save
// with action=ecAttendanceBulk (needs the attendance.mark right).
interface DayRow {
  staff_id: number
  name: string
  user_id?: number | null
  status: string | null
  source?: string | null
  in?: string | null
  out?: string | null
  out_auto?: boolean
  late_minutes?: number
  off_allowed?: number
  off_used?: number
  off_left?: number
  off_today?: boolean
  rostered?: boolean
  shift_start?: string
  shift_end?: string
  off_swap?: boolean
  leave?: { reason?: string; from: string; to: string } | null
}
interface ReportRow { date: string; key: number; name: string; status: string; in: string | null; out: string | null; minutes: number; source?: string | null }
interface SummaryRow { key: number; name: string; present: number; half: number; absent: number; off: number; leave: number; minutes: number }
interface Report { rows: ReportRow[]; summary: SummaryRow[]; people: Array<{ key: number; name: string }> }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const hm = (n: number) => (n ? `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, '0')}m` : '—')
const STATUS_LABEL: Record<string, string> = { Present: 'Present', Half: 'Half day', Absent: 'Absent', Off: 'Off' }
const BADGE: Record<string, string> = {
  Present: 'bg-success-bg text-success-fg',
  Half: 'bg-warning-bg text-warning-fg',
  Absent: 'bg-danger-bg text-danger-fg',
  Off: 'bg-surface-hover text-text-muted',
}
const SRC: Record<string, string> = { biometric: 'Biometric', pin: 'PIN clock', manual: 'Saved' }
const Badge = ({ s }: { s: string }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[s] ?? 'bg-surface-hover text-text-muted'}`}>{STATUS_LABEL[s] ?? s}</span>

interface Draft {
  status: string | null
  in: string
  out: string
}
const SEG_BTNS: Array<[string, string]> = [['Present', 'Present'], ['Half', 'Half day'], ['Absent', 'Absent'], ['Off', 'Off']]
const SEG_ON: Record<string, string> = { Present: 'bg-success-bg text-success-fg', Half: 'bg-warning-bg text-warning-fg', Absent: 'bg-danger-bg text-danger-fg', Off: 'bg-surface-hover text-text' }

function MarkAttendance() {
  const today = ymd(new Date())
  const qc = useQueryClient()
  const can = useSalonRight()
  const canMark = can('attendance.mark')
  const [date, setDate] = useState(today)
  const [q, setQ] = useState('')
  const [f, setF] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [draft, setDraft] = useState<Record<number, Draft>>({})
  const [sel, setSel] = useState<Record<number, boolean>>({})
  const [errs, setErrs] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [bulkIn, setBulkIn] = useState('')
  const [bulkOut, setBulkOut] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const res = useSalonQuery<{ available?: boolean; staff: DayRow[] }>('ecAttendanceDay', { date })
  const rows = useMemo(() => res.data?.staff ?? [], [res.data])
  const dirtyN = Object.keys(draft).length
  const goDate = (s: string) => {
    if (dirtyN) return setMsg({ ok: false, text: 'Save or discard your changes first.' })
    setMsg(null)
    setDate(s)
    setPage(1)
    setSel({})
  }
  const shift = (n: number) => {
    const x = new Date(`${date}T00:00:00`)
    x.setDate(x.getDate() + n)
    if (ymd(x) <= today) goDate(ymd(x))
  }
  const base = (r: DayRow): Draft => ({ status: r.status, in: r.in || '', out: r.out_auto ? '' : r.out || '' })
  const eff = (r: DayRow): Draft => draft[r.staff_id] ?? base(r)
  const editable = (r: DayRow) => canMark && !!r.user_id && r.source !== 'biometric' && date <= today
  const offBlocked = (r: DayRow) => !r.off_today && (r.off_left ?? 0) <= 0 && r.status !== 'Off'
  const setRow = (r: DayRow, patch: Partial<Draft>) =>
    setDraft((o) => {
      const n = { ...(o[r.staff_id] ?? base(r)), ...patch }
      if (n.status === 'Present' && !n.in) n.in = r.shift_start || '09:00'
      if (n.status !== 'Present' && n.status !== 'Half') {
        n.in = ''
        n.out = ''
      }
      const b = base(r)
      const same = n.status === b.status && ((n.status !== 'Present' && n.status !== 'Half') || (n.in === b.in && n.out === b.out))
      const c = { ...o }
      if (same) delete c[r.staff_id]
      else c[r.staff_id] = n
      return c
    })
  const match = (r: DayRow, k: string) => (k === 'none' ? !eff(r).status : k === 'late' ? (r.late_minutes ?? 0) > 0 : k === 'changed' ? !!draft[r.staff_id] : eff(r).status === k)
  const cnt = (k: string) => rows.filter((r) => match(r, k)).length
  const shown = rows.filter((r) => (!q || r.name.toLowerCase().includes(q.toLowerCase())) && (!f || match(r, f)))
  const pages = Math.max(1, Math.ceil(shown.length / limit))
  const pg = Math.min(page, pages)
  const slice = shown.slice((pg - 1) * limit, pg * limit)
  const selIds = Object.keys(sel).filter((k) => sel[Number(k)]).map(Number)
  const pageEditable = slice.filter(editable)
  const allSel = pageEditable.length > 0 && pageEditable.every((r) => sel[r.staff_id])
  const chips: Array<[string, string, number]> = [['', 'All', rows.length], ['Present', 'Present', cnt('Present')], ['Half', 'Half day', cnt('Half')], ['Absent', 'Absent', cnt('Absent')], ['Off', 'Off', cnt('Off')], ['none', 'Not marked', cnt('none')]]

  const post = async (list: Array<{ staff_id: number; status: string; in: string; out: string }>, done: (saved: number) => string, onOk: () => void) => {
    setSaving(true)
    setErrs({})
    setMsg(null)
    try {
      const x = await salonPost<{ available?: boolean; staff: DayRow[]; saved: number }>('ecAttendanceBulk', { date, rows: JSON.stringify(list) })
      qc.setQueryData(['salon', 'ecAttendanceDay', { date }], x)
      onOk()
      setMsg({ ok: true, text: done(x.saved) })
    } catch (e) {
      const le = ((e as { data?: { errors?: Array<{ staff_id: number; message: string }> } }).data?.errors ?? [])
      const o: Record<number, string> = {}
      le.forEach((z) => { o[z.staff_id] = z.message })
      setErrs(o)
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setSaving(false)
    }
  }
  const who = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
  const submit = () => {
    const list = Object.entries(draft).map(([sid, x]) => ({ staff_id: +sid, status: x.status || 'Clear', in: x.in || '', out: x.out || '' }))
    const bad = list.filter((x) => x.status === 'Present' && x.out && x.out <= x.in)
    if (bad.length) {
      const e: Record<number, string> = {}
      bad.forEach((x) => { e[x.staff_id] = 'Time out must be after time in.' })
      setErrs(e)
      return setMsg({ ok: false, text: 'Fix the highlighted times.' })
    }
    void post(list, (n) => `Attendance saved for ${who(n)}`, () => { setDraft({}); setSel({}) })
  }
  const applySel = (status: string) => {
    const targets = rows.filter((r) => sel[r.staff_id] && editable(r))
    const skip = status === 'Off' ? targets.filter(offBlocked) : []
    const go = targets.filter((r) => !skip.includes(r))
    if (!go.length) return setMsg({ ok: false, text: skip.length ? 'The selected people have no days off left: mark them Absent.' : 'Select people first.' })
    if (status === 'Present' && bulkOut && bulkIn && bulkOut <= bulkIn) return setMsg({ ok: false, text: 'Time out must be after time in.' })
    const list = go.map((r) => ({ staff_id: r.staff_id, status, in: status === 'Present' ? bulkIn || eff(r).in || r.shift_start || '09:00' : '', out: status === 'Present' ? bulkOut || eff(r).out || '' : '' }))
    void post(list, (n) => `${status}: saved for ${who(n)}${skip.length ? ` · ${skip.length} skipped (no days off left)` : ''}`, () => {
      setDraft((o) => { const c = { ...o }; go.forEach((r) => delete c[r.staff_id]); return c })
      setSel({})
    })
  }
  const fillUnmarked = () => rows.filter((r) => editable(r) && !eff(r).status && r.rostered).forEach((r) => setRow(r, { status: 'Present' }))
  const TIME = `${SALON_INPUT} w-36 disabled:opacity-50`
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Previous day" title="Previous day" className={SALON_BTN} onClick={() => shift(-1)}>
          <ChevronLeft size={14} />
        </button>
        <input type="date" aria-label="Date" max={today} className={`${SALON_INPUT} w-40`} value={date} onChange={(e) => goDate(e.target.value || today)} />
        <button type="button" aria-label="Next day" title={date === today ? 'Future days cannot be marked' : 'Next day'} disabled={date === today} className={`${SALON_BTN} disabled:opacity-40`} onClick={() => shift(1)}>
          <ChevronRight size={14} />
        </button>
        <button type="button" disabled={date === today} aria-pressed={date === today} className={`${SALON_BTN} disabled:opacity-60`} onClick={() => goDate(today)}>
          Today
        </button>
        <span className="text-sm font-medium text-text">{fmtD(date)}</span>
        <span className="flex-1" />
        {canMark && (
          <button type="button" className={SALON_BTN} disabled={!res.data} onClick={fillUnmarked}>
            <Check size={14} /> Fill unmarked as Present
          </button>
        )}
      </div>
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {msg.text}
        </p>
      )}
      {res.isError ? (
        <Panel>
          <Empty big="Couldn't load the attendance" text={res.error instanceof Error ? res.error.message : 'Unknown error.'} />
        </Panel>
      ) : !res.data ? (
        <Panel>
          <Empty big="Loading…" />
        </Panel>
      ) : res.data.available === false ? (
        <Panel>
          <Empty big="Attendance is not set up on this system." />
        </Panel>
      ) : (
        <>
          <div role="group" aria-label="Attendance summary, tap to filter" className="flex flex-wrap gap-2">
            {chips.map(([k, l, n]) => (
              <button key={k || 'all'} type="button" aria-pressed={f === k} onClick={() => { setF(k); setPage(1) }} className={`flex items-baseline gap-2 rounded-lg border px-3 py-2 text-sm ${f === k ? 'border-brand bg-brand/10' : 'border-border bg-surface hover:bg-surface-hover'}`}>
                <b className="text-base">{n}</b>
                <span className="text-text-muted">{l}</span>
              </button>
            ))}
          </div>
          <Panel>
            <div className="flex flex-wrap items-center gap-3 p-3">
              <label className="relative block w-full max-w-sm">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
                <input type="search" className={`${SALON_INPUT} w-full pl-9`} placeholder="Search staff…" aria-label="Search staff" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
              </label>
              {dirtyN > 0 && (
                <button type="button" className={SALON_BTN} onClick={() => setF(f === 'changed' ? '' : 'changed')}>
                  Show {dirtyN} unsaved
                </button>
              )}
            </div>
            {canMark && selIds.length > 0 && (
              <div role="region" aria-label="Bulk actions" className="flex flex-wrap items-end gap-3 border-y border-border bg-surface-alt px-3 py-2 text-sm">
                <b>{selIds.length} selected</b>
                <label className="flex items-center gap-2">
                  Time in
                  <input type="time" aria-label="Time in for selected" className={`${SALON_INPUT} w-32`} value={bulkIn} onChange={(e) => setBulkIn(e.target.value)} />
                </label>
                <label className="flex items-center gap-2">
                  Time out
                  <input type="time" aria-label="Time out for selected" className={`${SALON_INPUT} w-32`} value={bulkOut} onChange={(e) => setBulkOut(e.target.value)} />
                </label>
                <button type="button" className={SALON_BTN_PRIMARY} disabled={saving} onClick={() => applySel('Present')}>
                  Mark Present
                </button>
                <button type="button" className={SALON_BTN} disabled={saving} onClick={() => applySel('Absent')}>
                  Mark Absent
                </button>
                <button type="button" className={SALON_BTN} disabled={saving} onClick={() => applySel('Off')}>
                  Mark Off
                </button>
                <button type="button" className={SALON_BTN} onClick={() => setSel({})}>
                  Clear selection
                </button>
              </div>
            )}
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-border bg-surface-alt">
                  {canMark && (
                    <th className={`${TH} w-10`}>
                      <input type="checkbox" aria-label="Select all on this page" checked={allSel} onChange={() => setSel((o) => { const n = { ...o }; pageEditable.forEach((r) => { n[r.staff_id] = !allSel }); return n })} />
                    </th>
                  )}
                  <th className={TH}>Staff</th>
                  <th className={TH}>Attendance</th>
                  <th className={TH}>Time in</th>
                  <th className={TH}>Time out</th>
                </tr>
              </thead>
              <tbody>
                {!slice.length ? (
                  <tr>
                    <td colSpan={canMark ? 5 : 4}>
                      <Empty big={rows.length ? 'Nothing matches.' : 'No active staff.'} />
                    </td>
                  </tr>
                ) : (
                  slice.map((r) => {
                    const v = eff(r)
                    const ed = editable(r)
                    const dirty = !!draft[r.staff_id]
                    const er = errs[r.staff_id]
                    const timed = v.status === 'Present' || v.status === 'Half'
                    const late = v.status === 'Present' && !!v.in && !!r.shift_start && v.in > r.shift_start
                    return (
                      <tr key={r.staff_id} className={`border-b border-border last:border-0 ${dirty ? 'bg-brand/5' : ''}`}>
                        {canMark && (
                          <td className={TD}>
                            {ed && <input type="checkbox" aria-label={`Select ${r.name}`} checked={!!sel[r.staff_id]} onChange={(e) => setSel((o) => ({ ...o, [r.staff_id]: e.target.checked }))} />}
                          </td>
                        )}
                        <td className={TD}>
                          <b>{r.name}</b>
                          {dirty && <span title="Unsaved change" className="ml-1 text-brand">●</span>}
                          <div className="text-xs text-text-muted">
                            {r.leave
                              ? `On leave ${r.leave.reason || 'Planned leave'}${r.leave.from !== r.leave.to ? ` (${fmtD(r.leave.from)} – ${fmtD(r.leave.to)})` : ''}`
                              : r.rostered
                                ? `Shift ${r.shift_start}–${r.shift_end}`
                                : 'Day off on the roster'}
                          </div>
                          <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-text-muted">
                            {r.source && !dirty && <span className="rounded bg-surface-hover px-1.5 py-0.5">{SRC[r.source] ?? r.source}</span>}
                            {r.user_id ? (
                              <span className={`rounded px-1.5 py-0.5 ${offBlocked(r) ? 'bg-danger-bg text-danger-fg' : 'bg-surface-hover'}`}>{r.off_today ? 'Weekly day off' : `Off ${(r.off_used ?? 0) + (r.status === 'Off' ? 1 : 0)}/${r.off_allowed ?? 0}`}</span>
                            ) : null}
                          </div>
                          {er && (
                            <div role="alert" className="mt-1 text-xs text-danger-fg">
                              {er}
                            </div>
                          )}
                        </td>
                        <td className={TD}>
                          {ed ? (
                            <div role="group" aria-label={`Attendance for ${r.name}`} className="inline-flex overflow-hidden rounded-lg border border-border">
                              {SEG_BTNS.map(([k, l]) => (
                                <button
                                  key={k}
                                  type="button"
                                  aria-pressed={v.status === k}
                                  disabled={k === 'Off' && v.status !== 'Off' && offBlocked(r)}
                                  title={k === 'Off' ? (offBlocked(r) ? `All ${r.off_allowed} days off used this month: mark Absent` : `${r.off_left} of ${r.off_allowed} days off left (paid leave)`) : ''}
                                  className={`px-3 py-2 text-sm font-medium disabled:opacity-40 ${v.status === k ? SEG_ON[k] : 'text-text-muted hover:bg-surface-hover'}`}
                                  onClick={() => setRow(r, { status: v.status === k ? null : k })}
                                >
                                  {l}
                                </button>
                              ))}
                            </div>
                          ) : v.status ? (
                            <Badge s={v.status} />
                          ) : (
                            <span className="text-text-muted">—</span>
                          )}
                        </td>
                        <td className={TD}>
                          {ed ? (
                            <>
                              <input type="time" aria-label={`Time in for ${r.name}`} disabled={!timed} title={!timed ? 'Choose Present to enter times' : ''} className={`${TIME} ${late ? 'border-warning-fg' : ''}`} value={v.in} onChange={(e) => setRow(r, { status: v.status === 'Half' ? 'Half' : 'Present', in: e.target.value })} />
                              {late && dirty && <div className="text-xs text-warning-fg">after shift start</div>}
                            </>
                          ) : (
                            r.in || '—'
                          )}
                        </td>
                        <td className={TD}>
                          {ed ? (
                            <>
                              <input type="time" aria-label={`Time out for ${r.name}`} disabled={!timed} className={`${TIME} ${er && /out/i.test(er) ? 'border-danger-fg' : ''}`} value={v.out} onChange={(e) => setRow(r, { status: v.status === 'Half' ? 'Half' : 'Present', out: e.target.value })} />
                              {v.status === 'Present' && !v.out && <div className="text-xs text-text-muted">blank = shift end {r.shift_end || ''}</div>}
                            </>
                          ) : (
                            r.out || '—'
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
            <SalonPager page={pg} pages={pages} limit={limit} total={shown.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />
          </Panel>
          {canMark && dirtyN > 0 && (
            <div role="region" aria-label="Unsaved attendance" className="sticky bottom-0 z-20 flex flex-wrap items-center justify-end gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-lg">
              <span className="mr-auto text-sm">
                <b>{dirtyN}</b> unsaved change{dirtyN === 1 ? '' : 's'} for {fmtD(date)}
              </span>
              <button type="button" className={SALON_BTN} disabled={saving} onClick={() => { setDraft({}); setErrs({}) }}>
                Discard
              </button>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={saving} onClick={submit}>
                {saving ? 'Saving…' : 'Save attendance'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function AttendanceReport() {
  const today = ymd(new Date())
  const m0 = today.slice(0, 7)
  const [mode, setMode] = useState<'date' | 'month'>('date')
  const [month, setMonth] = useState(m0)
  const [from, setFrom] = useState(`${m0}-01`)
  const [to, setTo] = useState(today)
  const [who, setWho] = useState('')
  const [st, setSt] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const last = String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, '0')
  const range = mode === 'month' ? [`${month}-01`, `${month}-${last}`] : [from, to]
  const res = useSalonQuery<Report>('ecAttendanceReport', { from: range[0], to: range[1] }, !!range[0] && !!range[1])
  const d = res.data
  const list = mode === 'month' ? (d?.summary ?? []).filter((r) => !who || String(r.key) === who) : (d?.rows ?? []).filter((r) => (!who || String(r.key) === who) && (!st || r.status === st))
  const pages = Math.max(1, Math.ceil(list.length / limit))
  const pg = Math.min(page, pages)
  const slice = (list as Array<SummaryRow | ReportRow>).slice((pg - 1) * limit, pg * limit)
  const exportCsv = () =>
    mode === 'month'
      ? downloadCsv(`attendance-${month}.csv`, ['Staff', 'Present', 'Half day', 'Absent', 'Off', 'Leave', 'Hours worked'], (list as SummaryRow[]).map((r) => [r.name, r.present, r.half, r.absent, r.off, r.leave, (r.minutes / 60).toFixed(2)]))
      : downloadCsv(`attendance-${range[0]}_${range[1]}.csv`, ['Date', 'Staff', 'Status', 'Clock in', 'Clock out', 'Hours worked'], (list as ReportRow[]).map((r) => [r.date, r.name, r.status, r.in || '', r.out || '', r.minutes ? (r.minutes / 60).toFixed(2) : '']))
  const seg = (on: boolean) => `px-3 py-2 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`
  return (
    <Panel
      title={mode === 'month' ? 'Attendance by month' : 'Attendance by date'}
      action={
        <button type="button" className={`${SALON_BTN} disabled:opacity-50`} disabled={!d || !list.length} onClick={exportCsv}>
          <Download size={14} /> Export CSV
        </button>
      }
    >
      <div className="space-y-3 p-4">
        <div role="group" aria-label="Report" className="inline-flex overflow-hidden rounded-lg border border-border">
          {([['date', 'Date wise'], ['month', 'Month wise']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} className={seg(mode === k)} onClick={() => { setMode(k); setPage(1) }}>
              {l}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {mode === 'month' ? (
            <label className="text-xs text-text-muted">
              Month
              <input type="month" className={`${SALON_INPUT} mt-1 block w-44`} value={month} onChange={(e) => e.target.value && (setMonth(e.target.value), setPage(1))} />
            </label>
          ) : (
            <>
              <label className="text-xs text-text-muted">
                From
                <input type="date" className={`${SALON_INPUT} mt-1 block w-40`} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1) }} />
              </label>
              <label className="text-xs text-text-muted">
                To
                <input type="date" className={`${SALON_INPUT} mt-1 block w-40`} value={to} onChange={(e) => { setTo(e.target.value); setPage(1) }} />
              </label>
            </>
          )}
          <label className="text-xs text-text-muted">
            Staff
            <select className={`${SALON_INPUT} mt-1 block w-52`} value={who} onChange={(e) => { setWho(e.target.value); setPage(1) }}>
              <option value="">Everyone</option>
              {(d?.people ?? []).map((p) => (
                <option key={p.key} value={String(p.key)}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {mode === 'date' && (
            <label className="text-xs text-text-muted">
              Status
              <select className={`${SALON_INPUT} mt-1 block w-40`} value={st} onChange={(e) => { setSt(e.target.value); setPage(1) }}>
                <option value="">Any</option>
                {['Present', 'Half', 'Absent', 'Off', 'Day off', 'Leave', 'Not marked'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {res.isError && (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {res.error instanceof Error ? res.error.message : 'Unknown error.'}
          </p>
        )}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-border bg-surface-alt">
            {mode === 'month' ? (
              <>
                <th className={TH}>Staff</th>
                {['Present', 'Half day', 'Absent', 'Off', 'Leave', 'Hours worked'].map((h) => (
                  <th key={h} className={`${TH} text-right`}>
                    {h}
                  </th>
                ))}
              </>
            ) : (
              ['Date', 'Staff', 'Status', 'Clock in', 'Clock out', 'Worked'].map((h) => (
                <th key={h} className={`${TH} ${h === 'Worked' ? 'text-right' : ''}`}>
                  {h}
                </th>
              ))
            )}
          </tr>
        </thead>
        <tbody>
          {!d && !res.isError ? (
            <tr>
              <td colSpan={7}>
                <Empty big="Loading…" />
              </td>
            </tr>
          ) : !slice.length ? (
            <tr>
              <td colSpan={7}>
                <Empty big="No attendance for this choice." />
              </td>
            </tr>
          ) : mode === 'month' ? (
            (slice as SummaryRow[]).map((r) => (
              <tr key={r.key} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{r.name}</b>
                </td>
                {[r.present, r.half, r.absent, r.off, r.leave].map((n, i) => (
                  <td key={i} className={`${TD} text-right tabular-nums`}>
                    {n}
                  </td>
                ))}
                <td className={`${TD} whitespace-nowrap text-right`}>{hm(r.minutes)}</td>
              </tr>
            ))
          ) : (
            (slice as ReportRow[]).map((r) => (
              <tr key={`${r.date}-${r.key}`} className="border-b border-border last:border-0">
                <td className={`${TD} whitespace-nowrap`}>{fmtD(r.date)}</td>
                <td className={TD}>
                  <b>{r.name}</b>
                </td>
                <td className={TD}>
                  <Badge s={r.status} />
                  {r.source === 'biometric' ? <span className="ml-2 text-xs text-text-muted">device</span> : r.source === 'pin' ? <span className="ml-2 text-xs text-text-muted">PIN</span> : null}
                </td>
                <td className={TD}>{r.in || '—'}</td>
                <td className={TD}>{r.out || '—'}</td>
                <td className={`${TD} whitespace-nowrap text-right`}>{hm(r.minutes)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <SalonPager page={pg} pages={pages} limit={limit} total={list.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} />
    </Panel>
  )
}

export function SalonAttendance() {
  const boot = useSalonBoot()
  const rights = boot.data?.rights ?? {}
  // Administrator = boot.user.admin (the key API's boot carries it since the backend fix of 22 Dec 2026).
  const admin = !!boot.data?.user?.admin
  const canRep = admin || rights.menu_mode === 'super' || !!rights['menu.attendance_report']
  const [tab, setTab] = useState<'mark' | 'report'>('mark')
  return (
    <div className="space-y-4">
      {canRep && (
        <div role="tablist" aria-label="Attendance" className="inline-flex overflow-hidden rounded-lg border border-border">
          {([['mark', 'Mark attendance'], ['report', 'Report']] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`px-3 py-2 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
        </div>
      )}
      {tab === 'mark' || !canRep ? <MarkAttendance /> : <AttendanceReport />}
    </div>
  )
}
