import { fapiGet } from '../../api/fapiEnvelope'
import { ROUTES } from '../../routes'
import { fmt } from './reportFormat'
import { fapiOptions, fapiTable, loadFapiReport, type ClassicTable, type FapiReportTable } from './receivablesClassic.data'
import type { ReportPeriod, TableReportPage } from './classicReports.data'

// Three Reports Center pages that had no data source until the fapi of 3 Dec 2026:
//   Sales Payment         compta/paiement/fapi/rapport.php?year=&month= (API #457): the customer payments of the month as the classic PDF model prints
//                         them (Date | Payment Type | Invoice | Account | Invoice amount | Payment amount, one row per paid invoice). Read-only: the
//                         classic "Create" button (build the PDF) is not offered (the endpoint answers 405 to it).
//   Expenses by Category  compta/resultat/fapi/expensecategory.php?date_from&date_to&category_id (API #466)
//   Expenses by Employee  compta/resultat/fapi/expense_employee.php?date_from&date_to&category_id (API #467): the classic page does not filter the rows
//                         by period (period_applied false), it only prints it.
// newecuenta has no expense report, so the two expense pages have shown 0 rows so far; Sales Payment was checked with the 38 payments of Nov 2026.

interface FapiPaymentReport {
  year: number
  month: number
  payment_columns: Array<{ key: string; label: string }>
  payments: Array<{
    id: number
    date: string
    payment_type: string
    amount: number
    bank_account: string | null
    invoices: Array<{ id: number; ref: string; invoice_amount: number; amount: number }>
  }>
  totals: { payments: number; lines: number; total: number }
  options: { years: number[]; months: Array<{ value: number; label: string }> }
}

export async function loadSalesPaymentReport(filters: Record<string, string>): Promise<TableReportPage> {
  const d = await fapiGet<FapiPaymentReport>('/compta/paiement/fapi/rapport.php', { year: filters.year || undefined, month: filters.month || undefined })
  const rows: string[][] = []
  const links: Array<Array<string | null>> = []
  for (const p of d.payments) {
    const lines = p.invoices.length > 0 ? p.invoices : [{ id: 0, ref: '', invoice_amount: 0, amount: p.amount }]
    for (const inv of lines) {
      rows.push([p.date, p.payment_type, inv.ref, p.bank_account ?? '', inv.id ? fmt(inv.invoice_amount) : '', fmt(inv.amount)])
      links.push([null, null, inv.id ? ROUTES.invoiceDetail.replace(':id', String(inv.id)) : null, null, null, null])
    }
  }
  const table: ClassicTable = {
    headers: d.payment_columns.map((c) => c.label),
    rows,
    links,
    footers: rows.length > 0 ? [['Total', '', '', '', '', fmt(d.totals.total)]] : [],
  }
  return {
    table,
    options: {
      month: d.options.months.map((m) => ({ value: String(m.value), label: m.label })),
      year: d.options.years.map((y) => ({ value: String(y), label: String(y) })),
    },
  }
}

interface FapiExpenseReport extends FapiReportTable {
  options?: FapiReportTable['options'] & {
    categories?: Array<{ id: number; code?: string; label: string }>
    // statuses / users and the status / userid / search parameters since fapi round 15 (17 Dec 2026)
    statuses?: Array<{ id: number; label: string }>
    users?: Array<{ id: number; name: string }>
  }
}

async function loadExpenseReport(path: string, period: ReportPeriod | null, filters: Record<string, string>): Promise<TableReportPage> {
  const d = await loadFapiReport<FapiExpenseReport>(path, { date_from: period?.start, date_to: period?.end, category_id: filters.category_id || undefined })
  return { table: fapiTable(d), options: { category_id: fapiOptions(d.options?.categories) } }
}

// The live cards of Expense by category (16 Dec 2026), from expensecategory.php totals (reports = expense reports not in draft) and the rows' users.
// The live Status and User filters: expensecategory.php takes status= and userid= and lists their options since fapi round 15 (17 Dec 2026); 0 rows on newecuenta, so
// the narrowed rows are NOT seen.
export async function loadExpenseCategory(period: ReportPeriod | null, filters: Record<string, string>): Promise<TableReportPage> {
  const d = await loadFapiReport<FapiExpenseReport>('/compta/resultat/fapi/expensecategory.php', { date_from: period?.start, date_to: period?.end, category_id: filters.category_id || undefined, status: filters.status || undefined, userid: filters.userid || undefined })
  const t = (d.totals ?? {}) as Record<string, unknown>
  const reports = Number(t.reports) || 0
  const total = Number(filters.category_id ? t.category_total : t.total) || 0
  const people = new Set(d.items.map((i) => String(i.user ?? i.user_name ?? '')).filter(Boolean)).size
  const currency = (d as { currency?: string }).currency ?? ''
  return {
    cards: [
      { label: 'Total in category', value: `${fmt(total)} ${currency}`.trim(), sub: filters.category_id ? 'this category' : 'all categories' },
      { label: 'Expense reports', value: String(reports), sub: 'not in draft' },
      { label: 'People', value: String(people), sub: 'who claimed' },
      { label: 'Average per report', value: `${fmt(reports ? total / reports : 0)} ${currency}`.trim(), sub: 'in the category' },
    ],
    table: fapiTable(d),
    options: { category_id: fapiOptions(d.options?.categories), status: fapiOptions(d.options?.statuses), userid: fapiOptions(d.options?.users?.map((u) => ({ id: u.id, label: u.name }))) },
  }
}
export const loadExpenseEmployee = (period: ReportPeriod | null, filters: Record<string, string>) => loadExpenseReport('/compta/resultat/fapi/expense_employee.php', period, filters)
