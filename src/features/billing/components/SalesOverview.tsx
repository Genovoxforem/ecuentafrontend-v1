import { Link } from 'react-router-dom'
import { BarChart2, CalendarDays, CreditCard, FilePlus2, FileText, FileSignature, ShoppingCart, FileBadge2, User, UserPlus, Banknote, Receipt, Calculator, Hourglass, Trophy, Zap, List, Plus } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { DashboardFrame } from '../../../shared/components/dashboard/DashboardFrame'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import {
  ActionGroupCard,
  StatCard,
  TodayStatCard,
  InvoiceStatusChart,
  InvoiceStatusTable,
  MonthlyBarsCard,
  TopProductsTable,
  fmtZMW,
} from '../../../shared/components/dashboard/DashboardKit'
import { formatNumber } from '../../../utils/format'
import type { SalesSummary } from '../billing.queries'

// The classic Top Sold Product's year select lists the current year and the five before it.
const CURRENT_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i)

// "Wed, 09 Dec 2026", the date chip of the classic page header.
const fmtChipDate = (d: Date) => d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })

// The classic Sales dashboard (compta/facture/index.php) as it stands on newecuenta since the server UI update: four figure cards, the five document counts,
// "Invoiced per month", the status donut and table, the top sold products and the quick actions.
export function SalesOverview({ summary, onYearChange }: { summary: SalesSummary; onYearChange?: (year: number) => void }) {
  const { stats, invoicedPerMonth: perMonth } = summary

  return (
    <DashboardFrame
      header={
        <>
          {/* Shown in the page banner (in themes without a banner it stays here, above the cards). */}
          <InBanner>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <span className="text-sm text-text-muted">Customer invoices, quotations, orders and contracts at a glance.</span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted">
                  <CalendarDays size={14} className="text-brand" /> {fmtChipDate(new Date())}
                </span>
                <Link to={ROUTES.invoiceCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-semibold text-white hover:opacity-90">
                  <Plus size={14} /> New invoice
                </Link>
                <Link to={ROUTES.invoiceList} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-xs font-semibold text-text-muted hover:text-brand">
                  <List size={14} /> All invoices
                </Link>
              </div>
            </div>
          </InBanner>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <TodayStatCard label="Today's invoices" value={fmtZMW(summary.todaysInvoiceAmount)} caption={`${summary.todaysInvoiceCount} invoice(s) today`} icon={Banknote} color="blue" />
            {/* live prints the refunds as a negative amount ("-155.00 ZMW") */}
            <TodayStatCard label="Today's refunds" value={fmtZMW(summary.todaysRefundAmount ? -summary.todaysRefundAmount : 0)} caption={`${summary.todaysCreditNoteCount} credit note(s) today`} icon={Receipt} color="amber" />
            <TodayStatCard
              label="Net today"
              value={fmtZMW(summary.todaysInvoiceAmount - summary.todaysRefundAmount)}
              caption="Invoices minus refunds"
              icon={Calculator}
              color="blue"
            />
            <TodayStatCard label="Unpaid invoices" value={fmtZMW(summary.unpaidAmount)} caption={`${summary.unpaidCount} awaiting payment`} icon={Hourglass} color="violet" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            <StatCard
              label="Sales invoices"
              count={stats.salesInvoices}
              color="blue"
              icon={FileText}
              listPath={ROUTES.invoiceList}
              newPath={ROUTES.invoiceCreate}
              extraLink={{ label: 'Quick', path: ROUTES.invoiceCreateQuick }}
            />
            <StatCard label="Quotations" count={stats.proposals} color="green" icon={FileSignature} listPath={ROUTES.quotationList} newPath={ROUTES.quotationCreate} />
            <StatCard label="Sales orders" count={stats.salesOrders} color="amber" icon={ShoppingCart} listPath={ROUTES.orderList} newPath={ROUTES.orderCreate} />
            <StatCard label="Contracts" count={stats.contracts} color="rose" icon={FileBadge2} listPath={ROUTES.contractList} newPath={ROUTES.contractCreate} />
            <StatCard label="Customers" count={stats.customers} color="cyan" icon={User} listPath={ROUTES.customerList} newPath={ROUTES.customersCreate} />
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <MonthlyBarsCard
          className="lg:col-span-2"
          title="Invoiced per month"
          linkPath={ROUTES.invoiceStats}
          series={[
            { name: String(perMonth.year - 1), data: perMonth.previous },
            { name: String(perMonth.year), data: perMonth.current },
          ]}
          summary={
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-lg flex items-center justify-center bg-blue-50 text-blue-500 dark:bg-blue-500/10 dark:text-blue-400">
                  <Banknote size={18} />
                </span>
                <div>
                  <p className="text-lg font-bold text-text! leading-tight">{fmtZMW(perMonth.total)}</p>
                  <p className="text-xs text-text-faint">Invoiced in {perMonth.year}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 pl-6 border-l border-border">
                <span className="w-9 h-9 rounded-lg flex items-center justify-center bg-violet-50 text-violet-500 dark:bg-violet-500/10 dark:text-violet-400">
                  <FileText size={18} />
                </span>
                <div>
                  <p className="text-lg font-bold text-text! leading-tight">{formatNumber(perMonth.count)}</p>
                  <p className="text-xs text-text-faint">Invoices</p>
                </div>
              </div>
            </div>
          }
        />
        <InvoiceStatusChart title="Invoice status" rows={summary.invoiceStatus} byAmount viewAllPath={ROUTES.invoiceList} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* each status leads to the invoice list filtered by it, as the classic page links list.php?search_status=N do (0 draft, 1 started, 2 paid, 3 closed) */}
        <InvoiceStatusTable
          title="Invoice amounts by status"
          rows={summary.invoiceStatus}
          viewAllPath={ROUTES.invoiceList}
          rowHref={(_, index) => `${ROUTES.invoiceList}?status=${index}`}
        />
        <TopProductsTable
          icon={Trophy}
          title="Top sold products"
          countLabel="Qty sold"
          year={summary.topProductsYear}
          rows={summary.topProducts}
          emptyLabel="No sales yet."
          years={onYearChange ? YEARS : undefined}
          onYearChange={onYearChange}
          productHref={(row) => (row.id ? ROUTES.productDetail.replace(':id', String(row.id)) : undefined)}
          total={summary.topProducts.length ? summary.topProductsTotal : undefined}
          liveCase
        />
        <ActionGroupCard
          icon={Zap}
          title="Quick actions"
          actions={[
            { icon: FilePlus2, label: 'New invoice', path: ROUTES.invoiceCreate, color: 'blue' },
            { icon: Zap, label: 'Quick invoice', path: ROUTES.invoiceCreateQuick, color: 'amber' },
            { icon: FileSignature, label: 'New quotation', path: ROUTES.quotationCreate, color: 'cyan' },
            { icon: UserPlus, label: 'New customer', path: ROUTES.customersCreate, color: 'green' },
            { icon: CreditCard, label: 'Payments', path: ROUTES.paymentsList, color: 'violet' },
            { icon: BarChart2, label: 'Statistics', path: ROUTES.invoiceStats, color: 'indigo' },
          ]}
        />
      </div>
    </DashboardFrame>
  )
}
