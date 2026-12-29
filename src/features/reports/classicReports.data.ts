import { useQuery } from '@tanstack/react-query'
import type { ClassicOption, ClassicTable } from './receivablesClassic.data'
import { JSON_LOADERS, STATEMENT_LOADERS } from './jsonReports.data'
import { loadBalanceSheet, loadCashFlow, loadIncomeExpenditure, loadIncomeStatement, loadProfitLoss, loadTradingAccount } from './statements.data'

// Definitions for Reports Center table reports. Every entry reads its JSON loader (jsonReports.data.ts); since 7 Dec 2026 no classic page is read.
// The classic page each one replaced, as read on newecuenta on 11 Nov 2026 (GET; the period boxes of the classic page, by page):
//   product/inventorysummary.php             table#inventoryMovementTable   newdatepicker=MM/DD/YYYY-MM/DD/YYYY
//   (Best Selling Products now reads compta/resultat/fapi/best_product.php, see jsonReports.data.ts)
//   (Best selling services now reads compta/resultat/fapi/best_service.php, see jsonReports.data.ts)
//   compta/stats/cabyprodserv.php  table#example      modecompta=CREANCES-DETTES, no filter (Invoiced By Internal User and Invoiced By Third Parties now read compta/stats/fapi/cabyuser.php and turnovertprepo.php)
//   takeposnew/fapi/stock_movement_report.php (API #447, see terminalStockReport.data.ts)
//   product/stock/warehousesummaryreport.php table#example                  newdatepicker=MM/DD/YYYY - MM/DD/YYYY
//   product/stock/stockatdate.php            table#example                  newdatepicker=MM/DD/YYYY (one day), productid, search_fk_warehouse, action=filter
//   expensereport/expensereport.php          table#example                  newdatepicker, expence_name, search_user, search_status
//   (Product List and Service list now read product/fapi/list.php, see jsonReports.data.ts)
//   compta/resultat/incomeexpense.php, statementreport.php  form POST for the period (date_start / date_end and their day / month / year parts + token)
//   compta/resultat/profitloss.php           table.pnl-t                    newdatepicker=YYYY-MM-DD - YYYY-MM-DD, yearOnly
//   compta/resultat/balancesheet_horizontal.php / _vertical.php  table.bs-tbl  yearOnly
//   (Turnover invoiced by sale tax rate now reads compta/stats/fapi/byratecountry.php, see jsonReports.data.ts)
// The classic statement pages print each statement twice (a screen copy and a hidden print copy); only the visible copy is read.

export type PeriodMode = 'newdatepicker' | 'spaced' | 'daterange' | 'single' | 'post' | 'none'

export interface SelectFilterDef {
  name: string
  label: string
  blank: string
  skip: string[]
}

export interface TableReportDef {
  key: string
  path: string
  fixed?: Record<string, string>
  table: string
  title: string
  heading: string
  period: PeriodMode
  // the period the classic page opens on; 'page' = the page's own default, nothing is sent until the user picks one (Stock Movement and Invoiced By Internal User
  // open unfiltered although their date box shows the month: 45 movements, not the 3 of November)
  initial: 'today' | 'yesterday' | 'month' | 'week' | 'page'
  filters?: SelectFilterDef[]
  // one count, shown under the heading
  caption?: string
  // 'json': the page has a JSON endpoint and reads that (jsonReports.data.ts) instead of the classic page
  source?: 'json'
}

export const TABLE_REPORTS: Record<string, TableReportDef> = {
  'stock-movement': { key: 'stock-movement', path: '/product/inventorysummary.php', table: '#inventoryMovementTable', title: 'Stock movements', heading: 'List of stock movements', period: 'newdatepicker', initial: 'page', source: 'json', filters: [{ name: 'warehouse', label: 'Warehouse', blank: 'All warehouses', skip: [''] }, { name: 'product', label: 'Product', blank: 'All', skip: [''] }, { name: 'type', label: 'Movement type', blank: 'All movement types', skip: [''] }, { name: 'direction', label: 'Direction', blank: 'In and out', skip: [''] }] },
  // Best Selling Products reads compta/resultat/fapi/best_product.php (jsonReports.data.ts); the classic page best_product.php is no longer read
  'best-products': { key: 'best-products', path: '/compta/resultat/fapi/best_product.php', table: '', title: 'Best Selling Products', heading: 'Best product', period: 'none', initial: 'page', source: 'json', filters: [{ name: 'sort', label: 'Rank by', blank: 'Quantity', skip: [''] }, { name: 'top', label: 'Top N', blank: 'All products', skip: [''] }] },
  // Best selling services reads compta/resultat/fapi/best_service.php (jsonReports.data.ts); the classic page best_service.php is no longer read
  'best-services': { key: 'best-services', path: '/compta/resultat/fapi/best_service.php', table: '', title: 'Best selling services', heading: 'Best services', period: 'none', initial: 'page', source: 'json' },
  // Invoiced By Third Parties reads compta/stats/fapi/turnovertprepo.php (jsonReports.data.ts); the classic page turnovertprepo.php is no longer read
  'turnover-third-parties': { key: 'turnover-third-parties', path: '/compta/stats/fapi/turnovertprepo.php', table: '', title: 'Invoiced By Third Parties', heading: 'Turnover invoiced by third parties', period: 'none', initial: 'page', source: 'json' },
  // Purchase Turnover By vendor reads compta/stats/fapi/supplier_turnover_by_thirdparty.php (jsonReports.data.ts)
  'purchase-turnover-vendors': { key: 'purchase-turnover-vendors', path: '/compta/stats/fapi/supplier_turnover_by_thirdparty.php', table: '', title: 'Purchase Turnover By vendor', heading: 'Purchase turnover by vendor', period: 'none', initial: 'page', source: 'json' },
  // Invoiced By Internal User reads compta/stats/fapi/cabyuser.php (jsonReports.data.ts); the classic page cabyuser.php is no longer read
  'turnover-users': {
    key: 'turnover-users',
    path: '/compta/stats/fapi/cabyuser.php',
    table: '',
    title: 'Turnover invoiced by user',
    heading: 'Turnover invoiced, by invoice author',
    period: 'newdatepicker',
    initial: 'page',
    source: 'json',
  },
  'turnover-products': { key: 'turnover-products', path: '/compta/stats/fapi/cabyprodserv.php', source: 'json', table: '', title: 'Turnover by product / service', heading: 'Turnover invoiced, by product and service', period: 'none', initial: 'page' },
  'terminal-stock': {
    key: 'terminal-stock',
    path: '/takeposnew/fapi/stock_movement_report.php',
    table: '',
    title: 'Terminal Wise Stock',
    heading: 'POS stock movement',
    period: 'daterange',
    initial: 'week',
    source: 'json',
    filters: [
      { name: 'warehouse', label: 'Warehouses', blank: 'All Warehouses', skip: ['', '-1'] },
      { name: 'terminal', label: 'Terminals', blank: 'All Terminals', skip: ['', '-1'] },
      { name: 'product_scope', label: 'Product scope', blank: 'All', skip: [''] },
    ],
  },
  // Warehouse Summary reads product/stock/fapi/warehouses.php + warehouse.php?id= (jsonReports.data.ts); the classic page warehousesummaryreport.php is no longer read
  'warehouse-summary': { key: 'warehouse-summary', path: '/product/stock/fapi/warehouses.php', table: '', title: 'Warehouse Summary', heading: 'List of warehouses', period: 'none', initial: 'page', source: 'json' },
  // Non Movement Stock and Stocks by lot/serial read product/fapi/productnonmovement.php and custom/reports/fapi/batchwisestock.php (jsonReports.data.ts)
  'non-movement-stock': { key: 'non-movement-stock', path: '/product/fapi/productnonmovement.php', table: '', title: 'Non Movement Stock', heading: 'Non Movement Stock', period: 'newdatepicker', initial: 'page', source: 'json', // the live filters Show / Type (custom/reports, 14 Dec 2026): Show is type=notsold|sold of the fapi, Type is applied to the rows' type
    filters: [{ name: 'producttype', label: 'Show', blank: 'Not sold products', skip: ['', 'notsold'] }, { name: 'ptype', label: 'Type', blank: 'Products and services', skip: [''] }] },
  'batchwise-stock': { key: 'batchwise-stock', path: '/custom/reports/fapi/batchwisestock.php', table: '', title: 'Stocks by lot/serial', heading: 'Stocks by lot/serial', period: 'none', initial: 'page', source: 'json', filters: [{ name: 'product', label: 'Product', blank: 'Select Predefined Product/services', skip: [''] }, { name: 'warehouse', label: 'Warehouse', blank: 'Select a warehouse', skip: ['', '-1'] }, { name: 'with_stock', label: 'Product stock', blank: 'With or without stock', skip: [''] }, { name: 'subject_to_lot_serial', label: 'Products with lot/serial only', blank: 'No', skip: [''] }] },
  'stock-at-date': {
    key: 'stock-at-date',
    path: '/product/stock/stockatdate.php',
    fixed: { action: 'filter' },
    table: '#example',
    title: 'Stock at date',
    heading: 'Stocks at date',
    period: 'single',
    // the live report page (product/stock/stockatdate.php?noworkspace=1, read 18 Dec 2026) opens on today (the Warehouse Workspace tab opens on yesterday)
    initial: 'today',
    source: 'json',
    filters: [
      { name: 'mode', label: '', blank: 'Stock at a past date', skip: [''] },
      { name: 'productid', label: 'Product', blank: '— select —', skip: ['', '0'] },
      { name: 'search_fk_warehouse', label: 'Warehouse(s)', blank: 'Empty = all', skip: ['', '-1'] },
    ],
  },
  // List of expense reports reads expensereport/fapi/list.php (jsonReports.data.ts); the classic page expensereport.php is no longer read
  'expense-reports': {
    key: 'expense-reports',
    path: '/expensereport/fapi/list.php',
    table: '',
    source: 'json',
    title: 'List of expense reports',
    heading: 'List of expense reports',
    period: 'spaced',
    initial: 'page',
    filters: [{ name: 'search_status', label: 'Status', blank: 'All statuses', skip: ['', '-1'] }],
  },
  popularity: {
    key: 'popularity',
    path: '/product/fapi/popularity.php',
    table: '',
    title: 'Products/Services by popularity',
    heading: 'Products/Services by popularity',
    period: 'none',
    initial: 'page',
    source: 'json',
    filters: [{ name: 'mode', label: 'List of products/services by popularity', blank: 'Customer invoices', skip: ['', 'facture'] }],
  },
  // Unpaid Customer List: the classic page custom/customersowed/view/customers_owed_report.php does not exist (404 on newecuenta and 5.10); due_payments.php lists the unpaid
  // invoices with their ageing as of a date (jsonReports.data.ts)
  'unpaid-customers': { key: 'unpaid-customers', path: '/compta/facture/fapi/due_payments.php', table: '', title: 'Unpaid Customer List', heading: 'Customers owed, with ageing', period: 'single', initial: 'today', source: 'json' },
  // Product List and Service list read product/fapi/list.php (jsonReports.data.ts); the classic pages product/listreport.php and listreportservices.php are no longer read
  'product-list': { key: 'product-list', path: '/product/fapi/list.php', table: '', title: 'Product List', heading: 'Product list', period: 'none', initial: 'page', source: 'json' },
  // Accountant (accountancy/fapi): the classic bookkeeping reports with their own columns
  'general-ledger': { key: 'general-ledger', path: '/accountancy/fapi/list.php', table: '', title: 'General Ledger', heading: 'Operations - View by accounting account (Ledger)', period: 'newdatepicker', initial: 'page', source: 'json' },
  'journal-purchase': { key: 'journal-purchase', path: '/accountancy/fapi/list.php', table: '', title: 'Purchase Journal', heading: 'Purchase - Journals', period: 'newdatepicker', initial: 'page', source: 'json' },
  'journal-sales': { key: 'journal-sales', path: '/accountancy/fapi/list.php', table: '', title: 'Sales Journal', heading: 'Sales - Journals', period: 'newdatepicker', initial: 'page', source: 'json' },
  'journal-expense': { key: 'journal-expense', path: '/accountancy/fapi/list.php', table: '', title: 'Expenses Journal', heading: 'Expense - Journals', period: 'newdatepicker', initial: 'page', source: 'json' },
  'journal-finance': { key: 'journal-finance', path: '/accountancy/fapi/list.php', table: '', title: 'Finance Journal', heading: 'Finance - Journals', period: 'newdatepicker', initial: 'page', source: 'json' },
  'chart-of-accounts': { key: 'chart-of-accounts', path: '/accountancy/fapi/coa.php', table: '', title: 'List of the accounting accounts', heading: 'List of the accounting accounts', period: 'none', initial: 'page', source: 'json' },
  'service-list': { key: 'service-list', path: '/product/fapi/list.php', table: '', title: 'Service list', heading: 'Service list', period: 'none', initial: 'page', source: 'json' },
  // Tax Accounts (classic admin/dictreport.php?id=10, titled "Vat accounts") and Recurring Invoice Details (classic compta/facture/invoicetemplate_list.php, "Recurring invoices"):
  // the same rows as accountancy/fapi/vat_accounts.php and compta/facture/fapi/recurring_invoices.php (jsonReports.data.ts, compared live 22 Nov 2026)
  'tax-accounts': { key: 'tax-accounts', path: '/accountancy/fapi/vat_accounts.php', table: '', title: 'Tax Accounts', heading: 'Vat accounts', period: 'none', initial: 'page', source: 'json' },
  // Sales Payment, Expenses by Category and Expenses by Employee read compta/paiement/fapi/rapport.php and compta/resultat/fapi (paymentExpenseReports.data.ts, 3 Dec 2026)
  'sales-payment': {
    key: 'sales-payment',
    path: '/compta/paiement/fapi/rapport.php',
    table: '',
    title: 'Sales Payment',
    heading: 'Payments reports',
    period: 'none',
    initial: 'page',
    source: 'json',
    filters: [
      { name: 'month', label: 'Month', blank: 'Current month', skip: [''] },
      { name: 'year', label: 'Year', blank: 'Current year', skip: [''] },
    ],
  },
  'expenses-by-category': { key: 'expenses-by-category', path: '/compta/resultat/fapi/expensecategory.php', table: '', title: 'Expense by category', heading: 'Expense category', period: 'newdatepicker', initial: 'today', source: 'json', filters: [{ name: 'category_id', label: 'Expense category', blank: 'All categories', skip: [''] }, { name: 'status', label: 'Status', blank: 'Any status except draft', skip: [''] }, { name: 'userid', label: 'User', blank: 'All users', skip: [''] }] },
  'expenses-by-employee': { key: 'expenses-by-employee', path: '/compta/resultat/fapi/expense_employee.php', table: '', title: 'Expenses by employee', heading: 'Expenses by employee', period: 'newdatepicker', initial: 'today', source: 'json', filters: [{ name: 'category_id', label: 'Category Name', blank: 'Select Category', skip: [''] }] },
  // the live filters (14 Dec 2026): status tabs All / Draft / Active / Suspended (status= of the fapi), Recurring Yes / No and Frequency unit (applied to the rows)
  'recurring-invoices': {
    key: 'recurring-invoices',
    path: '/compta/facture/fapi/recurring_invoices.php',
    table: '',
    title: 'Recurring Invoice Details',
    heading: 'Recurring invoices',
    period: 'none',
    initial: 'page',
    source: 'json',
    filters: [
      { name: 'status', label: 'Status', blank: 'All', skip: [''] },
      { name: 'recurring', label: 'Recurring', blank: 'Recurring', skip: [''] },
      { name: 'unit', label: 'Frequency unit', blank: 'Frequency unit', skip: [''] },
    ],
  },
}

export interface TableReportPage {
  table: ClassicTable
  options: Record<string, ClassicOption[]>
  // the summary cards the live page shows above the table (redesigned report pages, 16 Dec 2026), from the same answer
  cards?: ReportCard[]
  // a short status the live page prints in its toolbar ("1 pending" on Recurring invoices), from the same answer
  note?: string
}

export interface ReportCard {
  label: string
  value: string
  sub?: string
}

export interface ReportPeriod {
  start: string
  end: string
}

// The period the page opens on ('page' = none sent, so the classic page uses its own).
export function initialPeriod(def: TableReportDef, now = new Date()): ReportPeriod | null {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  if (def.initial === 'page') return null
  if (def.initial === 'today') return { start: iso(now), end: iso(now) }
  if (def.initial === 'yesterday') {
    const y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
    return { start: y, end: y }
  }
  if (def.initial === 'week') return { start: iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), end: iso(now) }
  return { start: iso(new Date(now.getFullYear(), now.getMonth(), 1)), end: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }
}

export function useTableReport(def: TableReportDef, period: ReportPeriod | null, filters: Record<string, string>) {
  return useQuery({
    queryKey: ['reports', 'classicReports', def.key, period?.start ?? '', period?.end ?? '', filters],
    queryFn: () => JSON_LOADERS[def.key](period, filters),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

// ---- Statement pages (Profit and Loss, Balance Sheets, Income Statement, Turnover by sale tax rate) ----------------------------------------------------

export interface StatementCell {
  text: string
  colSpan: number
  rowSpan: number
  head: boolean
}
export type StatementTable = StatementCell[][]

export interface StatementDef {
  key: string
  path: string
  fixed?: Record<string, string>
  table: string
  title: string
  heading: string
  // profit-loss: newdatepicker "YYYY-MM-DD - YYYY-MM-DD" + yearOnly; balance sheets: yearOnly; the others: period by form post; none
  period: 'profitLoss' | 'year' | 'post' | 'none'
  // 'json': the statement is built from a fapi answer (STATEMENT_LOADERS in jsonReports.data.ts), not read from the classic page
  source?: 'json'
}

// Profit and Loss, the balance sheets, Income Statement, Income & expenditure, Trading Account and Cash Flow read compta/resultat/fapi (statements.data.ts,
// API #460-#465, 3 Dec 2026); the classic pages are no longer read.
export const STATEMENTS: Record<string, StatementDef> = {
  'profit-loss': { key: 'profit-loss', path: '/compta/resultat/fapi/profitloss.php', table: '', title: 'Profit and Loss', heading: 'Profit/Loss statement', period: 'profitLoss', source: 'json' },
  'balance-horizontal': { key: 'balance-horizontal', path: '/compta/resultat/fapi/balancesheet.php', table: '', title: 'Horizontal Balance Sheet', heading: 'Balance sheet', period: 'year', source: 'json' },
  'balance-vertical': { key: 'balance-vertical', path: '/compta/resultat/fapi/balancesheet.php', table: '', title: 'Vertical Balance Sheet', heading: 'Balance sheet', period: 'year', source: 'json' },
  'income-statement': { key: 'income-statement', path: '/compta/resultat/fapi/statementreport.php', table: '', title: 'Income Statement', heading: 'Income statement', period: 'post', source: 'json' },
  'income-expenditure': { key: 'income-expenditure', path: '/compta/resultat/fapi/incomeexpense.php', table: '', title: 'Income & expenditure statement', heading: 'Income & expenditure statement', period: 'post', source: 'json' },
  'trading-account': { key: 'trading-account', path: '/compta/resultat/fapi/trading_profitloss.php', table: '', title: 'Trading Account', heading: 'Trading Account', period: 'post', source: 'json' },
  'cash-flow': { key: 'cash-flow', path: '/compta/resultat/fapi/cashflow_report.php', table: '', title: 'Cash Flow Statement', heading: 'Cash Flow Statements', period: 'post', source: 'json' },
  // reads compta/stats/fapi/byratecountry.php (jsonReports.data.ts); the classic page byratecountry.php is no longer read
  'turnover-tax-rate': { key: 'turnover-tax-rate', path: '/compta/stats/fapi/byratecountry.php', table: '', title: 'Turnover invoiced, By sale tax rate', heading: 'Turnover invoiced, by sale tax rate', period: 'none', source: 'json' },
}

const FAPI_STATEMENTS: Record<string, (period: ReportPeriod | null, year: string) => Promise<StatementTable[]>> = {
  'profit-loss': loadProfitLoss,
  'income-statement': (p) => loadIncomeStatement(p),
  'income-expenditure': (p) => loadIncomeExpenditure(p),
  'trading-account': (p) => loadTradingAccount(p),
  'cash-flow': (p) => loadCashFlow(p),
}

// ---- Balance sheets (balancesheet_horizontal.php / balancesheet_vertical.php: the same markup, one grid column or two) --------------------------------------

export interface BalanceLine {
  cells: string[]
  // bs-section (a heading line), bs-subtotal (a total line), level-1 (indented one step); anything else is a plain account line
  kind: 'section' | 'subtotal' | 'line'
  indent: number
}

export interface BalanceSide {
  title: string
  amountLabel: string
  lines: BalanceLine[]
}

export interface BalanceSheet {
  title: string
  // "As At 31 Dec 2025 | COMPANY", "Period: ...", "Journals included: ..."
  subtitles: string[]
  sides: BalanceSide[]
  cards: Array<{ label: string; value: string }>
  footer: string
  // Parent accounts with postings of their own, which the classic totals (leaf accounts only) leave out (balancesheet.php parent_postings, 3 Dec 2026)
  notes?: string[]
}

export function useBalanceSheet(vertical: boolean, year: string) {
  return useQuery({
    queryKey: ['reports', 'balanceSheet', vertical ? 'v' : 'h', year],
    queryFn: () => loadBalanceSheet(vertical, year),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

export function useStatement(def: StatementDef, period: ReportPeriod | null, year: string) {
  return useQuery({
    queryKey: ['reports', 'classicReports', 'statement', def.key, period?.start ?? '', period?.end ?? '', year],
    queryFn: () => (FAPI_STATEMENTS[def.key] ? FAPI_STATEMENTS[def.key](period, year) : STATEMENT_LOADERS[def.key]()),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}
