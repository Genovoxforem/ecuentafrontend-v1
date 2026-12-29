import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { ChartLine, LoaderCircle, FileSpreadsheet, Printer, BedDouble, Gem, HandCoins } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card, ICON_STYLES, type IconColor } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { useHotelReportsSummary, useHotelLedger, useHotelNightAudit, useHotelToken, type LedgerType, type HotelLedgerRow } from '../hotel.queries'

// Live app.php #reports: 10 ledger tabs (reptabs), "Filter rows…" over every field, "N of M shown", 25 rows a page.
const TABS: { key: LedgerType; label: string }[] = [
  { key: 'history', label: 'Room history' },
  { key: 'cancelled', label: 'Cancelled / no-show' },
  { key: 'groups', label: 'Group bookings' },
  { key: 'cleaning', label: 'Cleaning log' },
  { key: 'nationality', label: 'Nationality' },
  { key: 'activity', label: 'Activity log' },
  { key: 'police', label: 'Foreign guests' },
  { key: 'commission', label: 'Service Charge' },
  { key: 'service', label: 'Service Reservations' },
  { key: 'advance', label: 'Advance Payments' },
]
const PAGE_SIZE = 25
const BASE_CURRENCY = 'ZMW'

type Tone = 'info' | 'ok' | 'mut' | 'warn'
const TONE: Record<Tone, string> = {
  info: 'bg-info-bg text-info-fg',
  ok: 'bg-success-bg text-success-fg',
  mut: 'bg-neutral-bg text-neutral-fg',
  warn: 'bg-warning-bg text-warning-fg',
}
function Tag({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${TONE[tone]}`}>{children}</span>
}
const STAY: Record<string, [Tone, string]> = {
  booked: ['info', 'Booked'], checkin: ['ok', 'In-house'], checkout: ['mut', 'Departed'],
  cancelled: ['warn', 'Cancelled'], noshow: ['warn', 'No-show'], pending: ['info', 'Pending'],
}
const SERVICE_STATE: Record<string, [Tone, string]> = {
  booked: ['info', 'Reserved'], checkin: ['ok', 'In progress'], checkout: ['mut', 'Completed'],
  cancelled: ['warn', 'Cancelled'], noshow: ['warn', 'No-show'],
}
const PAY: Record<string, [Tone, string]> = { UNPAID: ['warn', 'Unpaid'], 'PARTIALLY PAID': ['info', 'Partially paid'], PAID: ['ok', 'Paid'] }
const ACTIVITY: Record<string, Tone> = { Booking: 'info', Invoice: 'mut', Payment: 'ok', Maintenance: 'warn' }

function mapTag(map: Record<string, [Tone, string]>, v: string | undefined, empty = '') {
  const m = v ? map[v] : undefined
  return m ? <Tag tone={m[0]}>{m[1]}</Tag> : <Tag tone="mut">{v || empty}</Tag>
}
const F = (v: unknown) => (Number(v) || 0).toLocaleString() // live app.php F()
const isForeign = (r: HotelLedgerRow) => !!r.currency_code && r.currency_code !== BASE_CURRENCY

function GuestCell({ r }: { r: HotelLedgerRow }) {
  if (!r.cid) return <>{r.guest || '—'}</>
  return (
    <Link to={ROUTES.customerDetail.replace(':id', r.cid)} className="text-brand hover:underline">
      {r.guest || '—'}
    </Link>
  )
}
function InvoiceLink({ id, label }: { id?: string; label?: string }) {
  if (!id) return <>{label || '—'}</>
  return (
    <Link to={ROUTES.invoiceDetail.replace(':id', id)} className="text-brand hover:underline">
      {label || 'View'}
    </Link>
  )
}

const TH = 'font-medium px-2 py-2'
const THR = 'font-medium px-2 py-2 text-right'
const TD = 'px-2 py-2 text-text-muted'
const TDR = 'px-2 py-2 text-text-muted text-right tabular-nums'
const TDB = 'px-2 py-2 font-semibold text-text!'

function LedgerTable({ type, rows }: { type: LedgerType; rows: HotelLedgerRow[] }) {
  let head: React.ReactNode
  let body: React.ReactNode
  if (type === 'history') {
    head = <><th className={TH}>Booking</th><th className={TH}>Guest</th><th className={TH}>Suites</th><th className={TH}>Check-in</th><th className={TH}>Check-out</th><th className={TH}>Status</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={TDB}>{r.num}</td><td className={TD}>{r.guest || '—'}</td><td className={TD}>{r.rooms || '—'}</td>
        <td className={TD}>{r.ci}{r.aci && <div className="text-[11px] text-text-faint">in {r.aci}</div>}</td>
        <td className={TD}>{r.co}{r.aco && <div className="text-[11px] text-text-faint">out {r.aco}</div>}</td>
        <td className={TD}>{mapTag(STAY, r.status)}</td>
      </tr>
    ))
  } else if (type === 'cancelled') {
    head = <><th className={TH}>Booking</th><th className={TH}>Guest</th><th className={TH}>Check-in</th><th className={TH}>Check-out</th><th className={TH}>Status</th></>
    body = rows.map((r, i) => (
      <tr key={i}><td className={TDB}>{r.num}</td><td className={TD}>{r.guest || '—'}</td><td className={TD}>{r.ci}</td><td className={TD}>{r.co}</td><td className={TD}>{mapTag(STAY, r.status)}</td></tr>
    ))
  } else if (type === 'groups') {
    head = <><th className={TH}>Booking</th><th className={TH}>Guest</th><th className={TH}>Suites</th><th className={TH}>Dates</th><th className={TH}>Status</th><th className={THR}>Value</th></>
    body = rows.map((r, i) => (
      <tr key={i}><td className={TDB}>{r.num}</td><td className={TD}>{r.guest || '—'}</td><td className={TD}>{r.rooms}</td><td className={TD}>{r.ci}→{r.co}</td><td className={TD}>{mapTag(STAY, r.status)}</td><td className={TDR}>K{F(r.total)}</td></tr>
    ))
  } else if (type === 'nationality') {
    head = <><th className={TH}>Nationality</th><th className={THR}>Guests</th><th className={THR}>Bookings</th></>
    body = rows.map((r, i) => (
      <tr key={i}><td className={TD}>{r.country || 'Unknown'}</td><td className={TDR}>{r.guests}</td><td className={TDR}>{r.bookings}</td></tr>
    ))
  } else if (type === 'activity') {
    head = <><th className={TH}>When</th><th className={TH}>Action</th><th className={TH}>Reference</th><th className={TH}>User</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={`${TD} whitespace-nowrap`}>{r.tsf}</td>
        <td className={TD}>{r.typ && ACTIVITY[r.typ] ? <Tag tone={ACTIVITY[r.typ]}>{r.typ}</Tag> : r.typ}</td>
        <td className={TD}>{r.ref || '—'}</td><td className={TD}>{r.who || 'System'}</td>
      </tr>
    ))
  } else if (type === 'police') {
    head = <><th className={TH}>Booking</th><th className={TH}>Guest</th><th className={TH}>Nationality</th><th className={TH}>Passport / ID</th><th className={TH}>Room</th><th className={TH}>Check-in</th><th className={TH}>Check-out</th><th className={TH}>From</th><th className={TH}>Purpose</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={TDB}>{r.num}</td><td className={TD}>{r.guest || '—'}</td><td className={TD}>{r.country || '—'}{r.ccode ? ` (${r.ccode})` : ''}</td>
        <td className={TD}>{r.idno || '—'}</td><td className={TD}>{r.rooms || '—'}</td><td className={TD}>{r.ci}</td><td className={TD}>{r.co}</td>
        <td className={TD}>{r.arrival || '—'}</td><td className={TD}>{r.purpose || '—'}</td>
      </tr>
    ))
  } else if (type === 'service') {
    head = <><th className={TH}>Ref</th><th className={TH}>Guest</th><th className={TH}>Service</th><th className={TH}>Date</th><th className={TH}>Time</th><th className={THR}>Guests</th><th className={THR}>Total</th><th className={THR}>Paid</th><th className={THR}>Outstanding</th><th className={TH}>Currency</th><th className={TH}>Payment</th><th className={TH}>Status</th><th className={TH}>Invoice</th><th className={TH}>Created By</th><th className={TH}>Created</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={TDB}>{r.num}</td><td className={TD}><GuestCell r={r} /></td><td className={TD}>{r.stype || '—'}</td>
        <td className={TD}>{r.svcdate}</td><td className={TD}>{r.svctime}</td><td className={TDR}>{r.guests || '—'}</td>
        <td className={TDR}>{isForeign(r) ? `${r.currency_code} ${F(r.foreign_total)}` : `K${F(r.total)}`}</td>
        <td className={TDR}>K{F(r.paid)}</td><td className={TDR}>K{F(r.outstanding)}</td><td className={TD}>{r.currency_code || BASE_CURRENCY}</td>
        <td className={TD}>{mapTag(PAY, r.payment_status)}</td><td className={TD}>{mapTag(SERVICE_STATE, r.status)}</td>
        <td className={TD}><InvoiceLink id={r.invoice_id} label={r.invoice_ref} /></td>
        <td className={TD}>{r.created_by || '—'}</td><td className={`${TD} whitespace-nowrap`}>{r.created_at || '—'}</td>
      </tr>
    ))
  } else if (type === 'advance') {
    head = <><th className={TH}>Reference</th><th className={TH}>Type</th><th className={TH}>Guest</th><th className={TH}>Date</th><th className={THR}>Total</th><th className={THR}>Paid</th><th className={THR}>Outstanding</th><th className={TH}>Payment</th><th className={TH}>Last Payment</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={TDB}>{r.num}</td>
        <td className={TD}>
          {r.rtype === 'SERVICE_ONLY'
            ? <span className="text-[11px] px-2 py-0.5 rounded-full text-white bg-[#8a5a2e]">Service Only</span>
            : <span className="text-[11px] px-2 py-0.5 rounded-full text-white bg-[#1f4d3f]">Room</span>}
        </td>
        <td className={TD}><GuestCell r={r} /></td><td className={TD}>{r.reldate}</td>
        <td className={TDR}>{isForeign(r) ? `${r.currency_code} ${F(r.foreign_total)} (K${F(r.total)})` : `K${F(r.total)}`}</td>
        <td className={TDR}>K{F(r.paid)}</td><td className={TDR}>K{F(r.outstanding)}</td>
        <td className={TD}>{mapTag(PAY, r.payment_status)}</td><td className={`${TD} whitespace-nowrap`}>{r.lastpay || '—'}</td>
      </tr>
    ))
  } else if (type === 'commission') {
    head = <><th className={TH}>Invoice</th><th className={TH}>Employee</th><th className={TH}>Booking</th><th className={TH}>Date</th><th className={THR}>Rate</th><th className={THR}>Commission</th><th className={THR}>Paid</th><th className={THR}>Outstanding</th><th className={TH}>Status</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={TD}><InvoiceLink id={r.invoice_id} label={r.invoice} /></td><td className={TD}>{r.employee || '—'}</td>
        <td className={TD}>{r.booking || '—'}</td><td className={TD}>{r.dt || '—'}</td><td className={TDR}>{Number(r.perc) || 0}%</td>
        <td className={TDR}>K{F(r.amount)}</td><td className={TDR}>K{F(r.paid_amount)}</td><td className={TDR}>K{F(r.outstanding_amount)}</td>
        <td className={TD}>{mapTag(PAY, r.payment_status, '—')}</td>
      </tr>
    ))
  } else {
    head = <><th className={TH}>Suite</th><th className={TH}>Housekeeper</th><th className={TH}>Assigned</th><th className={TH}>Completed</th><th className={TH}>Status</th></>
    body = rows.map((r, i) => (
      <tr key={i}>
        <td className={TDB}>{r.room || '—'}</td><td className={TD}>{r.hk || '—'}</td><td className={TD}>{r.assigned || '—'}</td><td className={TD}>{r.completed || '—'}</td>
        <td className={TD}>{r.status === 'completed' ? <Tag tone="ok">Completed</Tag> : <Tag tone="warn">Assigned</Tag>}</td>
      </tr>
    ))
  }
  return (
    <table className="w-full text-sm [&_tbody_tr]:border-b [&_tbody_tr]:border-border [&_tbody_tr:last-child]:border-0">
      <thead>
        <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">{head}</tr>
      </thead>
      <tbody>{body}</tbody>
    </table>
  )
}

// Live svcFilterBar(): shown only on the Service Reservations tab; Apply re-reads report&type=service with these values.
interface SvcFilter { from: string; to: string; guest: string; svctype: string; pay: string; res: string }
const EMPTY_SVC: SvcFilter = { from: '', to: '', guest: '', svctype: '', pay: '', res: '' }
function svcQuery(f: SvcFilter) {
  const e = encodeURIComponent
  return `&datefrom=${e(f.from)}&dateto=${e(f.to)}&guest=${e(f.guest)}&svctype=${e(f.svctype)}&paystatus=${e(f.pay)}&resstatus=${e(f.res)}`
}
const INP = 'rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-text!'

function ServiceFilterBar({ value, onApply }: { value: SvcFilter; onApply: (f: SvcFilter) => void }) {
  const [f, setF] = useState(value)
  const set = (k: keyof SvcFilter) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="flex flex-wrap items-end gap-2 border-b border-border pb-3 mb-3">
      <label className="flex flex-col gap-1 text-xs text-text-faint">Date from<input type="date" value={f.from} onChange={set('from')} className={INP} /></label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">Date to<input type="date" value={f.to} onChange={set('to')} className={INP} /></label>
      <label className="flex flex-col gap-1 text-xs text-text-faint flex-1 min-w-[140px]">Guest<input value={f.guest} onChange={set('guest')} placeholder="Guest name" className={INP} /></label>
      <label className="flex flex-col gap-1 text-xs text-text-faint flex-1 min-w-[140px]">Service<input value={f.svctype} onChange={set('svctype')} placeholder="Service type" className={INP} /></label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">
        Payment status
        <select value={f.pay} onChange={set('pay')} className={INP}>
          <option value="">All</option><option value="UNPAID">Unpaid</option><option value="PARTIALLY PAID">Partially paid</option>
          <option value="OUTSTANDING">Outstanding (unpaid+partial)</option><option value="PAID">Paid</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-text-faint">
        Reservation status
        <select value={f.res} onChange={set('res')} className={INP}>
          <option value="">All</option><option value="booked">Reserved</option><option value="checkin">In progress</option>
          <option value="checkout">Completed</option><option value="cancelled">Cancelled</option>
        </select>
      </label>
      <button type="button" onClick={() => onApply(f)} className="rounded-md border border-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover">Apply</button>
    </div>
  )
}

function KpiTile({ label, value, sub, icon: Icon, color }: { label: string; value: string; sub: string; icon: typeof ChartLine; color: IconColor }) {
  return (
    <Card className="!p-4 flex flex-col gap-2">
      <span className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${ICON_STYLES[color]}`}>
        <Icon size={18} />
      </span>
      <p className="text-xs font-semibold text-text-muted">{label}</p>
      <p className="text-xl font-bold text-text!">{value}</p>
      <p className="text-xs text-text-faint">{sub}</p>
    </Card>
  )
}

// Live Reports view: r=reports (KPIs, 7-day occupancy, revenue by source), Night Audit (a=nightaudit) and the
// Operational Ledgers (r=report&type=<tab>). CSV and Print / PDF use the rows on screen, as live does.
export function HotelReports() {
  const { data: token } = useHotelToken()
  const { data: summary, isLoading, isError, error, refetch } = useHotelReportsSummary()
  const [tab, setTab] = useState<LedgerType>('history')
  const [svc, setSvc] = useState<SvcFilter>(EMPTY_SVC)
  const ledger = useHotelLedger(tab, tab === 'service' ? svcQuery(svc) : '')
  const audit = useHotelNightAudit()
  const [auditResult, setAuditResult] = useState<{ date: string; noshows: number } | null>(null)
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const tableRef = useRef<HTMLDivElement>(null)

  const all = useMemo(() => (Array.isArray(ledger.data) ? ledger.data : []), [ledger.data])
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return all
    return all.filter((r) => Object.values(r).some((v) => v != null && String(v).toLowerCase().includes(q)))
  }, [all, filter])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pg = Math.min(Math.max(1, page), totalPages)
  const rows = filtered.slice((pg - 1) * PAGE_SIZE, pg * PAGE_SIZE)
  const tabLabel = TABS.find((t) => t.key === tab)?.label ?? 'Report'

  function pickTab(k: LedgerType) {
    setTab(k)
    setFilter('')
    setPage(1)
  }

  function exportCsv() {
    const table = tableRef.current?.querySelector('table')
    if (!table) return window.alert('Open a report first')
    const csv = [...table.querySelectorAll('tr')]
      .map((tr) =>
        [...tr.querySelectorAll('th,td')]
          .map((td) => {
            let s = ((td as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim()
            if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"'
            return s
          })
          .join(','),
      )
      .join('\r\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `report-${tab}-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(a)
    a.click()
    setTimeout(() => {
      URL.revokeObjectURL(a.href)
      a.remove()
    }, 500)
  }

  function printReport() {
    const table = tableRef.current?.querySelector('table')
    if (!table) return window.alert('Open a report first')
    const w = window.open('', '_blank')
    if (!w) return window.alert('Allow pop-ups to print')
    w.document.write(
      `<html><head><title>${tabLabel}</title><style>body{font-family:Georgia,serif;padding:30px;color:#1c1812}h1{font-size:20px;margin:0 0 2px}.sub{color:#888;font-size:12px;margin-bottom:18px}table{width:100%;border-collapse:collapse;font-size:12px;font-family:Arial,Helvetica,sans-serif}th,td{border:1px solid #ddd;padding:7px 9px;text-align:left}thead th{background:#f3ecdd}</style></head><body><h1>${tabLabel}</h1><div class="sub">Generated ${new Date().toLocaleString()}</div>${table.outerHTML}</body></html>`,
    )
    w.document.close()
    setTimeout(() => {
      w.focus()
      w.print()
    }, 350)
  }

  const totalSourceRevenue = (summary?.sources ?? []).reduce((s, x) => s + (Number(x.v) || 0), 0) || 1

  return (
    <div className="space-y-4 flex-1 min-h-0 flex flex-col">
      {isLoading && <LegacyLoadingCard label="Loading reports…" />}
      {isError && <LegacyErrorCard title="Couldn't load reports" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      {summary && (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <KpiTile label="Occupancy" value={`${summary.occupancy}%`} sub="today" icon={BedDouble} color="blue" />
            <KpiTile label="ADR" value={`K${F(summary.adr)}`} sub="average rate" icon={Gem} color="violet" />
            <KpiTile label="RevPAR" value={`K${F(summary.revpar)}`} sub="per available room" icon={ChartLine} color="green" />
            <KpiTile label="In-house revenue" value={`K${F(summary.revenue)}`} sub={`${summary.noshows} no-shows pending`} icon={HandCoins} color="amber" />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card className="!h-auto">
              <h3 className="font-semibold text-text! mb-3">Occupancy — last 7 days</h3>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={summary.trend} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                  <XAxis dataKey="d" stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} unit="%" />
                  <Tooltip />
                  <Line type="monotone" dataKey="occ" name="Occupancy" stroke="var(--color-chart-1)" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </Card>
            <Card className="!h-auto">
              <h3 className="font-semibold text-text! mb-3">Revenue by Source</h3>
              {summary.sources.length === 0 ? (
                <p className="text-sm text-text-faint italic py-8 text-center">No revenue yet.</p>
              ) : (
                <div className="space-y-3">
                  {summary.sources.map((s) => {
                    const pct = Math.round(((Number(s.v) || 0) / totalSourceRevenue) * 100)
                    return (
                      <div key={s.src}>
                        <div className="flex justify-between text-sm mb-1">
                          <span className="text-text-muted">{s.src || 'Other'}</span>
                          <span className="font-semibold text-text!">{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-neutral-bg overflow-hidden">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>

          <Card className="!h-auto flex items-center gap-4">
            <div>
              <h3 className="font-semibold text-text!">Night Audit</h3>
              <p className="text-xs text-text-faint">
                {auditResult ? `Closed ${auditResult.date} · ${auditResult.noshows} no-shows processed` : `End-of-day close · processes no-shows · ${summary.noshows} pending`}
              </p>
            </div>
            <button
              type="button"
              disabled={!token || audit.isPending}
              onClick={() =>
                token &&
                audit.mutate(
                  { token },
                  { onSuccess: (res) => setAuditResult({ date: String(res.date ?? ''), noshows: Number(res.noshows ?? 0) }) },
                )
              }
              className="ml-auto flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {audit.isPending && <LoaderCircle size={13} className="animate-spin" />} Run night audit
            </button>
          </Card>

          <Card className="flex-1 min-h-0">
            <h3 className="font-semibold text-text! mb-3">Operational Ledgers</h3>
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex gap-1 flex-wrap">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => pickTab(t.key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${tab === t.key ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={exportCsv} className="flex items-center gap-1 text-xs text-text-muted hover:text-text px-2 py-1 rounded-md hover:bg-surface-hover">
                  <FileSpreadsheet size={13} /> CSV
                </button>
                <button type="button" onClick={printReport} className="flex items-center gap-1 text-xs text-text-muted hover:text-text px-2 py-1 rounded-md hover:bg-surface-hover">
                  <Printer size={13} /> Print / PDF
                </button>
              </div>
            </div>

            {tab === 'service' && (
              <ServiceFilterBar
                value={svc}
                onApply={(f) => {
                  setSvc(f)
                  setPage(1)
                }}
              />
            )}

            <div className="flex items-center gap-2.5 flex-wrap mb-2.5">
              <input
                type="text"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value)
                  setPage(1)
                }}
                placeholder="Filter rows…"
                className={`${INP} min-w-[200px]`}
              />
              {ledger.data && <span className="text-xs text-text-faint">{filtered.length} of {all.length} shown</span>}
            </div>

            {ledger.isLoading && <p className="text-sm text-text-faint py-4 text-center">Loading…</p>}
            {ledger.isError && <p className="text-sm text-danger-fg py-4 text-center">{ledger.error instanceof Error ? ledger.error.message : 'Could not load this report.'}</p>}
            {ledger.data &&
              (rows.length === 0 ? (
                <p className="text-sm text-text-faint italic py-6 text-center">{all.length ? 'No records match your filter.' : 'No records.'}</p>
              ) : (
                <>
                  <div ref={tableRef} className="flex-1 min-h-0 overflow-auto no-scrollbar">
                    <LedgerTable type={tab} rows={rows} />
                  </div>
                  <div className="flex items-center justify-end gap-2.5 pt-2.5 text-xs text-text-faint">
                    <span>Page {pg} of {totalPages} · {filtered.length} rows</span>
                    <button type="button" disabled={pg <= 1} onClick={() => setPage(pg - 1)} className="rounded-md border border-border px-2 py-1 text-text-muted disabled:opacity-40">« Prev</button>
                    <button type="button" disabled={pg >= totalPages} onClick={() => setPage(pg + 1)} className="rounded-md border border-border px-2 py-1 text-text-muted disabled:opacity-40">Next »</button>
                  </div>
                </>
              ))}
          </Card>
        </>
      )}
    </div>
  )
}
