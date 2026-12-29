import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Clock, Download, Lock, Printer, Search } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { isCancelled, useApproval } from './SalonApproval'
import { useSalonRight } from './SalonPickers'
import { StaffPayEditModal } from './SalonPayrollEdit'
import { PayHistoryModal, SalonPayrollDevices } from './SalonPayrollTabs'
import { SalonPayrollSetup } from './SalonPayrollSetup'
import { Empty, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, TD, TH, THR, downloadCsv, fmtD, fmtDT, money } from './SalonUi'

// Salon & Spa > Payroll (classic #/payroll). Five tabs, each shown by its own menu right (an administrator sees all):
// Month-end pay (action=payrollMonth), Staff pay & PIN (staffPayList), NAPSA, NHIMA, PAYE & holidays (payrollSetup), Attendance devices and Staff device IDs (deviceList).
// Month-end pay: Pay ticked (payrollClose, with the people not ticked held), Pay all not paid (payrollPayHeld, one call per person) and Reopen (payrollReopen, needs an approver) as the
// live app has them; none was run on the live salon. Not wired yet: payslips and the device changes.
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
  holiday_days_worked?: number
  holiday_pay?: number
  holiday_multiplier?: number
  absent_days: number
  half_days?: number
  absent_deduction: number
  day_rate?: number
  late_days: number
  present_days?: number
  scheduled_days?: number
  extra_days?: number
  extra_day_pay?: number
  setup_missing?: boolean
  gross?: number
  napsa?: number
  nhima?: number
  paye?: number
  napsa_employer?: number
  nhima_employer?: number
  no_statutory?: boolean
  pay_status?: string
  total: number
}
interface PayOptions {
  banks: Array<{ id: number; label: string; cash?: boolean }>
  paytypes: Array<{ id: number; label: string }>
  bank_id?: number | null
  paytype_id?: number | null
}
interface Month {
  rows: PayRow[]
  counted_to?: string
  paid?: { at: string; by?: string | null; expense_ref?: string | null; expense_id?: number | null; bank?: string | null } | null
  pay_options?: PayOptions
  totals?: { gross?: number; employer?: number; napsa?: number; nhima?: number; paye?: number }
}
interface StaffPay {
  staff_id: number
  name: string
  active: boolean
  has_pin: boolean
  base_salary: number
  overtime_rate: number
  working_days?: number
  off_days?: number[] | null
  no_statutory?: boolean
  stat?: { napsa: boolean; nhima: boolean; paye: boolean }
}
interface OffRule {
  mode: 'days' | 'count'
  days: number[]
  count: number
}

const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const ON = 'inline-block rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg'
const OFF = 'inline-block rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium text-text-muted'
const SOON = 'inline-block rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg'
const chip = (on: boolean) => `inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`
const has = (n: string, q: string) => !q || String(n || '').toLowerCase().includes(q.toLowerCase())

export function FilterBar({ q, setQ, f, setF, opts }: { q: string; setQ: (v: string) => void; f: string; setF: (v: string) => void; opts: Array<[string, string]> }) {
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

const sub = 'text-[11px] text-text-muted'

// "Paid from <bank> by <type>, today, by you": the account comes from Payroll setup > Paying staff; without it nothing can be paid.
function PayFrom({ o }: { o?: PayOptions }) {
  const b = o?.banks.find((x) => x.id === o.bank_id)
  const t = o?.paytypes.find((x) => x.id === o.paytype_id)
  const today = new Date()
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  return b && t ? (
    <p className="text-sm text-text-muted">
      Paid from <b>{b.label}</b> by <b>{t.label}</b>, today ({fmtD(iso)}), by you. Change it in Payroll &gt; NAPSA, NHIMA, PAYE &amp; holidays &gt; Paying staff.
    </p>
  ) : (
    <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
      Choose the bank account for paying staff first: Payroll &gt; NAPSA, NHIMA, PAYE &amp; holidays &gt; <b>Paying staff</b>.
    </p>
  )
}

function MonthEnd() {
  const qc = useQueryClient()
  const can = useSalonRight()
  const canPay = can('payroll.run')
  const approval = useApproval()
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const q = useSalonQuery<Month>('payrollMonth', { month })
  const rep = q.data
  const [confirm, setConfirm] = useState(false)
  const [later, setLater] = useState<PayRow[] | null>(null)
  const [poErr, setPoErr] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const store = (d: Month) => qc.setQueryData(['salon', 'payrollMonth', { month }], d)
  const [q1, setQ1] = useState('')
  const [f1, setF1] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const rows = (rep?.rows ?? []).filter((r) => has(r.name, q1) && (!f1 || (f1 === 'absent' && r.absent_days > 0) || (f1 === 'late' && r.late_days > 0) || (f1 === 'nobase' && r.setup_missing) || (f1 === 'commission' && r.commission > 0)))
  const pages = Math.max(1, Math.ceil(rows.length / limit))
  const pg = Math.min(page, pages)
  const gross = (r: PayRow) => r.gross ?? r.total
  const stat = (r: PayRow) => (r.napsa || 0) + (r.nhima || 0) + (r.paye || 0)
  const t = rows.reduce((a, r) => ({ base: a.base + r.base, commission: a.commission + r.commission, overtime: a.overtime + r.overtime + (r.holiday_pay || 0), absent: a.absent + r.absent_deduction, gross: a.gross + gross(r), stat: a.stat + stat(r), total: a.total + r.total }), { base: 0, commission: 0, overtime: 0, absent: 0, gross: 0, stat: 0, total: 0 })
  const payable = rep && !rep.paid ? rep.rows.filter((r) => r.total > 0) : []
  const paying = payable.filter((r) => sel.has(r.staff_id))
  const held = rep?.paid ? rep.rows.filter((r) => r.pay_status === 'held') : []
  const changeMonth = (m: string) => {
    setMonth(m)
    setPage(1)
    setSel(new Set())
    setConfirm(false)
    setNote(null)
  }
  const net = paying.reduce((a, r) => a + r.total, 0)
  const markPaid = async () => {
    if (!paying.length) return setPoErr('Tick at least one person to pay.')
    setPoErr('')
    setBusy(true)
    try {
      const d = await salonPost<Month>('payrollClose', { month, hold: payable.filter((r) => !sel.has(r.staff_id)).map((r) => r.staff_id).join(',') })
      store(d)
      setConfirm(false)
      setSel(new Set())
      setNote({ ok: true, text: `Payroll for ${month} paid and posted${d.paid?.expense_ref ? ` to ${d.paid.expense_ref}` : ''}` })
    } catch (e) {
      setPoErr(e instanceof Error ? e.message : 'Could not pay.')
    } finally {
      setBusy(false)
    }
  }
  const payLater = async () => {
    if (!later) return
    setPoErr('')
    setBusy(true)
    let d: Month | null = null
    let done = 0
    try {
      for (const r of later) {
        d = await salonPost<Month>('payrollPayHeld', { month, staff_id: r.staff_id })
        done++
      }
      setLater(null)
      setNote({ ok: true, text: `Paid ${done} ${done === 1 ? 'person' : 'people'}` })
    } catch (e) {
      setPoErr(`${done ? `${done} paid, then: ` : ''}${e instanceof Error ? e.message : 'Could not pay.'}`)
    } finally {
      setBusy(false)
      if (d) store(d)
      else if (done) void q.refetch()
    }
  }
  const reopen = async () => {
    setNote(null)
    try {
      const d = await approval.post<Month>('payrollReopen', { month })
      store(d)
      setNote({ ok: true, text: `Payroll for ${month} reopened` })
    } catch (e) {
      if (!isCancelled(e)) setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not reopen.' })
    }
  }
  const toggle = (id: number) =>
    setSel((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const exportCsv = () =>
    rep &&
    downloadCsv(
      `salon-payroll-${month}.csv`,
      ['Staff', 'Base', 'Commission', 'Overtime hours', 'Overtime', 'Holiday days worked', 'Holiday pay', 'Absent days', 'Absent deduction', 'Gross pay', 'NAPSA', 'NHIMA', 'PAYE', 'Net pay', 'Employer NAPSA', 'Employer NHIMA'],
      rep.rows.map((r) => [r.name, r.base, r.commission, r.overtime_hours ?? 0, r.overtime, r.holiday_days_worked || 0, r.holiday_pay || 0, r.absent_days, r.absent_deduction, gross(r), r.napsa || 0, r.nhima || 0, r.paye || 0, r.total, r.napsa_employer || 0, r.nhima_employer || 0]),
    )
  const ghost = `${SALON_BTN} border-transparent bg-transparent`
  return (
    <Panel
      title="Month-end pay"
      action={
        <div className="flex items-center gap-2">
          <input type="month" value={month} onChange={(e) => e.target.value && changeMonth(e.target.value)} className={`${SALON_INPUT} w-40`} aria-label="Month" />
          <button type="button" className={ghost} disabled title={rep && !rep.paid ? 'Payslips are made once the pay is paid' : 'Payslips are not wired yet'}>
            <Printer size={13} /> All payslips
          </button>
          <button type="button" className={ghost} disabled={!rep} onClick={exportCsv}>
            <Download size={13} /> CSV
          </button>
          <button type="button" className={ghost} onClick={() => window.print()}>
            <Printer size={13} /> Print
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
          {!canPay && !rep.paid && <p className="m-4 rounded-xl border border-border bg-surface-alt px-4 py-3 text-sm text-text-muted">You can see the figures. Paying staff needs the <b>Run payroll</b> permission.</p>}
          {note && (
            <p role={note.ok ? 'status' : 'alert'} className={`mx-4 mt-4 rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
              {note.text}
            </p>
          )}
          {rep.paid ? (
            <div className="m-4 flex items-center gap-2 rounded-xl border border-border bg-success-bg px-4 py-3 text-sm text-success-fg">
              <Lock size={14} className="shrink-0" />
              <span>
                <b>Paid</b> on {fmtDT(rep.paid.at)}
                {rep.paid.by ? ` by ${rep.paid.by}` : ''}.
                {rep.paid.expense_ref ? (
                  <>
                    {' '}
                    Posted to expense report <b>{rep.paid.expense_ref}</b>
                    {rep.paid.bank ? (
                      <>
                        ; net pay paid from <b>{rep.paid.bank}</b>
                      </>
                    ) : null}
                    . NAPSA, NHIMA and PAYE stay open on that report until you pay them.
                  </>
                ) : null}{' '}
                These figures are frozen.
                {held.length ? (
                  <>
                    {' '}
                    <b>{held.length} not paid yet</b> (K{money(held.reduce((a, r) => a + r.total, 0))}).
                  </>
                ) : null}
              </span>
              {canPay && held.length > 0 && (
                <button type="button" className={SALON_BTN_PRIMARY} onClick={() => { setPoErr(''); setLater(held) }}>
                  Pay all not paid ({held.length})
                </button>
              )}
              {canPay && (
                <button type="button" className={ghost} onClick={() => void reopen()}>
                  Reopen (Director)
                </button>
              )}
            </div>
          ) : !canPay ? null : confirm ? (
            <div className="m-4 space-y-3 rounded-xl border border-border bg-surface-alt px-4 py-3 text-sm">
              <p>
                Pay <b>{month}</b> to <b>{paying.length}</b> of {payable.length} people: net pay <b>K{money(net)}</b> goes out of the bank account below.
                {payable.length - paying.length > 0 && (
                  <>
                    {' '}
                    <b>{payable.length - paying.length}</b> not ticked stay <b>Not paid</b>; pay them later from this page.
                  </>
                )}{' '}
                An expense report of <b>K{money((rep.totals?.gross || 0) + (rep.totals?.employer || 0))}</b> (gross pay + employer NAPSA/NHIMA) is posted; the <b>K{money((rep.totals?.napsa || 0) + (rep.totals?.nhima || 0) + (rep.totals?.paye || 0) + (rep.totals?.employer || 0))}</b> of NAPSA, NHIMA and PAYE stays to pay on it. The figures are then frozen.
              </p>
              <PayFrom o={rep.pay_options} />
              {poErr && (
                <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-danger-fg">
                  {poErr}
                </p>
              )}
              <div className="flex gap-2">
                <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void markPaid()}>
                  {busy ? 'Posting…' : 'Pay and post'}
                </button>
                <button type="button" className={SALON_BTN} disabled={busy} onClick={() => { setConfirm(false); setPoErr('') }}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="m-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-alt px-4 py-3 text-sm text-text-muted">
              <span className="min-w-0 flex-1">{`Not paid yet — figures update live. Tick the people to pay, or Pay all: ${paying.length} of ${payable.length} ticked. People with nothing to pay can't be ticked.`}</span>
              <button type="button" className={`${ghost} text-xs`} disabled={!payable.length || paying.length === payable.length} onClick={() => setSel(new Set(payable.map((r) => r.staff_id)))}>
                Pay all
              </button>
              <button type="button" className={`${ghost} text-xs`} disabled={!paying.length} onClick={() => setSel(new Set())}>
                Clear all
              </button>
              <button type="button" className={`${SALON_BTN_PRIMARY} text-xs`} disabled={!paying.length} onClick={() => setConfirm(true)}>
                <Check size={13} /> Pay ticked ({paying.length})
              </button>
            </div>
          )}
          <p className="px-4 pb-3 text-xs text-text-muted">
            Base + Commission + Overtime + Public holiday pay − Absent days = Gross pay. Gross − NAPSA − NHIMA − PAYE = Net pay. Counted up to {rep.counted_to}. Absent = a rostered day with no clock-in (approved time off and public holidays are not absent). A day worked under the half-day hours (Payroll setup) costs ½ day.
          </p>
          <FilterBar q={q1} setQ={(v) => { setQ1(v); setPage(1) }} f={f1} setF={(v) => { setF1(v); setPage(1) }} opts={[['', 'All'], ['absent', 'With absences'], ['late', 'Late'], ['commission', 'With commission'], ['nobase', 'No base pay']]} />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Staff</th>
                  <th className={THR}>Base</th>
                  <th className={THR}>+ Commission</th>
                  <th className={THR}>+ Overtime / holiday</th>
                  <th className={THR}>− Absent</th>
                  <th className={THR}>Gross pay</th>
                  <th className={THR}>− NAPSA / NHIMA / PAYE</th>
                  <th className={THR}>Net pay</th>
                </tr>
              </thead>
              <tbody>
                {rows.length ? (
                  rows.slice((pg - 1) * limit, pg * limit).map((r) => (
                    <tr key={r.staff_id} className="border-b border-border last:border-0">
                      <td className={TD}>
                        <b>{r.name}</b>
                        {r.setup_missing && <span className={`${OFF} ml-2`}>no base pay</span>}
                        {r.scheduled_days != null && (
                          <div className={sub}>
                            {r.present_days}/{r.scheduled_days} days{r.extra_days ? ` · +${r.extra_days} on days off` : ''}
                            {r.late_days ? ` · late ${r.late_days}×` : ''}
                          </div>
                        )}
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>{money(r.base)}</td>
                      <td className={`${TD} text-right tabular-nums`}>
                        {money(r.commission)}
                        {r.commission_percent != null && (
                          <div className={sub}>
                            {r.commission_percent}% of {money(r.commission_basis)}
                          </div>
                        )}
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>
                        {money(r.overtime + (r.holiday_pay || 0))}
                        {r.overtime_hours ? (
                          <div className={sub}>
                            {r.overtime_hours} h × {money(r.overtime_rate)}
                          </div>
                        ) : null}
                        {r.extra_days ? (
                          <div className={sub}>
                            {r.extra_days} day{r.extra_days === 1 ? '' : 's'} off worked = {money(r.extra_day_pay)}
                          </div>
                        ) : null}
                        {r.holiday_days_worked ? (
                          <div className={sub}>
                            holiday {r.holiday_days_worked} day(s) × {money(r.day_rate)} × {r.holiday_multiplier} = {money(r.holiday_pay)}
                          </div>
                        ) : null}
                      </td>
                      <td className={`${TD} text-right tabular-nums ${r.absent_deduction ? 'text-danger-fg' : ''}`}>
                        {r.absent_deduction ? `− ${money(r.absent_deduction)}` : '—'}
                        {r.absent_deduction ? (
                          <div className={sub}>
                            {[r.absent_days ? `${r.absent_days} absent` : '', r.half_days ? `${r.half_days} half day${r.half_days === 1 ? '' : 's'} (½ each)` : ''].filter(Boolean).join(' + ')} × {money(r.day_rate)}
                          </div>
                        ) : null}
                      </td>
                      <td className={`${TD} text-right tabular-nums`}>{money(gross(r))}</td>
                      <td className={`${TD} text-right tabular-nums`}>
                        {stat(r) ? (
                          <>
                            − {money(stat(r))}
                            <div className={sub}>
                              NAPSA {money(r.napsa || 0)} · NHIMA {money(r.nhima || 0)} · PAYE {money(r.paye || 0)}
                            </div>
                          </>
                        ) : (
                          <span className="text-text-muted">{r.no_statutory ? 'exempt' : '—'}</span>
                        )}
                      </td>
                      <td className={`${TD} text-right`}>
                        <b className="text-[15px]">K{money(r.total)}</b>
                        {!rep.paid ? (
                          <div className="mt-1">
                            <label className={`inline-flex items-center gap-1.5 text-xs text-text-muted ${r.total > 0 ? '' : 'opacity-50'}`} title={r.total > 0 ? '' : 'Nothing to pay'}>
                              <input type="checkbox" disabled={!(r.total > 0)} checked={r.total > 0 && sel.has(r.staff_id)} onChange={() => toggle(r.staff_id)} aria-label={`Pay ${r.name}`} /> Pay
                            </label>
                          </div>
                        ) : r.total > 0 ? (
                          <div className="mt-1">{r.pay_status === 'held' ? <span className={SOON}>Not paid</span> : <span className={ON}>Paid</span>}</div>
                        ) : null}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className={`${TD} text-text-muted`}>
                      {rep.rows.length ? 'No staff match the filter.' : 'No staff yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
              {rows.length > 0 && (
                <tfoot>
                  <tr className="border-t border-border">
                    <th className={TH}>Total{rows.length !== rep.rows.length ? ` (${rows.length} shown)` : ''}</th>
                    <th className={THR}>{money(t.base)}</th>
                    <th className={THR}>{money(t.commission)}</th>
                    <th className={THR}>{money(t.overtime)}</th>
                    <th className={THR}>− {money(t.absent)}</th>
                    <th className={THR}>{money(t.gross)}</th>
                    <th className={THR}>− {money(t.stat)}</th>
                    <th className={THR}>K{money(t.total)}</th>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <SalonPager page={pg} pages={pages} limit={limit} total={rows.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50]} />
        </>
      )}
      {approval.prompt}
      {later && (
        <SalonModal
          title={later.length === 1 ? `Pay ${later[0].name}` : `Pay ${later.length} people`}
          onClose={() => !busy && setLater(null)}
          footer={
            <>
              <button type="button" className={SALON_BTN} disabled={busy} onClick={() => setLater(null)}>
                Cancel
              </button>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void payLater()}>
                {busy ? 'Paying…' : `Pay K${money(later.reduce((a, r) => a + r.total, 0))}`}
              </button>
            </>
          }
        >
          <div className="space-y-3 text-sm">
            <p className="text-text-muted">{later.map((r) => `${r.name} K${money(r.total)}`).join(' · ')}. The payment goes on this month&apos;s expense report and makes a bank entry for each person.</p>
            <PayFrom o={rep?.pay_options} />
            {poErr && (
              <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-danger-fg">
                {poErr}
              </p>
            )}
          </div>
        </SalonModal>
      )}
    </Panel>
  )
}

function StaffPayTab() {
  const qc = useQueryClient()
  const [edit, setEdit] = useState<StaffPay | null>(null)
  const [note, setNote] = useState('')
  const q = useSalonQuery<{ staff: StaffPay[]; off_rule?: OffRule }>('staffPayList')
  const [q2, setQ2] = useState('')
  const [f2, setF2] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [hist, setHist] = useState<{ id: number; name: string } | null>(null)
  const rule = q.data?.off_rule
  const rows = (q.data?.staff ?? []).filter((s) => has(s.name, q2) && (!f2 || (f2 === 'pin' && s.has_pin) || (f2 === 'nopin' && !s.has_pin) || (f2 === 'active' && s.active) || (f2 === 'inactive' && !s.active) || (f2 === 'nobase' && !(s.base_salary > 0))))
  const pages = Math.max(1, Math.ceil(rows.length / limit))
  const pg = Math.min(page, pages)
  const days = (s: StaffPay) => (rule?.mode === 'count' ? `${rule.count} a week` : (s.off_days ?? rule?.days ?? []).map((i) => WD[i].slice(0, 3)).join(', ') || '—')
  const mon = new Date().toLocaleDateString('en-GB', { month: 'short' })
  return (
    <Panel title="Staff pay & PIN">
      {note && (
        <p role="status" className="m-4 rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
          {note}
        </p>
      )}
      <FilterBar q={q2} setQ={(v) => { setQ2(v); setPage(1) }} f={f2} setF={(v) => { setF2(v); setPage(1) }} opts={[['', 'All'], ['pin', 'PIN set'], ['nopin', 'No PIN'], ['nobase', 'No base pay'], ['active', 'Active'], ['inactive', 'Inactive']]} />
      {q.isError ? (
        <Empty big="Couldn't load the staff pay" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
      ) : !q.data ? (
        <Empty big="Loading…" />
      ) : !rows.length ? (
        <Empty big={q.data.staff.length ? 'No staff match the filter.' : 'Add staff on the Team page first.'} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              <th className={TH}>Staff</th>
              <th className={TH}>PIN</th>
              <th className={THR}>Base / month</th>
              <th className={TH}>Days off</th>
              <th className={THR}>{`Working days (${mon})`}</th>
              <th className={TH} />
            </tr>
          </thead>
          <tbody>
            {rows.slice((pg - 1) * limit, pg * limit).map((s) => (
              <tr key={s.staff_id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{s.name}</b>
                  {!s.active && <span className="text-text-muted"> (inactive)</span>}
                </td>
                <td className={TD}>{s.has_pin ? <span className={ON}>● set</span> : <span className="inline-block rounded-full bg-danger-bg px-2 py-0.5 text-xs font-medium text-danger-fg">● none</span>}</td>
                <td className={`${TD} text-right tabular-nums`}>{money(s.base_salary)}</td>
                <td className={TD}>
                  {days(s)}
                  {s.off_days && rule?.mode === 'days' ? <span className={`${OFF} ml-2`}>own</span> : null}
                </td>
                <td className={`${TD} text-right text-text-muted`}>{s.working_days ?? '—'}</td>
                <td className={`${TD} whitespace-nowrap text-right`}>
                  <button type="button" aria-label={`Pay history for ${s.name}`} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => setHist({ id: s.staff_id, name: s.name })}>
                    <Clock size={13} /> History
                  </button>
                  <button type="button" aria-label={`Edit pay and PIN of ${s.name}`} className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover" onClick={() => { setNote(''); setEdit(s) }}>
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.data && <SalonPager page={pg} pages={pages} limit={limit} total={rows.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50]} />}
      {hist && <PayHistoryModal staffId={hist.id} name={hist.name} onClose={() => setHist(null)} />}
      {edit && (
        <StaffPayEditModal
          key={edit.staff_id}
          s={edit}
          rule={rule}
          onClose={() => setEdit(null)}
          onSaved={(t) => {
            setEdit(null)
            setNote(t)
            void qc.invalidateQueries({ queryKey: ['salon', 'staffPayList'] })
            void qc.invalidateQueries({ queryKey: ['salon', 'payrollMonth'] })
          }}
        />
      )}
    </Panel>
  )
}

type Tab = 'pay' | 'staff' | 'setup' | 'devices' | 'ids'
const TABS: Array<[Tab, string, string]> = [
  ['pay', 'Month-end pay', 'menu.payroll_month'],
  ['staff', 'Staff pay & PIN', 'menu.payroll_staffpay'],
  ['setup', 'NAPSA, NHIMA, PAYE & holidays', 'menu.payroll_setup'],
  ['devices', 'Attendance devices', 'menu.payroll_devices'],
  ['ids', 'Staff device IDs', 'menu.payroll_devices'],
]

export function SalonPayroll() {
  const boot = useSalonBoot().data
  const rights = (boot?.rights ?? {}) as Record<string, unknown>
  // Administrator = boot.user.admin (the key API's boot carries it since the backend fix of 22 Dec 2026).
  const admin = !!boot?.user?.admin || rights.menu_mode === 'super'
  const tabs = TABS.filter(([, , r]) => admin || !!rights[r])
  const [saved, setSaved] = useState<string>(() => {
    try {
      return localStorage.getItem('salon.payrollTab') || 'pay'
    } catch {
      return 'pay'
    }
  })
  const tab = (tabs.find(([k]) => k === saved) ?? tabs[0])?.[0]
  const go = (t: Tab) => {
    setSaved(t)
    try {
      localStorage.setItem('salon.payrollTab', t)
    } catch {
      /* storage blocked */
    }
  }
  if (boot && !tabs.length) return <Empty big="You do not have permission for any Payroll section." />
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-wrap gap-1 border-b border-border" role="tablist" aria-label="Payroll sections">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === k ? 'border-brand text-text!' : 'border-transparent text-text-muted hover:text-text!'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'pay' ? <MonthEnd /> : tab === 'staff' ? <StaffPayTab /> : tab === 'setup' ? <SalonPayrollSetup /> : tab === 'devices' || tab === 'ids' ? <SalonPayrollDevices view={tab} /> : null}
    </div>
  )
}
