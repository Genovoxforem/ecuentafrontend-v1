import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Inbox } from 'lucide-react'
import { lastQuarter, VatPeriodBar, VatTabs, type VatPeriodMode, type VatRange } from './VatPeriodBar'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { TableExportButtons } from '../../../../shared/components/TableExportButtons'
import { BannerNote } from '../../../../shared/components/layout/bannerSlot'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { KpiCard } from '../../../reports/components/ReportWidgets'
import { formatMoney } from '../../../../utils/format'
import { ROUTES } from '../../../../routes'
import { useVatReportByMonth } from '../../vatReportByMonth.queries'
import { useVatByRate } from '../../vatReportByRate.queries'
import type { VatReportByMonth } from '../../vatReportByMonth.types'
import type { VatByRatePage } from '../../vatReportByRate.types'

const th = 'font-semibold px-3 py-2 text-xs uppercase tracking-wide text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'
const amount = (text: string | undefined) => Number((text ?? '').replace(/[^\d.-]/g, '')) || 0
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
// the report_by_rate.php period format
const mdy = (isoDate: string) => {
  const [y, m, d] = isoDate.split('-')
  return `${m}/${d}/${y}`
}

// The live "Quarterly sub-totals" (16 Dec 2026): the months of the answer added up per calendar quarter, named "Jul 01, 2026 – Sep 30, 2026".
function quarters(d: VatReportByMonth) {
  const map = new Map<string, { label: string; out: number; inp: number }>()
  for (const m of d.months) {
    const y = Number(m.year)
    const q = Math.floor((Number(m.month) - 1) / 3)
    const key = `${y}-${q}`
    const last = new Date(y, q * 3 + 3, 0).getDate()
    const g = map.get(key) ?? { label: `${MON[q * 3]} 01, ${y} – ${MON[q * 3 + 2]} ${last}, ${y}`, out: 0, inp: 0 }
    g.out += amount(m.sales)
    g.inp += amount(m.purchases)
    map.set(key, g)
  }
  return [...map.values()]
}

function RatePanel({ title, page }: { title: string; page: VatByRatePage | undefined }) {
  const rows = page?.rows ?? []
  const total = rows.reduce((n, r) => n + amount(r.vat), 0)
  return (
    <div className="space-y-2">
      <p className="text-sm text-text-muted">{title}</p>
      {rows.length === 0 && <p className="text-sm italic text-text-faint">Nothing in this period.</p>}
      {rows.map((r) => (
        <div key={`${r.rate}-${r.code}`} className="text-sm">
          <div className="flex justify-between gap-2 font-semibold text-text!">
            <span>{r.rate}</span>
            <span className="tabular-nums">{r.vat}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-surface-hover">
            <div className="h-1.5 rounded-full bg-emerald-500" style={{ width: `${total ? (amount(r.vat) / total) * 100 : 0}%` }} />
          </div>
          <p className="mt-0.5 text-xs text-text-faint">Taxable {r.excl}</p>
        </div>
      ))}
    </div>
  )
}

// compta/tva/index.php, the live "VAT report" (16 Dec 2026), from compta/tva/fapi/report_by_month.php (month VAT, VAT paid, VAT balance) and
// report_by_rate.php for customers and vendors (taxable amounts and the VAT by rate). Q3 2026 on newecuenta: 2.75 / 0.00 / 2.75 / 17.20 / 0.00 = live.
export function VatReportByMonthPage() {
  const [mode, setMode] = useState<VatPeriodMode>('quarter')
  const [range, setRange] = useState<VatRange>(() => lastQuarter())
  const month = useVatReportByMonth(range)
  const period = `${mdy(range.start)}-${mdy(range.end)}`
  const sales = useVatByRate({ period, invoiceType: 'customer', status: 'All' })
  const purchases = useVatByRate({ period, invoiceType: 'vendor', status: 'All' })
  const { data, isLoading, isError, error, refetch } = month
  return (
    <div className="space-y-4">
      <BannerNote>Output and input VAT by month, VAT by rate, VAT paid and the balance to pay.</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <BarChart3 size={20} className="text-brand" /> VAT report
      </h2>
      <VatTabs active="Overview" />
      <VatPeriodBar
        mode={mode}
        range={range}
        onChange={(m, r) => {
          setMode(m)
          setRange(r)
        }}
      />
      {isLoading ? (
        <LegacyLoadingCard label="Loading the VAT report…" />
      ) : isError || !data ? (
        <LegacyErrorCard title="Couldn't load the VAT report" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
      ) : (
        <VatOverview data={data} sales={sales.data} purchases={purchases.data} />
      )}
    </div>
  )
}

function VatOverview({ data, sales, purchases }: { data: VatReportByMonth; sales: VatByRatePage | undefined; purchases: VatByRatePage | undefined }) {
  const out = data.months.reduce((n, m) => n + amount(m.sales), 0)
  const inp = data.months.reduce((n, m) => n + amount(m.purchases), 0)
  const zmw = (v: string) => `${v} ZMW`
  const [due, paid, remain] = data.balance
  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Output VAT (sales)" value={zmw(formatMoney(out))} tone="blue" />
        <KpiCard label="Input VAT (purchases)" value={zmw(formatMoney(inp))} tone="green" />
        <KpiCard label="Net VAT payable" value={zmw(data.totalToPay)} tone="amber" />
        <KpiCard label="Taxable sales" value={sales ? zmw(sales.totals?.excl ?? '0.00') : '…'} tone="rose" />
        <KpiCard label="Taxable purchases" value={purchases ? zmw(purchases.totals?.excl ?? '0.00') : '…'} tone="blue" />
      </div>

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <span className="text-sm font-semibold text-text!">VAT summary by month</span>
          <TableExportButtons
            title="VAT summary by month"
            getExportData={() => ({ headers: ['Month', 'Output VAT', 'Input VAT', 'Balance'], rows: [...data.months.map((m) => [m.label, m.sales, m.purchases, m.balance]), ['Total To Pay', formatMoney(out), formatMoney(inp), data.totalToPay]] })}
          />
        </div>
        <div className="overflow-x-auto">
          <table data-no-sort className="w-full text-sm" data-no-autopage>
            <thead>
              <tr className="border-b border-border bg-surface text-left">
                <th className={th}>Month</th>
                <th className={`${th} text-right`}>Output VAT</th>
                <th className={`${th} text-right`}>Input VAT</th>
                <th className={`${th} text-right`}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {data.months.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center italic text-text-faint">
                    No months to report.
                  </td>
                </tr>
              )}
              {data.months.map((m) => (
                <tr key={`${m.year}-${m.month}`} className="border-b border-border">
                  <td className="px-3 py-2 font-medium text-text!">{m.label}</td>
                  <td className={num}>{m.sales}</td>
                  <td className={num}>{m.purchases}</td>
                  <td className={num}>{m.balance}</td>
                </tr>
              ))}
              <tr className="bg-surface font-semibold text-text!">
                <td className="px-3 py-2">Total To Pay</td>
                <td className={num}>{formatMoney(out)}</td>
                <td className={num}>{formatMoney(inp)}</td>
                <td className={num}>{data.totalToPay}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="!h-auto space-y-4">
          <p className="text-sm font-semibold text-text!">VAT by rate</p>
          <RatePanel title="Output VAT per rate" page={sales} />
          <RatePanel title="Input VAT per rate" page={purchases} />
        </Card>
        <Card className="!h-auto !p-0 overflow-hidden">
          <p className="px-4 pt-3 text-sm font-semibold text-text!">Quarterly sub-totals</p>
          <table data-no-sort className="mt-2 w-full text-sm" data-no-autopage>
            <thead>
              <tr className="border-b border-border text-left">
                <th className={th}>Quarter</th>
                <th className={`${th} text-right`}>Output VAT</th>
                <th className={`${th} text-right`}>Input VAT</th>
                <th className={`${th} text-right`}>Sub-total</th>
              </tr>
            </thead>
            <tbody>
              {quarters(data).map((q) => (
                <tr key={q.label} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 text-brand">{q.label}</td>
                  <td className={num}>{formatMoney(q.out)}</td>
                  <td className={num}>{formatMoney(q.inp)}</td>
                  <td className={num}>{formatMoney(q.out - q.inp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <span className="text-sm">
            <span className="font-semibold text-text!">VAT paid</span> <span className="text-text-muted">claimed (period end date) / paid (payment date)</span>
          </span>
          <Link to={ROUTES.ledgerSalesTaxList} className="rounded-md border border-border px-3 py-1 text-sm text-brand hover:bg-surface-hover">
            All VAT payments
          </Link>
        </div>
        {data.paidRows.length === 0 ? (
          <div className="py-8 text-center">
            <Inbox size={28} className="mx-auto text-text-faint" />
            <p className="mt-2 font-semibold text-text!">No VAT payment recorded for this period</p>
            <p className="text-sm text-text-muted">Try another period or clear the filters.</p>
          </div>
        ) : (
          <table data-no-sort className="w-full text-sm" data-no-autopage>
            <thead>
              <tr className="border-b border-border text-left">
                <th className={th}>Month</th>
                <th className={`${th} text-right`}>Claimed for the period</th>
                <th className={`${th} text-right`}>Paid during this period</th>
              </tr>
            </thead>
            <tbody>
              {data.paidRows.map((r) => (
                <tr key={r.month} className="border-b border-border">
                  <td className="px-3 py-2">{r.month}</td>
                  <td className={num}>{r.claimed}</td>
                  <td className={num}>{r.paid}</td>
                </tr>
              ))}
              {data.paidTotal && (
                <tr className="bg-surface font-semibold text-text!">
                  <td className="px-3 py-2">Total</td>
                  <td className={num}>{data.paidTotal.claimed}</td>
                  <td className={num}>{data.paidTotal.paid}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </Card>

      {due && (
        <Card className="!h-auto !p-0 overflow-hidden">
          <p className="border-b border-border px-4 py-2.5 text-sm font-semibold text-text!">VAT balance</p>
          <table data-no-sort className="w-full text-sm" data-no-autopage>
            <tbody>
              {[
                ['VAT Due', due.value],
                ['VAT Paid', paid?.value ?? ''],
                ['Remain To Pay', remain?.value ?? ''],
              ].map(([label, value], i) => (
                <tr key={label} className="border-b border-border last:border-0">
                  <td className={`px-3 py-2 ${i === 2 ? 'font-semibold text-text!' : 'text-text-muted'}`}>{label}</td>
                  <td className={`${num} ${i === 2 ? 'font-semibold text-text!' : ''}`}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
