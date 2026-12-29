import { useState, type ReactNode } from 'react'
import { Download, Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { SalonCashClosings } from './SalonCashClosings'
import { Empty, PAY_NAME, Panel, SALON_BTN, SALON_INPUT, STATUS_COLOR, STATUS_NAME, TD, TDR, TH, THR, downloadCsv, money } from './SalonUi'

// Salon & Spa > Reports (classic #/reports, "Reports & analytics"): the KPI cards with their change against the previous period, the revenue trend,
// appointment status, payment mix, services vs retail, top services, team performance, branches, team occupancy and stock consumption, for a period
// (7 / 30 / 90 days or custom). Reads action=reportOverview, reportOccupancy and reportConsumption.
interface Totals {
  revenue: number
  appointments: number
  completed: number
  no_show: number
  clients_new: number
  clients_active: number
  avg_ticket: number
}
interface Overview {
  currency?: string
  cur: Totals
  prevtot: Totals
  collected: number
  finance_writes?: boolean
  series: Array<{ date: string; revenue: number; appts: number; completed: number }>
  status_mix?: Array<{ status: string; count: number }>
  payment_mix?: Array<{ method: string; amount: number; count?: number }>
  top_services?: Array<{ label: string; revenue: number; count: number }>
  team?: Array<{ name: string; revenue: number; appointments: number; color?: string }>
  branches?: Array<{ branch_id: number; label: string; appointments: number; revenue: number }>
  sales_split?: { service: number; service_count: number; product: number; product_count: number }
  top_retail?: Array<{ product_id: number; label: string; qty: number; amount: number }>
  bill_services?: Array<{ product_id: number; label: string; qty: number; amount: number }>
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (ds: string, n: number) => {
  const d = new Date(`${ds}T00:00:00`)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
const fmtDM = (ds: string) => {
  const p = ds.split('-')
  return `${p[2]}/${p[1]}`
}
const PAY_COLOR: Record<string, string> = { cash: '#12835f', card: '#2f6fe4', airtel: '#d33f4c', mtn: '#e0a81e', mobile: '#6d3beb', lenco: '#0e8f9c', giftcard: '#b4852f', loyalty: '#99a0b4', other: '#99a0b4' }

function Kpi({ k, v, cur, prev, sub }: { k: string; v: string | number; cur: number; prev: number; sub?: string }) {
  // Live: no previous period -> a "New" badge when there is something now, nothing when there is not.
  const d = prev === 0 ? 0 : Math.round(((cur - prev) / prev) * 1000) / 10
  const up = d > 0
  const Icon = up || (prev === 0 && cur > 0) ? TrendingUp : d < 0 ? TrendingDown : Minus
  return (
    <div className="min-w-44 flex-1 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-start justify-between">
        <div className="text-2xl font-bold text-text!">{v}</div>
        {prev === 0 ? (
          cur > 0 && (
            <span title="Nothing in the previous period of the same length" className="inline-flex items-center gap-1 text-xs font-semibold text-success-fg">
              <TrendingUp size={13} />
              New
            </span>
          )
        ) : (
          <span title="Compared with the previous period of the same length" className={`inline-flex items-center gap-1 text-xs font-semibold ${up ? 'text-success-fg' : d < 0 ? 'text-danger-fg' : 'text-text-muted'}`}>
            <Icon size={13} />
            {Math.abs(d)}%
          </span>
        )}
      </div>
      <div className="text-xs font-semibold text-text-muted">{k}</div>
      {sub && <div className="text-xs text-text-faint">{sub}</div>}
    </div>
  )
}

function HBar({ label, value, max, display, color, sub }: { label: string; value: number; max: number; display: string; color?: string; sub?: string }) {
  return (
    <div className="px-4 py-2">
      <div className="mb-1 flex items-center justify-between gap-3 text-sm">
        <span className="truncate text-text!">{label}</span>
        <span className="shrink-0 font-semibold text-text!">
          {display}
          {sub && <span className="ml-2 text-xs font-normal text-text-muted">{sub}</span>}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-hover">
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, (value / max) * 100)}%`, background: color ?? 'var(--color-brand)' }} />
      </div>
    </div>
  )
}

// Reports has two tabs when the user may see the cash side (report.view, cash.variance or cash.session): Overview and Cash closings.
export function SalonReports() {
  const boot = useSalonBoot().data
  const r = boot?.rights as Record<string, unknown> | undefined
  const canCash = !!(r?.['report.view'] || r?.['cash.variance'] || r?.['cash.session'])
  // Administrator = boot.user.admin (the key API's boot carries it since the backend fix of 22 Dec 2026).
  const admin = !!boot?.user?.admin
  const canCost = !!r && (admin || r.menu_mode === 'super' || !!r['menu.payroll_month'])
  const [tab, setTab] = useState<'overview' | 'cash'>('overview')
  const tabs = canCash ? (
    <div className="inline-flex overflow-hidden rounded-lg border border-border" role="tablist" aria-label="Reports">
      {([['overview', 'Overview'], ['cash', 'Cash closings']] as const).map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-3 py-2 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
          {l}
        </button>
      ))}
    </div>
  ) : null
  return tab === 'cash' && canCash ? <SalonCashClosings tabs={tabs} /> : <ReportsOverview tabs={tabs} canCost={canCost} />
}

function StaffCostPanel({ months, cc }: { months: Array<{ month: string; paid: boolean; people: number; gross: number; employer: number; net: number; cost: number; sales: number }>; cc: string }) {
  const paid = months.filter((m) => m.paid)
  const sum = (f: 'cost' | 'net' | 'sales') => paid.reduce((a, m) => a + m[f], 0)
  const pct = (c: number, s: number) => (s > 0 ? `${((c / s) * 100).toFixed(1)}%` : '—')
  const tile = (k: string, v: string, sub: string) => (
    <div className="min-w-44 flex-1 rounded-2xl border border-border bg-surface p-4">
      <div className="text-2xl font-bold text-text!">{v}</div>
      <div className="text-xs font-semibold text-text-muted">{k}</div>
      <div className="text-xs text-text-faint">{sub}</div>
    </div>
  )
  return (
    <Panel title="Staff cost" action={<span className="text-xs text-text-muted">Paid payroll months · all branches</span>}>
      <div className="flex flex-wrap gap-3 p-4">
        {tile(`Staff cost · ${cc}`, money(sum('cost')), 'pay + employer NAPSA/NHIMA')}
        {tile(`Net paid · ${cc}`, money(sum('net')), 'after staff deductions')}
        {tile(`Sales · ${cc}`, money(sum('sales')), 'completed services, same months')}
        {tile('Staff cost of sales', pct(sum('cost'), sum('sales')), `${paid.length} paid month${paid.length === 1 ? '' : 's'}`)}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-surface-alt">
            <th className={TH}>Month</th>
            {['People', 'Sales', 'Pay', 'Employer', 'Staff cost', 'Of sales'].map((h) => (
              <th key={h} className={THR}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month} className="border-b border-border last:border-0">
              <td className={TD}>{new Date(`${m.month}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</td>
              {m.paid ? (
                <>
                  <td className={TDR}>{m.people}</td>
                  <td className={TDR}>{money(m.sales)}</td>
                  <td className={TDR}>{money(m.gross)}</td>
                  <td className={TDR}>{money(m.employer)}</td>
                  <td className={TDR}>
                    <b>{money(m.cost)}</b>
                  </td>
                  <td className={TDR}>{pct(m.cost, m.sales)}</td>
                </>
              ) : (
                <>
                  <td className={TDR} />
                  <td className={TDR}>{money(m.sales)}</td>
                  <td colSpan={4} className={`${TDR} text-text-muted`}>
                    Not paid yet
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  )
}

function ReportsOverview({ tabs, canCost }: { tabs: ReactNode; canCost: boolean }) {
  const today = ymd(new Date())
  const [range, setRange] = useState({ from: addDays(today, -29), to: today, preset: '30d' })
  const [tab, setTab] = useState<'product' | 'service'>('product')
  const valid = !!range.from && !!range.to && range.from <= range.to
  const params = { from: range.from, to: range.to }
  const q = useSalonQuery<Overview>('reportOverview', params, valid)
  const occ = useSalonQuery<{ staff: Array<{ name: string; utilization: number; color?: string; booked_minutes?: number; capacity_minutes?: number }> }>('reportOccupancy', params, valid)
  const cons = useSalonQuery<{ rows: Array<{ product_id: number; label: string; qty: number; used_in?: number | string }> }>('reportConsumption', params, valid)
  const sc = useSalonQuery<{ months: Array<{ month: string; paid: boolean; people: number; gross: number; employer: number; net: number; cost: number; sales: number }> }>('reportStaffCost', params, valid && canCost)
  const d = q.data
  const presets: Array<[string, string, number]> = [['today', 'Today', 1], ['7d', '7 days', 7], ['30d', '30 days', 30], ['90d', '90 days', 90]]
  const cc = d?.currency ?? ''

  // The range bar stays at the top while the report scrolls (the scrolling area has p-6, so the bar reaches its edges with -mx-6 / -top-6).
  const head = (
    <div className="sticky -top-6 z-20 -mx-6 -mt-6 flex flex-wrap items-center gap-3 border-b border-border bg-surface px-6 py-3">
      {tabs}
      <div className="inline-flex overflow-hidden rounded-lg border border-border">
        {presets.map(([k, l, n]) => (
          <button key={k} type="button" onClick={() => setRange({ from: addDays(today, -(n - 1)), to: today, preset: k })} className={`px-3 py-2 text-sm font-medium ${range.preset === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      <input type="date" aria-label="From" className={`${SALON_INPUT} w-40`} value={range.from} onChange={(e) => setRange({ from: e.target.value, to: range.to, preset: '' })} />
      <span className="text-sm text-text-muted">to</span>
      <input type="date" aria-label="To" className={`${SALON_INPUT} w-40`} value={range.to} onChange={(e) => setRange({ from: range.from, to: e.target.value, preset: '' })} />
      <span className="flex-1" />
      {q.isFetching && d && <span className="text-xs text-text-muted">Updating…</span>}
    </div>
  )
  if (q.isError) return <div className="space-y-4">{head}<Panel><Empty big="Couldn't load the analytics" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} /></Panel></div>
  if (!d) return <div className="space-y-4">{head}<Empty big="Loading analytics…" /></div>

  const cur = d.cur
  const prev = d.prevtot
  const max = Math.max(1, ...d.series.map((s) => s.revenue))
  const payMax = Math.max(1, ...(d.payment_mix ?? []).map((p) => p.amount))
  const topMax = Math.max(1, ...(d.top_services ?? []).map((s) => s.revenue))
  const teamMax = Math.max(1, ...(d.team ?? []).map((s) => s.revenue))
  const stTotal = (d.status_mix ?? []).reduce((a, s) => a + s.count, 0)
  const sp = d.sales_split
  const split = tab === 'product' ? d.top_retail ?? [] : d.bill_services ?? []
  const exportReport = () => {
    const rows: Array<[string, string, string | number, string | number]> = []
    const push = (sec: string, label: string, value: string | number, extra: string | number = '') => rows.push([sec, label, value, extra])
    push('KPI', 'Revenue', cur.revenue)
    push('KPI', 'Appointments', cur.appointments, `${cur.completed} completed`)
    push('KPI', 'Avg ticket', cur.avg_ticket)
    push('KPI', 'New clients', cur.clients_new)
    d.series.forEach((p) => push('Daily', p.date, p.revenue))
    ;(d.top_services ?? []).forEach((s) => push('Top service', s.label, s.revenue, s.count))
    ;(d.team ?? []).forEach((t) => push('Team', t.name, t.revenue, t.appointments))
    ;(d.payment_mix ?? []).forEach((p) => push('Payment', PAY_NAME[p.method] ?? p.method, p.amount, p.count ?? ''))
    downloadCsv(`salon-report-${range.from}_to_${range.to}.csv`, ['Section', 'Label', 'Value', 'Count/Extra'], rows)
  }

  return (
    <div className="space-y-4">
      {head}
      <div className="flex flex-wrap gap-3">
        <Kpi k={`Revenue · ${cc}`} v={money(cur.revenue)} cur={cur.revenue} prev={prev.revenue} sub="delivered service value" />
        <Kpi k="Appointments" v={cur.appointments} cur={cur.appointments} prev={prev.appointments} sub={`${cur.completed} completed · ${cur.no_show} no-show`} />
        <Kpi k="Avg ticket" v={money(cur.avg_ticket)} cur={cur.avg_ticket} prev={prev.avg_ticket} sub="per completed visit" />
        <Kpi k="New clients" v={cur.clients_new} cur={cur.clients_new} prev={prev.clients_new} sub={`${cur.clients_active} active in range`} />
      </div>
      {canCost && sc.data && <StaffCostPanel months={sc.data.months} cc={cc} />}
      <Panel
        title="Revenue trend"
        action={
          <div className="flex items-center gap-2">
            <button type="button" className={SALON_BTN} onClick={exportReport}>
              <Download size={13} /> Export CSV
            </button>
            <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs text-warning-fg">
              {money(d.collected)} {cc} collected
            </span>
          </div>
        }
      >
        {d.series.length ? (
          <div className="p-4">
            <div className="flex h-40 items-end gap-1" role="img" aria-label="Revenue per day">
              {d.series.map((s) => (
                <div key={s.date} className="group relative flex h-full flex-1 items-end" title={`${fmtDM(s.date)} · ${money(s.revenue)} · ${s.appts} appt${s.appts === 1 ? '' : 's'}`}>
                  <div className="w-full rounded-t bg-brand" style={{ height: `${Math.max(2, (s.revenue / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-xs text-text-muted">
              <span>{fmtDM(d.series[0].date)}</span>
              {d.series.length > 2 && <span>{fmtDM(d.series[Math.floor(d.series.length / 2)].date)}</span>}
              <span>{fmtDM(d.series[d.series.length - 1].date)}</span>
            </div>
          </div>
        ) : (
          <Empty big="No data in this range." />
        )}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Appointment status">
          {(d.status_mix ?? []).filter((s) => s.count > 0).length ? (
            <div className="py-2">
              {(d.status_mix ?? []).filter((s) => s.count > 0).map((s) => (
                <HBar key={s.status} label={STATUS_NAME[s.status] ?? s.status} value={s.count} max={Math.max(1, stTotal)} display={String(s.count)} color={STATUS_COLOR[s.status] ?? '#99a0b4'} sub={`${Math.round((s.count / Math.max(1, stTotal)) * 100)}%`} />
              ))}
            </div>
          ) : (
            <Empty big="No appointments in range." />
          )}
        </Panel>
        <Panel title="Payment mix">
          {(d.payment_mix ?? []).length ? (
            <div className="py-2">
              {(d.payment_mix ?? []).map((p) => (
                <HBar key={p.method} label={PAY_NAME[p.method] ?? p.method} value={p.amount} max={payMax} display={money(p.amount)} color={PAY_COLOR[p.method]} sub={p.count != null ? `${p.count}×` : undefined} />
              ))}
            </div>
          ) : (
            <Empty big="No payments collected in range." />
          )}
        </Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {sp && (
          <Panel title="Services vs retail products">
            <div className="grid grid-cols-2 gap-3 p-4">
              {(
                [
                  ['service', 'Services', sp.service, sp.service_count],
                  ['product', 'Retail (hair, oil, wigs…)', sp.product, sp.product_count],
                ] as const
              ).map(([k, title, amt, n]) => (
                <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`rounded-xl border p-3 text-left ${tab === k ? 'border-brand bg-brand/5' : 'border-border hover:bg-surface-hover'}`}>
                  <div className="text-xs text-text-muted">{title}</div>
                  <div className="text-lg font-bold text-text!">K{money(amt)}</div>
                  <div className="text-xs text-text-muted">{n} sold</div>
                </button>
              ))}
            </div>
            <p className="px-4 text-sm font-semibold text-text-muted">{tab === 'product' ? 'Retail products sold' : 'Services billed'}</p>
            {split.length ? (
              <table className="mt-1 w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className={TH}>{tab === 'product' ? 'Product' : 'Service'}</th>
                    <th className={THR}>Qty</th>
                    <th className={THR}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {split.map((r) => (
                    <tr key={`${r.product_id}${r.label}`} className="border-b border-border last:border-0">
                      <td className={TD}>{r.label}</td>
                      <td className={`${TDR} text-text-muted`}>{r.qty}</td>
                      <td className={TDR}>{money(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty big="Nothing sold in this range." />
            )}
          </Panel>
        )}
        <Panel title="Top services">
          {(d.top_services ?? []).length ? (
            <div className="py-2">
              {(d.top_services ?? []).map((s) => (
                <HBar key={s.label} label={s.label} value={s.revenue} max={topMax} display={money(s.revenue)} sub={`${s.count}×`} />
              ))}
            </div>
          ) : (
            <Empty big="No completed services in range." />
          )}
        </Panel>
        <Panel title="Team performance">
          {(d.team ?? []).length ? (
            <div className="py-2">
              {(d.team ?? []).map((t) => (
                <HBar key={t.name} label={t.name} value={t.revenue} max={teamMax} display={money(t.revenue)} color={t.color} sub={`${t.appointments} appt`} />
              ))}
            </div>
          ) : (
            <Empty big="No performer-attributed services in range." />
          )}
        </Panel>
      </div>
      {(d.branches ?? []).length > 1 && (
        <Panel title="Branch comparison">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={TH}>Branch</th>
                <th className={TH}>Appointments</th>
                <th className={TH}>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {(d.branches ?? []).map((b) => (
                <tr key={b.branch_id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{b.label}</b>
                  </td>
                  <td className={`${TD} text-text-muted`}>{b.appointments}</td>
                  <td className={TD}>
                    <b>{money(b.revenue)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
      {occ.data && (
        <Panel title="Team occupancy">
          {occ.data.staff.length ? (
            <div className="py-2">
              {occ.data.staff.map((s) => (
                <HBar key={s.name} label={s.name} value={s.utilization} max={100} display={`${s.utilization}%`} color={s.color} />
              ))}
            </div>
          ) : (
            <Empty big="Add team members and set working hours under Rosters to see occupancy." />
          )}
        </Panel>
      )}
      {cons.data && cons.data.rows.length > 0 && (
        <Panel title="Stock consumption">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className={TH}>Component</th>
                <th className={TH}>Used</th>
                <th className={TH}>Services</th>
              </tr>
            </thead>
            <tbody>
              {cons.data.rows.map((r) => (
                <tr key={r.product_id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{r.label}</b>
                  </td>
                  <td className={TD}>{r.qty}</td>
                  <td className={`${TD} text-text-muted`}>{r.used_in ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  )
}
