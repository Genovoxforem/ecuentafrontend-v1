import { useMemo } from 'react'
import { useInvoicesSummary, type InvoiceRow } from '../invoices/invoices.queries'
import { useVendorInvoices, type VendorInvoiceRow } from '../vendorInvoices/vendorInvoices.queries'
import { useSalesOrdersTotal } from '../salesOrders/orderCount.data'
import { useContractsSummary } from '../contracts/contracts.queries'
import { useCustomersSummary } from '../customers/customers.queries'
import { useUnreconciledEntriesTotal, type BankAccountRow } from '../banking/banking.queries'
import { ROUTES } from '../../routes'
import { homeBanks, QUICK_ACTIONS, type HomeDashboard } from './home.queries'
import type { DashAttention, DashCountry, DashInvoiceRow, DashKpi, DashPeriodSeries, DashSide } from './mainDashboardParser'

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

function dailySeries(rows: Movement[], days: number): DashPeriodSeries {
  const series: DashPeriodSeries = { labels: [], income: [], sales: [], orders: [], customers: [] }
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date()
    day.setDate(day.getDate() - i)
    const dayRows = rows.filter((r) => r.date === localIso(day))
    series.labels.push(`${pad2(day.getDate())} ${MONTHS[day.getMonth()]}`)
    series.income.push(sum(dayRows))
    series.sales.push(dayRows.length)
    series.orders.push(0)
    series.customers.push(new Set(dayRows.flatMap((r) => (r.partyId === null ? [] : [r.partyId]))).size)
  }
  return series
}

function yearSeries(rows: Movement[], year: number): DashPeriodSeries {
  const series: DashPeriodSeries = { labels: [...MONTHS], income: [], sales: [], orders: [], customers: [] }
  MONTHS.forEach((_, m) => {
    const prefix = `${year}-${pad2(m + 1)}`
    const monthRows = rows.filter((r) => r.date.startsWith(prefix))
    series.income.push(sum(monthRows))
    series.sales.push(monthRows.length)
    series.orders.push(0)
    series.customers.push(new Set(monthRows.flatMap((r) => (r.partyId === null ? [] : [r.partyId]))).size)
  })
  return series
}

function donut(rows: Movement[]): DashSide['donut'] {
  const slices = [
    { label: 'Completed', count: rows.filter((r) => r.dashboardStatus === 2).length },
    { label: 'Started', count: rows.filter((r) => r.dashboardStatus === 1).length },
    { label: 'Draft', count: rows.filter((r) => r.dashboardStatus === 0).length },
  ]
  const total = Math.max(1, slices.reduce((t, s) => t + s.count, 0))
  return slices.map((s) => ({ ...s, percent: Math.round((s.count / total) * 100) }))
}

function last7(rows: Movement[]): DashInvoiceRow[] {
  return [...rows]
    .sort((a, b) => (a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1))
    .slice(0, 7)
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
  const salesOrders = useSalesOrdersTotal()
  const invoices = useInvoicesSummary()
  const vendorInvoices = useVendorInvoices('all')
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
    const salesYear = yearSeries(validatedSales, year)
    const purchaseYear = yearSeries(validatedPurchases, year)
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
        sub: 'Invoices with unsuccessful ZRA response codes',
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
        donut: donut(sales),
        tiles: [
          ...(salesOrders.data !== undefined ? [{ label: 'Sales Orders', value: salesOrders.data }] : []),
          ...(contracts.data ? [{ label: 'Contracts', value: contracts.data.totalContracts }] : []),
        ],
        summary: [
          { label: 'Income', value: salesYear.income.reduce((t, v) => t + v, 0), currency: CURRENCY, trend: null },
          { label: 'Sales', value: salesYear.sales.reduce((t, v) => t + v, 0), currency: '', trend: null },
          {
            label: 'Customers',
            value: new Set(validatedSales.flatMap((r) => (r.date.startsWith(String(year)) && r.partyId !== null ? [r.partyId] : []))).size,
            currency: '',
            trend: null,
          },
        ],
        periods: { week: dailySeries(validatedSales, 7), month: dailySeries(validatedSales, 30), year: salesYear },
        last7: last7(sales),
        countries,
        markers: [],
        lines: [],
      },
      purchase: {
        donut: donut(purchases),
        tiles: [],
        summary: [
          { label: 'Expenses', value: purchaseYear.income.reduce((t, v) => t + v, 0), currency: CURRENCY, trend: null },
          { label: 'Purchases', value: purchaseYear.sales.reduce((t, v) => t + v, 0), currency: '', trend: null },
          { label: 'Vendors', value: vendorInvoices.data.summary.suppliers, currency: '', trend: null },
        ],
        periods: { week: dailySeries(validatedPurchases, 7), month: dailySeries(validatedPurchases, 30), year: purchaseYear },
        last7: last7(purchases),
        countries: [],
        markers: [],
        lines: [],
      },
      banks: homeBanks(accounts, undefined, CURRENCY),
      attention,
      quickActions: QUICK_ACTIONS,
    }
  }, [invoices.data, vendorInvoices.data, salesOrders.data, contracts.data, customers.data, unmatched.data, accounts])

  return { data, isError: invoices.isError || vendorInvoices.isError, error: invoices.error ?? vendorInvoices.error }
}
