import { fapiGet } from '../../api/fapiEnvelope'
import { fmt } from './reportFormat'
import type { BalanceSheet, BalanceLine, ReportPeriod, StatementCell, StatementTable } from './classicReports.data'

// The Business Overview statements, on key-authenticated fapi since 3 Dec 2026 (API #460-#465). Each was compared with its classic page by the backend
// (row by row on live data); the classic pages (compta/resultat/profitloss.php, statementreport.php, incomeexpense.php, trading_profitloss.php,
// cashflow_report.php, balancesheet_horizontal.php / _vertical.php) are no longer read. Every endpoint takes the period as date_from / date_to
// (YYYY-MM-DD); Profit and Loss and the balance sheets also take year (the classic yearOnly). The statements are drawn as the classic tables:
// Code | Particulars | Amount | Net Amount, a heading row per block, header / subtotal / total lines in bold, amounts with two decimals.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Line = { type: string; code?: string; label: string; amount: number | null; net_amount: number | null }

const cell = (text: string, head = false, colSpan = 1): StatementCell => ({ text, head, colSpan, rowSpan: 1 })
const money = (v: number | null | undefined) => (v === null || v === undefined ? '' : fmt(v))
const BOLD = new Set(['header', 'subtotal', 'total', 'transfer', 'result', 'net_profit', 'net_loss', 'gross_profit', 'gross_loss'])

function lineRow(l: Line): StatementCell[] {
  const head = BOLD.has(l.type)
  return [cell(l.code ?? '', head), cell(l.label, head), cell(money(l.amount), head), cell(money(l.net_amount), head)]
}

function block(title: string, columns: Array<{ label: string }>, lines: Line[]): StatementTable {
  return [[cell(title, true, 4)], columns.map((c) => cell(c.label, true)), ...lines.map(lineRow)]
}

const period = (p: ReportPeriod | null) => (p ? { date_from: p.start, date_to: p.end } : {})

// ---- Profit and Loss: compta/resultat/fapi/profitloss.php (API #460) --------------------------------------------------------------------------------
// The trading account (DR | CR) then the profit and loss account (DR | CR), side by side as on the classic page.
export async function loadProfitLoss(p: ReportPeriod | null, year: string): Promise<StatementTable[]> {
  const d = await fapiGet<any>('/compta/resultat/fapi/profitloss.php', p ? period(p) : { year })
  const title = (s: any) => `${s.account === 'trading' ? 'Trading Account' : 'Profit & Loss Account'} — ${s.label}`
  return (d.sections as any[]).map((s) => block(title(s), d.columns, s.lines))
}

// ---- Income Statement: compta/resultat/fapi/statementreport.php (API #461) --------------------------------------------------------------------------
// One table: each section with its lines, each result (Net Sales (A), Gross profit C=(A-B), ...) as a bold line with its amount.
export async function loadIncomeStatement(p: ReportPeriod | null): Promise<StatementTable[]> {
  const d = await fapiGet<any>('/compta/resultat/fapi/statementreport.php', period(p))
  const rows: StatementTable = [d.columns.map((c: any) => cell(c.label, true))]
  for (const s of d.sections as any[]) {
    if (s.kind === 'result') rows.push([cell('', true), cell(s.label, true), cell('', true), cell(money(s.total), true)])
    else {
      rows.push([cell(s.label, true, 4)])
      rows.push(...(s.lines as Line[]).map(lineRow))
    }
  }
  return [rows]
}

// ---- Income & expenditure statement: compta/resultat/fapi/incomeexpense.php (API #462) --------------------------------------------------------------
// Expenditure | Income side by side, then the surplus / deficit lines and their totals.
export async function loadIncomeExpenditure(p: ReportPeriod | null): Promise<StatementTable[]> {
  const d = await fapiGet<any>('/compta/resultat/fapi/incomeexpense.php', period(p))
  const side = (key: 'expenditure' | 'income'): StatementTable => {
    const result = (d.result as any[]).find((r) => r.side === (key === 'expenditure' ? 'debit' : 'credit'))
    const rows: StatementTable = [d.columns[key].map((c: any) => cell(c.label, true)), ...(d[key] as Line[]).map(lineRow)]
    if (result) {
      rows.push([cell('', true), cell(result.label, true), cell('', true), cell(money(result.amount), true)])
      rows.push([cell('', true), cell('TOTAL', true), cell('', true), cell(money(result.total), true)])
    }
    return rows
  }
  return [side('expenditure'), side('income')]
}

// ---- Trading Account: compta/resultat/fapi/trading_profitloss.php (API #463) ------------------------------------------------------------------------
export async function loadTradingAccount(p: ReportPeriod | null): Promise<StatementTable[]> {
  const d = await fapiGet<any>('/compta/resultat/fapi/trading_profitloss.php', period(p))
  return [
    block('DR', d.columns, d.debit),
    block('CR', d.columns, d.credit),
    block('DR', d.columns, d.transferred?.debit ?? []),
    block('CR', d.columns, d.transferred?.credit ?? []),
  ]
}

// ---- Cash Flow Statement: compta/resultat/fapi/cashflow_report.php (API #465) -----------------------------------------------------------------------
// The classic page reports the calendar year of the start date. Per section: its heading, the inflow lines, the outflow lines, the net.
export async function loadCashFlow(p: ReportPeriod | null): Promise<StatementTable[]> {
  const d = await fapiGet<any>('/compta/resultat/fapi/cashflow_report.php', period(p))
  const amountLabel = d.columns.find((c: any) => c.key === 'amount')?.label ?? 'Amount'
  const rows: StatementTable = [[cell(d.heading?.title ?? 'Cash Flow Statements', true, 2)], [cell(d.heading?.subtitle ?? '', false, 2)], [cell('', true), cell(amountLabel, true)]]
  for (const s of d.sections as any[]) {
    rows.push([cell(s.label, true, 2)])
    for (const [flow, label, total] of [['in', s.inflow_label, s.inflow_total], ['out', s.outflow_label, s.outflow_total]] as const) {
      rows.push([cell(label, true), cell(money(total), true)])
      for (const l of (s.lines as any[]).filter((x) => x.flow === flow)) rows.push([cell(`${l.code ? `${l.code} ` : ''}${l.label}`), cell(money(l.amount))])
    }
    rows.push([cell(s.total_label, true), cell(money(s.total), true)])
  }
  return [rows]
}

// ---- Balance sheets: compta/resultat/fapi/balancesheet.php?year=&layout=horizontal|vertical (API #464) ----------------------------------------------------
// year keeps the classic meaning: year=2026 is the balance sheet As At 31 Dec 2025. A leaf account prints its amount unsigned ("amt"), a subtotal
// or direct line signed ("net"), as the classic page does.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const longDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : iso
}

export async function loadBalanceSheet(vertical: boolean, year: string): Promise<BalanceSheet> {
  const d = await fapiGet<any>('/compta/resultat/fapi/balancesheet.php', { year, layout: vertical ? 'vertical' : 'horizontal' })
  const lineOf = (l: any): BalanceLine => {
    const amount = l.amount === null || l.amount === undefined ? '' : fmt(l.column === 'amt' ? Math.abs(l.amount) : l.amount)
    return { cells: [l.code ?? '', l.label ?? '', amount], kind: l.kind === 'subtotal' ? 'subtotal' : l.kind === 'section' ? 'section' : 'line', indent: Number(l.indent) || 0 }
  }
  // the header and footer lines as the classic page prints them (fixture of 11 Nov 2026), then the endpoint's "agrees / difference" message
  const f = d.footer ?? {}
  return {
    title: 'BALANCE SHEET',
    subtitles: [`As At ${longDate(d.as_at)} | ${d.company}`, `Period: ${d.period.from} to ${d.period.to}`, `Journals included: ${(d.journals ?? []).join(', ')}`],
    sides: (d.sides as any[]).map((s) => ({ title: s.title, amountLabel: s.amount_label, lines: (s.lines as any[]).map(lineOf) })),
    cards: (d.cards as any[]).map((c) => ({ label: c.label, value: fmt(c.value) })),
    footer: [`Balance Sheet as at ${longDate(d.as_at)} | ${d.company}`, f.message].filter(Boolean).join(' · '),
    notes: ((d.parent_postings ?? []) as any[]).map((p) => `Account ${p.code} ${p.label} (${p.side === 'asset' ? 'assets' : 'liabilities & capital'}) holds ${fmt(p.amount)} posted to it directly; no total of this balance sheet includes it.`),
  }
}

// ---- Profit and Loss as the redesigned live page (16 Dec 2026) -------------------------------------------------------------------------------------
// "For The Years Ending <from> To <to>", the company, "Journals included: ...", the trading account (DR | CR), the GROSS PROFIT | GROSS LOSS band, the
// profit and loss account (DR | CR) and the NET PROFIT OR NET INCOME | NET LOSS band. Every figure is the endpoint's (gross_profit, gross_loss,
// net_profit, net_loss); the live page printed the same 56.03 / 487.07 for December 2026.
export interface ProfitLossReport {
  heading: string[]
  trading: StatementTable[]
  pnl: StatementTable[]
  grossProfit: number
  grossLoss: number
  netProfit: number
  netLoss: number
}

export async function loadProfitLossReport(p: ReportPeriod | null, year: string): Promise<ProfitLossReport> {
  const d = await fapiGet<any>('/compta/resultat/fapi/profitloss.php', p ? period(p) : { year })
  const head = (d.columns as Array<{ label: string }>).map((c) => cell(c.label, true))
  const table = (s: any, titled: boolean): StatementTable => [...(titled ? [[cell(s.label, true, 4)]] : []), head, ...(s.lines as Line[]).map(lineRow)]
  const sections = d.sections as any[]
  return {
    heading: [`For The Years Ending ${d.period?.from ?? ''} To ${d.period?.to ?? ''}`, d.company ?? '', `Journals included: ${((d.journals ?? []) as string[]).join(', ')}`].filter((l) => l.trim()),
    trading: sections.filter((s) => s.account === 'trading').map((s) => table(s, true)),
    pnl: sections.filter((s) => s.account !== 'trading').map((s) => table(s, false)),
    grossProfit: Number(d.gross_profit) || 0,
    grossLoss: Number(d.gross_loss) || 0,
    netProfit: Number(d.net_profit) || 0,
    netLoss: Number(d.net_loss) || 0,
  }
}

// ---- Cash flow statement as the redesigned live page (16 Dec 2026) ----------------------------------------------------------------------------------
// cashflow_report.php takes year= (the live Year select). Sent without it the endpoint reports 2023 (its own default), which is why the old page showed
// zeros; the live page opens on the current year. Rows: an activity heading, its cash-in lines, "Total Cash In", its cash-out lines, "Total Cash Out" and
// the net line, worded as the live page prints them. 2026 on newecuenta: Financing 100,000.00 in / 200,000.00 out / -100,000.00 net = live.
export type CashFlowActivity = 'operating' | 'investing' | 'financing'
export interface CashFlowLine {
  activity: CashFlowActivity
  flow: 'in' | 'out'
  code: string
  label: string
  amount: number
}
export interface CashFlowSection {
  activity: CashFlowActivity
  lines: CashFlowLine[]
  inTotal: number
  outTotal: number
  net: number
}
export interface CashFlowReport {
  year: number
  currency: string
  sections: CashFlowSection[]
  netChange: number
}

export async function loadCashFlowReport(year: string): Promise<CashFlowReport> {
  const d = await fapiGet<any>('/compta/resultat/fapi/cashflow_report.php', { year })
  const sections: CashFlowSection[] = (d.sections as any[]).map((s) => ({
    activity: s.key as CashFlowActivity,
    lines: (s.lines as any[]).map((l) => ({ activity: s.key as CashFlowActivity, flow: l.flow === 'out' ? 'out' : 'in', code: String(l.code ?? ''), label: String(l.label ?? ''), amount: Number(l.amount) || 0 })),
    inTotal: Number(s.inflow_total) || 0,
    outTotal: Number(s.outflow_total) || 0,
    net: Number(s.total) || 0,
  }))
  return { year: Number(d.report_year) || Number(year), currency: d.currency ?? '', sections, netChange: Number(d.net_change) || sections.reduce((n, s) => n + s.net, 0) }
}
