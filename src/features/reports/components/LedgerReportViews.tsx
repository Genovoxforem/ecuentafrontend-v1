import { Fragment, useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { ROUTES } from '../../../routes'
import type { ReportPeriod } from '../classicReports.data'
import { usDate } from '../reportFormat'
import { groupLines, ledgerTotals, searchLines, useAccountLabels, useLedgerLines, type LedgerLine } from '../ledgerReports.data'
import { KpiCard, ReportError, ReportLoading } from './ReportWidgets'
import { FilterSelect, FilterText, moneyText, presetPeriod } from './StockReportShell'

// The four journals and "General ledger by account" as the redesigned live pages (16 Dec 2026), from ledgerReports.data.ts.

const piece = (l: LedgerLine) => (l.piece ? ROUTES.ledgerPieceDetail.replace(':pieceNum', l.piece) : null)
const th = 'whitespace-nowrap px-3 py-2 text-xs font-medium uppercase text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'

// the live journal period list; the fiscal year is the calendar year here (list.php opens on 2026-01-01 .. 2026-12-31 when no period is sent)
const JOURNAL_PERIODS = [
  { value: 'fiscal', label: 'This fiscal year' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_quarter', label: 'This quarter' },
  { value: 'this_year', label: 'This calendar year' },
  { value: 'last_year', label: 'Last year' },
  { value: 'all', label: 'All dates' },
]
const periodOf = (v: string) => presetPeriod(v === 'fiscal' ? 'this_year' : v)

function PeriodPicker({ value, onChange }: { value: ReportPeriod | null; onChange: (p: ReportPeriod | null) => void }) {
  const preset = value === null ? 'all' : (JOURNAL_PERIODS.find((p) => p.value !== 'all' && periodOf(p.value)?.start === value.start && periodOf(p.value)?.end === value.end)?.value ?? 'custom')
  const set = (k: 'start' | 'end', v: string) => {
    if (!v) return
    const next = { start: value?.start ?? v, end: value?.end ?? v, [k]: v }
    if (next.start <= next.end) onChange(next)
  }
  return (
    <>
      <FilterSelect label="Period" value={preset} onChange={(v) => v !== 'custom' && onChange(periodOf(v))} options={[{ value: 'custom', label: 'Custom period' }, ...JOURNAL_PERIODS]} />
      <FilterText label="From" type="date" value={value?.start ?? ''} onChange={(v) => set('start', v)} />
      <FilterText label="To" type="date" value={value?.end ?? ''} onChange={(v) => set('end', v)} />
    </>
  )
}

function Header({ title, subtitle, icon }: { title: string; subtitle?: string; icon?: ReactNode }) {
  return (
    <>
      {subtitle && <BannerNote>{subtitle}</BannerNote>}
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        {icon ?? <BookOpen size={20} className="text-brand" />} {title}
      </h2>
    </>
  )
}

const EMPTY = (
  <div className="py-10 text-center">
    <p className="font-semibold text-text!">No record found</p>
    <p className="text-sm text-text-muted">Change the period or clear filters.</p>
  </div>
)

// ---- Journals ------------------------------------------------------------------------------------------------------------------------------------------

const JOURNALS = {
  purchase: { title: 'Purchase - Journals', docType: 'supplier_invoice' },
  sales: { title: 'Sales - Journals', docType: 'customer_invoice' },
  expense: { title: 'Expense - Journals', docType: 'expense_report' },
  finance: { title: 'Finance - Journals', docType: 'bank' },
} as const

type View = 'flat' | 'account' | 'subledger'

export function JournalReportView({ kind }: { kind: keyof typeof JOURNALS }) {
  const def = JOURNALS[kind]
  const [period, setPeriod] = useState<ReportPeriod | null>(() => periodOf('fiscal'))
  const [accountFrom, setAccountFrom] = useState('')
  const [accountTo, setAccountTo] = useState('')
  const [includeExported, setIncludeExported] = useState(false)
  const [search, setSearch] = useState('')
  const [view, setView] = useState<View>('flat')
  const needle = useDeferredValue(search)
  const q = useLedgerLines({ period, docType: def.docType, accountFrom, accountTo, includeExported })
  const accounts = useAccountLabels()
  const lines = useMemo(() => searchLines(q.data ?? [], needle), [q.data, needle])
  const t = ledgerTotals(lines)
  const headers = ['Num. transaction', 'Journal', 'Date', 'Accounting doc.', 'Account', 'Subledger account', 'Label', 'Debit', 'Credit']
  const row = (l: LedgerLine) => {
    const to = piece(l)
    return (
      <tr key={l.id} className="border-b border-border hover:bg-surface-hover">
        <td className="px-3 py-2">{to ? <Link to={to} className="text-brand hover:underline">{l.piece}</Link> : l.piece}</td>
        <td className="px-3 py-2">{l.journal}</td>
        <td className="whitespace-nowrap px-3 py-2">{usDate(l.date)}</td>
        <td className="px-3 py-2">{l.docRef}</td>
        <td className="px-3 py-2">{l.account}</td>
        <td className="px-3 py-2">{l.subledger}</td>
        <td className="px-3 py-2">{l.label}</td>
        <td className={num}>{moneyText(l.debit)}</td>
        <td className={num}>{moneyText(l.credit)}</td>
      </tr>
    )
  }
  const groups = view === 'flat' ? null : groupLines(lines, view, accounts.data?.labels)
  const toggle = (v: View, label: string) => (
    <button type="button" onClick={() => setView(v)} aria-pressed={view === v} className={`text-sm ${view === v ? 'font-semibold text-brand' : 'text-brand/80 hover:underline'}`}>
      {label}
    </button>
  )
  return (
    <div className="space-y-4">
      <Header title={def.title} />
      <div className="flex flex-wrap items-center gap-4 text-sm text-text-muted">
        <span>
          Journal lines of type <b className="text-text!">{def.docType}</b>.
        </span>
        {toggle('flat', 'View flat list')}
        {toggle('account', 'Group by general ledger account')}
        {toggle('subledger', 'Group by subledger account')}
        <label className="flex items-center gap-1.5 text-brand/80">
          <input type="checkbox" checked={includeExported} onChange={(e) => setIncludeExported(e.target.checked)} /> Include docs already exported
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard label="Debit" value={moneyText(t.debit)} tone="blue" />
        <KpiCard label="Credit" value={moneyText(t.credit)} tone="green" />
        <KpiCard label="Difference" value={`${moneyText(Math.abs(t.difference))} ${t.difference < 0 ? 'Cr' : 'Dr'}`} tone="amber" />
        <KpiCard label="Entries" value={String(t.entries)} tone="rose" />
      </div>
      <Card className="!h-auto space-y-3">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <PeriodPicker value={period} onChange={setPeriod} />
          <FilterText label="Search" value={search} onChange={setSearch} placeholder="Search document, label, account…" />
          <FilterSelect label="Account from" value={accountFrom} onChange={setAccountFrom} options={accounts.data?.options ?? []} blank="Account from" />
          <FilterSelect label="Account to" value={accountTo} onChange={setAccountTo} options={accounts.data?.options ?? []} blank="Account to" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-text-muted">{lines.length} lines</span>
          <button
            type="button"
            onClick={() => {
              setPeriod(periodOf('fiscal'))
              setAccountFrom('')
              setAccountTo('')
              setSearch('')
              setIncludeExported(false)
            }}
            className="text-sm font-medium text-brand hover:underline"
          >
            Reset
          </button>
          <div className="ml-auto">
            <TableExportButtons title={def.title} getExportData={() => ({ headers, rows: lines.map((l) => [l.piece, l.journal, usDate(l.date), l.docRef, l.account, l.subledger, l.label, moneyText(l.debit), moneyText(l.credit)]) })} />
          </div>
        </div>
      </Card>
      {q.isLoading && <ReportLoading label={`Loading ${def.title.toLowerCase()}…`} />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table data-no-sort className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  {headers.map((h, i) => (
                    <th key={h} className={`${th} ${i >= 7 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={9}>{EMPTY}</td>
                  </tr>
                ) : groups ? (
                  groups.map((g) => (
                    <Fragment key={g.key}>
                      <tr className="border-b border-border bg-surface-alt">
                        <td colSpan={9} className="px-3 py-2 font-semibold text-text!">
                          {g.title}
                        </td>
                      </tr>
                      {g.lines.map(row)}
                      <tr className="border-b border-border font-semibold">
                        <td colSpan={7} className="px-3 py-2 text-right">
                          Total for {g.key || '—'}:
                        </td>
                        <td className={num}>{moneyText(g.debit)}</td>
                        <td className={num}>{moneyText(g.credit)}</td>
                      </tr>
                    </Fragment>
                  ))
                ) : (
                  lines.map(row)
                )}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-text!">
                  <td colSpan={7} className="px-3 py-2 text-xs uppercase">
                    Total ({lines.length} lines, all pages)
                  </td>
                  <td className={num}>{moneyText(t.debit)}</td>
                  <td className={num}>{moneyText(t.credit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

// ---- General ledger by account ------------------------------------------------------------------------------------------------------------------------

export function GeneralLedgerByAccountView() {
  const [period, setPeriod] = useState<ReportPeriod | null>(() => periodOf('fiscal'))
  const [search, setSearch] = useState('')
  const needle = useDeferredValue(search)
  const q = useLedgerLines({ period })
  const accounts = useAccountLabels()
  const lines = useMemo(() => searchLines(q.data ?? [], needle), [q.data, needle])
  const groups = groupLines(lines, 'account', accounts.data?.labels)
  const t = ledgerTotals(lines)
  const headers = ['Num. transaction', 'Journal', 'Date', 'Accounting doc.', 'Label', 'Conversion debit', 'Conversion credit', 'Currency code', 'Currency amount', 'Debit(ZMW)', 'Credit(ZMW)', 'Date export']
  const amt = (v: number) => (v ? moneyText(v) : '')
  return (
    <div className="space-y-4">
      <Header title="General ledger by account" subtitle="Bookkeeping movements grouped by accounting account, with subtotals and balance per account." />
      <Card className="!h-auto space-y-3">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <PeriodPicker value={period} onChange={setPeriod} />
          <FilterText label="Search" value={search} onChange={setSearch} placeholder="Search document, label, account…" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-text!">Operations - View by accounting account (Ledger)</span>
          <span className="rounded-full bg-surface-alt px-2 text-sm text-text-muted">{lines.length}</span>
          <div className="ml-auto">
            <TableExportButtons
              title="General ledger by account"
              getExportData={() => ({
                headers: ['Account', ...headers],
                rows: groups.flatMap((g) => g.lines.map((l) => [g.key, l.piece, l.journal, usDate(l.date), l.docRef, l.label, amt(l.curDebit), amt(l.curCredit), l.currency, l.currencyAmount ? l.currencyAmount.toFixed(8) : '', moneyText(l.debit), moneyText(l.credit), l.dateExport ? usDate(l.dateExport) : ''])),
              })}
            />
          </div>
        </div>
      </Card>
      {q.isLoading && <ReportLoading label="Loading the general ledger…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table data-no-sort className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  {headers.map((h, i) => (
                    <th key={h} className={`${th} ${i >= 5 && i !== 7 && i !== 11 ? 'text-right' : ''}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.length === 0 && (
                  <tr>
                    <td colSpan={12}>{EMPTY}</td>
                  </tr>
                )}
                {groups.map((g) => {
                  const balance = g.debit - g.credit
                  return (
                    <Fragment key={g.key}>
                      <tr className="border-b border-border bg-surface-alt">
                        <td colSpan={12} className="px-3 py-2 font-semibold text-text!">
                          {g.title}
                        </td>
                      </tr>
                      {g.lines.map((l) => {
                        const to = piece(l)
                        return (
                          <tr key={l.id} className="border-b border-border hover:bg-surface-hover">
                            <td className="px-3 py-2">{to ? <Link to={to} className="text-brand hover:underline">{l.piece}</Link> : l.piece}</td>
                            <td className="px-3 py-2">{l.journal}</td>
                            <td className="whitespace-nowrap px-3 py-2">{usDate(l.date)}</td>
                            <td className="px-3 py-2">{l.docRef}</td>
                            <td className="px-3 py-2">{l.label}</td>
                            <td className={num}>{l.currencyAmount ? moneyText(l.curDebit) : ''}</td>
                            <td className={num}>{l.currencyAmount ? moneyText(l.curCredit) : ''}</td>
                            <td className="px-3 py-2">{l.currency}</td>
                            <td className={num}>{l.currencyAmount ? l.currencyAmount.toFixed(8) : ''}</td>
                            <td className={num}>{moneyText(l.debit)}</td>
                            <td className={num}>{moneyText(l.credit)}</td>
                            <td className="px-3 py-2">{l.dateExport ? usDate(l.dateExport) : ''}</td>
                          </tr>
                        )
                      })}
                      <tr className="border-b border-border font-semibold">
                        <td colSpan={9} className="px-3 py-2 text-right">
                          Total for accounting account {g.key}:
                        </td>
                        <td className={num}>{moneyText(g.debit)}</td>
                        <td className={num}>{moneyText(g.credit)}</td>
                        <td />
                      </tr>
                      <tr className="border-b border-border font-semibold">
                        <td colSpan={9} className="px-3 py-2 text-right">
                          Balance:
                        </td>
                        <td className={num}>{balance > 0 ? moneyText(balance) : ''}</td>
                        <td className={num}>{balance <= 0 ? moneyText(Math.abs(balance)) : ''}</td>
                        <td />
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
              {groups.length > 0 && (
                <tfoot>
                  <tr className="font-semibold text-text!">
                    <td colSpan={9} className="px-3 py-2">
                      Total
                    </td>
                    <td className={num}>{moneyText(t.debit)}</td>
                    <td className={num}>{moneyText(t.credit)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

