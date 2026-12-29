import { useMemo, useState } from 'react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney } from '../../../utils/format'
import { useCompanyCurrency } from '../../reports/turnoverReports.data'
import {
  fiscalYearOf,
  IE_BASES,
  IE_NOTES,
  IE_PRESETS,
  IE_WARN_UNRELIABLE,
  presetRange,
  useIncomeExpenses,
  type IeBasis,
  type IeCell,
  type IePreset,
} from '../incomeExpenses.data'

// General Ledger > Reporting > MenuReportInOut = the redesigned live "Income and expenses" (compta/resultat/index.php, js/resultat-index.js,
// newecuenta 29 Dec 2026): Period / From / To / Based on / Search month / Only months with activity with Show and Reset, the six cards (Income,
// Expenses, Result, Margin, Best month, Months with activity), "Result by fiscal year" (Expenses / Income per fiscal year, Total, Accounting
// result) and "By month" (Month, Fiscal year, Expenses, Income, Result, Income vs expenses bars; 24 a page of 12 / 24 / 48 / 120) with CSV /
// Excel / PDF. Data: incomeExpenses.data.ts. Not available (no key API): the Customer / supplier filter and periods longer than four fiscal years.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const money = (n: number) => formatMoney(n)

interface MonthRow {
  key: string
  label: string
  fy: number
  fyLabel: string
  year: number
  month: number
  expense: number
  income: number
  result: number
  hasData: boolean
}

function Kpi({ label, value, note, tone }: { label: string; value: string; note: string; tone?: 'pos' | 'neg' | 'in' | 'out' }) {
  const fig = tone === 'neg' ? 'text-danger-fg' : tone === 'pos' || tone === 'in' ? 'text-success-fg' : tone === 'out' ? 'text-warning-fg' : 'text-text'
  return (
    <div className="rounded-xl border border-border bg-surface-alt px-4 py-3">
      <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{label}</span>
      <span className={`mt-1 block text-xl font-bold ${fig}`}>{value}</span>
      <span className="mt-0.5 block text-xs text-text-muted">{note || '\u00a0'}</span>
    </div>
  )
}

export function ReportingAreaPage() {
  const currency = useCompanyCurrency().data ?? ''
  const initial = presetRange('fy4', 1) as [string, string]
  const [draft, setDraft] = useState({ preset: 'fy4' as IePreset, from: initial[0], to: initial[1], basis: 'BOOKKEEPING' as IeBasis, nonempty: false })
  const [applied, setApplied] = useState(draft)
  const [fmSeen, setFmSeen] = useState(1)
  const lastFy = fiscalYearOf(applied.to || initial[1], fmSeen)
  const q = useIncomeExpenses(lastFy, applied.basis)
  // the company's first fiscal month comes with the answer (live C.fiscal_month_start)
  const fm = q.data?.fiscalMonthStart ?? fmSeen
  if (fm !== fmSeen) setFmSeen(fm)
  const fyLabel = (fy: number) => (fm === 1 ? String(fy) : `${fy}-${fy + 1}`)

  const { cells, years, rows } = useMemo(() => {
    const from = applied.from.slice(0, 7)
    const to = applied.to.slice(0, 7)
    const label = (fy: number) => (fm === 1 ? String(fy) : `${fy}-${fy + 1}`)
    const cells = (q.data?.cells ?? []).filter((c) => {
      const k = `${c.year}-${String(c.month).padStart(2, '0')}`
      return (!from || k >= from) && (!to || k <= to)
    })
    const years = [...new Set(cells.map((c) => c.fy))].sort((a, b) => a - b)
    const rows: MonthRow[] = cells
      .map((c: IeCell) => ({
        key: `${c.year}-${c.month}`,
        label: `${MONTHS[c.month - 1]} ${c.year}`,
        fy: c.fy,
        fyLabel: label(c.fy),
        year: c.year,
        month: c.month,
        expense: c.expense,
        income: c.income,
        result: c.income - c.expense,
        hasData: c.income !== 0 || c.expense !== 0,
      }))
      .sort((a, b) => a.year - b.year || a.month - b.month)
    return { cells, years, rows }
  }, [q.data, applied.from, applied.to, fm])

  const listRows = applied.nonempty ? rows.filter((r) => r.hasData) : rows
  const totals = useMemo(() => {
    const income = listRows.reduce((s, r) => s + r.income, 0)
    const expense = listRows.reduce((s, r) => s + r.expense, 0)
    const active = listRows.filter((r) => r.hasData)
    const best = active.reduce<MonthRow | null>((b, r) => (!b || r.result > b.result ? r : b), null)
    const worst = active.reduce<MonthRow | null>((w, r) => (!w || r.result < w.result ? r : w), null)
    return { income, expense, result: income - expense, margin: income ? ((income - expense) / income) * 100 : null, best, worst, months: active.length }
  }, [listRows])
  const max = listRows.reduce((m, r) => Math.max(m, Math.abs(r.income), Math.abs(r.expense)), 0)

  const tooLong = !!(applied.from && fiscalYearOf(applied.from, fm) < lastFy - 3)
  const basisLabel = applied.basis === 'BOOKKEEPING' ? 'Ledger (bookkeeping)' : (IE_BASES.find((b) => b.value === applied.basis)?.label ?? '')
  const byKey = new Map(cells.map((c) => [`${c.fy}:${c.month}`, c]))
  const fiscalMonths = Array.from({ length: 12 }, (_, i) => ((fm - 1 + i) % 12) + 1)
  const yearTotals = years.map((fy) => {
    const ys = cells.filter((c) => c.fy === fy)
    const expense = ys.reduce((s, c) => s + c.expense, 0)
    const income = ys.reduce((s, c) => s + c.income, 0)
    return { fy, expense, income, result: income - expense }
  })

  const apply = (next = draft) => setApplied(next)
  const setPreset = (p: IePreset) => {
    const r = presetRange(p, fm)
    const next = r ? { ...draft, preset: p, from: r[0], to: r[1] } : { ...draft, preset: p }
    setDraft(next)
    if (r) apply(next)
  }
  const reset = () => {
    const r = presetRange('fy4', fm) as [string, string]
    const next = { preset: 'fy4' as IePreset, from: r[0], to: r[1], basis: draft.basis, nonempty: false }
    setDraft(next)
    apply(next)
  }

  const columns: DataColumn<MonthRow>[] = [
    { key: 'period', header: 'Month', sort: true, value: (r) => r.year * 100 + r.month, cell: (r) => <span className={r.hasData ? 'text-text' : 'text-text-muted'}>{r.label}</span> },
    { key: 'fy', header: 'Fiscal year', value: (r) => r.fyLabel },
    { key: 'expense', header: 'Expenses', sort: true, num: true, value: (r) => r.expense, cell: (r) => money(r.expense) },
    { key: 'income', header: 'Income', sort: true, num: true, value: (r) => r.income, cell: (r) => money(r.income) },
    {
      key: 'result',
      header: 'Result',
      sort: true,
      num: true,
      value: (r) => r.result,
      cell: (r) => <span className={r.result < 0 ? 'text-danger-fg' : r.result > 0 ? 'text-success-fg' : ''}>{money(r.result)}</span>,
    },
    {
      key: 'bar',
      header: 'Income vs expenses',
      value: () => '',
      className: 'min-w-40',
      cell: (r) => (
        <span className="flex flex-col gap-0.5" aria-hidden="true">
          <span className="h-1.5 rounded bg-success" style={{ width: `${max ? Math.round((Math.abs(r.income) / max) * 100) : 0}%` }} />
          <span className="h-1.5 rounded bg-danger" style={{ width: `${max ? Math.round((Math.abs(r.expense) / max) * 100) : 0}%` }} />
        </span>
      ),
    },
  ]

  const warn = applied.basis !== 'BOOKKEEPING' ? IE_WARN_UNRELIABLE : ''
  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>Money in and money out for each month, with the result per fiscal year.</BannerNote>
      <form
        className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault()
          apply()
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
          Period
          <select value={draft.preset} onChange={(e) => setPreset(e.target.value as IePreset)} className={CONTROL}>
            {IE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
          From
          <input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value, preset: 'custom' })} className={CONTROL} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
          To
          <input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value, preset: 'custom' })} className={CONTROL} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-text-muted">
          Based on
          <select
            value={draft.basis}
            onChange={(e) => {
              const next = { ...draft, basis: e.target.value as IeBasis }
              setDraft(next)
              apply(next)
            }}
            className={CONTROL}
          >
            {IE_BASES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-text">
          <input
            type="checkbox"
            checked={draft.nonempty}
            onChange={(e) => {
              const next = { ...draft, nonempty: e.target.checked }
              setDraft(next)
              apply(next)
            }}
          />{' '}
          Only months with activity
        </label>
        <span className="flex gap-2 pb-0.5">
          <button type="submit" className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:opacity-90">
            Show
          </button>
          <button type="button" onClick={reset} className="rounded-md px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            Reset
          </button>
        </span>
      </form>
      {(warn || tooLong) && (
        <p className="rounded-lg border border-warning/40 bg-warning-bg/50 px-4 py-2.5 text-sm text-text">
          {[warn, tooLong ? 'Only the last four fiscal years of this period can be shown.' : ''].filter(Boolean).join(' ')}
        </p>
      )}
      {q.error ? (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger-bg px-4 py-2.5 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Could not load the report.'}{' '}
          <button type="button" onClick={() => void q.refetch()} className="font-semibold underline">
            Retry
          </button>
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Income" value={money(totals.income)} note={currency} tone="in" />
        <Kpi label="Expenses" value={money(totals.expense)} note={currency} tone="out" />
        <Kpi label="Result" value={money(totals.result)} note={totals.result >= 0 ? 'Surplus' : 'Deficit'} tone={totals.result >= 0 ? 'pos' : 'neg'} />
        <Kpi label="Margin" value={totals.margin == null ? '-' : `${totals.margin.toFixed(1)}%`} note="Result / income" />
        <Kpi label="Best month" value={totals.best ? money(totals.best.result) : '-'} note={totals.best ? totals.best.label : 'No activity'} />
        <Kpi label="Months with activity" value={String(totals.months)} note={totals.worst ? `Weakest: ${totals.worst.label}` : ''} />
      </div>

      <section className="rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-4 py-3">
          <h3 className="text-base font-semibold text-text">Result by fiscal year</h3>
          <span className="text-sm text-text-muted">
            Based on: {basisLabel} · {applied.from} to {applied.to}
          </span>
        </div>
        <div className="overflow-x-auto">
          {q.isLoading ? (
            <p className="px-4 py-6 text-sm text-text-muted">Loading…</p>
          ) : !years.length ? (
            <p className="px-4 py-6 text-sm text-text-muted">No data for this period.</p>
          ) : (
            <table data-no-sort data-no-autopage className="w-full text-sm">
              <thead>
                <tr>
                  <th rowSpan={2} className="px-3 py-2 text-left">
                    Month
                  </th>
                  {years.map((fy) => (
                    <th key={fy} colSpan={2} className="border-l border-border px-3 py-2 text-right">
                      {fyLabel(fy)}
                    </th>
                  ))}
                </tr>
                <tr>
                  {years.map((fy) => [
                    <th key={`${fy}e`} className="border-l border-border px-3 py-2 text-right">
                      Expenses
                    </th>,
                    <th key={`${fy}i`} className="px-3 py-2 text-right">
                      Income
                    </th>,
                  ])}
                </tr>
              </thead>
              <tbody>
                {fiscalMonths.map((mo) => (
                  <tr key={mo} className="border-t border-border">
                    <td className="px-3 py-1.5">{MONTHS[mo - 1]}</td>
                    {years.map((fy) => {
                      const c = byKey.get(`${fy}:${mo}`)
                      const has = !!c && (c.income !== 0 || c.expense !== 0)
                      return [
                        <td key={`${fy}e`} className="border-l border-border px-3 py-1.5 text-right tabular-nums">
                          {c && c.expense !== 0 ? money(c.expense) : ''}
                        </td>,
                        <td key={`${fy}i`} className="px-3 py-1.5 text-right tabular-nums">
                          {c && has ? money(c.income) : ''}
                        </td>,
                      ]
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-semibold">
                  <td className="px-3 py-2">{applied.basis === 'BOOKKEEPING' ? 'Total' : 'Total (incl. tax)'}</td>
                  {yearTotals.map((y) => [
                    <td key={`${y.fy}e`} className="border-l border-border px-3 py-2 text-right tabular-nums">
                      {money(y.expense)}
                    </td>,
                    <td key={`${y.fy}i`} className="px-3 py-2 text-right tabular-nums">
                      {money(y.income)}
                    </td>,
                  ])}
                </tr>
                <tr className="border-t border-border font-bold">
                  <td className="px-3 py-2">Accounting result</td>
                  {yearTotals.map((y) => (
                    <td key={y.fy} colSpan={2} className={`border-l border-border px-3 py-2 text-right tabular-nums ${y.result < 0 ? 'text-danger-fg' : 'text-success-fg'}`}>
                      {money(y.result)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          )}
        </div>
        <p className="border-t border-border px-4 py-2 text-xs text-text-muted">{IE_NOTES[applied.basis]}</p>
      </section>

      <section className="flex min-h-0 flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-base font-semibold text-text">By month</h3>
          <span className="text-sm text-text-muted">
            {listRows.length} month{listRows.length === 1 ? '' : 's'}
          </span>
        </div>
        <DataTable
          mode="client"
          columns={columns}
          rows={q.isLoading ? undefined : listRows}
          loading={q.isLoading}
          fetching={q.isFetching && !q.isLoading}
          initialQuery={{ per: 24, sort: 'period', dir: 'asc' }}
          perPageOptions={[12, 24, 48, 120]}
          searchPlaceholder="e.g. March or 2026"
          searchMatch={(r, s) => `${r.label} ${r.fyLabel}`.toLowerCase().includes(s.toLowerCase())}
          emptyTitle="No months match these filters."
          getRowId={(r) => r.key}
          exportTitle="Income and expenses"
          exportFormats={['csv', 'excel', 'pdf']}
          exportData={(list) => ({
            headers: ['Month', 'Fiscal year', 'Expenses', 'Income', 'Result'],
            rows: list.map((r) => [r.label, r.fyLabel, money(r.expense), money(r.income), money(r.result)]),
          })}
          footerRow={(list) => {
            const e = list.reduce((s, r) => s + r.expense, 0)
            const i = list.reduce((s, r) => s + r.income, 0)
            return (
              <tr className="font-semibold">
                <td className="px-3 py-2">Total</td>
                <td />
                <td className="px-3 py-2 text-right tabular-nums">{money(e)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(i)}</td>
                <td className={`px-3 py-2 text-right tabular-nums ${i - e < 0 ? 'text-danger-fg' : 'text-success-fg'}`}>{money(i - e)}</td>
                <td />
              </tr>
            )
          }}
        />
      </section>
    </div>
  )
}
