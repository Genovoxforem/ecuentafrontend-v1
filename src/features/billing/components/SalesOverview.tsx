import { FolderOpen, BarChart2, CalendarDays, TrendingUp, FileText, FileSignature, ShoppingCart, FileBadge2, User, Banknote, Receipt, Calculator } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { SectionHeading, StatCard, TodayStatCard, InvoiceStatusChart, InvoiceStatusTable, TopProductsTable, fmtZMW, fmtLongDate } from '../../../shared/components/dashboard/DashboardKit'
import type { SalesSummary } from '../billing.queries'

// The classic Top Sold Product's year select lists the current year and the five before it.
const CURRENT_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i)

export function SalesOverview({ summary, onYearChange }: { summary: SalesSummary; onYearChange?: (year: number) => void }) {
  const { stats } = summary

  return (
    <div className="space-y-4">
      {/* Shown in the page banner (in themes without a banner it stays here, above the cards). */}
      <InBanner>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <span className="flex items-center gap-2 text-sm font-bold text-text!">
            <FolderOpen size={16} className="text-brand" /> Customer billing area
          </span>
          <span className="flex items-center gap-2 text-sm font-semibold text-text-muted">
            <BarChart2 size={16} className="text-brand" /> Overall Statistics
          </span>
        </div>
      </InBanner>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <StatCard
          label="Sales Invoices"
          count={stats.salesInvoices}
          color="blue"
          icon={FileText}
          listPath={ROUTES.invoiceList}
          newPath={ROUTES.invoiceCreate}
          extraLink={{ label: 'Quick', path: ROUTES.invoiceCreateQuick }}
        />
        <StatCard label="Proposals" count={stats.proposals} color="green" icon={FileSignature} listPath={ROUTES.quotationList} newPath={ROUTES.quotationCreate} />
        <StatCard label="Sales Orders" count={stats.salesOrders} color="amber" icon={ShoppingCart} listPath={ROUTES.orderList} newPath={ROUTES.orderCreate} />
        <StatCard label="Contracts" count={stats.contracts} color="rose" icon={FileBadge2} listPath={ROUTES.contractList} newPath={ROUTES.contractCreate} />
        <StatCard label="Customers" count={stats.customers} color="cyan" icon={User} listPath={ROUTES.customerList} newPath={ROUTES.customersCreate} />
      </div>

      <SectionHeading icon={CalendarDays}>Today&apos;s Activity ({fmtLongDate(new Date())})</SectionHeading>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <TodayStatCard label="Invoice Amount" value={fmtZMW(summary.todaysInvoiceAmount)} caption={`${summary.todaysInvoiceCount} invoice(s)`} icon={Banknote} color="blue" />
        <TodayStatCard label="Refund Amount" value={fmtZMW(summary.todaysRefundAmount)} caption={`${summary.todaysCreditNoteCount} credit note(s)`} icon={Receipt} color="green" />
        <TodayStatCard
          label="Net Today"
          value={fmtZMW(summary.todaysInvoiceAmount - summary.todaysRefundAmount)}
          caption="Invoices - Refunds"
          icon={Calculator}
          color="amber"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <InvoiceStatusChart title="Invoice Status Chart" rows={summary.invoiceStatus} />
        {/* each status leads to the invoice list filtered by it, as the classic page links list.php?search_status=N do (0 draft, 1 started, 2 paid, 3 closed) */}
        <InvoiceStatusTable title="Invoice Amounts By Status" rows={summary.invoiceStatus} rowHref={(_, index) => `${ROUTES.invoiceList}?status=${index}`} />
        <TopProductsTable
          icon={TrendingUp}
          title="Top Sold Product's"
          year={summary.topProductsYear}
          rows={summary.topProducts}
          emptyLabel="No sales yet."
          years={onYearChange ? YEARS : undefined}
          onYearChange={onYearChange}
          productHref={(row) => (row.id ? ROUTES.productDetail.replace(':id', String(row.id)) : undefined)}
        />
      </div>
    </div>
  )
}
