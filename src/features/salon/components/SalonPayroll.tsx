import { useState } from 'react'
import { Download, Lock, Search } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, SalonPager, TD, TH, downloadCsv, fmtDT, money } from './SalonUi'

// Salon & Spa > Payroll (classic #/payroll): Month-end pay (action=payrollMonth: base + commission + overtime − absent days) and Staff pay & PIN
// (action=staffPayList). Read-only here: marking a month as paid / reopening it, editing pay and PIN, and the Attendance devices tabs are not wired yet.
interface PayRow {
  staff_id: number
  name: string
  base: number
  commission: number
  commission_percent?: number | null
  commission_basis?: number
  overtime: number
  overtime_hours?: number
  overtime_rate?: number
  absent_days: number
  absent_deduction: number
  day_rate?: number
  late_days: number
  present_days?: number
  scheduled_days?: number
  extra_days?: number
  setup_missing?: boolean
  total: number
}
interface Month {
  rows: PayRow[]
  counted_to?: string
  paid?: { at: string; by?: string | null } | null
}
interface StaffPay {
  staff_id: number
  name: string
  active: boolean
  has_pin: boolean
  base_salary: number
  overtime_rate: number
  working_days?: number
}

const ON = 'inline-block rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg'
const OFF = 'inline-block rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium text-text-muted'
const chip = (on: boolean) => `inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`
const has = (n: string, q: string) => !q || String(n || '').toLowerCase().includes(q.toLowerCase())

function FilterBar({ q, setQ, f, setF, opts }: { q: string; setQ: (v: string) => void; f: string; setF: (v: string) => void; opts: Array<[string, string]> }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
      <label className="relative w-64">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
        <input type="search" placeholder="Search staff…" aria-label="Search staff…" value={q} onChange={(e) => setQ(e.target.value)} className={`${SALON_INPUT} w-full pl-9`} />
      </label>
      <div role="group" aria-label="Filter" className="flex flex-wrap gap-2">
        {opts.map(([v, l]) => (
          <button key={v} type="button" className={chip(f === v)} aria-pressed={f === v} onClick={() => setF(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}

function MonthEnd() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const q = useSalonQuery<Month>('payrollMonth', { month })
  const rep = q.data
  const [q1, setQ1] = useState('')
  const [f1, setF1] = useState('')
  const [page, setPage] = useState(1)
  const rows = (rep?.rows ?? []).filter((r) => has(r.name, q1) && (!f1 || (f1 === 'absent' && r.absent_days > 0) || (f1 === 'late' && r.late_days > 0) || (f1 === 'nobase' && r.setup_missing) || (f1 === 'commission' && r.commission > 0)))
  const pages = Math.max(1, Math.ceil(rows.length / 25))
  const pg = Math.min(page, pages)
  const t = rows.reduce((a, r) => ({ base: a.base + r.base, commission: a.commission + r.commission, overtime: a.overtime + r.overtime, absent: a.absent + r.absent_deduction, total: a.total + r.total }), { base: 0, commission: 0, overtime: 0, absent: 0, total: 0 })
  const small = 'text-[11px] text-text-muted'
  return (
    <Panel
      title="Month-end pay"
      action={
        <div className="flex items-center gap-2">
          <input type="month" value={month} onChange={(e) => e.target.value && (setMonth(e.target.value), setPage(1))} className={`${SALON_INPUT} w-40`} aria-label="Month" />
          <button
            type="button"
            className={SALON_BTN}
            disabled={!rep}
            onClick={() => rep && downloadCsv(`salon-payroll-${month}.csv`, ['Staff', 'Base', 'Commission', 'Overtime hours', 'Overtime', 'Absent days', 'Absent deduction', 'Late days', 'Total pay'], rep.rows.map((r) => [r.name, r.base, r.commission, r.overtime_hours, r.overtime, r.absent_days, r.absent_deduction, r.late_days, r.total]))}
          >
            <Download size={13} /> CSV
          </button>
        </div>
      }
    >
      {q.isError ? (
        <Empty big="Couldn't calculate the payroll" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
      ) : !rep ? (
        <Empty big="Calculating…" />
      ) : (
        <>
          {rep.paid ? (
            <div className="flex items-center gap-2 border-b border-border bg-success-bg px-4 py-3 text-sm text-success-fg">
              <Lock size={14} />
              <span>
                <b>Paid</b> — marked on {fmtDT(rep.paid.at)}
                {rep.paid.by ? ` by ${rep.paid.by}` : ''}. These figures are frozen; commission rate changes cannot go back into this month.
              </span>
            </div>
          ) : (
            <p className="border-b border-border px-4 py-3 text-sm text-text-muted">Not paid yet — figures update live.</p>
          )}
          <p className="px-4 py-2 text-xs text-text-muted">Base + Commission + Overtime − Absent days = Total pay. Counted up to {rep.counted_to}. Absent = a rostered day with no clock-in (approved time off is not absent).</p>
          <FilterBar q={q1} setQ={(v) => { setQ1(v); setPage(1) }} f={f1} setF={(v) => { setF1(v); setPage(1) }} opts={[['', 'All'], ['absent', 'With absences'], ['late', 'Late'], ['commission', 'With commission'], ['nobase', 'No base pay']]} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Staff</th>
                  <th className={TH}>Base</th>
                  <th className={TH}>+ Commission</th>
                  <th className={TH}>+ Overtime</th>
                  <th className={TH}>− Absent</th>
                  <th className={TH}>Total pay</th>
                </tr>
              </thead>
              <tbody>
                {rows.length ? (
                  rows.slice((pg - 1) * 25, pg * 25).map((r) => (
                    <tr key={r.staff_id} className="border-b border-border last:border-0">
                      <td className={TD}>
                        <b>{r.name}</b>
                        {r.setup_missing && <span className="ml-2 rounded-full bg-brand/10 px-2 py-0.5 text-xs text-brand">no base pay</span>}
                        {r.scheduled_days != null && (
                          <div className={small}>
                            {r.present_days}/{r.scheduled_days} days{r.extra_days ? ` + ${r.extra_days} extra` : ''}
                            {r.late_days ? ` · ${r.late_days} late` : ''}
                          </div>
                        )}
                      </td>
                      <td className={TD}>{money(r.base)}</td>
                      <td className={TD}>
                        {money(r.commission)}
                        {r.commission_percent != null && (
                          <div className={small}>
                            {r.commission_percent}% of {money(r.commission_basis)}
                          </div>
                        )}
                      </td>
                      <td className={TD}>
                        {money(r.overtime)}
                        {r.overtime_hours ? (
                          <div className={small}>
                            {r.overtime_hours} h × {money(r.overtime_rate)}
                          </div>
                        ) : null}
                      </td>
                      <td className={`${TD} ${r.absent_deduction ? 'text-danger-fg' : ''}`}>
                        {r.absent_deduction ? `− ${money(r.absent_deduction)}` : '—'}
                        {r.absent_days ? (
                          <div className={small}>
                            {r.absent_days} day(s) × {money(r.day_rate)}
                          </div>
                        ) : null}
                      </td>
                      <td className={TD}>
                        <b className="text-base">K{money(r.total)}</b>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className={`${TD} text-text-muted`}>
                      {rep.rows.length ? 'No staff match the filter.' : 'No staff yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-border">
                    <th className={TH}>Total{rows.length !== rep.rows.length ? ` (${rows.length} shown)` : ''}</th>
                    <th className={TH}>{money(t.base)}</th>
                    <th className={TH}>{money(t.commission)}</th>
                    <th className={TH}>{money(t.overtime)}</th>
                    <th className={TH}>− {money(t.absent)}</th>
                    <th className={TH}>K{money(t.total)}</th>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <SalonPager page={pg} pages={pages} limit={25} total={rows.length} onPage={setPage} />
        </>
      )}
    </Panel>
  )
}

function StaffPayTab() {
  const q = useSalonQuery<{ staff: StaffPay[] }>('staffPayList')
  const [q2, setQ2] = useState('')
  const [f2, setF2] = useState('')
  const [page, setPage] = useState(1)
  const rows = (q.data?.staff ?? []).filter((s) => has(s.name, q2) && (!f2 || (f2 === 'pin' && s.has_pin) || (f2 === 'nopin' && !s.has_pin) || (f2 === 'active' && s.active) || (f2 === 'inactive' && !s.active) || (f2 === 'nobase' && !(s.base_salary > 0))))
  const pages = Math.max(1, Math.ceil(rows.length / 25))
  const pg = Math.min(page, pages)
  return (
    <Panel title="Staff pay & PIN">
      <FilterBar q={q2} setQ={(v) => { setQ2(v); setPage(1) }} f={f2} setF={(v) => { setF2(v); setPage(1) }} opts={[['', 'All'], ['pin', 'PIN set'], ['nopin', 'No PIN'], ['nobase', 'No base pay'], ['active', 'Active'], ['inactive', 'Inactive']]} />
      {q.isError ? (
        <Empty big="Couldn't load the staff pay" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
      ) : !q.data ? (
        <Empty big="Loading…" />
      ) : !rows.length ? (
        <Empty big={q.data.staff.length ? 'Nothing matches.' : 'No staff yet.'} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              <th className={TH}>Staff</th>
              <th className={TH}>PIN</th>
              <th className={TH}>Base pay / month</th>
              <th className={TH}>Overtime / hour</th>
              <th className={TH}>Working days</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice((pg - 1) * 25, pg * 25).map((s) => (
              <tr key={s.staff_id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{s.name}</b>
                  {!s.active && <span className="text-text-muted"> (inactive)</span>}
                </td>
                <td className={TD}>{s.has_pin ? <span className={ON}>set</span> : <span className={OFF}>none</span>}</td>
                <td className={TD}>{money(s.base_salary)}</td>
                <td className={TD}>{money(s.overtime_rate)}</td>
                <td className={`${TD} text-text-muted`}>{s.working_days ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.data && <SalonPager page={pg} pages={pages} limit={25} total={rows.length} onPage={setPage} />}
    </Panel>
  )
}

export function SalonPayroll() {
  const [tab, setTab] = useState<'pay' | 'staff'>(() => {
    try {
      return localStorage.getItem('salon.payrollTab') === 'staff' ? 'staff' : 'pay'
    } catch {
      return 'pay'
    }
  })
  const go = (t: 'pay' | 'staff') => {
    setTab(t)
    try {
      localStorage.setItem('salon.payrollTab', t)
    } catch {
      /* storage blocked */
    }
  }
  return (
    <div className="space-y-4">
      <div className="inline-flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Payroll sections">
        {(
          [
            ['pay', 'Month-end pay'],
            ['staff', 'Staff pay & PIN'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`px-3 py-2 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'pay' ? <MonthEnd /> : <StaffPayTab />}
    </div>
  )
}
