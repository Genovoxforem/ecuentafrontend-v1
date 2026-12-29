import { useState, type ReactNode } from 'react'
import { Download } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, TD, TDR, TH, THR, Tag, downloadCsv, money } from './SalonUi'

// Salon & Spa > Reports > Cash closings (classic CashClosings, action=cashReport): every drawer opening of a period - who opened and closed it, the cash expected and counted,
// the difference, the other payment methods, receipts not given and payments not yet in the bank. Read-only here: the per-closing "Sales" window (action=cashSession) is not wired yet.
interface Method {
  expected: number
  counted: number | null
  variance: number | null
}
interface Session {
  id: number
  branch: string
  state: string
  opened_at: string
  opened_by?: string
  closed_at: string | null
  closed_by?: string
  float: number
  expected: number
  counted: number | null
  variance: number | null
  methods: Record<string, Method>
  note?: string
  unreceipted_at_close: number | null
  unreceipted_now: number
  bills: number
  took: number
  approvals: Array<{ by: string; what: string }>
  has_diff: boolean
  not_in_bank: number
  not_in_bank_n: number
}
interface CashReport {
  sessions: Session[]
  summary: { sessions: number; open: number; diff_sessions: number; diff_total: number; missing_receipts: number; voids: number; takings: number; not_in_bank: number }
}

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const addDays = (ds: string, n: number) => {
  const d = new Date(`${ds}T00:00:00`)
  d.setDate(d.getDate() + n)
  return ymd(d)
}
// Drawer times are UTC; show them on this device's clock.
const at = (v: string | null | undefined) => {
  if (!v) return null
  const d = new Date(String(v).replace(' ', 'T') + 'Z')
  return isNaN(d.getTime()) ? null : d
}
const shortDay = (v: string) => {
  const d = at(v)
  if (!d) return ''
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' as const } : {}) })
}
const time = (v: string | null | undefined) => {
  const d = at(v)
  return d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '—'
}
const when = (v: string | null | undefined) => {
  const d = at(v)
  return d ? `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '—'
}
const daysApart = (a: string, b: string) => {
  const x = at(a)
  const y = at(b)
  if (!x || !y) return 0
  return Math.round((new Date(y.getFullYear(), y.getMonth(), y.getDate()).getTime() - new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()) / 86_400_000)
}
const METHODS: Array<[string, string]> = [['cash', 'Cash'], ['airtel', 'Airtel'], ['mtn', 'MTN'], ['card', 'Card'], ['other', 'Other']]

function Diff({ v }: { v: number | null }) {
  if (v == null) return <span className="text-text-muted">—</span>
  if (Math.abs(v) < 0.005) return <Tag tone="ok">0.00</Tag>
  return <Tag tone={v < 0 ? 'bad' : 'warn'}>{`${v < 0 ? 'Short' : 'Over'} ${money(Math.abs(v))}`}</Tag>
}

export function SalonCashClosings({ tabs }: { tabs?: ReactNode }) {
  const today = ymd(new Date())
  const [range, setRange] = useState({ from: addDays(today, -6), to: today, preset: '7d' })
  const [only, setOnly] = useState(false)
  const valid = !!range.from && !!range.to && range.from <= range.to
  const q = useSalonQuery<CashReport>('cashReport', { from: range.from, to: range.to, only: only ? 'issues' : '' }, valid)
  const d = q.data
  const sm = d?.summary
  const presets: Array<[string, string, number]> = [['today', 'Today', 1], ['7d', '7 days', 7], ['30d', '30 days', 30], ['90d', '90 days', 90]]
  const dayCount: Record<string, number> = {}
  const dayIndex: Record<number, number> = {}
  if (d) {
    ;[...d.sessions].sort((a, b) => String(a.opened_at).localeCompare(String(b.opened_at))).forEach((s) => {
      const k = shortDay(s.opened_at)
      dayCount[k] = (dayCount[k] || 0) + 1
      dayIndex[s.id] = dayCount[k]
    })
  }
  const exportCsv = () =>
    d &&
    downloadCsv(
      `cash-closings-${range.from}-${range.to}.csv`,
      ['Day', 'Opened', 'Opened by', 'Closed', 'Closed by', 'Float', 'Cash expected', 'Cash counted', 'Cash difference', 'Taken', 'Sales', 'No receipt now', 'Not in bank', 'Approved by', 'Note'],
      d.sessions.map((s) => [shortDay(s.opened_at), when(s.opened_at), s.opened_by ?? '', s.closed_at ? when(s.closed_at) : 'open', s.closed_by ?? '', s.float, s.expected, s.counted ?? '', s.variance ?? '', s.took, s.bills, s.unreceipted_now, s.not_in_bank || 0, s.approvals.map((a) => `${a.by} (${a.what})`).join('; '), s.note ?? '']),
    )
  return (
    <div className="space-y-4">
      <div className="sticky -top-6 z-20 -mx-6 -mt-6 flex flex-wrap items-center gap-3 border-b border-border bg-surface px-6 py-3">
        {tabs}
        <div className="inline-flex overflow-hidden rounded-lg border border-border">
          {presets.map(([k, l, n]) => (
            <button key={k} type="button" onClick={() => setRange({ from: addDays(today, -(n - 1)), to: today, preset: k })} className={`px-3 py-2 text-sm font-medium ${range.preset === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
              {l}
            </button>
          ))}
        </div>
        <input type="date" aria-label="From" className={`${SALON_INPUT} w-40`} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value, preset: '' })} />
        <span className="text-sm text-text-muted">to</span>
        <input type="date" aria-label="To" className={`${SALON_INPUT} w-40`} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value, preset: '' })} />
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Only closings with a problem
        </label>
        <span className="flex-1" />
        <button type="button" className={SALON_BTN} disabled={!d || !d.sessions.length} onClick={exportCsv}>
          <Download size={14} /> Export
        </button>
      </div>
      {sm && (
        <div role="status" className="flex flex-wrap gap-2">
          <Tag>{`${sm.sessions} closing${sm.sessions === 1 ? '' : 's'}${sm.open ? ` · ${sm.open} still open` : ''}`}</Tag>
          <Tag>{`Taken K${money(sm.takings)}`}</Tag>
          <Tag tone={sm.diff_sessions ? 'bad' : 'muted'}>{`${sm.diff_sessions} with a difference${sm.diff_total ? ` · cash ${sm.diff_total < 0 ? 'short K' : 'over K'}${money(Math.abs(sm.diff_total))}` : ''}`}</Tag>
          <Tag tone={sm.missing_receipts ? 'bad' : 'muted'}>{`${sm.missing_receipts} sale${sm.missing_receipts === 1 ? '' : 's'} without a receipt`}</Tag>
          <Tag tone={sm.not_in_bank ? 'bad' : 'muted'}>{sm.not_in_bank ? `K${money(sm.not_in_bank)} not in the bank yet` : 'All payments in the bank'}</Tag>
        </div>
      )}
      <Panel title="Drawer closings">
        {q.isError ? (
          <Empty big="Couldn't load the closings" text={q.error instanceof Error ? q.error.message : undefined} />
        ) : !d ? (
          <Empty big="Loading…" />
        ) : !d.sessions.length ? (
          <Empty big="No drawer was opened in these days." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                <th className={TH}>Day</th>
                <th className={TH}>Opened</th>
                <th className={TH}>Closed</th>
                <th className={THR}>Cash expected</th>
                <th className={THR}>Counted</th>
                <th className={TH}>Difference</th>
                <th className={TH}>Other methods</th>
                <th className={TH}>Receipts</th>
                <th className={TH}>In the bank</th>
              </tr>
            </thead>
            <tbody>
              {d.sessions.flatMap((s) => {
                const gap = s.closed_at ? daysApart(s.opened_at, s.closed_at) : 0
                const openGap = !s.closed_at ? daysApart(s.opened_at, new Date().toISOString().slice(0, 19).replace('T', ' ')) : 0
                const dc = dayCount[shortDay(s.opened_at)]
                const row = (
                  <tr key={s.id} className={`border-b border-border ${s.has_diff || s.unreceipted_now ? 'bg-danger-bg/40' : ''}`}>
                    <td className={TD}>
                      <b>{shortDay(s.opened_at)}</b>
                      {dc > 1 && <span className="block text-xs text-text-muted">{`Opening ${dayIndex[s.id]} of ${dc} that day`}</span>}
                      {s.state === 'OPEN' && <Tag tone="warn">Open</Tag>}
                      {s.state === 'MERGED' && <Tag title="Joined into the next opening">Merged</Tag>}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {time(s.opened_at)}
                      <span className="block text-xs text-text-muted">{s.opened_by || '—'}</span>
                      <span className="block text-xs text-text-muted">{`Float K${money(s.float)}`}</span>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {s.closed_at ? (
                        <>
                          {gap > 0 ? `${shortDay(s.closed_at)} · ` : ''}
                          {time(s.closed_at)}
                          <span className="block text-xs text-text-muted">{s.closed_by || '—'}</span>
                          {gap > 0 && <Tag tone="warn">{gap === 1 ? 'Closed the next day' : `Closed ${gap} days later`}</Tag>}
                        </>
                      ) : (
                        <>
                          <span className="text-text-muted">Still open</span>
                          {openGap > 0 && <Tag>{`Open since ${shortDay(s.opened_at)}`}</Tag>}
                        </>
                      )}
                    </td>
                    <td className={TDR}>{money(s.expected)}</td>
                    <td className={TDR}>{s.counted == null ? '—' : money(s.counted)}</td>
                    <td className={TD}>
                      <Diff v={s.variance} />
                      {s.approvals.length > 0 && <span className="block text-xs text-text-muted">{`Allowed by ${s.approvals.map((a) => a.by).join(', ')}`}</span>}
                    </td>
                    <td className={TD}>
                      {METHODS.filter(([m]) => m !== 'cash' && s.methods[m] && (s.methods[m].expected || s.methods[m].counted != null)).map(([m, l]) => (
                        <div key={m}>
                          {l} {money(s.methods[m].expected)}
                          {s.methods[m].counted != null && (
                            <>
                              {' · counted '}
                              {money(s.methods[m].counted as number)} <Diff v={s.methods[m].variance} />
                            </>
                          )}
                        </div>
                      ))}
                    </td>
                    <td className={TD}>
                      {s.unreceipted_now ? <Tag tone="bad">{`${s.unreceipted_now} missing`}</Tag> : <Tag tone="ok">All given</Tag>}
                      {!!s.unreceipted_at_close && <span className="block text-xs text-text-muted">{`${s.unreceipted_at_close} missing at closing`}</span>}
                    </td>
                    <td className={TD}>
                      {s.not_in_bank ? (
                        <>
                          <Tag tone="warn">{`K${money(s.not_in_bank)} not yet`}</Tag>
                          <span className="block text-xs text-text-muted">{`${s.not_in_bank_n} payment${s.not_in_bank_n === 1 ? '' : 's'} waiting for the invoice`}</span>
                        </>
                      ) : s.took ? (
                        <Tag tone="ok">All in</Tag>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                  </tr>
                )
                return s.note
                  ? [
                      row,
                      <tr key={`${s.id}n`} className="border-b border-border">
                        <td colSpan={9} className={`${TD} text-text-muted`}>
                          Note: {String(s.note).replace(/^\[merged into drawer \d+ - branches removed\]$/, 'Joined into the next opening when branches were removed.')}
                        </td>
                      </tr>,
                    ]
                  : [row]
              })}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  )
}
