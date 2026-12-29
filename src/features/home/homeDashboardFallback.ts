import { useMemo } from 'react'
import { useInvoicesSummary, type InvoiceRow } from '../invoices/invoices.queries'
import { useVendorInvoices, type VendorInvoiceRow } from '../vendorInvoices/vendorInvoices.queries'
import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchQuotations } from '../../api/quotations'
import { useSalesOrderDates } from '../salesOrders/orderCount.data'
import { useVendorsSummary } from '../vendors/vendors.queries'
import { useContractsSummary } from '../contracts/contracts.queries'
import { useCustomersSummary } from '../customers/customers.queries'
import { useUnreconciledEntriesTotal, type BankAccountRow } from '../banking/banking.queries'
import { ROUTES } from '../../routes'
import { homeBanks, QUICK_ACTIONS, type HomeDashboard } from './home.queries'
import { LAST_ROWS, type DashAttention, type DashCountry, type DashInvoiceRow, type DashKpi, type DashPeriodSeries, type DashSide } from './homeDashboard.data'

// Dashboard figures are computed from the same invoice and banking FAPI rows
// used by the React lists. Sales KPIs use standard invoices only (type 0);
// invoice-status donut counts intentionally include all invoice types.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const CURRENCY = 'ZMW'
const pad2 = (n: number) => String(n).padStart(2, '0')
const localIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

interface Movement {
  id: number
  ref: string
  invoiceType: number | null
  date: string
  party: string
  partyId: number | null
  amount: number
  zraUploadError: string | null
  // Keep the API's actual fk_statut separately from the normalized row badge status.
  dashboardStatus: number
  // Dolibarr fk_statut: 0 draft, 1 validated (not paid / started), 2 paid, 3 abandoned.
  statut: number
  statusLabel: string
  // Backend card address, only ever turned into a React route (resolveLegacyRoute).
  href: string
}

function fromInvoice(r: InvoiceRow): Movement {
  return {
    id: r.id,
    ref: r.ref,
    invoiceType: r.invoiceType,
    date: r.invoiceDate,
    party: r.thirdParty,
    partyId: r.socid,
    amount: r.amountInclTax,
    zraUploadError: r.zraUploadError,
    dashboardStatus: r.invoiceStatus,
    statut: r.rawStatut,
    statusLabel: r.statusLabel || r.status,
    href: `/compta/facture/card.php?facid=${r.id}`,
  }
}

const VENDOR_STATUS = ['Draft', 'Not paid', 'Paid', 'Abandoned']

function fromVendorInvoice(r: VendorInvoiceRow): Movement | null {
  if (!r.id) return null
  return {
    id: r.id,
    ref: r.ref,
    invoiceType: null,
    date: r.invoiceDate ?? '',
    party: r.thirdPartyName ?? '',
    partyId: r.thirdPartyId,
    amount: r.amountTtc,
    zraUploadError: null,
    dashboardStatus: r.statusCode,
    statut: r.statusCode,
    statusLabel: VENDOR_STATUS[r.statusCode] ?? '',
    href: `/fourn/facture/card.php?facid=${r.id}`,
  }
}

const sum = (rows: Movement[]) => rows.reduce((total, r) => total + r.amount, 0)
const isValidated = (r: Movement) => r.statut === 1 || r.statut === 2
export const isStandardSalesInvoice = (r: { invoiceType: number | null }) => r.invoiceType === 0
export function isZraSyncWarning(errorCode: string | null): boolean {
  const code = errorCode?.trim()
  return Boolean(code && code !== '000')
}

// Badge number of the classic status badge, for the status colour.
function badgeCode(r: Movement): number {
  if (r.statut === 0) return 0
  if (r.statut === 2) return 6
  if (r.statut === 3) return 9
  return /started/i.test(r.statusLabel) ? 3 : 1
}

// The classic Home analytics (erpPeriodData, read from the page on newecuenta, 9 Dec 2026): income and sales per bucket are the validated invoices; "Sales Order"
// is the orders dated in the bucket (date_commande); "Customers" is the customers CREATED in the bucket (date_creation of the third party), not the customers
// invoiced: year Sep 1, Nov 1, Dec 1 = 3 for the three customers created on 16 Sep, 10 Nov and 4 Dec. The purchase side counts vendors created, the same way.
interface BucketDates {
  orders?: string[]
  customers?: string[]
}
const countOn = (dates: string[] | undefined, prefix: string) => (dates ?? []).filter((d) => d.startsWith(prefix)).length

function dailySeries(rows: Movement[], days: number, extra: BucketDates = {}): DashPeriodSeries {
  const series: DashPeriodSeries = { labels: [], income: [], sales: [], orders: [], customers: [] }
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date()
    day.setDate(day.getDate() - i)
    const dayRows = rows.filter((r) => r.date === localIso(day))
    series.labels.push(`${pad2(day.getDate())} ${MONTHS[day.getMonth()]}`)
    series.income.push(sum(dayRows))
    series.sales.push(dayRows.length)
    series.orders.push(countOn(extra.orders, localIso(day)))
    series.customers.push(countOn(extra.customers, localIso(day)))
  }
  return series
}

function yearSeries(rows: Movement[], year: number, extra: BucketDates = {}): DashPeriodSeries {
  const series: DashPeriodSeries = { labels: [...MONTHS], income: [], sales: [], orders: [], customers: [] }
  MONTHS.forEach((_, m) => {
    const prefix = `${year}-${pad2(m + 1)}`
    const monthRows = rows.filter((r) => r.date.startsWith(prefix))
    series.income.push(sum(monthRows))
    series.sales.push(monthRows.length)
    series.orders.push(countOn(extra.orders, prefix))
    series.customers.push(countOn(extra.customers, prefix))
  })
  return series
}

type DonutRow = Pick<Movement, 'invoiceType' | 'dashboardStatus'>

export function donut(rows: DonutRow[], withCreditNotes: boolean): DashSide['donut'] {
  // The classic Home (index.php, newecuenta 28 Dec 2026: ecBuildDonut('salesDonutChart', ['Completed', 'Started', 'Draft', 'Credit notes'],
  // [45, 105, 32, 8])): the credit notes (type 2, whatever their status) are their own slice, the other invoices go by status, and every
  // slice counts in the total (190 = the invoice list with credit notes). The purchase donut has the three status slices only.
  const isCreditNote = (r: DonutRow) => withCreditNotes && r.invoiceType === 2
  const others = rows.filter((r) => !isCreditNote(r))
  const slices = [
    { label: 'Completed', count: others.filter((r) => r.dashboardStatus === 2).length },
    { label: 'Started', count: others.filter((r) => r.dashboardStatus === 1).length },
    { label: 'Draft', count: others.filter((r) => r.dashboardStatus === 0).length },
    ...(withCreditNotes ? [{ label: 'Credit notes', count: rows.filter(isCreditNote).length }] : []),
  ]
  const total = Math.max(1, slices.reduce((t, s) => t + s.count, 0))
  return slices.map((s) => ({ ...s, percent: Math.round((s.count / total) * 100) }))
}

function last7(rows: Movement[]): DashInvoiceRow[] {
  return [...rows]
    .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
    .slice(0, LAST_ROWS)
    .map((r) => {
      const [y, m, d] = r.date.split('-').map(Number)
      return {
        ref: r.ref,
        id: r.id,
        href: r.href,
        party: r.party,
        partyId: r.partyId,
        amount: r.amount,
        date: y && m && d ? `${pad2(d)} ${MONTHS[m - 1]} ${y}` : r.date,
        status: r.statusLabel,
        statusCode: badgeCode(r),
      }
    })
}

function trend(today: number, yesterday: number): DashKpi['trend'] {
  if (!yesterday) return null
  return { percent: Math.abs(((today - yesterday) / yesterday) * 100), up: today >= yesterday }
}

function todayKpi(key: 'todaySales' | 'todayPurchase', label: string, rows: Movement[]): DashKpi {
  const today = localIso(new Date())
  const yesterday = localIso(new Date(Date.now() - 24 * 60 * 60 * 1000))
  const todayRows = rows.filter((r) => r.date === today)
  const n = todayRows.length
  return {
    key,
    label,
    value: sum(todayRows),
    currency: CURRENCY,
    meta: `${n} invoice${n === 1 ? '' : 's'} today`,
    trend: trend(sum(todayRows), sum(rows.filter((r) => r.date === yesterday))),
    spark: [],
  }
}

export function useComputedHomeDashboard(accounts: BankAccountRow[] | undefined) {
  const salesOrders = useSalesOrderDates()
  // the classic tiles, each one a one-row page read for its total: Quotations on the sales side, Purchase Orders and Proposals on the purchase side
  const quotations = useQuery({ queryKey: ['home', 'quotationsTotal'], queryFn: async ({ signal }) => (await fetchQuotations({ page: 1, limit: 1 }, signal)).pagination.total, staleTime: 1000 * 60, retry: false })
  const purchaseTiles = useQuery({
    queryKey: ['home', 'purchaseTiles'],
    queryFn: async ({ signal }) => {
      // Asycuda = the total of the ASYCUDA import list (custom/zra/fapi/zra_import.php); 0 live, like classic. That the classic tile counts
      // exactly these rows is not verified (the table is empty on newecuenta). A failed call shows 0 rather than hiding the other tiles.
      const [orders, proposals, asycuda] = await Promise.all([
        fapiGet<{ summary?: { count?: number } }>('/fourn/commande/fapi/list.php', { limit: 1 }, signal),
        fapiGet<{ summary?: { total?: number } }>('/supplier_proposal/fapi/list.php', { limit: 1 }, signal),
        fapiGet<{ pagination?: { total?: number } }>('/custom/zra/fapi/zra_import.php', { limit: 1 }, signal).catch(() => null),
      ])
      return { purchaseOrders: Number(orders.summary?.count) || 0, supplierProposals: Number(proposals.summary?.total) || 0, asycuda: Number(asycuda?.pagination?.total) || 0 }
    },
    staleTime: 1000 * 60,
    retry: false,
  })
  const vendorList = useVendorsSummary()
  const invoices = useInvoicesSummary()
  const vendorInvoices = useVendorInvoices('all', '', undefined, false)
  const contracts = useContractsSummary()
  const customers = useCustomersSummary()
  const unmatched = useUnreconciledEntriesTotal()

  const data = useMemo((): HomeDashboard | undefined => {
    if (!invoices.data || !vendorInvoices.data) return undefined
    const year = new Date().getFullYear()
    const sales = invoices.data.rows.map(fromInvoice)
    const purchases = vendorInvoices.data.items.map(fromVendorInvoice).filter((r): r is Movement => r !== null)
    const standardSales = sales.filter(isStandardSalesInvoice)
    const validatedSales = standardSales.filter(isValidated)
    const validatedPurchases = purchases.filter(isValidated)
    const customerDates = (customers.data?.customers ?? []).map((c) => c.creationDate).filter(Boolean)
    const vendorDates = (vendorList.data?.vendors ?? []).map((v) => v.creationDate).filter(Boolean)
    const salesExtra: BucketDates = { orders: salesOrders.data?.dates, customers: customerDates }
    const purchaseExtra: BucketDates = { customers: vendorDates }
    const salesYear = yearSeries(validatedSales, year, salesExtra)
    const purchaseYear = yearSeries(validatedPurchases, year, purchaseExtra)
    const unpaid = standardSales.filter((r) => r.statut === 1)
    const zraWarnings = standardSales.filter((r) => isZraSyncWarning(r.zraUploadError))

    // Sales by country: each validated invoice of the year under its customer's country.
    const countryOf = new Map((customers.data?.customers ?? []).flatMap((c) => (c.id === null ? [] : [[c.id, { name: c.country, code: c.countryCode ?? '' }] as const])))
    const byCountry = new Map<string, DashCountry>()
    for (const r of validatedSales) {
      if (!r.date.startsWith(String(year)) || r.partyId === null) continue
      const country = countryOf.get(r.partyId)
      if (!country?.name) continue
      const entry = byCountry.get(country.name) ?? { code: country.code.toLowerCase(), name: country.name, amount: 0, percent: 0 }
      entry.amount += r.amount
      byCountry.set(country.name, entry)
    }
    const countries = [...byCountry.values()].sort((a, b) => b.amount - a.amount).slice(0, 6)
    const countriesTotal = countries.reduce((t, c) => t + c.amount, 0)
    for (const c of countries) c.percent = countriesTotal > 0 ? Math.round((c.amount / countriesTotal) * 100) : 0

    const zraSigned = invoices.data.zraSignedStandardInvoices
    const attention: DashAttention[] = []
    if (unpaid.length > 0) {
      attention.push({
        title: `${unpaid.length} unpaid invoice${unpaid.length > 1 ? 's' : ''}`,
        sub: `${CURRENCY} ${sum(unpaid).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} outstanding`,
        count: unpaid.length,
        href: '/compta/facture/list.php?search_status=1',
        variant: 'warning',
      })
    }
    if (zraWarnings.length > 0) {
      attention.push({
        title: `${zraWarnings.length} ZRA sync warnings`,
        sub: 'Invoices not yet signed by ZRA',
        count: zraWarnings.length,
        href: ROUTES.zraPendingSales,
        variant: 'warning',
      })
    }
    if (unmatched.data) {
      attention.push({
        title: `${unmatched.data} unmatched bank transaction${unmatched.data > 1 ? 's' : ''}`,
        sub: 'Awaiting reconciliation',
        count: unmatched.data,
        href: '/compta/bank/list.php',
        variant: 'info',
      })
    }

    return {
      cashSession: null,
      kpis: {
        todaySales: todayKpi('todaySales', "Today's Sales", validatedSales),
        todayPurchase: todayKpi('todayPurchase', "Today's Purchase", validatedPurchases),
        unpaid: {
          key: 'unpaid',
          label: 'Unpaid Invoices',
          value: sum(unpaid),
          currency: CURRENCY,
          meta: `${unpaid.length} invoice${unpaid.length === 1 ? '' : 's'} outstanding`,
          trend: null,
          spark: [],
        },
        ...(zraSigned !== undefined
          ? { zraSigned: { key: 'zraSigned' as const, label: 'ZRA Signed Invoices', value: zraSigned, currency: '', meta: 'Signed by ZRA', trend: null, spark: [] } }
          : {}),
      },
      sales: {
        donut: donut(sales, true),
        tiles: [
          ...(salesOrders.data !== undefined ? [{ label: 'Sales Orders', value: salesOrders.data.total }] : []),
          ...(quotations.data !== undefined ? [{ label: 'Quotations', value: quotations.data }] : []),
          ...(contracts.data ? [{ label: 'Contracts', value: contracts.data.totalContracts }] : []),
        ],
        summary: [
          { label: 'Income', value: salesYear.income.reduce((t, v) => t + v, 0), currency: CURRENCY, trend: null },
          { label: 'Sales', value: salesYear.sales.reduce((t, v) => t + v, 0), currency: '', trend: null },
          {
            label: 'Customers',
            value: salesYear.customers.reduce((t, v) => t + v, 0),
            currency: '',
            trend: null,
          },
        ],
        periods: { week: dailySeries(validatedSales, 7, salesExtra), month: dailySeries(validatedSales, 30, salesExtra), year: salesYear },
        last7: last7(sales),
        countries,
        markers: [],
        lines: [],
      },
      purchase: {
        donut: donut(purchases, false),
        tiles: [
          ...(purchaseTiles.data ? [{ label: 'Purchase Orders', value: purchaseTiles.data.purchaseOrders }, { label: 'Proposals', value: purchaseTiles.data.supplierProposals }, { label: 'Asycuda', value: purchaseTiles.data.asycuda }] : []),
        ],
        summary: [
          { label: 'Expenses', value: purchaseYear.income.reduce((t, v) => t + v, 0), currency: CURRENCY, trend: null },
          { label: 'Purchases', value: purchaseYear.sales.reduce((t, v) => t + v, 0), currency: '', trend: null },
          { label: 'Vendors', value: purchaseYear.customers.reduce((t, v) => t + v, 0), currency: '', trend: null },
        ],
        periods: { week: dailySeries(validatedPurchases, 7, purchaseExtra), month: dailySeries(validatedPurchases, 30, purchaseExtra), year: purchaseYear },
        last7: last7(purchases),
        countries: [],
        markers: [],
        lines: [],
      },
      banks: homeBanks(accounts, undefined, CURRENCY),
      attention,
      quickActions: QUICK_ACTIONS,
    }
  }, [invoices.data, vendorInvoices.data, salesOrders.data, quotations.data, purchaseTiles.data, vendorList.data, contracts.data, customers.data, unmatched.data, accounts])

  return { data, isError: invoices.isError || vendorInvoices.isError, error: invoices.error ?? vendorInvoices.error }
}
