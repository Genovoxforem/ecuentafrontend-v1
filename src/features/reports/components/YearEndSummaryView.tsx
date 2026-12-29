import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarRange, Printer } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { fmt } from '../reportFormat'
import { useYearEndSummary, type YearEndLine, type YearEndParty } from '../yearEndSummary.data'
import { inputCls, ReportError, ReportLoading, secondaryBtn } from './ReportWidgets'

const Charts = {
  Monthly: lazy(() => import('./YearEndCharts').then((m) => ({ default: m.MonthlyChart }))),
  Expense: lazy(() => import('./YearEndCharts').then((m) => ({ default: m.ExpenseChart }))),
  SalesWent: lazy(() => import('./YearEndCharts').then((m) => ({ default: m.SalesWentChart }))),
  Balance: lazy(() => import('./YearEndCharts').then((m) => ({ default: m.BalanceChart }))),
  Assets: lazy(() => import('./YearEndCharts').then((m) => ({ default: m.AssetPie }))),
}

// the live page prints a negative figure in brackets
const acc = (v: number) => (v < 0 ? `(${fmt(-v)})` : fmt(v))
const usDate = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '')
const th = 'px-2 py-2 text-xs font-semibold uppercase tracking-wide text-text-faint'

function Panel({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    // data-no-stat-shrink: the theme would take a short chart card for a headline-number tile and shrink the chart
    <div data-no-stat-shrink className={className}>
      <Card className="!h-auto">
        <h3 className="mb-3 text-base font-semibold text-text!">{title}</h3>
        {children}
      </Card>
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-surface px-3 py-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-text-faint">{label}</p>
      <p className="text-lg font-bold text-text!">{value}</p>
    </div>
  )
}

function PartyTable({ head, rows }: { head: string; rows: YearEndParty[] }) {
  return (
    <table data-no-autopage className="w-full text-sm">
      <thead>
        <tr className="border-b border-border text-left">
          <th className={th}>{head}</th>
          <th className={`${th} text-right`}>{head === 'Customer' ? 'Sales' : 'Purchases'}</th>
          <th className={`${th} text-right`}>Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.name} className="border-b border-border last:border-0">
            <td className="px-2 py-1.5 text-text">{r.name}</td>
            <td className="px-2 py-1.5 text-right text-text-muted">{fmt(r.amount)}</td>
            <td className="px-2 py-1.5 text-right text-text-muted">{r.share}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function LineRows({ lines }: { lines: YearEndLine[] }) {
  return (
    <>
      {lines.map((l) => (
        <tr key={`${l.account}-${l.label}`} className="border-b border-border">
          <td className="px-2 py-1.5 pl-5 text-text-muted">{`${l.account} - ${l.label}`.trim()}</td>
          <td className="px-2 py-1.5 text-right text-text-muted">{acc(l.amount)}</td>
        </tr>
      ))}
    </>
  )
}
const Strong = ({ label, value, tint = false }: { label: string; value: number; tint?: boolean }) => (
  <tr className={`border-b border-border font-semibold text-text ${tint ? 'bg-brand/10' : ''}`}>
    <td className="px-2 py-1.5">{label}</td>
    <td className="px-2 py-1.5 text-right">{acc(value)}</td>
  </tr>
)

// "Year End Summary" of the Reports Center, laid out as the live custom/reports/yearend_report.php: the year picker, the open-year and ledger warnings, six
// figures, the monthly chart and table, the top 10 customers and vendors, the ledger Profit & Loss with its charts, and the Balance Sheet with its charts.
// Data: yearEndSummary.data.ts. The live "Combine product report" box has no known effect on this data, so it is not drawn.
export function YearEndSummaryView() {
  const [thisYear] = useState(() => new Date().getFullYear())
  const [year, setYear] = useState(thisYear)
  const q = useYearEndSummary(year)
  const d = q.data
  const years = Array.from({ length: 11 }, (_, i) => thisYear - i)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
            <CalendarRange size={20} className="text-brand" /> Year End Summary {year}
          </h2>
          {d && (
            <p className="mt-1 text-sm text-text-muted">
              Period {usDate(d.start)} – {usDate(d.end)} · Currency {d.currency} · Amounts excluding VAT
            </p>
          )}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-text-faint">
          Year
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={`${inputCls} normal-case`}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => window.print()} className={secondaryBtn}>
          <Printer size={14} /> Print / Save PDF
        </button>
        <Link to={ROUTES.reports} className={secondaryBtn}>
          <ArrowLeft size={14} /> Back to Reports
        </Link>
      </div>

      {q.isLoading && <ReportLoading label="Loading the year end summary…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}

      {d && (
        <>
          {d.warnings.map((w) => (
            <p key={w} className="rounded-md bg-warning-bg/60 px-4 py-2.5 text-sm text-warning-fg">
              {w}
            </p>
          ))}

          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            <Tile label="Total sales" value={fmt(d.kpis.sales)} />
            <Tile label="Purchases" value={fmt(d.kpis.purchases)} />
            <Tile label="Expenses" value={fmt(d.kpis.expenses)} />
            <Tile label="Gross profit" value={fmt(d.kpis.grossProfit)} />
            <Tile label="Net profit" value={fmt(d.kpis.netProfit)} />
            <Tile label="Collected on sales" value={fmt(d.kpis.collected)} />
          </div>

          <Panel title="Monthly Sales, Purchases, Expenses & Net Profit">
            <Suspense fallback={<ReportLoading label="Loading chart…" />}>
              <Charts.Monthly data={d.monthly} />
            </Suspense>
          </Panel>

          <Panel title="Monthly Breakdown">
            <table data-no-autopage className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className={th}>Month</th>
                  {['Sales', 'Purchases', 'Expenses', 'Net profit'].map((h) => (
                    <th key={h} className={`${th} text-right`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.monthly.map((m) => (
                  <tr key={m.label} className="border-b border-border">
                    <td className="px-2 py-1.5 text-text">{m.label}</td>
                    {[m.sales, m.purchases, m.expenses, m.netProfit].map((v, i) => (
                      <td key={i} className="px-2 py-1.5 text-right text-text-muted">
                        {fmt(v)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="bg-brand/10 font-semibold text-text">
                  <td className="px-2 py-1.5">Total</td>
                  {[d.kpis.sales, d.kpis.purchases, d.kpis.expenses, d.kpis.netProfit].map((v, i) => (
                    <td key={i} className="px-2 py-1.5 text-right">
                      {fmt(v)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-xs text-text-muted">From validated customer invoices (incl. credit notes), validated vendor invoices and approved/paid expense reports.</p>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Top 10 Customers">
              <PartyTable head="Customer" rows={d.topCustomers} />
            </Panel>
            <Panel title="Top 10 Vendors">
              <PartyTable head="Vendor" rows={d.topVendors} />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Profit & Loss (General Ledger)">
              <table data-no-autopage className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className={th}>Account</th>
                    <th className={`${th} text-right`}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-border font-semibold text-text">
                    <td className="px-2 py-1.5" colSpan={2}>
                      Revenue
                    </td>
                  </tr>
                  <LineRows lines={d.profitLoss.income} />
                  <Strong label="Total Revenue" value={d.profitLoss.totalIncome} />
                  <Strong label="Less: Cost Of Sales / Purchases" value={d.profitLoss.totalPurchases} />
                  <Strong label="Gross Profit" value={d.profitLoss.grossProfit} />
                  <tr className="border-b border-border font-semibold text-text">
                    <td className="px-2 py-1.5" colSpan={2}>
                      Operating Expenses
                    </td>
                  </tr>
                  <LineRows lines={d.profitLoss.expenses} />
                  <Strong label="Total Operating Expenses" value={d.profitLoss.totalExpenses} />
                  <Strong label="Net Profit / (Loss)" value={d.profitLoss.netProfit} tint />
                </tbody>
              </table>
            </Panel>
            <div className="space-y-4">
              <Panel title="Expense Breakdown">
                <Suspense fallback={<ReportLoading label="Loading chart…" />}>
                  <Charts.Expense lines={d.profitLoss.expenses} />
                </Suspense>
              </Panel>
              <Panel title="Where Sales Went">
                <Suspense fallback={<ReportLoading label="Loading chart…" />}>
                  <Charts.SalesWent purchases={d.kpis.purchases} expenses={d.kpis.expenses} netProfit={d.kpis.netProfit} />
                </Suspense>
              </Panel>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={`Balance Sheet as at ${usDate(d.balanceSheet.asAt)}`}>
              <table data-no-autopage className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-left">
                    <th className={th}>Assets</th>
                    <th className={`${th} text-right`}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <LineRows lines={d.balanceSheet.assets} />
                  <Strong label="Total Assets" value={d.balanceSheet.totalAssets} tint />
                </tbody>
                <thead>
                  <tr className="border-b border-border bg-surface text-left">
                    <th className={th}>Liabilities &amp; Equity</th>
                    <th className={`${th} text-right`}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <LineRows lines={[...d.balanceSheet.liabilities, ...d.balanceSheet.equity]} />
                  <Strong label="Total Liabilities" value={d.balanceSheet.totalLiabilities} />
                  <tr className="border-b border-border text-text-muted">
                    <td className="px-2 py-1.5">Retained Earnings (Cumulative Profit)</td>
                    <td className="px-2 py-1.5 text-right">{acc(d.balanceSheet.retainedEarnings)}</td>
                  </tr>
                  <Strong label="Total Liabilities & Equity" value={d.balanceSheet.totalLiabilitiesEquity} tint />
                </tbody>
              </table>
              <p className="mt-2 text-xs text-text-muted">
                Cumulative ledger balances up to the year end. Unbalanced difference: {fmt(d.balanceSheet.unbalanced)}. Negative figures in brackets sit on the unexpected side and should be reviewed.
              </p>
            </Panel>
            <div className="space-y-4">
              <Panel title="Assets vs Liabilities vs Equity">
                <Suspense fallback={<ReportLoading label="Loading chart…" />}>
                  <Charts.Balance assets={d.balanceSheet.totalAssets} liabilities={d.balanceSheet.totalLiabilities} equity={d.balanceSheet.retainedEarnings} />
                </Suspense>
              </Panel>
              <Panel title="Asset Composition">
                <Suspense fallback={<ReportLoading label="Loading chart…" />}>
                  <Charts.Assets assets={d.balanceSheet.assets} />
                </Suspense>
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
