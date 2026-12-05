import { useMemo, useState } from 'react'
import { Clock, Download, Search } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, SalonModal, SalonPager, TD, TDR, TH, THR, downloadCsv, fmtD, money } from './SalonUi'

// Salon & Spa > Commissions (classic #/commissions): the commission statement of a period (action=commissionStatement), the commission rates
// (action=commissionRules) and one person's 12-month history (action=commissionHistory). Read-only here: "Save rate" is not wired yet.
interface StatementRow {
  staff_id: number
  staff: string
  services: number
  basis: number
  percent: number
  commission: number
}
interface Rule {
  id: number
  staff_id?: number | null
  staff: string
  percent: number
  from: string
  to?: string | null
  version: number
  active: boolean
}
interface History {
  staff: string
  rates: Rule[]
  months: Array<{ month: string; services: number | null; basis: number; percent: number | null; commission: number; paid?: boolean }>
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (ds: string, n: number) => {
  const d = new Date(`${ds}T00:00:00`)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
const monthStart = (d: string) => `${d.slice(0, 8)}01`
const TAG = 'inline-block rounded-full border border-border px-2 py-0.5 text-xs text-text-muted'

function usePaged<T>(rows: T[], limit: number, page: number) {
  const pages = Math.max(1, Math.ceil(rows.length / limit))
  const p = Math.min(page, pages)
  return { slice: rows.slice((p - 1) * limit, p * limit), page: p, pages, total: rows.length }
}

function HistoryModal({ staffId, onClose }: { staffId: number; onClose: () => void }) {
  const q = useSalonQuery<History>('commissionHistory', { staff_id: staffId, months: 12 })
  const d = q.data
  const tot = d ? d.months.reduce((a, m) => a + (m.commission || 0), 0) : 0
  const mName = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  return (
    <SalonModal wide title={`Commission history · ${d ? d.staff : '…'}`} onClose={onClose} footer={<button type="button" className={SALON_BTN} onClick={onClose}>Done</button>}>
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Unknown error.'}
        </p>
      ) : !d ? (
        <Empty big="Loading…" />
      ) : (
        <div className="space-y-5">
          <section>
            <h4 className="mb-2 text-sm font-bold text-text!">Rate changes</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Rate</th>
                  <th className={TH}>Applies to</th>
                  <th className={TH}>Valid</th>
                  <th className={TH}>Version</th>
                </tr>
              </thead>
              <tbody>
                {d.rates.map((r) => (
                  <tr key={r.id} className={`border-b border-border last:border-0 ${r.active ? '' : 'opacity-60'}`}>
                    <td className={TD}>
                      <b>{r.percent}%</b>
                    </td>
                    <td className={TD}>{r.staff_id ? 'This person' : 'Everyone (default)'}</td>
                    <td className={`${TD} text-text-muted`}>
                      {fmtD(r.from)} → {r.to ? fmtD(r.to) : 'now'}
                      {r.active ? '' : ' · replaced'}
                    </td>
                    <td className={`${TD} text-text-muted`}>v{r.version}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h4 className="mb-2 text-sm font-bold text-text!">Last 12 months</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Month</th>
                  <th className={THR}>Services</th>
                  <th className={THR}>Sales</th>
                  <th className={THR}>Rate</th>
                  <th className={THR}>Commission</th>
                  <th className={TH}>Payroll</th>
                </tr>
              </thead>
              <tbody>
                {d.months.map((m) => (
                  <tr key={m.month} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <b>{mName(m.month)}</b>
                    </td>
                    <td className={TDR}>{m.services == null ? '—' : m.services}</td>
                    <td className={TDR}>{money(m.basis)}</td>
                    <td className={TDR}>{m.percent == null ? '—' : `${m.percent}%`}</td>
                    <td className={TDR}>
                      <b>K{money(m.commission)}</b>
                    </td>
                    <td className={TD}>{m.paid ? <span className="rounded-full bg-success-bg px-2 py-0.5 text-xs text-success-fg">Paid</span> : <span className="text-text-muted">Not paid</span>}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <th colSpan={4} className={TH}>
                    Total (12 months)
                  </th>
                  <th className={THR}>K{money(tot)}</th>
                  <th />
                </tr>
              </tfoot>
            </table>
            <p className="mt-2 text-xs text-text-muted">Paid months show the figures frozen when the month was marked as paid.</p>
          </section>
        </div>
      )}
    </SalonModal>
  )
}

export function SalonCommissions() {
  const today = ymd(new Date())
  const lastMonthEnd = addDays(monthStart(today), -1)
  const PRESETS: Array<[string, string, string, string]> = [
    ['this', 'This month', monthStart(today), today],
    ['last', 'Last month', monthStart(lastMonthEnd), lastMonthEnd],
    ['30', 'Last 30 days', addDays(today, -30), today],
    ['year', 'This year', `${today.slice(0, 4)}-01-01`, today],
  ]
  const [range, setRange] = useState({ from: monthStart(today), to: today })
  const [hist, setHist] = useState<number | null>(null)
  const stmt = useSalonQuery<{ rows: StatementRow[] }>('commissionStatement', range, !!range.from && !!range.to && range.from <= range.to)
  const rules = useSalonQuery<{ rules: Rule[] }>('commissionRules')
  const [q1, setQ1] = useState('')
  const [f1, setF1] = useState('')
  const [sort1, setSort1] = useState<{ by: keyof StatementRow; dir: 'asc' | 'desc' }>({ by: 'commission', dir: 'desc' })
  const [pg1, setPg1] = useState(1)
  const [q2, setQ2] = useState('')
  const [f2, setF2] = useState('current')
  const [pg2, setPg2] = useState(1)
  const has = (n: string, q: string) => !q || String(n || '').toLowerCase().includes(q.toLowerCase())

  const rows1 = useMemo(
    () =>
      [...(stmt.data?.rows ?? [])]
        .sort((a, b) => {
          const k = sort1.by
          const v = k === 'staff' ? String(a.staff).localeCompare(String(b.staff)) : (Number(a[k]) || 0) - (Number(b[k]) || 0)
          return sort1.dir === 'asc' ? v : -v
        })
        .filter((r) => has(r.staff, q1) && (!f1 || (f1 === 'earned' && r.commission > 0) || (f1 === 'zero' && !(r.commission > 0)))),
    [stmt.data, sort1, q1, f1],
  )
  const m1 = usePaged(rows1, 25, pg1)
  const sum1 = rows1.reduce((a, r) => ({ services: a.services + r.services, basis: a.basis + r.basis, commission: a.commission + r.commission }), { services: 0, basis: 0, commission: 0 })
  const rateState = (r: Rule) => (!r.active ? 'replaced' : !r.to ? 'current' : 'past')
  const rows2 = (rules.data?.rules ?? []).filter((r) => has(r.staff, q2) && (!f2 || rateState(r) === f2))
  const m2 = usePaged(rows2, 25, pg2)
  const preset = PRESETS.find((p) => p[2] === range.from && p[3] === range.to)
  const setFrom = (v: string) => setRange((r) => ({ from: v, to: r.to && v > r.to ? v : r.to }))
  const setTo = (v: string) => setRange((r) => ({ from: r.from && v < r.from ? v : r.from, to: v }))
  const th1 = (label: string, by: keyof StatementRow, right?: boolean) => (
    <th className={right ? THR : TH} aria-sort={sort1.by === by ? (sort1.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => setSort1((s) => ({ by, dir: s.by === by && s.dir === 'desc' ? 'asc' : 'desc' }))} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text">
        {label}
        {sort1.by === by ? (sort1.dir === 'asc' ? '▲' : '▼') : ''}
      </button>
    </th>
  )
  const chip = (on: boolean) => `inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`
  const search = (value: string, set: (v: string) => void, pg: (n: number) => void, label: string) => (
    <label className="relative w-64">
      <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
      <input type="search" placeholder="Search staff…" aria-label={label} value={value} onChange={(e) => { set(e.target.value); pg(1) }} className={`${SALON_INPUT} w-full pl-9`} />
    </label>
  )

  return (
    <div className="space-y-4">
      <Panel
        title="Commission statement"
        action={
          <button type="button" className={SALON_BTN} disabled={!rows1.length} onClick={() => downloadCsv(`salon-commissions-${range.from}-${range.to}.csv`, ['Staff', 'Services', 'Sales', 'Rate %', 'Commission'], rows1.map((r) => [r.staff, r.services, r.basis, r.percent, r.commission]))}>
            <Download size={14} /> Export CSV
          </button>
        }
      >
        <p className="px-4 pt-3 text-sm text-text-muted">
          Completed services with a staff member · {fmtD(range.from)} – {fmtD(range.to)}
        </p>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4" aria-live="polite">
          {[
            ['Total commission', `K${money(sum1.commission)}`],
            ['Sales counted', `K${money(sum1.basis)}`],
            ['Services', String(sum1.services)],
            ['Staff', String(rows1.length)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl border border-border p-3">
              <div className="text-xs text-text-muted">{l}</div>
              <div className="text-lg font-bold text-text!">{v}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-border p-4">
          <div className="inline-flex overflow-hidden rounded-lg border border-border" role="group" aria-label="Period">
            {PRESETS.map((p) => (
              <button key={p[0]} type="button" aria-pressed={preset === p} onClick={() => setRange({ from: p[2], to: p[3] })} className={`px-3 py-2 text-sm font-medium ${preset === p ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                {p[1]}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-text-muted">
            From <input type="date" max={range.to || undefined} value={range.from} onChange={(e) => setFrom(e.target.value)} className={SALON_INPUT} />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-text-muted">
            To <input type="date" min={range.from || undefined} value={range.to} onChange={(e) => setTo(e.target.value)} className={SALON_INPUT} />
          </label>
          {search(q1, setQ1, setPg1, 'Search staff in statement')}
          <div role="group" aria-label="Show" className="flex gap-2">
            {(
              [
                ['', 'All'],
                ['earned', 'Earned commission'],
                ['zero', 'No commission'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" className={chip(f1 === v)} aria-pressed={f1 === v} onClick={() => { setF1(v); setPg1(1) }}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className={`overflow-x-auto ${stmt.isFetching && stmt.data ? 'opacity-60' : ''}`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                {th1('Staff', 'staff')}
                {th1('Services', 'services', true)}
                {th1('Sales', 'basis', true)}
                <th className={THR}>Rate</th>
                {th1('Commission', 'commission', true)}
                <th className={TH}>
                  <span className="sr-only">History</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {stmt.isError ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big="Couldn't load the statement" text={stmt.error instanceof Error ? stmt.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !stmt.data ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big="Loading…" />
                  </td>
                </tr>
              ) : !m1.slice.length ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big={stmt.data.rows.length ? 'No staff match the filter.' : 'No completed services with a staff member in this period.'} />
                  </td>
                </tr>
              ) : (
                m1.slice.map((r) => (
                  <tr key={r.staff_id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <b>{r.staff}</b>
                    </td>
                    <td className={TDR}>{r.services}</td>
                    <td className={TDR}>K{money(r.basis)}</td>
                    <td className={TDR}>
                      <span className={TAG}>{r.percent}%</span>
                    </td>
                    <td className={TDR}>
                      <b>K{money(r.commission)}</b>
                    </td>
                    <td className={TDR}>
                      <button type="button" className={`${SALON_BTN} !px-2.5 !py-1 text-xs`} onClick={() => setHist(r.staff_id)} aria-label={`Commission history for ${r.staff}`}>
                        <Clock size={12} /> History
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows1.length > 0 && (
              <tfoot>
                <tr className="border-t border-border">
                  <th className={TH}>Total{stmt.data && rows1.length !== stmt.data.rows.length ? ' (filtered)' : ''}</th>
                  <th className={THR}>{sum1.services}</th>
                  <th className={THR}>K{money(sum1.basis)}</th>
                  <th />
                  <th className={THR}>K{money(sum1.commission)}</th>
                  <th />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <SalonPager page={m1.page} pages={m1.pages} limit={25} total={m1.total} onPage={setPg1} />
      </Panel>

      <Panel title="Commission rates">
        <p className="px-4 pt-3 text-sm text-text-muted">A new rate applies from its start date onwards; any earlier rate stops the day before, so earlier months keep it.</p>
        <div className="flex flex-wrap items-center gap-3 p-4">
          {search(q2, setQ2, setPg2, 'Search staff in rates')}
          <div role="group" aria-label="Rate status" className="flex gap-2">
            {(
              [
                ['current', 'Current'],
                ['past', 'Past'],
                ['replaced', 'Replaced'],
                ['', 'All'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" className={chip(f2 === v)} aria-pressed={f2 === v} onClick={() => { setF2(v); setPg2(1) }}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Staff</th>
                <th className={THR}>Rate</th>
                <th className={TH}>Valid</th>
                <th className={TH}>Version</th>
                <th className={TH}>Status</th>
                <th className={TH}>
                  <span className="sr-only">History</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {!rules.data ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big={rules.isError ? "Couldn't load the rates" : 'Loading…'} />
                  </td>
                </tr>
              ) : !m2.slice.length ? (
                <tr>
                  <td colSpan={6}>
                    <Empty big={rules.data.rules.length ? 'No rates match the filter.' : 'No rates yet — commission is 0% until you add one.'} />
                  </td>
                </tr>
              ) : (
                m2.slice.map((r) => {
                  const st = rateState(r)
                  return (
                    <tr key={r.id} className={`border-b border-border last:border-0 ${st === 'replaced' ? 'opacity-60' : ''}`}>
                      <td className={TD}>
                        <b>{r.staff}</b>
                      </td>
                      <td className={TDR}>
                        <b>{r.percent}%</b>
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {fmtD(r.from)} <span className="text-text-muted">→</span> {r.to ? fmtD(r.to) : <span className="text-text-muted">now</span>}
                      </td>
                      <td className={`${TD} text-text-muted`}>v{r.version}</td>
                      <td className={TD}>{st === 'current' ? <span className="rounded-full bg-success-bg px-2 py-0.5 text-xs text-success-fg">Current</span> : <span className={TAG}>{st === 'past' ? 'Past' : 'Replaced'}</span>}</td>
                      <td className={TDR}>
                        {r.staff_id ? (
                          <button type="button" className={`${SALON_BTN} !px-2.5 !py-1 text-xs`} onClick={() => setHist(r.staff_id!)} aria-label={`Commission history for ${r.staff}`}>
                            <Clock size={12} /> History
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        <SalonPager page={m2.page} pages={m2.pages} limit={25} total={m2.total} onPage={setPg2} />
        <p className="border-t border-border px-4 py-3 text-xs text-text-muted">Rates cannot start inside a month already marked as paid on Payroll.</p>
      </Panel>
      {hist != null && <HistoryModal staffId={hist} onClose={() => setHist(null)} />}
    </div>
  )
}
