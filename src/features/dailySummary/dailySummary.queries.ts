import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

export interface DailySummaryCell {
  text: string
  end: boolean
  colSpan: number
}
export interface DailySummaryRow {
  cells: DailySummaryCell[]
  total: boolean
}
export interface DailySummaryTable {
  headers: DailySummaryCell[]
  rows: DailySummaryRow[]
  // True for the two P&L tables when they are laid out side by side (the classic drawer of 4 Dec 2026 stacks them).
  side: boolean
  // The "Net Profit" line is drawn as a one-row table of its own.
  highlight: boolean
}
export interface DailySummarySection {
  title: string
  tables: DailySummaryTable[]
}
export interface DailySummaryData {
  title: string
  company: string
  date: string
  sections: DailySummarySection[]
}

// The navbar "Daily Summary" drawer (classic mainDashboard/menuoffcanvas_ajax.php?type=summary, loaded by the home page's drawer since the
// server stopped printing #summary into index.php: BUG-156) on mainDashboard/fapi/daily_summary.php with the API key (4 Dec 2026, AN-209 / H-1
// of Home_Fapi_Creation_04Dec2026.md; built by the backend, not yet in its API list). Its basis: "Same queries and rules as
// mainDashboard/menuoffcanvas_ajax.php?type=summary". Checked live 4 Dec 2026: today equals the classic drawer (Bank Balance 90,574.90, the
// rest 0); ?date=2026-11-19 has one income row (IN-V-26-0092, Walking, Cash, 172.41 + 27.59 = 200.00); 422 for a date that is not a real day.
// The table layout below is the classic drawer's (read 4 Dec 2026): amounts right-aligned; an empty Income / Expenses table is one row of
// 10 cells; their total row is "Total …" over 3 columns, the three amounts, then 4 blank columns; Net Profit is a one-row table "ZMW 0.00".

interface Amount {
  label: string
  amount: number
}
interface Balance {
  rows: Amount[]
  total: number
  total_label: string
}
interface MoneyRow {
  voucher_no: string
  particulars: string
  mode: string
  taxable_amount: number
  vat: number
  total_amount: number
  dept: string
  approved_by: string
  payment_ref: string
  remarks: string
}
interface MoneyBlock {
  rows: MoneyRow[]
  totals: { taxable_amount: number; vat: number; total_amount: number }
  total_label: string
  empty_message: string
}
export interface FapiDailySummary {
  title: string
  company: string
  date: string
  date_label: string
  currency: string
  opening_balance: Balance
  income: MoneyBlock
  expenses: MoneyBlock
  profit_loss: { income: Amount[]; total_income: number; expenses: Amount[]; total_expenses: number; net_label: string; net_amount: number }
  closing_balance: Balance
  labels: {
    sections: string[]
    columns: { balance: string[]; income: string[]; expenses: string[]; profit_loss_income: string[]; profit_loss_expenses: string[] }
  }
}

const money = (n: number) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const cell = (text: string, end = false, colSpan = 1): DailySummaryCell => ({ text, end, colSpan })
// the amount columns of a header (right-aligned on the classic page)
const head = (labels: string[]) => labels.map((l) => cell(l, /amount|vat/i.test(l)))

function balanceTable(b: Balance, labels: string[]): DailySummaryTable {
  return {
    headers: head(labels),
    rows: [...b.rows.map((r) => ({ cells: [cell(r.label), cell(money(r.amount), true)], total: false })), { cells: [cell(b.total_label), cell(money(b.total), true)], total: true }],
    side: false,
    highlight: false,
  }
}

function moneyTable(m: MoneyBlock, labels: string[]): DailySummaryTable {
  const rows: DailySummaryRow[] = m.rows.length
    ? m.rows.map((r) => ({
        cells: [cell(r.voucher_no), cell(r.particulars), cell(r.mode), cell(money(r.taxable_amount), true), cell(money(r.vat), true), cell(money(r.total_amount), true), cell(r.dept), cell(r.approved_by), cell(r.payment_ref), cell(r.remarks)],
        total: false,
      }))
    : [{ cells: [cell(m.empty_message, false, labels.length || 10)], total: false }]
  rows.push({ cells: [cell(m.total_label, false, 3), cell(money(m.totals.taxable_amount), true), cell(money(m.totals.vat), true), cell(money(m.totals.total_amount), true), cell('', false, 4)], total: true })
  return { headers: head(labels), rows, side: false, highlight: false }
}

function plTable(items: Amount[], total: number, totalLabel: string, labels: string[]): DailySummaryTable {
  return {
    headers: head(labels),
    rows: [...items.map((r) => ({ cells: [cell(r.label), cell(money(r.amount), true)], total: false })), { cells: [cell(totalLabel), cell(money(total), true)], total: true }],
    side: false,
    highlight: false,
  }
}

export function mapDailySummary(d: FapiDailySummary): DailySummaryData {
  const s = d.labels.sections
  const c = d.labels.columns
  const pl = d.profit_loss
  return {
    title: d.title || 'Daily Summary',
    company: d.company,
    date: d.date_label,
    sections: [
      { title: s[0], tables: [balanceTable(d.opening_balance, c.balance)] },
      { title: s[1], tables: [moneyTable(d.income, c.income)] },
      { title: s[2], tables: [moneyTable(d.expenses, c.expenses)] },
      {
        title: s[3],
        tables: [
          plTable(pl.income, pl.total_income, d.income.total_label, c.profit_loss_income),
          plTable(pl.expenses, pl.total_expenses, d.expenses.total_label, c.profit_loss_expenses),
          { headers: [], rows: [{ cells: [cell(pl.net_label), cell(`${d.currency} ${money(pl.net_amount)}`, true)], total: true }], side: false, highlight: true },
        ],
      },
      { title: s[4], tables: [balanceTable(d.closing_balance, c.balance)] },
    ],
  }
}

export function useDailySummary(enabled = true) {
  return useQuery({
    queryKey: ['daily-summary'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => mapDailySummary(await fapiGet<FapiDailySummary>('/mainDashboard/fapi/daily_summary.php')),
  })
}
