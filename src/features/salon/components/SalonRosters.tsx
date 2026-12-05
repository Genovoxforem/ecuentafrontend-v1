import { useState } from 'react'
import { Search } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, QueryGate, SALON_INPUT, SalonPager, TD, TDR, TH, THR, fmtD } from './SalonUi'

// Salon & Spa > Rosters & hours (classic #/rosters): the salon's business hours (action=scheduleList kind=branch), one team member's own weekly hours
// (kind=staff) and the time-off list (action=timeoffList); and Salon & Spa > Forms (classic #/forms, "Consultation forms"): the form templates
// (action=formList). Read-only here: saving hours, adding / removing time off and creating / editing / archiving forms are not wired yet.
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ON = 'inline-block rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg'
const OFF = 'inline-block rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium text-text-muted'

const mins = (t: string) => {
  const p = String(t || '0:0').split(':')
  return Number(p[0]) * 60 + (Number(p[1]) || 0)
}

function Week({ kind, refId, staffName }: { kind: 'branch' | 'staff'; refId: string | number; staffName?: string }) {
  const q = useSalonQuery<{ rows: Array<{ weekday: number; start: string; end: string }> }>('scheduleList', { kind, ref: refId }, !!refId)
  if (!refId) return <Empty big="Choose a team member to see their weekly hours." />
  if (q.isError) return <Empty big="Couldn't load the hours" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
  if (!q.data) return <Empty big="Loading…" />
  const rows = q.data.rows
  const week = DOW.map((_, i) => rows.find((r) => r.weekday === i))
  const openDays = week.filter(Boolean).length
  const hours = week.reduce((a, d) => a + (d ? Math.max(0, mins(d.end) - mins(d.start)) : 0), 0) / 60
  return (
    <div className="p-4">
      {rows.length === 0 && (
        <p className="mb-3 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
          {kind === 'staff' ? (
            <>
              <b>{staffName || 'This person'}</b> has no own hours — they follow the <b>Business hours</b>. Set days only if their week is different.
            </>
          ) : (
            <>
              <b>No hours saved yet.</b> Until you save, every day (Sunday too) counts as a working day 09:00–19:30 for payroll and bookings.
            </>
          )}
        </p>
      )}
      <p className="mb-2 text-sm text-text-muted">
        <b className="text-text!">{openDays}</b> working day{openDays === 1 ? '' : 's'} · <b className="text-text!">{Math.round(hours * 10) / 10}</b> h / week
      </p>
      <ul role="list" className="divide-y divide-border rounded-xl border border-border">
        {week.map((d, i) => (
          <li key={i} className="flex items-center gap-4 px-4 py-2.5 text-sm">
            <span className="w-28 font-semibold text-text!">{DOW[i]}</span>
            {d ? (
              <span className="text-text!">
                {d.start} <span className="text-text-muted">to</span> {d.end} <span className="ml-2 text-text-muted">{Math.round((mins(d.end) - mins(d.start)) / 6) / 10} h</span>
              </span>
            ) : (
              <span className="text-text-muted">Day off</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const days = (a: string, b?: string | null) => Math.round((new Date(`${b || a}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 864e5) + 1

export function SalonRosters() {
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches').data?.branches ?? []
  const staff = useSalonQuery<{ staff: Array<{ id: number; name: string }> }>('staffList').data?.staff ?? []
  const [stf, setStf] = useState('')
  const [text, setText] = useState('')
  const [page, setPage] = useState(1)
  const to = useSalonQuery<{ timeoff: Array<{ id: number; staff?: string | null; staff_id: number; start_date: string; end_date: string; all_day?: boolean; reason?: string | null }> }>('timeoffList')
  const rows = (to.data?.timeoff ?? []).filter((t) => !text || String(t.staff || '').toLowerCase().includes(text.toLowerCase()) || String(t.reason || '').toLowerCase().includes(text.toLowerCase()))
  const pages = Math.max(1, Math.ceil(rows.length / 25))
  const pg = Math.min(page, pages)
  return (
    <div className="space-y-4">
      <Panel title="Business hours">
        <p className="px-4 pt-3 text-sm text-text-muted">The salon&apos;s normal week. Days switched off are days off for everyone. Used for payroll (absent days), lateness and bookings.</p>
        <Week kind="branch" refId={branches[0]?.id ?? ''} />
      </Panel>
      <Panel
        title="Staff working hours"
        action={
          <select value={stf} onChange={(e) => setStf(e.target.value)} className={SALON_INPUT} aria-label="Team member">
            <option value="">Choose a team member…</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        }
      >
        <p className="px-4 pt-3 text-sm text-text-muted">Only for someone whose week differs from the salon — e.g. works Sunday, off Tuesday.</p>
        <Week kind="staff" refId={stf} staffName={staff.find((s) => String(s.id) === stf)?.name} />
      </Panel>
      <Panel title="Time off">
        <p className="px-4 pt-3 text-sm text-text-muted">Leave, sick days, a swapped day off or a public holiday. These days are not counted as absent and are not offered for bookings.</p>
        <div className="p-4">
          <label className="relative block w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Search name or reason…" aria-label="Search time off" value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
        </div>
        {to.isError ? (
          <Empty big="Couldn't load the time off" text={to.error instanceof Error ? to.error.message : 'Unknown error.'} />
        ) : !to.data ? (
          <Empty big="Loading…" />
        ) : !rows.length ? (
          <Empty big={text ? 'Nothing matches the search.' : 'No upcoming time off.'} />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Who</th>
                <th className={TH}>Dates</th>
                <th className={THR}>Days</th>
                <th className={TH}>Reason</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice((pg - 1) * 25, pg * 25).map((t) => (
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
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {to.data && <SalonPager page={pg} pages={pages} limit={25} total={rows.length} onPage={setPage} />}
      </Panel>
    </div>
  )
}

export function SalonForms() {
  const q = useSalonQuery<{ forms: Array<{ id: number; name: string; active: boolean; fields?: unknown[] }> }>('formList')
  const forms = q.data?.forms ?? []
  return (
    <QueryGate q={q} label="Loading…">
      <Panel title="Consultation form templates">
        {forms.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Name</th>
                <th className={TH}>Fields</th>
                <th className={TH}>Status</th>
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
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty big="No forms yet." />
        )}
      </Panel>
    </QueryGate>
  )
}
