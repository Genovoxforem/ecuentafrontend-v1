import { lazy, Suspense, useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  BarChart2,
  BookText,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Download,
  Hash,
  History,
  Layers,
  ListChecks,
  Lock,
  Plus,
  Rows3,
  Scale,
  Trophy,
  Zap,
} from 'lucide-react'
import { ROUTES } from '../../../routes'
import { DashboardFrame } from '../../../shared/components/dashboard/DashboardFrame'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { ActionGroupCard, Card, EmptyPanel, ICON_STYLES, SectionHeading, ViewAllLink, type IconColor } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { formatMoney, formatNumber } from '../../../utils/format'
import {
  buildLedgerDashboard,
  classLabel,
  fiscalYearOptions,
  longDay,
  periodOptions,
  shortDay,
  SHARED_PIECE_NUMBER,
  useChartTypes,
  useClosureNote,
  useFiscalPeriods,
  useJournalNames,
  useLedgerLines,
  type LedgerClassKey,
} from '../ledgerDashboard.data'

// recharts is loaded on demand (see InvoiceStatusPie).
const LedgerMonthlyChart = lazy(() => import('./LedgerMonthlyChart'))

// "Wed, 09 Dec 2026", the date chip of the classic page header.
const fmtChipDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`
const selectCls = 'text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5'

// A small line of the monthly values behind a total (the classic cards draw one beside the figure).
function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null
  const max = Math.max(...values.map(Math.abs), 1)
  const w = 72
  const h = 28
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - (Math.abs(v) / max) * (h - 6)).toFixed(1)}`).join(' ')
  return (
    <span className="hidden lg:block shrink-0" style={{ width: w, height: h }} aria-hidden="true">
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>
        <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

function KpiCard({
  label,
  value,
  unit,
  caption,
  icon: Icon,
  color,
  spark,
  sparkColor = '#3b82f6',
  tone,
}: {
  label: string
  value: string
  unit?: string
  caption: ReactNode
  icon: ComponentType<{ size?: number }>
  color: IconColor
  spark?: number[]
  sparkColor?: string
  tone?: 'good' | 'bad'
}) {
  return (
    <Card className="!p-3 gap-1">
      <div className="flex items-start gap-3">
        <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES[color]}`}>
          <Icon size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-text-muted truncate">{label}</p>
          <p className="text-xl font-bold text-text! leading-tight">
            {unit && <span className="mr-1 text-xs font-medium text-text-muted">{unit}</span>}
            {value}
          </p>
          <div className={`text-xs mt-0.5 ${tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-danger' : 'text-text-faint'}`}>{caption}</div>
        </div>
        {spark && <Sparkline values={spark} color={sparkColor} />}
      </div>
    </Card>
  )
}

const CLASS_BAR: Record<LedgerClassKey, string> = {
  assets: 'bg-brand',
  liabilities: 'bg-warning',
  equity: 'bg-violet-500',
  income: 'bg-success',
  expenses: 'bg-danger',
}

function Bar({ share, className }: { share: number; className: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-surface-hover overflow-hidden">
      <div className={`h-full rounded-full ${className}`} style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
    </div>
  )
}

const DrCr = ({ side }: { side: 'Dr' | 'Cr' | null }) => (side ? <span className={`ml-1 text-xs font-semibold ${side === 'Dr' ? 'text-info' : 'text-warning'}`}>{side}</span> : null)

function JournalBadge({ code }: { code: string }) {
  return <span className="inline-flex rounded-md bg-surface-hover px-1.5 py-0.5 text-xs font-semibold text-text-muted">{code}</span>
}

export function LedgerDashboardPage() {
  const periodsQuery = useFiscalPeriods()
  const today = todayIso()
  const fiscalYears = useMemo(() => fiscalYearOptions(periodsQuery.data ?? [], today), [periodsQuery.data, today])

  const [fyKey, setFyKey] = useState<string | null>(null)
  const [periodKey, setPeriodKey] = useState('year')

  const fy = fiscalYears.find((o) => o.key === fyKey) ?? fiscalYears[0]
  const periods = useMemo(() => periodOptions(fy), [fy])
  const period = periods.find((p) => p.key === periodKey) ?? periods[0]

  const linesQuery = useLedgerLines(fy.end)
  const typesQuery = useChartTypes()
  const journalNames = useJournalNames().data
  const yearLocked = linesQuery.data?.yearLocked ?? false
  const closure = useClosureNote(Number(fy.end.slice(0, 4)), yearLocked)

  const model = useMemo(() => (linesQuery.data && typesQuery.data ? buildLedgerDashboard(linesQuery.data.lines, typesQuery.data, period.start, period.end, journalNames) : null), [linesQuery.data, typesQuery.data, period.start, period.end, journalNames])

  const isYear = period.key === 'year'
  const whenLabel = isYear ? 'this year' : 'in the period'

  const banner = (
    <InBanner>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span className="text-sm text-text-muted">
          General ledger for <strong className="text-text!">{fy.name}</strong> · {longDay(period.start)} – {longDay(period.end)}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted">
            <CalendarDays size={14} className="text-brand" /> {fmtChipDate(new Date())}
          </span>
          {yearLocked && (
            <span className="flex items-center gap-1.5 rounded-md bg-warning-bg px-2.5 py-1 text-xs font-semibold text-warning-fg">
              <Lock size={13} /> Fiscal year locked
            </span>
          )}
        </div>
      </div>
    </InBanner>
  )

  const filters = (
    <div className="rounded-xl border border-border bg-surface-alt p-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium text-text-faint">
          Fiscal year
          <select
            value={fy.key}
            onChange={(e) => {
              // as on the classic page: a choice applies at once, and a new fiscal year starts on its whole year
              setFyKey(e.target.value)
              setPeriodKey('year')
            }}
            className={selectCls}
          >
            {fiscalYears.map((o) => (
              <option key={o.key} value={o.key}>
                {o.optionLabel}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-text-faint">
          Period
          <select value={period.key} onChange={(e) => setPeriodKey(e.target.value)} className={selectCls}>
            {periods.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )

  if (linesQuery.isError || typesQuery.isError) {
    const err = (linesQuery.error ?? typesQuery.error) as unknown
    return (
      <div className="space-y-4">
        {banner}
        <LegacyErrorCard
          title="Couldn't load the ledger"
          message={err instanceof Error ? err.message : 'Unknown error.'}
          onRetry={() => {
            void linesQuery.refetch()
            void typesQuery.refetch()
          }}
        />
      </div>
    )
  }
  if (!model) {
    return (
      <div className="space-y-4">
        {banner}
        {filters}
        <LegacyLoadingCard label="Loading the ledger…" />
      </div>
    )
  }

  const m = model
  const attention: Array<{ key: string; title: string; text: string; count: number; to: string }> = []
  if (m.unknownAccounts.length > 0) {
    attention.push({ key: 'unknown', title: 'Unknown account', text: `Not in the chart: ${m.unknownAccounts.join(', ')}`, count: m.unknownAccounts.length, to: ROUTES.ledgerChartOfAccounts })
  }
  if (m.sharedPieceLines > 0) {
    attention.push({ key: 'shared', title: 'Shared transaction no.', text: `No. ${SHARED_PIECE_NUMBER} (number limit) on ${plural(m.sharedPieceLines, 'entry', 'entries')}`, count: m.sharedPieceLines, to: ROUTES.ledgerByAccount })
  }
  if (m.notValidatedCount > 0) {
    attention.push({ key: 'validate', title: 'Not validated yet', text: 'Lock entries before closing', count: m.notValidatedCount, to: ROUTES.ledgerValidateMovements })
  }
  if (yearLocked) {
    attention.push({ key: 'locked', title: `${fy.name} locked`, text: closure.data ?? 'The fiscal year is locked', count: 0, to: ROUTES.ledgerAnnualClosure })
  }

  const chartData = m.months.map((x) => ({ label: x.label, debit: x.debit, credit: x.credit, lines: x.lines }))
  const maxClass = Math.max(...m.classes.map((c) => c.balance), 0)
  const unbalanced = m.unbalancedCount

  return (
    <DashboardFrame
      header={
        <>
          {banner}
          {filters}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <KpiCard
              label="Total debit"
              unit="ZMW"
              value={formatMoney(m.totalDebit)}
              caption={plural(m.debitLines, 'debit line')}
              icon={CircleDollarSign}
              color="blue"
              spark={m.months.map((x) => x.debit)}
            />
            <KpiCard
              label="Total credit"
              unit="ZMW"
              value={formatMoney(m.totalCredit)}
              caption={plural(m.creditLines, 'credit line')}
              icon={CircleDollarSign}
              color="cyan"
              spark={m.months.map((x) => x.credit)}
              sparkColor="#06b6d4"
            />
            <KpiCard
              label="Debit − credit"
              unit="ZMW"
              value={formatMoney(m.difference)}
              caption={Math.abs(m.difference) < 0.005 ? 'Balanced' : 'Not balanced'}
              icon={Scale}
              color="green"
              tone={Math.abs(m.difference) < 0.005 ? 'good' : 'bad'}
              spark={m.months.map((x) => x.debit - x.credit)}
              sparkColor="#22c55e"
            />
            <KpiCard label="Transactions" value={formatNumber(m.transactionCount)} caption={`${plural(m.lineCount, 'ledger line')} · ${plural(m.accountCount, 'account')}`} icon={Hash} color="violet" />
            <KpiCard
              label="Unbalanced transactions"
              value={formatNumber(unbalanced)}
              caption={unbalanced === 0 ? 'Every transaction balances' : 'Debit and credit differ'}
              icon={AlertTriangle}
              color="amber"
              tone={unbalanced === 0 ? 'good' : 'bad'}
            />
            <KpiCard
              label="Not yet exported"
              value={formatNumber(m.notExportedCount)}
              caption={`${formatNumber(m.notValidatedCount)} not validated${m.lastEntry ? ` · last entry ${shortDay(m.lastEntry)}` : ''}`}
              icon={Archive}
              color="rose"
            />
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2">
          <SectionHeading icon={BarChart2}>Debit vs credit by month</SectionHeading>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-1 mt-2 text-sm">
            <span className="text-xs text-text-faint">{fy.name}</span>
            <span>
              <span className="text-xs text-text-faint mr-1">ZMW</span>
              <strong className="text-text!">{formatMoney(m.totalDebit)}</strong> <span className="text-xs text-text-faint">Debit {whenLabel}</span>
            </span>
            <span>
              <span className="text-xs text-text-faint mr-1">ZMW</span>
              <strong className="text-text!">{formatMoney(m.totalCredit)}</strong> <span className="text-xs text-text-faint">Credit {whenLabel}</span>
            </span>
            <span>
              <strong className="text-text!">{formatNumber(m.lineCount)}</strong> <span className="text-xs text-text-faint">Ledger lines</span>
            </span>
          </div>
          {/* 260px is the chart's own minimum height, reserved before the chart code arrives so nothing below moves. */}
          <div className="flex-1 min-h-[260px] mt-3">
            <Suspense fallback={<p className="text-sm text-text-faint">Loading chart…</p>}>
              <LedgerMonthlyChart data={chartData} />
            </Suspense>
          </div>
        </Card>

        <Card>
          <SectionHeading icon={Layers}>Balance by account class</SectionHeading>
          <ul className="mt-3 space-y-3">
            {m.classes.map((c) => (
              <li key={c.key} className="space-y-1">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-text!">
                    {classLabel(c.key)} <span className="text-xs text-text-faint">{plural(c.accounts, 'acct')}</span>
                  </span>
                  <span className="tabular-nums text-text!">
                    {formatMoney(c.balance)}
                    <DrCr side={c.side} />
                  </span>
                </div>
                <Bar share={maxClass > 0 ? c.balance / maxClass : 0} className={CLASS_BAR[c.key]} />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3 text-sm">
            <span className="font-semibold text-text!">{m.netResult < 0 ? 'Net loss' : 'Net profit'}</span>
            <span className={`tabular-nums font-bold ${m.netResult < 0 ? 'text-danger' : 'text-success'}`}>
              {m.netResult < 0 ? '−' : ''}
              {formatMoney(Math.abs(m.netResult))} <span className="text-xs font-medium text-text-muted">ZMW</span>
            </span>
          </div>
          <p className="mt-2 text-xs text-text-faint">
            Net result = income − expenses. Assets, liabilities and equity: balance at {longDay(period.end)}. Income and expenses: {fy.name}.
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <SectionHeading icon={Trophy}>Top accounts by balance</SectionHeading>
            <ViewAllLink to={ROUTES.ledgerByAccount} />
          </div>
          {m.topAccounts.length === 0 ? (
            <EmptyPanel icon={Trophy} title="No ledger lines" text="" />
          ) : (
            <ul className="soft-scrollbar mt-3 max-h-80 space-y-3 overflow-y-auto">
              {m.topAccounts.map((a) => (
                <li key={a.number} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate text-text!">
                      <span className="font-semibold">{a.number}</span> {a.label}
                    </span>
                    <span className="shrink-0 tabular-nums text-text!">
                      {formatMoney(a.amount)}
                      <DrCr side={a.side} />
                    </span>
                  </div>
                  <Bar share={a.share} className="bg-brand" />
                  <p className="text-xs text-text-faint">
                    {a.className} · {plural(a.lines, 'line')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <SectionHeading icon={BookText}>Journals</SectionHeading>
            <ViewAllLink to={ROUTES.ledgerList} />
          </div>
          {m.journals.length === 0 ? (
            <EmptyPanel icon={BookText} title="No ledger lines" text="" />
          ) : (
            <>
              <ul className="soft-scrollbar mt-3 max-h-64 divide-y divide-border overflow-y-auto">
                {m.journals.map((j) => (
                  <li key={j.code} className="py-2 text-sm">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-text!">{j.name}</span>
                      <span className="tabular-nums text-xs text-text-muted">
                        Dr {formatMoney(j.debit)} · Cr {formatMoney(j.credit)}
                      </span>
                    </div>
                    <p className="text-xs text-text-faint">
                      {j.code} · {plural(j.entries, 'entry', 'entries')} · {plural(j.transactions, 'transaction')}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-2 space-y-1 border-t border-border pt-2 text-sm">
                <div className="flex justify-between">
                  <span className="font-semibold text-text!">
                    Total debit <span className="text-xs font-normal text-text-faint">· {plural(m.lineCount, 'entry', 'entries')}</span>
                  </span>
                  <span className="tabular-nums text-text!">
                    {formatMoney(m.totalDebit)} <span className="text-xs text-text-muted">ZMW</span>
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-semibold text-text!">Total credit</span>
                  <span className="tabular-nums text-text!">
                    {formatMoney(m.totalCredit)} <span className="text-xs text-text-muted">ZMW</span>
                  </span>
                </div>
              </div>
            </>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex items-center justify-between">
              <SectionHeading icon={ListChecks}>Needs Your Attention</SectionHeading>
              <ViewAllLink to={ROUTES.ledgerByAccount} />
            </div>
            {attention.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-text-muted">
                <CheckCircle2 size={16} className="text-success" /> Nothing needs your attention.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {attention.map((a) => (
                  <li key={a.key}>
                    <Link to={a.to} className="flex items-center justify-between gap-3 py-2 hover:bg-surface-hover/50">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-text!">{a.title}</span>
                        <span className="block truncate text-xs text-text-faint">{a.text}</span>
                      </span>
                      {a.count > 0 && <span className="shrink-0 rounded-full bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">{formatNumber(a.count)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <ActionGroupCard
            icon={Zap}
            title="Quick Actions"
            actions={[
              { icon: Plus, label: 'New transaction', path: ROUTES.ledgerCreate },
              { icon: Layers, label: 'View by account', path: ROUTES.ledgerByAccount },
              { icon: Rows3, label: 'Journals', path: ROUTES.ledgerList },
              { icon: Scale, label: 'Balance', path: ROUTES.ledgerAccountBalance },
              { icon: Download, label: 'Export', path: ROUTES.ledgerExportAccountingDocuments },
              { icon: Lock, label: 'Closure', path: ROUTES.ledgerAnnualClosure },
            ]}
          />
        </div>
      </div>

      <Card className="!p-0 !h-auto overflow-hidden">
        <div className="flex items-center justify-between p-4">
          <SectionHeading icon={History}>Latest entries</SectionHeading>
          <ViewAllLink to={ROUTES.ledgerByAccount} />
        </div>
        {m.latest.length === 0 ? (
          <EmptyPanel icon={History} title="No ledger lines" text="" />
        ) : (
          <div className="soft-scrollbar max-h-96 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-y border-border bg-surface">
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Transaction</th>
                  <th className="px-4 py-2.5 font-medium">Journal</th>
                  <th className="px-4 py-2.5 font-medium">Account</th>
                  <th className="px-4 py-2.5 font-medium">Label</th>
                  <th className="px-4 py-2.5 font-medium text-right">Debit</th>
                  <th className="px-4 py-2.5 font-medium text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {m.latest.map((l) => (
                  <tr key={l.id} className="border-b border-border last:border-0 hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-2.5 whitespace-nowrap text-text-muted">{longDay(l.date)}</td>
                    <td className="px-4 py-2.5">
                      <Link to={ROUTES.ledgerPieceDetail.replace(':pieceNum', l.pieceNum)} className="font-medium text-brand hover:underline">
                        {l.pieceNum}
                      </Link>
                      {l.docRef && <span className="block text-xs text-text-faint">{l.docRef}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <JournalBadge code={l.journal} />
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-semibold text-text!">{l.account}</span>
                      {l.accountLabel && <span className="block max-w-56 truncate text-xs text-text-faint">{l.accountLabel}</span>}
                    </td>
                    <td className="px-4 py-2.5 max-w-72 truncate text-text-muted">{l.label}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-text-muted">{l.debit ? formatMoney(l.debit) : '–'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-text-muted">{l.credit ? formatMoney(l.credit) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </DashboardFrame>
  )
}
