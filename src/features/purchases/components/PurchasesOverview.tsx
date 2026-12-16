import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart2, Bot, Calculator, CalendarDays, CreditCard, FileSignature, FilePlus2, FileText, Hourglass, Download, List, Package, Banknote, Plus, PieChart, Receipt, ShoppingCart, Trophy, Truck, UserPlus, Zap } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { DashboardFrame } from '../../../shared/components/dashboard/DashboardFrame'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import {
  ActionGroupCard,
  Card,
  EmptyPanel,
  InvoiceStatusChart,
  InvoiceStatusTable,
  MonthlyBarsCard,
  SectionHeading,
  StatCard,
  TodayStatCard,
  TopProductsTable,
  fmtZMW,
} from '../../../shared/components/dashboard/DashboardKit'
import { formatNumber } from '../../../utils/format'
import { usePurchaseTopProducts, type PurchasesSummary } from '../purchases.queries'

// "Wed, 09 Dec 2026", the date chip of the classic page header.
const fmtChipDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })

// The classic year select: this year and the five before it.
const TOP_YEARS = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i)

// Each status row leads to the vendor invoice list filtered by it (the classic page links list.php?statut=0..3).
const STATUS_PATHS = [`${ROUTES.vendorInvoiceList}?status=draft`, ROUTES.vendorInvoiceUnpaid, ROUTES.vendorInvoicePaid, `${ROUTES.vendorInvoiceList}?status=abandoned`]

// The classic Purchases dashboard (fourn/facture/index.php) as it stands on newecuenta since the server UI update: four figure cards, the six document counts,
// "Purchased per month", the supplier invoice status donut and table, the top purchased products and the quick actions.
export function PurchasesOverview({ summary }: { summary: PurchasesSummary }) {
  const { stats, purchasedPerMonth: perMonth } = summary
  const noMonths = [...perMonth.previous, ...perMonth.current].every((n) => n === 0)
  const [topYear, setTopYear] = useState(summary.topProductsYear)
  const top = usePurchaseTopProducts(topYear)

  return (
    <DashboardFrame
      header={
        <>
          {/* Shown in the page banner (in themes without a banner it stays here, above the cards). */}
          <InBanner>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <span className="text-sm text-text-muted">Supplier invoices, purchase orders and vendors at a glance.</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted">
                  <CalendarDays size={14} className="text-brand" /> {fmtChipDate(new Date())}
                </span>
                <Link to={ROUTES.vendorInvoiceCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-semibold text-white hover:opacity-90">
                  <Plus size={14} /> New purchase
                </Link>
                <Link to={ROUTES.vendorInvoiceList} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-xs font-semibold text-text-muted hover:text-brand">
                  <List size={14} /> All purchases
                </Link>
              </div>
            </div>
          </InBanner>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <TodayStatCard label="Today's purchases" value={fmtZMW(summary.todaysPurchaseAmount)} caption={`${summary.todaysInvoiceCount} invoice(s) today`} icon={Banknote} color="violet" />
            {/* the server gives no vendor credit notes (the vendor invoice list has no credit-note filter), so this card says so instead of showing 0.00 */}
            <TodayStatCard label="Today's credit notes" value="Not available" caption="No credit-note data from the server" icon={Receipt} color="amber" />
            <TodayStatCard label="Net expense today" value={fmtZMW(summary.todaysPurchaseAmount)} caption="Purchases only (credit notes not available)" icon={Calculator} color="blue" />
            <TodayStatCard label="Unpaid supplier invoices" value={fmtZMW(summary.unpaidAmount)} caption={`${summary.unpaidCount} awaiting payment`} icon={Hourglass} color="rose" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-4">
            <StatCard label="Purchase invoices" count={stats.purchaseInvoices} color="blue" icon={FileText} listPath={ROUTES.vendorInvoiceList} newPath={ROUTES.vendorInvoiceCreate} />
            <StatCard label="Supplier proposals" count={stats.supplierProposals} color="green" icon={FileSignature} listPath={ROUTES.supplierProposalList} newPath={ROUTES.supplierProposalCreate} />
            <StatCard label="Purchase orders" count={stats.purchaseOrders} color="amber" icon={ShoppingCart} listPath={ROUTES.purchaseOrderList} newPath={ROUTES.purchaseOrderCreate} />
            <StatCard label="Vendors" count={stats.vendors} color="green" icon={Truck} listPath={ROUTES.vendorList} newPath={ROUTES.vendorCreate} />
            <StatCard label="Asycuda declarations" count={stats.asycudaDeclarations} color="indigo" icon={Download} listPath={ROUTES.asycudaPurchase} />
            <StatCard label="Automatic purchases" count={stats.automaticPurchases} color="rose" icon={Bot} listPath={ROUTES.zraAutomaticPurchase} />
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <MonthlyBarsCard
          className="lg:col-span-2"
          title="Purchased per month"
          linkPath={ROUTES.vendorInvoiceStats}
          series={[
            { name: String(perMonth.year - 1), data: perMonth.previous },
            { name: String(perMonth.year), data: perMonth.current },
          ]}
          empty={
            noMonths ? (
              <EmptyPanel icon={BarChart2} title="No purchases yet" text={`Validated and paid supplier invoices of ${perMonth.year - 1} and ${perMonth.year} will be charted here.`} />
            ) : undefined
          }
          summary={
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-lg flex items-center justify-center bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400">
                  <Banknote size={18} />
                </span>
                <div>
                  <p className="text-lg font-bold text-text! leading-tight">{fmtZMW(perMonth.total)}</p>
                  <p className="text-xs text-text-faint">Purchased in {perMonth.year}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-6 border-l border-border">
                <span className="w-9 h-9 rounded-lg flex items-center justify-center bg-violet-50 text-violet-500 dark:bg-violet-500/10 dark:text-violet-400">
                  <FileText size={18} />
                </span>
                <div>
                  <p className="text-lg font-bold text-text! leading-tight">{formatNumber(perMonth.count)}</p>
                  <p className="text-xs text-text-faint">Supplier invoices</p>
                </div>
              </div>
            </div>
          }
        />
        <InvoiceStatusChart
          title="Supplier invoice status"
          rows={summary.invoiceStatus}
          byAmount
          viewAllPath={ROUTES.vendorInvoiceList}
          empty={<EmptyPanel icon={PieChart} title="Nothing to chart yet" text="Supplier invoice amounts by status will appear here once purchases are recorded." />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <InvoiceStatusTable title="Supplier invoice amounts by status" rows={summary.invoiceStatus} viewAllPath={ROUTES.vendorInvoiceList} rowHref={(_, index) => STATUS_PATHS[index]} />
        {top.data ? (
          <TopProductsTable
            icon={Trophy}
            title="Top purchased products"
            countLabel="Qty bought"
            year={topYear}
            rows={top.data}
            emptyTitle="No products for this year"
            emptyLabel={`No products were purchased in ${topYear}.`}
            years={TOP_YEARS}
            onYearChange={setTopYear}
            productHref={(row) => (row.id ? ROUTES.productDetail.replace(':id', String(row.id)) : undefined)}
          />
        ) : (
          <Card>
            <SectionHeading icon={Trophy}>Top purchased products</SectionHeading>
            <EmptyPanel icon={Package} title={top.isError ? 'Not available' : 'Loading…'} text={top.isError ? 'The top purchased products could not be loaded.' : 'Reading the top purchased products.'} />
          </Card>
        )}
        <ActionGroupCard
          icon={Zap}
          title="Quick actions"
          actions={[
            { icon: FilePlus2, label: 'New purchase', path: ROUTES.vendorInvoiceCreate, color: 'blue' },
            { icon: ShoppingCart, label: 'New purchase order', path: ROUTES.purchaseOrderCreate, color: 'amber' },
            { icon: FileSignature, label: 'New supplier proposal', path: ROUTES.supplierProposalCreate, color: 'cyan' },
            { icon: UserPlus, label: 'New vendor', path: ROUTES.vendorCreate, color: 'green' },
            { icon: CreditCard, label: 'Supplier payments', path: ROUTES.vendorPaymentsList, color: 'violet' },
            { icon: BarChart2, label: 'Statistics', path: ROUTES.vendorInvoiceStats, color: 'indigo' },
          ]}
        />
      </div>
    </DashboardFrame>
  )
}
