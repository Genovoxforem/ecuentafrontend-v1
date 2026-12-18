import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileBarChart } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../utils/format'
import type { ReportPeriod, StatementTable } from '../classicReports.data'
import { isoDate } from '../reportFormat'
import { loadCashFlowReport, loadProfitLossReport, type CashFlowActivity, type CashFlowReport } from '../statements.data'
import { inputCls, KpiCard, primaryBtn, RangeBar } from './ReportWidgets'
import { Status, Title } from './ReceivablesReportViews'
import { ReportTabs } from './CommissionViews'

const NUMBER = /^-?[\d,]+(\.\d+)?%?$/

function Block({ table, tone }: { table: StatementTable; tone: 'dr' | 'cr' }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-surface-alt">
      <table data-no-sort className="w-full text-sm" data-no-autopage>
        <tbody>
          {table.map((row, ri) => (
            <tr key={ri} className="border-t border-border first:border-t-0">
              {row.map((c, ci) => {
                const title = c.colSpan === 4
                const cls = `px-3 py-1.5 ${c.head ? 'font-semibold text-text!' : 'text-text'} ${NUMBER.test(c.text) ? 'text-right tabular-nums' : ''} ${title ? (tone === 'dr' ? 'bg-amber-500/15 text-amber-500!' : 'bg-emerald-500/15 text-emerald-500!') : ''}`
                return c.head ? (
                  <th key={ci} colSpan={c.colSpan} className={`${cls} text-left`}>
                    {c.text}
                  </th>
                ) : (
                  <td key={ci} colSpan={c.colSpan} className={cls}>
                    {c.text}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Band({ left, right }: { left: [string, number]; right: [string, number] }) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {[left, right].map(([label, value]) => (
        <div key={label} className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-sm font-bold uppercase text-text!">
          <span>{label}</span>
          <span className="tabular-nums">{formatMoney(value)}</span>
        </div>
      ))}
    </div>
  )
}

const flatten = (tables: StatementTable[]) => tables.flatMap((t) => t.map((r) => r.map((c) => c.text)))

// ---- Profit and Loss --------------------------------------------------------------------------------------------------------------------------------------
// The live page (16 Dec 2026): a Date range with "View report" and a Financial year with "View year" (each reads the statement on its own), the heading
// lines, the trading account, the gross band, the profit and loss account and the net band. compta/resultat/fapi/profitloss.php (statements.data.ts).
export function ProfitLossView() {
  const now = new Date()
  const [period, setPeriod] = useState<ReportPeriod | null>({ start: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), end: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) })
  const [year, setYear] = useState(String(now.getFullYear()))
  const [draftYear, setDraftYear] = useState(year)
  const q = useQuery({
    queryKey: ['reports', 'profitLossReport', period?.start ?? '', period?.end ?? '', period ? '' : year],
    queryFn: () => loadProfitLossReport(period, year),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
  const d = q.data
  return (
    <div className="space-y-4">
      <BannerNote>Trading account and profit &amp; loss account (DR / CR) for the period, from the ledger.</BannerNote>
      <Title icon={FileBarChart}>Profit/Loss Statement</Title>
      <RangeBar
        key={`${period?.start}|${period?.end}`}
        start={period?.start ?? `${year}-01-01`}
        end={period?.end ?? `${year}-12-31`}
        label="Date Range"
        buttonLabel="View report"
        onApply={(start, end) => setPeriod({ start, end })}
        right={d && <TableExportButtons title="Profit/Loss Statement" getExportData={() => ({ headers: ['Code', 'Particulars', 'Amount', 'Net Amount'], rows: [...flatten(d.trading), ['', 'GROSS PROFIT', '', formatMoney(d.grossProfit)], ['', 'GROSS LOSS', '', formatMoney(d.grossLoss)], ...flatten(d.pnl), ['', 'NET PROFIT OR NET INCOME', '', formatMoney(d.netProfit)], ['', 'NET LOSS', '', formatMoney(d.netLoss)]] })} />}
      >
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setYear(draftYear)
            setPeriod(null)
          }}
        >
          <label className="text-sm font-medium text-text">
            <span className="mb-1 block">Financial Year</span>
            <input type="number" value={draftYear} onChange={(e) => setDraftYear(e.target.value)} className={`${inputCls} w-28`} aria-label="Financial Year" />
          </label>
          <button type="submit" className={primaryBtn}>
            View year
          </button>
        </form>
      </RangeBar>
      <Status q={q} label="Loading the profit and loss statement…" />
      {d && (
        <>
          <div className="text-center text-sm text-text-muted">
            {d.heading.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {d.trading.map((t, i) => (
              <Block key={i} table={t} tone={i === 0 ? 'dr' : 'cr'} />
            ))}
          </div>
          <Band left={['Gross profit', d.grossProfit]} right={['Gross loss', d.grossLoss]} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {d.pnl.map((t, i) => (
              <Block key={i} table={t} tone={i === 0 ? 'dr' : 'cr'} />
            ))}
          </div>
          <Band left={['Net profit or net income', d.netProfit]} right={['Net loss', d.netLoss]} />
        </>
      )}
    </div>
  )
}

// ---- Cash flow statement ----------------------------------------------------------------------------------------------------------------------------
const ACTIVITY: Record<CashFlowActivity, { name: string; net: string; card: string }> = {
  operating: { name: 'Operating Activities', net: 'Net Cash Provided By Operating Activities', card: 'Net operating' },
  investing: { name: 'Investing Activities', net: 'Net Cash Provided By Investing Activities', card: 'Net investing' },
  financing: { name: 'Financing Activities', net: 'Net Cash Used In Financing Activities', card: 'Net financing' },
}

type CashRow = { kind: 'head' | 'line' | 'total' | 'net'; cells: [string, string, string, string]; amount: number | null }

// Activity / Flow / Search narrow the rows on the page; the cards stay on the whole year (the live filters were not checked against live rows: newecuenta
// has one financing account only).
function cashRows(d: CashFlowReport, activity: string, flow: string, search: string): CashRow[] {
  const q = search.trim().toLowerCase()
  const rows: CashRow[] = []
  for (const s of d.sections) {
    if (activity && s.activity !== activity) continue
    const a = ACTIVITY[s.activity]
    rows.push({ kind: 'head', cells: [a.name, '', '', ''], amount: null })
    for (const [f, flowLabel, total] of [['in', 'Cash In', s.inTotal], ['out', 'Cash Out', s.outTotal]] as const) {
      if (flow && flow !== f) continue
      for (const l of s.lines.filter((x) => x.flow === f && (!q || `${x.code} ${x.label}`.toLowerCase().includes(q)))) rows.push({ kind: 'line', cells: [a.name, flowLabel, l.code, l.label], amount: l.amount })
      rows.push({ kind: 'total', cells: ['', `Total ${flowLabel}`, '', ''], amount: total })
    }
    rows.push({ kind: 'net', cells: ['', a.net, '', ''], amount: s.net })
  }
  return rows
}

export function CashFlowView() {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(String(thisYear))
  const [activity, setActivity] = useState('')
  const [flow, setFlow] = useState('')
  const [search, setSearch] = useState('')
  const q = useQuery({ queryKey: ['reports', 'cashFlowReport', year], queryFn: () => loadCashFlowReport(year), staleTime: 30_000, placeholderData: (prev) => prev })
  const d = q.data
  const rows = useMemo(() => (d ? cashRows(d, activity, flow, search) : []), [d, activity, flow, search])
  const cur = d?.currency ? ` ${d.currency}` : ''
  const net = (a: CashFlowActivity) => d?.sections.find((s) => s.activity === a)?.net ?? 0
  const money = (n: number) => <span className={n < 0 ? 'text-danger' : ''}>{`${formatMoney(n)}${cur}`}</span>
  const sel = `${inputCls} w-full`
  return (
    <div className="space-y-4">
      {/* the live subtitle goes on "Open a line to see its journal entries": the journal entries per line are not in the JSON, so that sentence is left out */}
      <BannerNote>Cash in and out by activity for one year, from the bookkeeping.</BannerNote>
      <Title icon={FileBarChart}>Cash flow statement</Title>
      <ReportTabs active="Cash flow" />
      <Status q={q} label="Loading the cash flow statement…" />
      {d && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {(['operating', 'investing', 'financing'] as const).map((a, i) => (
              <KpiCard key={a} label={ACTIVITY[a].card} value={money(net(a))} tone={(['blue', 'green', 'amber'] as const)[i]} />
            ))}
            <KpiCard label="Net change in cash" value={money(d.netChange)} tone="rose" />
          </div>
          <Card className="!h-auto">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <span className="text-sm text-text-muted">{rows.length} rows</span>
              <div className="ml-auto flex items-center gap-3">
                <button
                  type="button"
                  className="text-sm font-medium text-text hover:underline"
                  onClick={() => {
                    setYear(String(thisYear))
                    setActivity('')
                    setFlow('')
                    setSearch('')
                  }}
                >
                  Clear filters
                </button>
                <TableExportButtons title="Cash flow statement" getExportData={() => ({ headers: ['Activity', 'Flow', 'Account', 'Label', `Amount (${d.currency})`], rows: rows.map((r) => [...r.cells, r.amount === null ? '' : formatMoney(r.amount)]) })} />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <label className="text-xs font-semibold uppercase tracking-wide text-text-faint">
                <span className="mb-1 block">Year</span>
                <select value={year} onChange={(e) => setYear(e.target.value)} className={sel} aria-label="Year">
                  {[0, 1, 2, 3, 4].map((n) => (
                    <option key={n} value={String(thisYear - n)}>
                      {thisYear - n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold uppercase tracking-wide text-text-faint">
                <span className="mb-1 block">Activity</span>
                <select value={activity} onChange={(e) => setActivity(e.target.value)} className={sel} aria-label="Activity">
                  <option value="">All activities</option>
                  <option value="operating">Operating</option>
                  <option value="investing">Investing</option>
                  <option value="financing">Financing</option>
                </select>
              </label>
              <label className="text-xs font-semibold uppercase tracking-wide text-text-faint">
                <span className="mb-1 block">Flow</span>
                <select value={flow} onChange={(e) => setFlow(e.target.value)} className={sel} aria-label="Flow">
                  <option value="">In and out</option>
                  <option value="in">Cash in</option>
                  <option value="out">Cash out</option>
                </select>
              </label>
              <label className="text-xs font-semibold uppercase tracking-wide text-text-faint">
                <span className="mb-1 block">Search</span>
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Account or label..." className={sel} aria-label="Search" />
              </label>
            </div>
          </Card>
          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="overflow-x-auto">
              {/* a statement: every row on one page, like live */}
              <table data-no-sort className="w-full text-sm" data-no-autopage>
                <thead>
                  <tr className="border-b border-border bg-surface text-left text-xs uppercase tracking-wide text-text-faint">
                    <th className="px-3 py-2 font-semibold">Activity</th>
                    <th className="px-3 py-2 font-semibold">Flow</th>
                    <th className="px-3 py-2 font-semibold">Account</th>
                    <th className="px-3 py-2 font-semibold">Label</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount ({d.currency})</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) =>
                    r.kind === 'head' ? (
                      <tr key={i} className="border-b border-border bg-brand/10">
                        <td colSpan={5} className="px-3 py-2 font-semibold text-text!">
                          {r.cells[0]}
                        </td>
                      </tr>
                    ) : (
                      <tr key={i} className={`border-b border-border ${r.kind === 'line' ? '' : 'font-semibold text-text!'}`}>
                        {r.cells.map((c, ci) => (
                          <td key={ci} className="px-3 py-2">
                            {c}
                          </td>
                        ))}
                        <td className={`px-3 py-2 text-right tabular-nums ${r.amount !== null && r.amount < 0 ? 'text-danger' : ''}`}>{r.amount === null ? '' : formatMoney(r.amount)}</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
