import { useEffect, useMemo, useRef, useState } from 'react'
import { LayoutGrid, Plus } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { NavItem, NavSection } from '../../../features/navTypes'
import { ROUTES } from '../../../routes'
import { useTheme, usesBlueLayout, type Theme } from '../../../context/ThemeContext'
import { Breadcrumb, buildBreadcrumb, isDetailPagePath } from './Breadcrumb'
import { collapsible, findHeaderBlocks, findStatCards, findTitleRow, HIDDEN_CLASS, MERGED_CLASS, onlyActions, STAT_CLASS } from './bannerHeading'
import { setBannerNoteSlot, setBannerSlot } from './bannerSlot'
import { pickCurrentSection } from './sidebarCurrent'

type BannerRoute = { key: string; path: string; kind: 'list' | 'detail' }

// Purchase-invoice views (Manual, Automatic, Paid, ...) are the same list page as vendorInvoiceList, so they get its banner too.
const VENDOR_INVOICE_VIEW_KEYS = /^vendorInvoice(Paid|Unpaid|Manual|Automatic|Expense|Imports)$/

const BANNER_ROUTES: BannerRoute[] = Object.entries(ROUTES)
  .reduce<BannerRoute[]>((routes, [key, path]) => {
    const normalizedKey = key.toLowerCase()
    if (normalizedKey.includes('create') || normalizedKey.includes('edit')) return routes
    if (normalizedKey.includes('list') || VENDOR_INVOICE_VIEW_KEYS.test(key) || key === 'bankingAccounts' || key === 'loanProducts' || key === 'invoiceAbandoned') routes.push({ key, path, kind: 'list' })
    return routes
  }, [])
  .sort((a, b) => b.path.split('/').length - a.path.split('/').length)

const DETAIL_BANNER_ROUTES: BannerRoute[] = Object.entries(ROUTES)
  .filter(([key]) => /(?:Detail|Card)$/i.test(key))
  .map(([key, path]) => ({ key, path, kind: 'detail' as const }))
  .sort((a, b) => b.path.split('/').length - a.path.split('/').length)

const CREATE_PATH_OVERRIDES: Record<string, string> = {
  customerList: ROUTES.customersCreate,
  prospectList: ROUTES.prospectsCreate,
  memberList: ROUTES.memberNew,
  ticketList: ROUTES.ticketNew,
  bankingAccounts: ROUTES.bankingNewAccount,
  bankingLoanList: ROUTES.bankingNewLoan,
}

// Lists whose classic page has more than one "New …" button: the banner shows
// them all, in the classic order, instead of one generic "New X".
const BANNER_ACTIONS: Record<string, Array<{ label: string; path: string }>> = {
  // the workspace list has its own "+ New warehouse" in the toolbar
  warehouseList: [],
  // live Operations - Ledger has its own "+ New transaction" in the title bar (the page draws it)
  ledgerList: [],
  // compta/facture/list.php's title bar: "New Quick Invoice", "New Detailed Invoice" and, since the server update of 30 Nov 2026, "New Commercial Invoice" (the ZRA
  // commercial invoice wizard, card-wizard.php?type=9).
  // The live Tasks page has one "+ New task" button, in its toolbar (it needs a project picked in the filter and opens a dialog): the page draws it.
  projectTaskList: [],
  // Live projet/app.php #list / #leads / #list/open and fourn/commande/list.php (14 Dec 2026): the classic button wording.
  projectList: [{ label: 'New project', path: ROUTES.projectCreate }],
  projectOpenLeadsList: [{ label: 'New project', path: ROUTES.projectCreate }],
  projectOpenProjectsList: [{ label: 'New project', path: ROUTES.projectCreate }],
  // the tags page carries its own "+ New tag/category"
  projectCategoryList: [],
  purchaseOrderList: [{ label: 'New order', path: ROUTES.purchaseOrderCreate }],
  // live prints the raw key "NewSupplierProposal" (classic translation bug, BUG-226); the readable text here
  supplierProposalList: [{ label: 'New Supplier Proposal', path: ROUTES.supplierProposalCreate }],
  // the ticket list's own tab row and toolbar carry "+ New ticket" (live ticket/app.php)
  ticketList: [],
  // custom/zra/rebate_list.php's title bar is "Sync selected to ZRA" then "New Rebate" (checked live 11 Dec 2026); the page draws both, in that order
  rebateInvoiceList: [],
  invoiceList: [
    { label: 'New Quick Invoice', path: ROUTES.invoiceCreateQuick },
    { label: 'New Detailed Invoice', path: ROUTES.invoiceCreate },
    { label: 'New Commercial Invoice', path: ROUTES.zraCommercialInvoice },
  ],
  // The Abandoned menu entry opens the same list (list.php?search_status=3), so the same three buttons (its key has no "list" in it, so
  // BANNER_ROUTES names it; before 28 Dec 2026 the buttons never showed there).
  invoiceAbandoned: [
    { label: 'New Quick Invoice', path: ROUTES.invoiceCreateQuick },
    { label: 'New Detailed Invoice', path: ROUTES.invoiceCreate },
    { label: 'New Commercial Invoice', path: ROUTES.zraCommercialInvoice },
  ],
  // fourn/facture/list.php's title bar: the same pair for purchase invoices.
  vendorInvoiceList: [
    { label: 'New Quick Invoice', path: ROUTES.vendorInvoiceCreateQuick },
    { label: 'New Detailed Invoice', path: ROUTES.vendorInvoiceCreate },
  ],
  // societe/list.php?type=p's title bar says "New Third Party" (checked 4 Dec 2026).
  prospectList: [{ label: 'New Third Party', path: ROUTES.prospectsCreate }],
  // The list pages rebuilt by the Dec 2026 server update (acws-list) name their buttons this way (checked on newecuenta 10 Dec 2026):
  // commande/list.php "+ New order", comm/propal/list.php "+ New proposal", contrat/list.php "+ New contract" and "Services".
  orderList: [{ label: 'New order', path: ROUTES.orderCreate }],
  quotationList: [{ label: 'New proposal', path: ROUTES.quotationCreate }],
  contractList: [
    { label: 'New contract', path: ROUTES.contractCreate },
    { label: 'Services', path: ROUTES.contractServices },
  ],
  contactList: [{ label: 'New contact', path: ROUTES.contactCreate }],
  // societe/list.php?type=f "New Vendor", contact/list.php?type=f "New contact" (newecuenta 14 Dec 2026)
  vendorList: [{ label: 'New Vendor', path: ROUTES.vendorCreate }],
  vendorContactList: [{ label: 'New contact', path: ROUTES.vendorContactCreate }],
  // compta/bank/list.php "New" (newecuenta 14 Dec 2026)
  bankingAccounts: [{ label: 'New', path: ROUTES.bankingNewAccount }],
  // The customer group page has one button, "+ New customer group", which the page puts in the banner itself; no generic "New …" here.
  customerGroupList: [],
  // Freight invoices has one "+ New freight invoice" button, which the page puts in the banner itself (a generic one doubled it, 28 Dec 2026).
  freightInvoiceList: [],
  // Products & Services has one "+ New" button, which the page puts in the banner itself.
  productList: [],
  serviceList: [],
  // user/group/list.php's title bar has one "+ New group" button (newecuenta 12 Dec 2026).
  userGroupList: [{ label: 'New group', path: ROUTES.userGroupCreate }],
}

// The nav menu's own crumb for a route is sometimes too generic next to the
// page's name (the classic page's own title) — this wins over that crumb
// for the routes listed here.
// Titles that follow the query string: live Agenda's Events / New Event / List entries all open the one "Event Workspace" page
// (comm/action/workspace/index.php), while Calendar (no view, or view=calendar) is the calendar.
function queryTitle(routeKey: string | undefined, search: string): string | undefined {
  if (routeKey === 'agenda' && /(?:^|[?&])(?:view=(?:recent|list)|new=1)(?:&|$)/.test(search)) return 'Event Workspace'
  return undefined
}

const TITLE_OVERRIDES: Record<string, string> = {
  // the live menu entry "New task" opens the Tasks page (projet/app.php#tasks)
  projectTaskCreate: 'Project Task List',
  // the live Users > Activitieslist page heading (compta/resultat/task_activity-kanban.php)
  activitiesDetail: 'Task / Activities',
  // the live comm/card.php heading
  customerCard: 'Customers Information Details',
  // the live margin/tabs/thirdpartyMargins.php heading
  customerMargins: 'Margin details',
  // the live card (societe/card.php) is titled "Third-party"
  customerDetail: 'Third-party',
  // the live Warehouse Workspace has one heading for all its tabs
  warehouseDashboard: 'Warehouse Workspace',
  warehouseList: 'Warehouse Workspace',
  warehouseCreate: 'Warehouse Workspace',
  stockMovementsList: 'Warehouse Workspace',
  stockCorrection: 'Warehouse Workspace',
  stockTransfer: 'Warehouse Workspace',
  massStockTransfer: 'Warehouse Workspace',
  replenishment: 'Warehouse Workspace',
  replenishOrders: 'Warehouse Workspace',
  warehouseStockList: 'Warehouse Workspace',
  stockMovementReport: 'Warehouse Workspace',
  warehouseStockByLot: 'Warehouse Workspace',
  warehouseLots: 'Warehouse Workspace',
  boxBreak: 'Warehouse Workspace',
  minMaxStock: 'Warehouse Workspace',
  fefoDashboard: 'Warehouse Workspace',
  warehouseWorkspaceTab: 'Warehouse Workspace',
  invoiceList: 'Sales Invoices',
  invoiceAbandoned: 'Sales Invoices',
  invoiceDetail: 'Sales Invoice Details',
  // the live Projects pages' headings (newecuenta, 17 Dec 2026)
  projectTimeSpent: 'Timesheet',
  projectCategoryList: 'Projects tags/categories area',
  supplierProposalStats: 'Vendor proposals statistics',
  // the classic ZRA pages' own headings (newecuenta, 11 Dec 2026); the menu labels differ
  zraImport: 'ZRA ASYCUDA Import Items',
  asycudaPurchase: 'ASYCUDA Import Invoices',
  zraPurchaseWizard: 'Create invoice from ZRA purchase',
  asycudaPurchaseWizard: 'Create invoice from ASYCUDA import',
  zraUnuploadedStockMovements: 'Stock Movements — ZRA Upload',
  zraCommercialInvoice: 'New invoice - Wizard',
  zraInvoiceDetails: 'ZRA Sales List',
  zraPendingSales: 'Pending Sales',
  rebateInvoiceCreate: 'Value credit notes',
  zraCustomerInfo: 'ZRA Customer',
  zraUnuploadedCustomers: 'Un-uploaded Customers/Vendors',
  zraAutomaticPurchase: 'ZRA Purchases',
  zraPendingPurchase: 'Pending Purchase',
  zraItemDetails: 'ZRA Item Details',
  zraStockList: 'ZRA Stock List',
  zraRrpItemList: 'ZRA RRP Item Details',
  zraUnuploadedProducts: 'Un-uploaded Products/Services',
  zraPrincipals: 'RVAT transactions',
  // the classic Products pages' own headings (newecuenta, 11 Dec 2026)
  lotsSerials: 'Warehouse Workspace', // live Products > Lots/Serials opens the workspace Lots tab
  variantAttributes: 'Variant attributes for products',
  productStats: 'Statistics',
  serviceStats: 'Statistics',
  // the classic Warehouses pages' own headings (newecuenta, 11 Dec 2026)
  inventoryList: 'Inventories',
  inventoryCreate: 'Inventories',
  // live page titles since the 29 Dec 2026 rebuild (expensereport/landedcostbilled.php, fourn/facture/landedcostlist.php)
  landedCostCreate: 'Landed Cost',
  landedCostList: 'Landed Cost List',
  shipmentList: 'Shipment',
  shipmentDraft: 'List of shipments',
  shipmentValidated: 'List of shipments',
  shipmentProcessed: 'List of shipments',
  shipmentStatistics: 'Shipments',
  packingList: 'Packing Details',
  receptionsArea: 'Receptions',
  receptionStatistics: 'Receptions',
  receptionCreate: 'Waiting For Reception',
  receptionList: 'List of receptions',
  receptionDraft: 'List of receptions',
  receptionValidated: 'List of receptions',
  receptionProcessed: 'List of receptions',
  creditNoteOrderList: 'ReturnOrders',
  racksArea: 'Racks',
  shelvesList: 'Racks',
  racksList: 'Racks',
  productRackAssign: 'Racks',
  // the classic list pages' own titles (newecuenta, 10 Dec 2026)
  customerList: 'Customer List',
  prospectList: 'Prospect List',
  vendorList: 'Vendor List',
  orderList: 'Orders',
  quotationList: 'List of Quotations',
  // fourn/commande/list.php (Dec 2026 AcwsList page)
  purchaseOrderList: 'List of purchase orders',
  supplierProposalList: 'Vendor Quotation',
  contractList: 'List of contracts',
  // contact/index.php (both contact list menu entries open it)
  contactList: 'Contacts/Addresses',
  // contact/card.php?action=create opens the same list with the New contact drawer
  contactCreate: 'Contacts/Addresses',
  // compta/facture/invoicetemplate_list.php titles itself "Recurring invoices" since the Dec 2026 update
  invoiceTemplates: 'Recurring invoices',
  contractServices: 'List of services',
  invoiceAdvancePayments: 'Customer Advance Payments',
  // commande/stats/index.php and comm/propal/stats/index.php page titles
  orderStats: "Order's statistics",
  quotationStats: "Quotation's statistics",
  // compta/facture/stats/index.php titles itself "Statistics"
  // compta/facture/stats/index.php heading (28 Dec 2026)
  invoiceStats: 'Customers invoices statistics',
  // compta/paiement/list.php titles itself "Payments received" (10 Dec 2026)
  paymentsList: 'Payments received',
  // compta/paiement/rapport.php: "Payments reports for <year>" (the JSON's title), the current year when the page opens
  paymentsReport: `Payments reports for ${new Date().getFullYear()}`,
  // the live product list page is titled "Products & Services" (product/allproducts.php, checked 9 Dec 2026)
  productList: 'Products & Services',
  // the Service List menu entry opens that same page
  serviceList: 'Products & Services',
  // societe/new_card.php (customer groups workspace, societe/js/customer-groups-ws.js) titles every view "Customer groups" (newecuenta 28 Dec 2026).
  customerGroupList: 'Customer groups',
  customerGroupCreate: 'Customer groups',
  customerGroupEdit: 'Customer groups',
  customerGroupDetail: 'Customer groups',
  // compta/facture/freight-invoice-list.php and freight-invoice.php (newecuenta 28 Dec 2026)
  freightInvoiceList: 'Freight invoices',
  freightInvoiceCreate: 'New freight invoice',
  // commande/salesorder/index_v2.php heads itself "New Sales Order" (newecuenta 10 Dec 2026)
  orderCreate: 'New Sales Order',
  // the live create pages head themselves this way (newecuenta 10 Dec 2026)
  invoiceCreateQuick: 'New Sales Invoice',
  invoiceCreate: 'New invoice',
  contractCreate: 'New Contract',
  quotationCreate: 'New Quotation',
  productPriceList: 'Product Prices',
  productImport: 'Product Import Wizard',
  customerTags: 'Customers tags/categories area',
  userTags: 'Users tags/categories area',
  contactTags: 'Contacts tags/categories area',
  importCustomers: 'Import',
  productTags: 'Products/Services tags/categories area',
  // accountancy/ledger_dashboard.php titles itself "Ledger overview"; the by-account report keeps its classic title.
  ledgerDashboard: 'Ledger overview',
  // the redesigned compta/resultat/index.php heading (menu MenuReportInOut)
  ledgerReportingArea: 'Income and expenses',
  // the redesigned accountancy/bookkeeping/list.php heading (menu Journals)
  ledgerList: 'Operations - Ledger',
  // the redesigned accountancy/closure/workspace.php heading
  ledgerCreateFinancialClosure: 'Financial closure',
  ledgerFinancialClosureList: 'Financial closure',
  // live compta/stats/index.php opens custom/reports/sales_turnover.php ("Sales Turnover")
  ledgerReportTurnover: 'Sales Turnover',
  // the live fourn/commande/purchaseorder/index_v2.php title
  purchaseOrderCreate: 'New Purchase Order',
  // the live fourn/facture/purchase.php?action=create title
  vendorInvoiceCreateQuick: 'New purchase invoice',
  // the live loan/card.php?action=create title (both menus open it)
  bankingNewLoan: 'New Loan',
  ledgerLoanCreate: 'New Loan',
  // every binding menu entry opens the live accountancy/workspace/index.php ("Accounting Workspace")
  ledgerCustomerBindingIndex: 'Accounting Workspace',
  ledgerCustomerBindingToDispatch: 'Accounting Workspace',
  ledgerCustomerBindingDispatched: 'Accounting Workspace',
  ledgerVendorBindingIndex: 'Accounting Workspace',
  ledgerVendorBindingToDispatch: 'Accounting Workspace',
  ledgerVendorBindingDispatched: 'Accounting Workspace',
  ledgerExpenseReportBindingIndex: 'Accounting Workspace',
  ledgerExpenseReportBindingToDispatch: 'Accounting Workspace',
  ledgerExpenseReportBindingDispatched: 'Accounting Workspace',
  // userprofile/list.php, the page the live Users Dashboard menu entry opens, is titled "Employees".
  usersDashboard: 'Employees',
  userDetail: 'Employees',
  // the classic Users pages' own headings (newecuenta 12 Dec 2026): user/group/list.php, holiday/list.php
  userGroupList: 'List of groups',
  leaveList: 'Holiday Management',
  hrmMonthlyStatement: 'Monthly statement',
  ledgerByAccount: 'Operations - View By Accounting Account (Ledger)',
  kitchenBeverageOrders: 'Beverage Order Management',
  kitchenOrderManagement: 'Kitchen Order Management',
  // The Members pages carry the classic pages' own titles (adherents/index.php, list.php, type.php, subscription/list.php, stats/index.php, cartes/carte.php).
  memberDashboard: 'Members area',
  memberList: 'List of members',
  memberNew: 'New member',
  memberTypes: 'Members types',
  memberSubscriptions: 'List of subscriptions',
  memberStatistics: 'Statistics on subscriptions',
  memberCards: 'Generate visit cards',
  memberTags: 'Members tags/categories area',
  // The "Classic view" copies of the previous asset module's pages carry that module's own page titles.
  fixedAssetClassicList: 'Asset Area',
  fixedAssetClassicTypes: 'Assets Types',
  fixedAssetClassicCategory: 'Assets Category',
  fixedAssetClassicGroup: 'Asset Group',
  fixedAssetClassicInsurance: 'Insurance Company',
  // The new asset app (asset/index.php#/…, asset/js/app.js) titles: its four setup tabs share "Asset setup".
  fixedAssetList: 'Fixed assets',
  fixedAssetDashboard: 'Dashboard',
  fixedAssetReports: 'Asset reports',
  fixedAssetTypes: 'Asset setup',
  fixedAssetCategory: 'Asset setup',
  fixedAssetGroup: 'Asset setup',
  fixedAssetInsuranceCompany: 'Asset setup',
  // The Layby pages carry the classic titles (installment/list.php "Layby plans", details.php "Layby plan", receipt.php "Payment receipt");
  // the route keys would read "Installment List" / "Installment Details" / "Installment Detail Pattern".
  installmentList: 'Layby plans',
  installmentDetail: 'Layby plan',
  installmentDetailPattern: 'Layby plan',
  installmentReceiptDetail: 'Payment receipt',
  // the lead and deal records with a tab in the path (/lead-management/leads/24/history)
  leadDetailPattern: 'Lead Details',
  dealDetailPattern: 'Deal Details',
  // the live ticket app (ticket/app.php) heads every tab "Tickets"
  ticketDesk: 'Tickets',
  ticketList: 'Tickets',
  ticketMyAssigned: 'Tickets',
  ticketAll: 'Tickets',
  ticketNew: 'Tickets',
  ticketStatistics: 'Tickets',
  ticketSettings: 'Tickets',
}

function routeMatches(pattern: string, pathname: string) {
  const patternParts = pattern.split('/').filter(Boolean)
  const pathParts = pathname.split('/').filter(Boolean)
  return patternParts.length === pathParts.length && patternParts.every((part, index) => part.startsWith(':') || part === pathParts[index])
}

function routeTitle(key: string, kind: BannerRoute['kind']) {
  const base = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/(?:List|Detail|Card)$/i, '')
    .trim()
  const title = base.charAt(0).toUpperCase() + base.slice(1)
  return `${title} ${kind === 'detail' ? 'Details' : 'List'}`
}

function routeCreatePath(key: string) {
  return CREATE_PATH_OVERRIDES[key] ?? (ROUTES as Record<string, string>)[key.replace(/List$/i, 'Create')]
}

function routeCreateLabel(key: string) {
  const base = key
    .replace(/List$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
  const label = base.charAt(0).toUpperCase() + base.slice(1)
  return `New ${label}`
}

function normalizeHeading(value: string) {
  return value
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^zra\s+/, '')
    .replace(/\s+list$/, '')
}

export function isBannerListPage(pathname: string, theme: string): boolean {
  return usesBlueLayout(theme as Theme) && BANNER_ROUTES.some((route) => routeMatches(route.path, pathname))
}

function itemContainsPath(item: NavItem, pathname: string): boolean {
  if (item.path && (pathname === item.path || pathname.startsWith(`${item.path.replace(/\/$/, '')}/`))) return true
  return 'items' in item && item.items.some((child) => itemContainsPath(child, pathname))
}

// Two headings name the same page when they read the same once punctuation and a
// trailing "area"/"list" are ignored — "Vendors tags & categories" is the banner's
// name for the page whose own row says "Vendors tags/categories area".
function titlesMatch(a: string, b: string) {
  const strip = (value: string) => normalizeHeading(value).replace(/\s+(area|list|details)$/, '').trim()
  const left = strip(a)
  const right = strip(b)
  if (!left || !right) return false
  // Containment, not just a shared start: the banner's "Dashboard" and the
  // page's own "Expense Dashboard" are two names for the same page.
  return left.includes(right) || right.includes(left)
}

// A banner title the route only generically describes — the page's own heading
// says what it actually is, so that heading becomes the banner's title.
const GENERIC_TITLES = new Set(['home', 'dashboard', 'index', 'overview', 'list', 'card', 'workspace', 'area', 'menu', 'settings'])

interface HoistedAction {
  html: string
  label: string
  disabled: boolean
}

export function PageBanner({ sections, pathname }: { sections: NavSection[]; pathname: string }) {
  const { theme } = useTheme()
  const { search } = useLocation()
  const isDetail = isDetailPagePath(pathname)
  const route = useMemo(() => (isDetail ? DETAIL_BANNER_ROUTES : BANNER_ROUTES).find((entry) => routeMatches(entry.path, pathname)), [isDetail, pathname])
  const appRoute = useMemo(() => {
    const matches = Object.entries(ROUTES).filter(([, path]) => routeMatches(path, pathname))
    if (matches.length === 0) return undefined
    // Several route patterns can match the same pathname (e.g. the detail
    // route '/invoices/:id' also matches '/invoices/create' since ':id' is a
    // wildcard segment) — the one with the fewest wildcard segments is the
    // literal, intended match.
    const wildcards = (path: string) => path.split('/').filter((part) => part.startsWith(':')).length
    return matches.reduce((best, entry) => (wildcards(entry[1]) < wildcards(best[1]) ? entry : best))
  }, [pathname])
  const breadcrumb = useMemo(() => buildBreadcrumb(sections, pathname, search), [sections, pathname, search])
  // The page's own title row, absorbed into the banner (see bannerHeading.ts).
  const [adoptedTitle, setAdoptedTitle] = useState<string | null>(null)
  const [hoisted, setHoisted] = useState<HoistedAction[]>([])
  const hoistedEls = useRef<HTMLElement[]>([])

  // The banner's icon follows the same menu as the breadcrumb: the breadcrumb's own section when it has one, else the menu the user clicked in.
  const section =
    sections.find((item) => item.key === breadcrumb?.sectionKey) ?? pickCurrentSection(sections.filter((item) => item.items.some((navItem) => itemContainsPath(navItem, pathname))))
  const PageIcon = section?.icon ?? LayoutGrid
  const crumb = breadcrumb?.crumbs.at(-1)
  const routeKey = route?.key ?? appRoute?.[0]
  const actionMatch = routeKey?.match(/^(.*?)(Create|New|Edit|Update)(.*)$/i)
  const fallbackTitle = actionMatch
    ? `${/^(Create|New)$/i.test(actionMatch[2]) ? 'New' : 'Edit'} ${`${actionMatch[1]} ${actionMatch[3]}`.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').trim()}`
    : routeKey
      ? routeKey.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/^[a-z]/, (c) => c.toUpperCase()).trim()
      : pathname.split('/').filter(Boolean).at(-1)?.replace(/[-_]/g, ' ') ?? 'Workspace'
  const title = queryTitle(routeKey, search) || (routeKey && TITLE_OVERRIDES[routeKey]) || (crumb && !/^list$/i.test(crumb)
    ? crumb
    : route
      ? routeTitle(route.key, route.kind)
      : fallbackTitle)
  const createPath = route?.kind === 'list' ? routeCreatePath(route.key) : undefined
  const actions = route?.kind !== 'list'
    ? []
    : (BANNER_ACTIONS[VENDOR_INVOICE_VIEW_KEYS.test(route.key) ? 'vendorInvoiceList' : route.key] ?? (createPath ? [{ label: routeCreateLabel(route.key), path: createPath }] : []))
  const baseTitle = route
    ? routeTitle(route.key, route.kind).replace(/\s+(List|Details)$/i, '').toLowerCase()
    : title.toLowerCase()
  const subtitle = route?.kind === 'detail'
    ? 'Record details'
    : route?.kind === 'list'
      ? `Browse, search and manage ${baseTitle} records`
      : pathname === '/dashboard' || pathname === '/'
        ? 'Workspace overview'
        : breadcrumb?.sectionLabel ?? 'Workspace'

  // A title built from a route key or the section name ("racks Area", "Settings")
  // is weaker than the page's own heading, which then becomes the banner title.
  const weakTitle = /^[a-z]/.test(title) || GENERIC_TITLES.has(normalizeHeading(title)) || normalizeHeading(title) === normalizeHeading(breadcrumb?.sectionLabel ?? '')
  const hasOwnActions = actions.length > 0
  const shownTitle = adoptedTitle ?? title

  useEffect(() => {
    if (!usesBlueLayout(theme)) return
    const content = document.getElementById('route-page-content')
    if (!content) return

    const marked = new Set<HTMLElement>()
    const merged = new Set<HTMLElement>()
    const stats = new Set<HTMLElement>()
    const unmark = () => {
      for (const el of marked) el.classList.remove(HIDDEN_CLASS)
      marked.clear()
      for (const el of merged) el.classList.remove(MERGED_CLASS)
      merged.clear()
      for (const el of stats) el.classList.remove(STAT_CLASS)
      stats.clear()
    }
    const hide = (el: HTMLElement) => {
      el.classList.add(HIDDEN_CLASS)
      marked.add(el)
    }
    const syncHoisted = (els: HTMLElement[]) => {
      hoistedEls.current = els
      const next = els.map((el) => ({ html: el.innerHTML, label: el.innerText.trim(), disabled: el instanceof HTMLButtonElement && el.disabled }))
      setHoisted((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
    }

    const apply = () => {
      unmark()
      // The blocks the page draws at its top are painted as part of the banner,
      // so the two read as one header instead of a banner above a second card.
      const headerBlocks = findHeaderBlocks(content)
      for (const block of headerBlocks) {
        block.classList.add(MERGED_CLASS)
        merged.add(block)
      }
      // The page's headline numbers are drawn compactly, whichever module's
      // card shape they use.
      for (const card of findStatCards(content)) {
        card.classList.add(STAT_CLASS)
        stats.add(card)
      }
      // Inside that header, a label that only repeats what the banner already
      // says (the page's name, or the section it is in) is noise.
      const repeated = new Set([normalizeHeading(title), normalizeHeading(subtitle)].filter(Boolean))
      for (const block of headerBlocks) {
        for (const label of block.querySelectorAll<HTMLElement>('h1, h2, h3, span, p')) {
          if (label.querySelector('button, a[href], input, select')) continue
          const text = normalizeHeading(label.innerText || label.textContent || '')
          if (text && repeated.has(text)) hide(collapsible(label, block))
        }
      }
      let toHoist: HTMLElement[] = []
      const titleRow = findTitleRow(content)
      // Only the page's OWN title belongs in the banner. A heading that names
      // something else (a chart, a section) is the page's content and stays put.
      // A create/edit page's own heading is usually the generic "New X"/"Edit X"
      // phrasing (fallbackTitle), while the banner shows the breadcrumb's fuller
      // name for the same page ("Create Detailed Invoice") — those two read as
      // different strings but name the same page, so fallbackTitle is also an
      // accepted match for the page's own heading.
      if (titleRow && (titlesMatch(titleRow.text, title) || titlesMatch(titleRow.text, fallbackTitle) || weakTitle)) {
        setAdoptedTitle(weakTitle ? titleRow.text : null)
        // The page's own title row is the banner's job. Buttons that can be
        // redrawn in the banner move there and the whole row goes; otherwise the
        // row stays with its buttons and only the title goes.
        if (titleRow.row && titleRow.actions && !hasOwnActions) {
          hide(collapsible(titleRow.row, content))
          toHoist = titleRow.actions
        } else {
          hide(collapsible(titleRow.titleBlock, content))
        }

        // Any other heading that repeats the banner title word for word.
        const normalizedTitle = normalizeHeading(weakTitle ? titleRow.text : title)
        for (const heading of content.querySelectorAll<HTMLElement>('h1, h2, h3')) {
          if (normalizeHeading(heading.innerText || heading.textContent || '') === normalizedTitle) hide(heading)
        }
      } else {
        setAdoptedTitle(null)
      }

      // A panel that prints its own name again inside itself ("Quick Actions"
      // as the card's header and again as the first thing in its body).
      const headings = Array.from(content.querySelectorAll<HTMLElement>('h1, h2, h3, h4'))
      for (let i = 0; i < headings.length; i += 1) {
        const text = normalizeHeading(headings[i].innerText || headings[i].textContent || '')
        if (!text) continue
        for (let j = 0; j < i; j += 1) {
          if (normalizeHeading(headings[j].innerText || headings[j].textContent || '') !== text) continue
          // Either the label sits inside the card that repeats it, or the label
          // sits just above the card in the same wrapper; the card's own copy goes.
          const label = headings[j]
          const card = label.closest('.app-card, section, [class*="rounded-xl"], [class*="rounded-lg"]')
          const wrapper = label.parentElement
          if ((card && card.contains(headings[i])) || (wrapper && wrapper !== content && wrapper.contains(headings[i]))) {
            hide(headings[i])
            break
          }
        }
      }

      // Once its label is gone, a header row holding only buttons is just those
      // buttons: they move up onto the banner's own row.
      if (toHoist.length === 0 && !hasOwnActions) {
        for (const block of headerBlocks) {
          const actionsOnly = onlyActions(block)
          if (actionsOnly) {
            hide(block)
            toHoist = actionsOnly
            break
          }
        }
      }
      syncHoisted(toHoist)
    }

    apply()
    let frame = 0
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(apply)
    })
    observer.observe(content, { childList: true, characterData: true, subtree: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      unmark()
      setAdoptedTitle(null)
      syncHoisted([])
    }
  }, [pathname, theme, title, subtitle, weakTitle, hasOwnActions])

  if (!usesBlueLayout(theme)) return null

  return (
    <div className="blue-theme-banner relative -mx-6 flex h-[76px] min-h-[76px] max-h-[76px] shrink-0 flex-col justify-center gap-1.5 overflow-hidden border-b border-border px-[16px] pt-1 pb-2.5">
      {/* Same generic photo on every banner (list and detail alike) — there's no
          sensible way to pick a different one per page type without it looking
          arbitrary, so one image stands for "this is the app's banner surface"
          everywhere, the same role the flat #10283a fill played before. The
          `.blue-banner-continues` header blocks a page draws right under this
          (see bannerHeading.ts / index.css) stay flat on purpose — only the
          banner strip itself carries the photo, so the merged header still
          reads as "photo band, then one solid panel", not a repeating image. */}
      <div
        className="absolute inset-[6px] bg-cover bg-[position:center]"
        style={{ backgroundImage: theme === 'light' ? 'linear-gradient(100deg, #2b6a96 0%, #3f86b3 55%, #5aa0cc 100%)' : theme === 'dark' ? 'none' : "url('/blue-metal-banner.jpg')", backgroundColor: theme === 'dark' ? '#122a40' : undefined }}
      />
      {/* The banner is a very short, very wide crop of a normal-aspect photo, so
          bg-cover blows it up far past its native resolution and whatever lands
          at the right edge (a wall, a UI chrome edge, ...) can come out as a
          blown-out, near-white patch. The old fade (down to 0.3 opacity at the
          right) left that fully exposed; 0.82 still lets the photo's texture and
          colour read through without any single crop being able to blow out. */}
      {theme === 'blue-metal' && <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(7,22,38,0.62)_0%,rgba(7,22,38,0.3)_45%,rgba(7,22,38,0.08)_100%)]" />}
      {theme === 'blue-metal' && <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(56,172,255,0.14),transparent_55%,rgba(4,15,29,0.18))]" />}
      {/* Its own row above the title, pinned to the banner's own top-left
          corner — was floated to the right of the title (same row), which read
          as "wherever there's room" rather than a fixed, predictable spot. */}
      <div className="relative z-10 min-w-0">
        <Breadcrumb sections={sections} isModern />
      </div>
      <div className="relative z-10 flex h-7 items-center justify-between gap-2">
        <div className="flex min-w-0 shrink items-center gap-2.5 text-white">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-sky-300/35 bg-sky-500/10 text-sky-200">
            <PageIcon size={16} />
          </span>
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-white">{shownTitle}</h1>
          </div>
          <div
            ref={setBannerNoteSlot}
            className="banner-note hidden min-w-0 flex-1 truncate border-l border-sky-300/30 pl-3 text-xs italic tracking-wide text-sky-100/85 md:not-empty:block"
          />
        </div>
      {hoisted.length > 0 && (
        <div className="relative z-10 ml-auto flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {hoisted.map((action, index) => (
            <button
              key={`${index}-${action.label}`}
              type="button"
              disabled={action.disabled}
              title={action.label}
              onClick={() => hoistedEls.current[index]?.click()}
              className="blue-theme-primary inline-flex min-h-9 shrink-0 items-center gap-2 rounded-md border border-white/20 bg-[#3b718f] px-5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-[#3b718f] disabled:opacity-50"
              dangerouslySetInnerHTML={{ __html: action.html }}
            />
          ))}
        </div>
      )}
      {actions.length > 0 && (
        <div className={`relative z-10 flex min-w-0 max-w-full flex-wrap items-center gap-2 ${hoisted.length > 0 ? '' : 'ml-auto'}`}>
          {actions.map((action) => (
            <Link
              key={action.path}
              to={action.path}
              className="blue-theme-primary inline-flex min-h-9 shrink-0 items-center gap-2 rounded-md border border-white/20 bg-[#3b718f] px-5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-[#3b718f]"
            >
              <Plus size={16} /> {action.label}
            </Link>
          ))}
        </div>
      )}
      <div ref={setBannerSlot} className={`relative z-10 flex min-w-0 shrink-0 items-center gap-3 empty:hidden ${hoisted.length > 0 || actions.length > 0 ? '' : 'ml-auto'}`} />
      </div>
    </div>
  )
}
