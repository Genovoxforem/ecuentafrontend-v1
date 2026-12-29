import { ROUTES } from '../routes'
import { SALON_PAGE_BY_PATH } from '../features/salon/salonNav'

// Backend object-card pages that have a native React detail page, keyed by the
// card's path. `params` lists the query parameters that carry the object id
// (Dolibarr is inconsistent: invoices use facid, third parties socid, the rest
// id) — the first one present wins. Sorted longest path first because paths are
// matched by suffix (installs can sit under a sub-directory) and
// /fourn/commande/card.php also ends with /commande/card.php.
const CARD_ROUTES: { path: string; params: string[]; route: string }[] = [
  { path: '/commande/card.php', params: ['id'], route: ROUTES.orderDetail },
  { path: '/comm/propal/card.php', params: ['id'], route: ROUTES.quotationDetail },
  { path: '/compta/facture/card.php', params: ['facid', 'id'], route: ROUTES.invoiceDetail },
  // The third party's customer tab (the classic dashboard links every customer and supplier here).
  { path: '/comm/card.php', params: ['socid', 'id'], route: ROUTES.customerDetail },
  // Ecuenta's own paths for the same invoices (same ids: /compta/sales/card.php?facid=289 shows the
  // invoice /compta/facture/card.php?facid=289 does).
  { path: '/compta/sales/card.php', params: ['facid', 'id'], route: ROUTES.invoiceDetail },
  { path: '/fourn/purchase/card.php', params: ['id', 'facid'], route: ROUTES.vendorInvoiceDetail },
  { path: '/fourn/commande/card.php', params: ['id'], route: ROUTES.purchaseOrderDetail },
  // Ecuenta's own purchase order page (same ids as fourn/commande/card.php); without an id it is the create page.
  { path: '/commande/purchaseorder/index_v2.php', params: ['id'], route: ROUTES.purchaseOrderDetail },
  { path: '/fourn/facture/card.php', params: ['facid', 'id'], route: ROUTES.vendorInvoiceDetail },
  { path: '/holiday/card.php', params: ['id'], route: ROUTES.leaveDetail },
  { path: '/contrat/card.php', params: ['id'], route: ROUTES.contractDetail },
  { path: '/societe/card.php', params: ['socid', 'id'], route: ROUTES.customerDetail },
  { path: '/contact/card.php', params: ['id'], route: ROUTES.contactDetail },
  { path: '/product/card.php', params: ['id'], route: ROUTES.productDetail },
  // The product's stock page (the Stock tab) - the link of a product in the stock movement lists.
  { path: '/product/stock/product.php', params: ['id'], route: `${ROUTES.productDetail}?tab=Stock` },
  // Ecuenta's own product page (same ids as product/card.php).
  { path: '/productinfo/index.php', params: ['id'], route: ROUTES.productDetail },
  { path: '/projet/card.php', params: ['id'], route: ROUTES.projectDetail },
  // The Fixed Asset card of the new asset pages (asset/view.php?id=N).
  { path: '/asset/view.php', params: ['id'], route: ROUTES.fixedAssetDetail },
  // Installment Sales: the plan, the payment form and the receipt open by plan / receipt id.
  { path: '/installment/details.php', params: ['id'], route: ROUTES.installmentDetail },
  { path: '/installment/payment.php', params: ['id'], route: ROUTES.installmentPay },
  { path: '/installment/receipt.php', params: ['id'], route: ROUTES.installmentReceiptDetail },
  { path: '/expensereport/card.php', params: ['id'], route: ROUTES.expenseReportDetail },
  // Ecuenta's own expense module page for the same reports.
  { path: '/expense/card.php', params: ['id'], route: ROUTES.expenseCard },
  // Ecuenta's user profile (same ids as user/card.php).
  { path: '/userprofile/index.php', params: ['id'], route: ROUTES.userDetail },
  // The user card (a link of userdashboard/fapi/people.php: My profile, Complete profile).
  { path: '/user/card.php', params: ['id'], route: ROUTES.userDetail },
  // A user group's card (the group list links each group here).
  { path: '/user/group/card.php', params: ['id'], route: ROUTES.userGroupEdit },
  { path: '/product/stock/card.php', params: ['id'], route: ROUTES.warehouseDetail },
  { path: '/product/inventory/card.php', params: ['id'], route: ROUTES.inventoryDetail },
  // Bank account card, one bank entry (rowid) and one account of the chart of accounts (the links of the Reports Center bank and ledger tables).
  { path: '/compta/bank/card.php', params: ['id'], route: ROUTES.bankingAccountDetail },
  { path: '/compta/bank/line.php', params: ['rowid', 'id'], route: ROUTES.bankingEntryDetail },
  { path: '/accountancy/admin/card.php', params: ['id'], route: ROUTES.ledgerAccountCard },
  // One miscellaneous payment (the Ref. links of the special payment lists and of the bank entries).
  { path: '/compta/bank/various_payment/card.php', params: ['id'], route: ROUTES.ledgerMiscPaymentDetail },
].sort((a, b) => b.path.length - a.path.length)

// Backend list / setup pages that have a native React page, keyed by the page's
// path. `when` narrows a path that several React pages share to the query
// parameter value that picks one (categories/index.php?type=2 is the customer
// tags page, type=4 the contact tags page); the first entry that matches wins,
// so a more specific entry goes before a plain one.
const LIST_ROUTES: { path: string; when?: { param: string; value: string }; route: string }[] = [
  // The live Administrator "Settings" menu item is the classic company setup page.
  { path: '/admin/company.php', route: ROUTES.companyOrganization },
  // Salon & Spa > Setup of the backend menu.
  { path: '/custom/salon/admin/setup.php', route: ROUTES.salonSetup },
  { path: '/compta/facture/card.php', when: { param: 'action', value: 'create' }, route: ROUTES.invoiceCreate },
  { path: '/compta/facture/invoice.php', when: { param: 'action', value: 'create' }, route: ROUTES.invoiceCreateQuick },
  { path: '/fourn/facture/card.php', when: { param: 'action', value: 'create' }, route: ROUTES.vendorInvoiceCreate },
  { path: '/product/card.php', when: { param: 'action', value: 'create' }, route: ROUTES.productCreate },
  { path: '/societe/card.php', when: { param: 'action', value: 'create' }, route: ROUTES.customersCreate },
  { path: '/fourn/commande/list.php', route: ROUTES.purchaseOrderList },
  { path: '/compta/facture/list.php', when: { param: 'search_status', value: '3' }, route: ROUTES.invoiceAbandoned },
  // search_status=1 is "validated, not paid" — the same list filtered to its unpaid invoices.
  { path: '/compta/facture/list.php', when: { param: 'search_status', value: '1' }, route: `${ROUTES.invoiceList}?status=1` },
  { path: '/compta/facture/list.php', route: ROUTES.invoiceList },
  // Purchase invoices: the ⋮ status menu of fourn/facture/list.php and the toolbar's importlist.php views.
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '8' }, route: ROUTES.vendorInvoicePaid },
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '9' }, route: ROUTES.vendorInvoiceUnpaid },
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '0' }, route: `${ROUTES.vendorInvoiceList}?status=draft` },
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '1' }, route: `${ROUTES.vendorInvoiceList}?status=validated` },
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '6' }, route: `${ROUTES.vendorInvoiceList}?status=succeeded` },
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '7' }, route: `${ROUTES.vendorInvoiceList}?status=notSucceeded` },
  { path: '/fourn/facture/list.php', when: { param: 'search_status', value: '3' }, route: `${ROUTES.vendorInvoiceList}?status=abandoned` },
  { path: '/fourn/facture/list.php', route: ROUTES.vendorInvoiceList },
  { path: '/fourn/facture/importlist.php', when: { param: 'code', value: 'M' }, route: ROUTES.vendorInvoiceManual },
  { path: '/fourn/facture/importlist.php', when: { param: 'code', value: 'A' }, route: ROUTES.vendorInvoiceAutomatic },
  { path: '/fourn/facture/importlist.php', when: { param: 'code', value: 'IE' }, route: ROUTES.vendorInvoiceExpense },
  { path: '/fourn/facture/importlist.php', when: { param: 'type', value: '01' }, route: ROUTES.vendorInvoiceImports },
  { path: '/fourn/facture/purchase.php', route: ROUTES.vendorInvoiceCreateQuick },
  { path: '/comm/propal/list.php', route: ROUTES.quotationList },
  { path: '/compta/bank/list.php', route: ROUTES.bankingAccounts },
  { path: '/product/stock/list.php', route: ROUTES.warehouseList },
  { path: '/product/multientity_clone.php', route: ROUTES.productImportToEntity },
  { path: '/custom/zra/zraindex.php', route: ROUTES.zra },
  // The user list (the All users / See all links of userdashboard/fapi/people.php) and the user dashboard itself.
  { path: '/user/list.php', route: ROUTES.usersDashboard },
  { path: '/userdashboard.php', route: ROUTES.userDashboard },
  // The rest of the Users menu: Create User, the user groups, Leave (list / request), the HRM area, "Users & Groups" and the linked files (ECM) trees.
  { path: '/user/card.php', when: { param: 'action', value: 'create' }, route: ROUTES.userCreate },
  { path: '/user/home.php', route: ROUTES.usersDashboard },
  // Ecuenta's own Employees list (the Home menu's "Users Dashboard").
  { path: '/userprofile/list.php', route: ROUTES.usersDashboard },
  { path: '/user/group/list.php', route: ROUTES.userGroupList },
  { path: '/user/group/card.php', when: { param: 'action', value: 'create' }, route: ROUTES.userGroupCreate },
  { path: '/holiday/list.php', route: ROUTES.leaveList },
  { path: '/holiday/card.php', when: { param: 'action', value: 'request' }, route: ROUTES.leaveRequest },
  { path: '/hrm/index.php', route: ROUTES.hrmArea },
  { path: '/ecm/index_auto.php', route: ROUTES.userDocumentsAutomatic },
  { path: '/ecm/index.php', when: { param: 'action', value: 'file_manager' }, route: ROUTES.userDocumentsManual },
  { path: '/ecm/index.php', route: ROUTES.userDocuments },
  { path: '/takeposnew/index.php', route: '/pos' },
  { path: '/custom/pharmacy/app.php', route: ROUTES.pharmacyDashboard },
  { path: '/compta/facture/invoicetemplate_list.php', route: ROUTES.invoiceTemplates },
  { path: '/compta/paiement/list.php', route: ROUTES.paymentsList },
  { path: '/custom/zra/rebate_list.php', route: ROUTES.rebateInvoiceList },
  { path: '/custom/zra/rebate_create.php', route: ROUTES.rebateInvoiceCreate },
  { path: '/custom/zra/debitnote_list.php', route: ROUTES.zraDebitNotes },
  { path: '/compta/facture/card-wizard.php', route: ROUTES.zraCommercialInvoice },
  { path: '/categories/index.php', when: { param: 'type', value: '2' }, route: ROUTES.customerTags },
  { path: '/categories/index.php', when: { param: 'type', value: 'customer' }, route: ROUTES.customerTags },
  { path: '/categories/index.php', when: { param: 'type', value: '4' }, route: ROUTES.contactTags },
  { path: '/categories/index.php', when: { param: 'type', value: 'contact' }, route: ROUTES.contactTags },
  // Agenda (menu "Events"): the calendar, its report and its tags (categories type 10)
  { path: '/categories/index.php', when: { param: 'type', value: '10' }, route: ROUTES.agendaCategories },
  { path: '/comm/action/rapport/index.php', route: ROUTES.agendaReporting },
  { path: '/comm/action/index.php', route: ROUTES.agenda },
  // Fixed Asset (the new asset pages): the menu's "Assets" and "Asset list" both open assets.php, "Setup" and "Asset types" both open setup/types.php.
  { path: '/asset/assets.php', route: ROUTES.fixedAssetList },
  { path: '/asset/new.php', route: ROUTES.fixedAssetNew },
  { path: '/asset/depreciation.php', route: ROUTES.fixedAssetDepreciation },
  { path: '/asset/reports.php', route: ROUTES.fixedAssetReports },
  { path: '/asset/setup/types.php', route: ROUTES.fixedAssetTypes },
  { path: '/asset/setup/categories.php', route: ROUTES.fixedAssetCategory },
  { path: '/asset/setup/groups.php', route: ROUTES.fixedAssetGroup },
  { path: '/asset/setup/insurers.php', route: ROUTES.fixedAssetInsuranceCompany },
  // Installment Sales. The menu's "Installment Plans" entry is settings.php with leftmenu=installment_plans (the plan templates tab).
  { path: '/installment/dashboard.php', route: ROUTES.installmentDashboard },
  { path: '/installment/list.php', route: ROUTES.installmentList },
  { path: '/installment/create.php', route: ROUTES.installmentNew },
  { path: '/installment/payments.php', route: ROUTES.installmentPayments },
  { path: '/installment/receipts.php', route: ROUTES.installmentReceipts },
  { path: '/installment/reports.php', route: ROUTES.installmentReports },
  { path: '/installment/settings.php', when: { param: 'leftmenu', value: 'installment_plans' }, route: `${ROUTES.installmentSettings}?tab=plans` },
  { path: '/installment/settings.php', route: ROUTES.installmentSettings },
  // A link to one of the previous asset module's pages (the pages are gone from the live server) opens its React page, which reads asset/fapi.
  { path: '/cron/list.php', route: ROUTES.scheduledJobs },
  { path: '/asset_old/list.php', route: ROUTES.fixedAssetClassicList },
  { path: '/asset_old/type.php', route: ROUTES.fixedAssetClassicTypes },
  { path: '/asset_old/listcategory.php', route: ROUTES.fixedAssetClassicCategory },
  { path: '/custom/crm/assetgroup.php', route: ROUTES.fixedAssetClassicGroup },
  { path: '/custom/crm/assetinccompany.php', route: ROUTES.fixedAssetClassicInsurance },
  // Kitchen: the dashboard, the beverage orders (the same page with type=supplement) and the kitchen orders.
  { path: '/kitchen/dashboard.php', route: ROUTES.kitchenDashboard },
  { path: '/kitchen/ordermanagement.php', when: { param: 'type', value: 'supplement' }, route: ROUTES.kitchenBeverageOrders },
  { path: '/kitchen/ordermanagement.php', route: ROUTES.kitchenOrderManagement },
  // Payroll "Core HR" pages. The menu opens the resignation page on its new-resignation form.
  { path: '/payroll/award.php', route: ROUTES.payrollEmployeeAward },
  { path: '/payroll/transfers.php', route: ROUTES.payrollEmployeeTransfers },
  { path: '/payroll/resignations.php', when: { param: 'action', value: 'create' }, route: ROUTES.payrollEmployeeResignationCreate },
  { path: '/payroll/resignations.php', route: ROUTES.payrollEmployeeResignation },
  { path: '/payroll/travel.php', route: ROUTES.payrollEmployeeTravel },
  { path: '/payroll/complaints.php', route: ROUTES.payrollEmployeeComplaints },
  { path: '/payroll/warnings.php', route: ROUTES.payrollEmployeeWarnings },
  { path: '/payroll/terminations.php', route: ROUTES.payrollEmployeeTerminations },
  { path: '/payroll/indicator.php', route: ROUTES.payrollEmployeeIndicator },
  { path: '/payroll/appraisal.php', route: ROUTES.payrollEmployeeAppraisal },
  // The import wizard: Step 2 carries the dataset code, every other step starts the wizard over.
  { path: '/imports/import.php', route: ROUTES.importCustomers },
]

// Turns a backend object-card URL — or the URL of one of the list / setup pages
// above — into the React route that shows the same thing, or null when that
// page has no React equivalent. Callers render null as plain text — never as a
// link to the backend page (see feedback-no-direct-php-links). Accepts absolute
// URLs and the `/<dir>/htdocs` prefix some backend installs put in front of
// every path.
// Payroll V2 is a hash-routed app of its own (/payroll_v2/index.php#payrun),
// so its menu entries are told apart by the fragment, not the query string.
const PAYROLL_V2_HASH_ROUTES: Record<string, string> = {
  '': ROUTES.payrollV2Dashboard,
  dashboard: ROUTES.payrollV2Dashboard,
  payrun: ROUTES.payrollV2PayRuns,
  templates: ROUTES.payrollV2Templates,
  shifts: ROUTES.payrollV2Shifts,
  employees: ROUTES.payrollV2Employees,
  attendance: ROUTES.payrollV2Attendance,
  'leave-requests': ROUTES.payrollV2Leave,
  advances: ROUTES.payrollV2Advances,
  reports: ROUTES.payrollV2Reports,
  analytics: ROUTES.payrollV2Analytics,
  settings: ROUTES.payrollV2Settings,
  setup: ROUTES.payrollV2Setup,
}

const LEADS_TABS: Record<string, string> = {
  dashboard: ROUTES.leadsDashboard,
  leads: ROUTES.leadsLeads,
  deals: ROUTES.leadsDeals,
  activities: ROUTES.leadsActivities,
  followups: ROUTES.leadsActivities,
  calendar: ROUTES.leadsCalendar,
  settings: ROUTES.leadsSettings,
}

// parts: the fragment split on "/" — [tab], ["lead"|"deal", id, sub-tab?] or ["settings", sub-tab?]
function leadsHashRoute(parts: string[]): string {
  const [tab, a, b] = parts
  if ((tab === 'lead' || tab === 'deal') && /^\d+$/.test(a ?? '')) {
    const base = (tab === 'lead' ? ROUTES.leadDetail : ROUTES.dealDetail).replace(':id', a)
    return b && b !== 'overview' ? `${base}/${b}` : base
  }
  if (tab === 'lead') return ROUTES.leadsLeads
  if (tab === 'deal') return ROUTES.leadsDeals
  if (tab === 'settings' && a && a !== 'general') return ROUTES.leadsSettingsTab.replace(':tab', a)
  return LEADS_TABS[tab ?? ''] ?? ROUTES.leadsDashboard
}

export function resolveLegacyRoute(url: string | null | undefined): string | null {
  if (!url) return null
  let parsed: URL
  try {
    // core/fapi/menu.php answers the URLs HTML-encoded ("…&amp;idmenu=…#/list?status=todo&amp;filter=mine"); undecoded, every parameter after
    // an "&amp;" is read under the name "amp;…" and lost.
    parsed = new URL(url.replace(/&amp;/g, '&'), 'http://backend.invalid')
  } catch {
    return null
  }
  const path = parsed.pathname.replace(/^\/[^/]+\/htdocs(?=\/)/, '')

  if (path.endsWith('/payroll_v2/ess.php')) return ROUTES.payrollV2SelfService
  if (path.endsWith('/payroll_v2/index.php')) {
    // The fragment is "#reports/summary?idmenu=…": the key is what precedes any / or ?.
    const key = parsed.hash.replace(/^#/, '').split(/[/?]/)[0]
    return PAYROLL_V2_HASH_ROUTES[key] ?? ROUTES.payrollV2Dashboard
  }
  if (path.endsWith('/asset/index.php')) {
    // The Fixed Asset module is one page since Dec 2026 (asset/js/app.js): "#/dashboard", "#/assets", "#/new", "#/asset/12[/tab]",
    // "#/depreciation[/period]", "#/reports[/tab]", "#/setup/types|categories|groups|insurers". No fragment opens the dashboard.
    const [name, a] = parsed.hash.replace(/^#\/?/, '').split('?')[0].split('/')
    const setup: Record<string, string> = { types: ROUTES.fixedAssetTypes, categories: ROUTES.fixedAssetCategory, groups: ROUTES.fixedAssetGroup, insurers: ROUTES.fixedAssetInsuranceCompany }
    if (name === 'asset' && /^\d+/.test(a ?? '')) return ROUTES.fixedAssetDetail.replace(':id', String(parseInt(a, 10)))
    if (name === 'setup') return setup[a ?? ''] ?? ROUTES.fixedAssetTypes
    const main: Record<string, string> = { assets: ROUTES.fixedAssetList, new: ROUTES.fixedAssetNew, depreciation: ROUTES.fixedAssetDepreciation, reports: ROUTES.fixedAssetReports }
    return main[name ?? ''] ?? ROUTES.fixedAssetDashboard
  }
  if (path.endsWith('/comm/action/workspace/index.php')) {
    // The Agenda events app is one page; the menu names the screen in the fragment: "#/" (Recent events), "#/new", "#/123" (one event),
    // "#/list", "#/list?status=todo&filter=mine" (my events) or "#/list?status=done&user=-1" (everyone's). The app's /agenda page takes the
    // same choices as ?view=recent, ?new=1, ?event=, ?view=list, ?status=, ?scope=mine and ?scope=all.
    const [screen, query = ''] = parsed.hash.replace(/^#\/?/, '').split('?')
    if (screen === 'new') return `${ROUTES.agenda}?new=1`
    if (/^\d+/.test(screen)) return `${ROUTES.agenda}?view=recent&event=${parseInt(screen, 10)}`
    if (screen !== 'list') return `${ROUTES.agenda}?view=recent`
    const q = new URLSearchParams(query)
    const out = new URLSearchParams({ view: 'list' })
    const status = q.get('status')
    if (status === 'todo' || status === 'done') out.set('status', status)
    if (q.get('user') === '-1') out.set('scope', 'all')
    else if (q.get('filter') === 'mine') out.set('scope', 'mine')
    return `${ROUTES.agenda}?${out.toString()}`
  }
  if (path.endsWith('/custom/salon/app.php')) {
    // The Salon app is one page; each menu entry names its screen in the fragment ("#/calendar?idmenu=…"): the key is what follows "#/" up to any / or ?.
    const key = parsed.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
    return SALON_PAGE_BY_PATH[`/salon/${key}`] ? `/salon/${key}` : ROUTES.salonDashboard
  }
  // Lead Management is one page; the menu names the section in the fragment ("#deals?idmenu=…", "#lead/24/history", "#settings/scoring"),
  // and the classic router also accepts lead.php?id=, deal.php?id= and settings.php (leads-index.js routeFor).
  if (/\/leads\/(index\.php)?$/.test(path) || path.endsWith('/leads/lead.php') || path.endsWith('/leads/deal.php') || path.endsWith('/leads/settings.php')) {
    const frag = parsed.hash.replace(/^#/, '').split('?')[0]
    const parts = path.endsWith('/lead.php') ? ['lead', parsed.searchParams.get('id') ?? '', frag] : path.endsWith('/deal.php') ? ['deal', parsed.searchParams.get('id') ?? '', frag] : path.endsWith('/settings.php') ? ['settings', frag] : frag.split('/')
    return leadsHashRoute(parts)
  }
  for (const page of LIST_ROUTES) {
    if (!path.endsWith(page.path)) continue
    if (page.when && parsed.searchParams.get(page.when.param) !== page.when.value) continue
    if (page.path === '/imports/import.php') {
      // Step 2 and later name the dataset being imported; a code of the form `societe_1` is the only shape the wizard accepts.
      const dataset = parsed.searchParams.get('datatoimport')
      return dataset && /^[a-z0-9_]+$/i.test(dataset) ? `${page.route}?dataset=${dataset}` : page.route
    }
    return page.route
  }
  for (const card of CARD_ROUTES) {
    if (!path.endsWith(card.path)) continue
    const id = card.params.map((p) => parsed.searchParams.get(p)).find((v) => v && /^\d+$/.test(v))
    return id ? card.route.replace(':id', id) : null
  }
  return null
}
