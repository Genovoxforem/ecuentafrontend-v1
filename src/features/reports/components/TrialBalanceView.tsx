import { useMemo, useState } from 'react'
import { Scale } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { formatMoney } from '../../../utils/format'
import { quickPeriod, useFiscalStartMonth, useTrialBalance, type QuickPeriod, type TrialBalanceRow } from '../trialBalance.data'
import { today } from '../reportFormat'
import { Badge, inputCls, MiniStat, RangeBar, ReportError, ReportLoading } from './ReportWidgets'
import { Title } from './ReceivablesReportViews'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'

// Trial Balance as the classic page lays it out (compta/resultat/trial_balance_v2.php): the heading with the period and the Balanced badge, the filters
// (report period, QuickPeriod, Account search, Show for all accounts, HideZeroBalances), the four summary cards and the grouped table. The figures come from
// accountancy/fapi/balance.php (trialBalance.data.ts); the classic page's own session call is no longer read.

const PRESETS: Array<{ value: QuickPeriod; label: string }> = [
  { value: '', label: '' },
  { value: 'ThisMonth', label: 'ThisMonth' },
  { value: 'Quarter', label: 'Quarter' },
  { value: 'FiscalYear', label: 'FiscalYear' },
  { value: 'PreviousFiscalYear', label: 'PreviousFiscalYear' },
  { value: 'Year', label: 'Year' },
]

const money = (n: number) => (n === 0 ? '—' : formatMoney(n))
const isZero = (r: TrialBalanceRow) => r.openDebit === 0 && r.openCredit === 0 && r.periodDebit === 0 && r.periodCredit === 0 && r.closeDebit === 0 && r.closeCredit === 0

function fiscalYearStart() {
  const now = new Date()
  return `${now.getFullYear()}-01-01`
}

export function TrialBalanceView() {
  const fiscal = useFiscalStartMonth()
  const [range, setRange] = useState({ start: fiscalYearStart(), end: today() })
  const [preset, setPreset] = useState<QuickPeriod>('FiscalYear')
  const [account, setAccount] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [hideZero, setHideZero] = useState(false)
  const q = useTrialBalance(range.start, range.end, account, showAll)
  const rows = useMemo(() => (q.data ? q.data.rows.filter((r) => !hideZero || !isZero(r)) : []), [q.data, hideZero])
  const t = q.data?.totals

  const getExportData = () => ({
    headers: ['Account Code', 'Particulars', 'Opening Debit', 'Opening Credit', 'PeriodMovement Debit', 'PeriodMovement Credit', 'Closing Debit', 'Closing Credit'],
    rows: rows.map((r) => [r.code, r.label, ...[r.openDebit, r.openCredit, r.periodDebit, r.periodCredit, r.closeDebit, r.closeCredit].map((n) => n.toFixed(2))]),
  })

  return (
    <div className="space-y-4">
      {/* the live subtitle (16 Dec 2026) */}
      <BannerNote>Opening balance, movements of the period and closing balance for every ledger account.</BannerNote>
      <Title icon={Scale}>Trial Balance</Title>
      <div className="text-center space-y-1">
        <p className="text-base font-bold text-text!">Trial Balance</p>
        <p className="text-sm text-text-muted">
          {range.start} → {range.end}
          {q.dataUpdatedAt ? ` · Generated: ${new Date(q.dataUpdatedAt).toLocaleString()}` : ''}
        </p>
        {q.data && <Badge tone={q.data.difference === 0 ? 'success' : 'danger'}>{q.data.difference === 0 ? 'Balanced' : 'Not balanced'}</Badge>}
      </div>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period" buttonLabel="View Report" onApply={(start, end) => { setPreset(''); setRange({ start, end }) }}>
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">QuickPeriod</span>
          <select
            value={preset}
            onChange={(e) => {
              const p = e.target.value as QuickPeriod
              setPreset(p)
              const r = quickPeriod(p, fiscal.data ?? 1)
              if (r) setRange(r)
            }}
            className={`${inputCls} min-w-40`}
            aria-label="QuickPeriod"
          >
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Account</span>
          <input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="Search" className={`${inputCls} min-w-48`} aria-label="Account" />
        </label>
        <div className="flex flex-col gap-1 text-sm text-text">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show for all accounts
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={hideZero} onChange={(e) => setHideZero(e.target.checked)} /> HideZeroBalances
          </label>
        </div>
      </RangeBar>
      {q.isLoading && <ReportLoading label="Loading the trial balance…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && t && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="!h-auto">
              <MiniStat label="OPENING BALANCE" value={formatMoney(t.openDebit - t.openCredit)} />
              <p className="text-xs text-text-muted">
                Dr {formatMoney(t.openDebit)} / {formatMoney(t.openCredit)}
              </p>
            </Card>
            <Card className="!h-auto">
              <MiniStat label="DEBIT / CREDIT" value={`${formatMoney(t.periodDebit)} / ${formatMoney(t.periodCredit)}`} />
              <p className="text-xs text-text-muted">PeriodMovement</p>
            </Card>
            <Card className="!h-auto">
              <MiniStat label="CLOSING BALANCE" value={formatMoney(t.closeDebit - t.closeCredit)} />
              <p className="text-xs text-text-muted">
                Dr {formatMoney(t.closeDebit)} / {formatMoney(t.closeCredit)}
              </p>
            </Card>
            <Card className="!h-auto">
              <MiniStat label="DIFFERENCE" value={formatMoney(q.data.difference)} valueClass={q.data.difference === 0 ? 'text-success-fg' : 'text-danger-fg'} />
              <p className="text-xs text-text-muted">{rows.length} accounts</p>
            </Card>
          </div>
          <Card className="!p-0 overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 p-3 border-b border-border">
              <div className="ml-auto"><TableExportButtons title="Trial Balance" getExportData={getExportData} /></div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-brand text-white">
                    <th rowSpan={2} className="px-3 py-2 text-left align-bottom">Account Code</th>
                    <th rowSpan={2} className="px-3 py-2 text-left align-bottom">Particulars</th>
                    <th colSpan={2} className="px-3 py-2 text-center">Opening Balance</th>
                    <th colSpan={2} className="px-3 py-2 text-center">PeriodMovement</th>
                    <th colSpan={2} className="px-3 py-2 text-center">Closing Balance</th>
                  </tr>
                  <tr className="bg-brand/90 text-white text-xs">
                    {['Debit', 'Credit', 'Debit', 'Credit', 'Debit', 'Credit'].map((h, i) => (
                      <th key={i} className="px-3 py-1.5 text-right">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.code} className="border-b border-border">
                      <td className="px-3 py-2 font-semibold text-text">{r.code}</td>
                      <td className="px-3 py-2 text-text">{r.label}</td>
                      {[r.openDebit, r.openCredit, r.periodDebit, r.periodCredit, r.closeDebit, r.closeCredit].map((n, i) => (
                        <td key={i} className={`px-3 py-2 text-right tabular-nums ${i >= 4 ? 'font-semibold' : ''}`}>{money(n)}</td>
                      ))}
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-6 text-center italic text-text-faint">No data available in table</td>
                    </tr>
                  )}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="bg-surface-hover font-bold">
                      <td className="px-3 py-2" colSpan={2}>Total</td>
                      {[t.openDebit, t.openCredit, t.periodDebit, t.periodCredit, t.closeDebit, t.closeCredit].map((n, i) => (
                        <td key={i} className="px-3 py-2 text-right tabular-nums">{money(n)}</td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
