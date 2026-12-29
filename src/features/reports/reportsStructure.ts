import { BarChart3, Users, Wallet, Package, Building2, CreditCard, Receipt, TrendingUp, PieChart, RefreshCw, Boxes, Calculator, Landmark, Percent, FileClock } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ROUTES } from '../../routes'

// The real "Reports Center" structure (custom/reports/reportsindex.php) —
// 14 always-visible categories (2 more, Loan Reports / Class Reports, are
// conditional on real rights/config this instance doesn't have active) and
// every real report link inside them, read directly from that file's own
// markup (the "#rptN" sidebar tabs + their matching <tbody id="rptN"> report
// tables), not guessed. Only 2 of these ~90 reports have a confirmed real
// JSON API behind them (see the *.data.ts files of this folder) — every other entry links
// to a real, existing PHP page with no API, so it gets an inert design-only
// route instead of an external link. icon/color/description are this pass's
// own presentation choices (the real page has no per-category description
// text of its own to read) — labels, paths, and grouping are all real.
export interface ReportEntry {
  slug: string
  label: string
  phpPath: string
  real?:
    | 'purchase-invoices'
    | 'sales-invoices'
    | 'aging-summary-classic'
    | 'aging-details-classic'
    | 'customer-report-classic'
    | 'credit-note-aging'
    | 'proposal-list'
    | 'commission'
    | 'commission-detail'
    | 'due-customers'
    | 'monthly-statement'
    | 'monthly-customer'
    | 'till'
    | 'sales-orders'
    | 'activity-log'
    | 'server-aging-sales'
    | 'server-aging-purchases'
    | 'server-sales-payments'
    | 'server-sales-turnover'
    | 'server-purchase-turnover'
    | 'server-purchase-expenses'
    | 'server-zra-purchases'
    | 'server-asycuda-purchases'
    | 'vendor-aging-invoices'
    | 'vendor-aging-vendors'
    | 'purchase-orders'
    | 'vendor-report-classic'
    | 'vendor-balance'
    | 'profit-per-product'
    // best_product.php + profitper_product.php (productSales.data.ts)
    | 'best-selling-products'
    | 'profit-per-service'
    | 'vendor-credit-notes'
    | 'vendor-credit-note-aging'
    | 'vendor-refund-history'
    | 'bank-entries'
    | 'bank-summary'
    | 'loans-report'
    | 'till-sales'
    | 'till-sessions'
    | 'overall-report'
    // custom/reports/fapi/yearend_report.php (yearEndSummary.data.ts)
    | 'year-end-summary'
    | 'entitywise-daily'
    // compta/paiement/fapi/list.php (the payments with a negative amount) + credit_notes.php (refunds.data.ts)
    | 'credit-note-list'
    // compta/resultat/fapi/refundhistory.php (refunds.data.ts)
    | 'refund-history'
    // accountancy/fapi/balance.php (trialBalance.data.ts)
    | 'trial-balance'
    // shown inside the Reports Center (same data and API as the General Ledger pages, no redirect to them)
    | 'account-balance'
    | 'income-expense'
    // read from the classic page by classicReports.data.ts (the key names its entry in TABLE_REPORTS / STATEMENTS)
    | `classic:${string}`
  // The report is the same data as a page this app already has (same API): the entry opens that page.
  appRoute?: string
  // opens the Sales / Purchase Turnover page (TurnoverReportView) on this view and basis, as the live menu entry does
  turnover?: { source: 'sales' | 'purchases'; view?: 'month' | 'thirdparty' | 'stats'; mode?: 'CREANCES-DETTES' | 'RECETTES-DEPENSES' }
  note?: string
  // Not listed in the live Reports Center (custom/reports/reportsindex.php, read 14 Dec 2026): kept reachable by its address, left out of the list (BUG-231).
  hidden?: boolean
}

export interface ReportCategory {
  key: string
  label: string
  description: string
  icon: LucideIcon
  colorClass: string
  reports: ReportEntry[]
  // a group the live Reports Center no longer has (BUG-231)
  hidden?: boolean
}

// Every group and report, the ones the live Reports Center no longer lists included (their addresses still open).
export const ALL_REPORT_CATEGORIES: ReportCategory[] = [
  {
    key: 'overall-statitics',
    label: 'Overall Statistics',
    description: 'Summary of overall business performance',
    icon: BarChart3,
    colorClass: 'bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400',
    reports: [
      { slug: 'overall-analysis-report', label: 'Overall Analysis Report', phpPath: 'custom/reports/overall_report.php', real: 'overall-report' },
      // monthly_customer_report_ajax.php / monthly_statement_ajax.php: pure-JSON companions of the classic pages, classic session only (BUG-95).
      { slug: 'customer-report', label: 'Customer Report', phpPath: 'custom/reports/monthly_customer_report.php', real: 'monthly-customer' },
      { slug: 'monthly-statement-report', label: 'Monthly Statement Report', phpPath: 'custom/reports/monthly_statement_report.php', real: 'monthly-statement' },
      {
        slug: 'entitywise-daily-report',
        label: 'Entitywise Daily Report',
        phpPath: 'custom/reports/entitywise_daily_report.php',
        real: 'entitywise-daily',
      },
      // live custom/reports/yearend_report.php ("Print / Save PDF"); read from custom/reports/fapi/yearend_report.php (fapi round 17, 19 Dec 2026)
      { slug: 'year-end-summary', label: 'Year End Summary', phpPath: 'custom/reports/yearend_report.php', real: 'year-end-summary' },
    ],
  },
  {
    key: 'receivables',
    label: 'Sales',
    description: 'Customer and receivable reports',
    icon: Users,
    colorClass: 'bg-green-50 text-green-500 dark:bg-green-500/10 dark:text-green-400',
    reports: [
      { slug: 'sales-invoices', label: 'Sales Invoices', phpPath: 'compta/facture/listreport.php', real: 'sales-invoices' },
      // live only (14 Dec 2026), no key-authenticated JSON API (BUG-230): shown as not available
      // live opens on the Collected basis; same page and data as Purchase Turnover below (compta/stats/fapi/turnover.php). custom/reports/fapi/sales_turnover.php (round 15) is not read yet (BUG-245)
      { slug: 'sales-turnover', label: 'Sales Turnover', phpPath: 'custom/reports/sales_turnover.php', real: 'server-sales-turnover' },
      { slug: 'sales-order-details', label: 'Sales Order Details', phpPath: 'commande/listreport.php?type=salesorder', real: 'sales-orders' },
      // Every Receivables entry below is read from its classic page (see receivablesClassic.data.ts, read on newecuenta 10-11 Nov 2026), except Sales Invoices and Till
      // Report (listreport_ajax.php, classicInvoices.data.ts) and Sales Payment (a document builder: no list to read).
      { slug: 'customer-reports', label: 'Customer Reports', phpPath: 'compta/resultat/customer_report.php?type=c', real: 'customer-report-classic' },
      // The classic link answers 404 on newecuenta and on 172.16.5.10 (that page does not exist there); compta/facture/fapi/due_payments.php was built for this list ("customers owed, with ageing").
      { slug: 'unpaid-customer-list', label: 'Unpaid Customer List', phpPath: 'custom/customersowed/view/customers_owed_report.php', real: 'classic:unpaid-customers', hidden: true },
      // Aging: compta/resultat/fapi/aging_summary.php and aging_details.php reproduce the classic queries (the figures differ from aging.php, AN-187: the classic summary counts every invoice type); the Payables aging keeps vendor_aging.php.
      { slug: 'aging-summary', label: 'Aging Summary', phpPath: 'compta/resultat/aging_summary.php', real: 'aging-summary-classic', hidden: true },
      { slug: 'aging-details', label: 'Aging Details', phpPath: 'compta/resultat/aging_details.php', real: 'aging-details-classic', hidden: true },
      { slug: 'credit-note-aging-report', label: 'Credit Note Aging Report', phpPath: 'compta/resultat/creditnote_agingreport.php', real: 'credit-note-aging', hidden: true },
      { slug: 'proposal-list', label: 'Proposal List', phpPath: 'comm/propal/proposalreport.php', real: 'proposal-list', hidden: true },
      // custom/reports/fapi/aging.php (API #556, round 15, 17 Dec 2026)
      { slug: 'customer-aging', label: 'Customer Aging', phpPath: 'custom/reports/aging.php?side=sales', real: 'server-aging-sales' },
      { slug: 'sales-payment', label: 'Sales Payment', phpPath: 'compta/paiement/rapport.php?leftmenu=customers_bills_payment_report', real: 'classic:sales-payment' },
      { slug: 'combine-commission-report', label: 'Combine Commission Report', phpPath: 'compta/resultat/commissionreport.php', real: 'commission' },
      { slug: 'combine-commission-detailed-report', label: 'Combine Commission Detailed Report', phpPath: 'compta/resultat/commission_det_report.php', real: 'commission-detail' },
      { slug: 'till-report', label: 'Till Report', phpPath: 'compta/facture/tillreport.php', real: 'till' },
      { slug: 'due-customers', label: 'Due Customers', phpPath: 'compta/facture/customerduelist.php', real: 'due-customers', hidden: true },
    ],
  },
  {
    key: 'payables',
    label: 'Purchases',
    description: 'Vendor and payable reports',
    icon: Wallet,
    colorClass: 'bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400',
    reports: [
      { slug: 'purchase-invoices', label: 'Purchase Invoices', phpPath: 'compta/resultat/purchase_report.php', real: 'purchase-invoices' },
      // live custom/reports/purchase_turnover.php (16 Dec 2026), Paid mode by default as live; data from compta/stats/fapi/supplier_turnover.php
      { slug: 'purchase-turnover', label: 'Purchase Turnover', phpPath: 'custom/reports/purchase_turnover.php', real: 'server-purchase-turnover' },
      // The Payables pages with no JSON API are read from the classic page (payablesClassic.data.ts, read on newecuenta 11 Nov 2026; the instance has no vendor, so no row has been seen).
      { slug: 'purchase-order-list', label: 'Purchase Order List', phpPath: 'fourn/commande/listreport.php', real: 'purchase-orders' },
      // The Vendor Report (vendor_report.php?type=f) is the classic third-party list of the period, filtered by period, tag and sales representative: it has its own page, like the Customer Reports.
      { slug: 'vendor-report', label: 'Vendor Report', phpPath: 'compta/resultat/vendor_report.php?type=f', real: 'vendor-report-classic' },
      { slug: 'payments-made', label: 'Payments Made', phpPath: 'fourn/facture/paiement.php', appRoute: ROUTES.vendorPaymentsList },
      // live only (14 Dec 2026), no key-authenticated JSON API (BUG-230): shown as not available
      { slug: 'vendor-aging', label: 'Vendor Aging', phpPath: 'custom/reports/aging.php?side=purchases', real: 'server-aging-purchases' },
      // rapport.php (Reporting / Payments reports): the Purchases page of that name, on fourn/facture/fapi/payments_report.php
      { slug: 'purchase-payment', label: 'Purchase Payment', phpPath: 'fourn/facture/rapport.php?leftmenu=suppliers_bills_payment_report', appRoute: ROUTES.vendorPaymentsReport },
      // live only (14 Dec 2026), no key-authenticated JSON API (BUG-230): shown as not available
      { slug: 'purchase-expenses', label: 'Purchase Expenses', phpPath: 'fourn/facture/expensepurchasereport.php', real: 'server-purchase-expenses' },
      // live only (14 Dec 2026), no key-authenticated JSON API (BUG-230): shown as not available
      { slug: 'zra-automatic-purchases', label: 'ZRA Automatic Purchases', phpPath: 'fourn/facture/zrapurchasereport.php', real: 'server-zra-purchases' },
      // live only (14 Dec 2026), no key-authenticated JSON API (BUG-230): shown as not available
      { slug: 'asycuda-purchases', label: 'ASYCUDA Purchases', phpPath: 'fourn/facture/asycudareport.php', real: 'server-asycuda-purchases' },
      { slug: 'vendor-balances', label: 'Vendor Balances', phpPath: 'compta/resultat/vendor_balance.php', real: 'vendor-balance', hidden: true },
      // vendor_aging.php (#388), the payables mirror of the customer aging (names crossed the same way); no vendor invoices on newecuenta, rows not seen
      { slug: 'payables-aging-summary', label: 'Aging Summary', phpPath: 'compta/resultat/vendoraging_summary.php', real: 'vendor-aging-invoices', hidden: true },
      { slug: 'payables-aging-details', label: 'Aging Details', phpPath: 'compta/resultat/vendoraging_details.php', real: 'vendor-aging-vendors', hidden: true },
      { slug: 'vendor-credits-details', label: 'Vendor Credits Details', phpPath: 'compta/resultat/vendor_creditnote.php', real: 'vendor-credit-notes', hidden: true },
      { slug: 'payables-credit-note-aging-report', label: 'Credit Note Aging Report', phpPath: 'compta/resultat/vendorcreditagereport.php', real: 'vendor-credit-note-aging', hidden: true },
      { slug: 'payables-refund-history', label: 'Refund History', phpPath: 'compta/resultat/vendorrefund_history.php', real: 'vendor-refund-history', hidden: true },
    ],
  },
  {
    key: 'product-service',
    label: 'Product/Service',
    description: 'Product and service performance reports',
    icon: Package,
    colorClass: 'bg-purple-50 text-purple-500 dark:bg-purple-500/10 dark:text-purple-400',
    reports: [
      { slug: 'product-list', label: 'Product List', phpPath: 'product/listreport.php?type=0', real: 'classic:product-list', hidden: true },
      { slug: 'profit-per-product', label: 'Profit Per Product', phpPath: 'compta/resultat/profitper_product.php', real: 'profit-per-product' },
      { slug: 'best-selling-products', label: 'Best Selling Products', phpPath: 'compta/resultat/best_product.php', real: 'best-selling-products' },
      { slug: 'products-services-by-popularity', label: 'Products/Services by popularity', phpPath: 'custom/rawproduct/popularityreport.php', real: 'classic:popularity' },
      { slug: 'service-list', label: 'Service list', phpPath: 'product/listreportservices.php?type=1', real: 'classic:service-list', hidden: true },
      { slug: 'profit-per-service', label: 'Profit per Service', phpPath: 'compta/resultat/profitper_service.php', real: 'profit-per-service' },
      { slug: 'best-selling-services', label: 'Best selling services', phpPath: 'compta/resultat/best_service.php', real: 'classic:best-services' },
    ],
  },
  {
    key: 'multicompany-reports',
    label: 'Multicompany Reports',
    description: 'Reports across multiple companies',
    icon: Building2,
    colorClass: 'bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-400',
    reports: [{ slug: 'foreign-currency-revaluation', label: 'Foreign currency revaluation', phpPath: 'accountancy/bookkeeping/exchange_list.php', appRoute: ROUTES.ledgerForeignCurrencyRevaluation }],
  },
  {
    key: 'payments-received',
    label: 'Payments Received',
    description: 'Payment and collection reports',
    icon: CreditCard,
    colorClass: 'bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400',
    reports: [
      { slug: 'payments-received', label: 'Payments Received', phpPath: 'compta/paiement/list.php', appRoute: ROUTES.paymentsList },
      // custom/reports/fapi/paymentreport.php (round 15, 17 Dec 2026)
      { slug: 'sales-payments-report', label: 'Sales Payments Report', phpPath: 'compta/facture/paymentreport.php', real: 'server-sales-payments' },
      { slug: 'credit-note-list', label: 'Credit Note List', phpPath: 'custom/reports/aging.php?side=sales&view=creditnotes', real: 'credit-note-list' },
      { slug: 'received-refund-history', label: 'Refund History', phpPath: 'compta/resultat/refundhistory.php', real: 'refund-history', hidden: true },
    ],
  },
  {
    key: 'expenses',
    label: 'Expenses',
    description: 'Expense and cost reports',
    icon: Receipt,
    colorClass: 'bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400',
    reports: [
      {
        slug: 'list-of-expense-reports',
        label: 'List of expense reports',
        phpPath: 'expensereport/expensereport.php',
        real: 'classic:expense-reports',
      },
      { slug: 'expenses-by-category', label: 'Expenses by Category', phpPath: 'compta/resultat/expensecategory.php', real: 'classic:expenses-by-category' },
      { slug: 'expenses-by-employee', label: 'Expenses by Employee', phpPath: 'compta/resultat/expense_employee.php', real: 'classic:expenses-by-employee' },
    ],
  },
  {
    key: 'turnover-sale-purchase-invoices',
    label: 'Turnover - Sale/Purchase Invoices',
    description: 'Turnover and sales/purchase reports',
    icon: TrendingUp,
    colorClass: 'bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400',
    reports: [
      // The first two entries of this category in the classic reportsindex.php (takeposnew pages, no JSON list: read from the classic page, see tillClassic.data.ts)
      { slug: 'till-sales-report', label: 'Till Sales Report', phpPath: 'takepos/till_sales_report.php', real: 'till-sales' },
      { slug: 'till-sessions-report', label: 'Till Sessions Report', phpPath: 'takepos/till_sessions_report.php', real: 'till-sessions' },
      // compta/stats/fapi/turnover.php, the General Ledger "Turnover invoiced" page; the entry names the basis the classic link carries (modecompta)
      { slug: 'turnover-invoices', label: 'Sales Turnover', phpPath: 'custom/reports/sales_turnover.php?view=month&modecompta=CREANCES-DETTES', turnover: { source: 'sales', view: 'month', mode: 'CREANCES-DETTES' } },
      { slug: 'invoiced-by-third-parties', label: 'Invoiced By Third Parties', phpPath: 'custom/reports/sales_turnover.php?view=thirdparty&modecompta=CREANCES-DETTES', turnover: { source: 'sales', view: 'thirdparty', mode: 'CREANCES-DETTES' } },
      { slug: 'invoiced-by-internal-user', label: 'Invoiced By Internal User', phpPath: 'compta/stats/cabyuser.php?modecompta=CREANCES-DETTES', real: 'classic:turnover-users' },
      { slug: 'by-product-and-service', label: 'By product and service', phpPath: 'compta/stats/cabyprodserv.php?modecompta=CREANCES-DETTES', real: 'classic:turnover-products' },
      { slug: 'turnover-invoiced-by-sale-tax-rate', label: 'Turnover invoiced by sale tax rate', phpPath: 'compta/stats/byratecountry.php?modecompta=CREANCES-DETTES', real: 'classic:turnover-tax-rate' },
      { slug: 'turnover-collected', label: 'Turnover collected', phpPath: 'custom/reports/sales_turnover.php?modecompta=RECETTES-DEPENSES', turnover: { source: 'sales', mode: 'RECETTES-DEPENSES' } },
      { slug: 'purchase-turnover-invoiced', label: 'Purchase turnover invoiced', phpPath: 'custom/reports/purchase_turnover.php?view=month&modecompta=CREANCES-DETTES', turnover: { source: 'purchases', view: 'month', mode: 'CREANCES-DETTES' } },
      { slug: 'purchase-turnover-by-vendor', label: 'Purchase Turnover By vendor', phpPath: 'custom/reports/purchase_turnover.php?view=thirdparty&modecompta=CREANCES-DETTES', turnover: { source: 'purchases', view: 'thirdparty', mode: 'CREANCES-DETTES' } },
    ],
  },
  {
    key: 'business-overview',
    label: 'Business Overview',
    description: 'Financial overview reports',
    icon: PieChart,
    colorClass: 'bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400',
    reports: [
      { slug: 'profit-and-loss', label: 'Profit and Loss', phpPath: 'compta/resultat/profitloss.php', real: 'classic:profit-loss' },
      { slug: 'cash-flow-statement', label: 'Cash Flow Statement', phpPath: 'compta/resultat/cashflow_report.php', real: 'classic:cash-flow' },
      { slug: 'horizontal-balance-sheet', label: 'Horizontal Balance Sheet', phpPath: 'compta/resultat/balancesheet_horizontal.php', real: 'classic:balance-horizontal' },
      { slug: 'vertical-balance-sheet', label: 'Vertical Balance Sheet', phpPath: 'compta/resultat/balancesheet_vertical.php', real: 'classic:balance-vertical' },
      { slug: 'trial-balance', label: 'Trial Balance', phpPath: 'compta/resultat/trial_balance_v2.php', real: 'trial-balance' },
      { slug: 'income-statement', label: 'Income Statement', phpPath: 'compta/resultat/statementreport.php', real: 'classic:income-statement' },
      { slug: 'trading-account', label: 'Trading Account', phpPath: 'compta/resultat/trading_profitloss.php', real: 'classic:trading-account', hidden: true },
      { slug: 'income-expenditure-statement', label: 'Income & expenditure statement', phpPath: 'compta/resultat/incomeexpense.php', real: 'classic:income-expenditure' },
    ],
  },
  {
    key: 'recurring-invoices',
    label: 'Recurring Invoices',
    description: 'Recurring invoice reports',
    icon: RefreshCw,
    colorClass: 'bg-green-50 text-green-500 dark:bg-green-500/10 dark:text-green-400',
    // compta/facture/fapi/recurring_invoices.php, printed with the classic columns (jsonReports.data.ts)
    reports: [{ slug: 'recurring-invoice-details', label: 'Recurring Invoice Details', phpPath: 'compta/facture/invoicetemplate_list.php', real: 'classic:recurring-invoices' }],
  },
  {
    key: 'inventory',
    label: 'Inventory',
    description: 'Stock and warehouse reports',
    icon: Boxes,
    colorClass: 'bg-purple-50 text-purple-500 dark:bg-purple-500/10 dark:text-purple-400',
    reports: [
      { slug: 'stock-movement', label: 'Stock Movement', phpPath: 'product/inventorysummary.php', real: 'classic:stock-movement' },
      { slug: 'warehouse-summary', label: 'Warehouse Summary', phpPath: 'product/stock/warehousesummaryreport.php', real: 'classic:warehouse-summary', hidden: true },
      { slug: 'stock-at-date', label: 'Stock at date', phpPath: 'product/stock/stockatdate.php', real: 'classic:stock-at-date' },
      { slug: 'stocks-by-lot-serial', label: 'Stocks by lot/serial', phpPath: 'custom/reports/batchwisestock.php', real: 'classic:batchwise-stock' },
      { slug: 'non-movement-stock', label: 'Non Movement Stock', phpPath: 'product/productnonmovement.php', real: 'classic:non-movement-stock' },
      // In the classic Reports Center (reportsindex.php); now reads takeposnew/fapi/stock_movement_report.php (API #447).
      { slug: 'terminal-wise-stock', label: 'Terminal Wise Stock', phpPath: 'takepos/stock_movement_report.php', real: 'classic:terminal-stock' },
    ],
  },
  {
    key: 'accountant',
    label: 'Accountant',
    description: 'Bookkeeping and journal reports',
    icon: Calculator,
    colorClass: 'bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-400',
    reports: [
      // Opens the chart of accounts (the setup tree): it lists the same accounts but not the Short Label, Parentcategory, Group Of Account and Reconcilable columns of the classic list (master report)
      { slug: 'list-of-accounting-accounts', label: 'List of the accounting accounts', phpPath: 'accountancy/admin/accountreport.php', real: 'classic:chart-of-accounts' },
      // "Operations - View by accounting account (Ledger)": the ledger page (accountancy/fapi/list.php?action=by_account)
      { slug: 'general-ledger', label: 'General Ledger', phpPath: 'accountancy/bookkeeping/listbyaccountreport.php', real: 'classic:general-ledger' },
      { slug: 'account-balance', label: 'Account Balance', phpPath: 'accountancy/bookkeeping/balance.php', real: 'account-balance' },
      { slug: 'purchase-journal', label: 'Purchase Journal', phpPath: 'accountancy/bookkeeping/listreport.php', real: 'classic:journal-purchase' },
      { slug: 'sales-journal', label: 'Sales Journal', phpPath: 'accountancy/bookkeeping/saleslistreport.php', real: 'classic:journal-sales' },
      { slug: 'expenses-journal', label: 'Expenses Journal', phpPath: 'accountancy/bookkeeping/expenselistreport.php', real: 'classic:journal-expense' },
      { slug: 'finance-journal', label: 'Finance Journal', phpPath: 'accountancy/bookkeeping/financelistreport.php', real: 'classic:journal-finance' },
      { slug: 'income-expense', label: 'Income / Expense', phpPath: 'compta/resultat/index.php', real: 'income-expense' },
    ],
  },
  {
    key: 'bank-and-asset-management',
    hidden: true,
    label: 'Bank And Asset Management',
    description: 'Bank transaction and loan reports',
    icon: Landmark,
    colorClass: 'bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400',
    reports: [
      // compta/bank/fapi/entries.php (bankReports.data.ts) and loan/fapi/list.php (loansReport.data.ts)
      { slug: 'account-transactions', label: 'Account Transactions', phpPath: 'compta/resultat/bankentries_list.php', real: 'bank-entries' },
      { slug: 'bank-summary', label: 'Bank Summary', phpPath: 'compta/bank/bankentries_list_rep.php', real: 'bank-summary' },
      // compta/prelevement/bons.php is the list of withdrawal receipts, which the Direct Debit Orders page reads from compta/prelevement/fapi/bons.php
      { slug: 'direct-debit-order-report', label: 'Direct debit order report', phpPath: 'compta/prelevement/bons.php', appRoute: ROUTES.bankingDirectDebitOrders },
      { slug: 'loans-reports', label: 'Loans Reports', phpPath: 'loan/listreport.php', real: 'loans-report' },
    ],
  },
  {
    key: 'taxes',
    label: 'Taxes',
    description: 'Sales tax and social/fiscal tax reports',
    icon: Percent,
    colorClass: 'bg-amber-50 text-amber-500 dark:bg-amber-500/10 dark:text-amber-400',
    reports: [
      // the "Vat accounts" dictionary: accountancy/fapi/vat_accounts.php, printed with the columns of the classic report page (jsonReports.data.ts)
      { slug: 'tax-accounts', label: 'Tax Accounts', phpPath: 'admin/dictreport.php?id=10&from=accountancy', real: 'classic:tax-accounts', hidden: true },
      // The tax reports are the Ledger > Special Expenses pages (compta/tva/fapi and compta/sociales/fapi): the entry opens that page
      { slug: 'special-payments-area', label: 'Area for all special payments', phpPath: 'compta/charges/specialreport.php', appRoute: ROUTES.ledgerSpecialPaymentsArea, hidden: true },
      { slug: 'social-fiscal-taxes-list', label: 'List - Social/fiscal taxes', phpPath: 'compta/sociales/list.php', appRoute: ROUTES.ledgerSocialFiscalTaxesList, hidden: true },
      { slug: 'social-fiscal-taxes-payments', label: 'Payments-Social/fiscal taxes', phpPath: 'compta/sociales/payments.php?mode=sconly', appRoute: ROUTES.ledgerSocialFiscalTaxPayments, hidden: true },
      { slug: 'sales-tax', label: 'Sales tax', phpPath: 'compta/tva/listreport.php', appRoute: ROUTES.ledgerSalesTaxList },
      { slug: 'tax-report-by-month', label: 'Tax Report By Month', phpPath: 'compta/tva/index.php', appRoute: ROUTES.ledgerVatReportByMonth },
      { slug: 'report-by-customer-sales-tax', label: 'Report by customer-Sales tax', phpPath: 'compta/tva/clients.php', appRoute: ROUTES.ledgerVatReportByCustomer },
      { slug: 'report-by-rate-sales-tax', label: 'Report by rate-Sales tax', phpPath: 'compta/tva/quadri_detail.php', appRoute: ROUTES.ledgerVatReportByRate },
    ],
  },
  {
    key: 'activity-log',
    label: 'Activity Log',
    description: 'User activity log',
    icon: FileClock,
    colorClass: 'bg-red-50 text-red-500 dark:bg-red-500/10 dark:text-red-400',
    // activity_log.php (#391, admin only) replaces log_report.php; transaction_report.php is a byte-identical copy of it (10 Nov 2026 API doc)
    reports: [
      { slug: 'activity-log', label: 'Activity Log', phpPath: 'custom/reports/log_report.php', real: 'activity-log' },
      { slug: 'online-transaction-log', label: 'Online Transaction Log', phpPath: 'custom/reports/transaction_report.php', real: 'activity-log', hidden: true },
    ],
  },
]

// The live Reports Center (custom/reports/reportsindex.php on newecuenta, read 14 Dec 2026): its 13 groups in its order, without the hidden entries.
const LIVE_ORDER = ['receivables', 'payables', 'turnover-sale-purchase-invoices', 'payments-received', 'expenses', 'product-service', 'inventory', 'recurring-invoices', 'accountant', 'business-overview', 'taxes', 'multicompany-reports', 'activity-log']
export const REPORT_CATEGORIES: ReportCategory[] = LIVE_ORDER.map((key) => ALL_REPORT_CATEGORIES.find((c) => c.key === key)!)
  .filter((c) => !c.hidden)
  .map((c) => ({ ...c, reports: c.reports.filter((r) => !r.hidden) }))

export function findReport(categoryKey: string, reportSlug: string): { category: ReportCategory; report: ReportEntry } | undefined {
  const category = ALL_REPORT_CATEGORIES.find((c) => c.key === categoryKey)
  const report = category?.reports.find((r) => r.slug === reportSlug)
  return category && report ? { category, report } : undefined
}

// The category and report names of a /reports/<category>/<report> address (for the breadcrumb and the page banner).
export function reportNamesForPath(pathname: string): { category: string; report: string } | null {
  const [, root, categoryKey, reportSlug] = pathname.split('/')
  if (root !== 'reports' || !categoryKey || !reportSlug) return null
  const found = findReport(categoryKey, reportSlug)
  return found ? { category: found.category.label, report: found.report.label } : null
}

export function reportPath(categoryKey: string, reportSlug: string): string {
  return `/reports/${categoryKey}/${reportSlug}`
}
