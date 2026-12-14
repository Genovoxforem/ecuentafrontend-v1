import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileEdit, Plus, ShoppingCart, CalendarPlus, DollarSign, FileText, X as XIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card, ICON_STYLES, TwoValueStatCard, fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { DateRangeButton, useDateRange } from '../../../shared/components/DateRangeFilter'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney } from '../../../utils/format'
import type { PurchaseOrderRow, PurchaseOrdersSummary } from '../purchaseOrders.queries'

// The status tabs of fourn/commande/list.php (acws-list segs, param statut): the order's status codes; "To receive" is 3 and 4, "Canceled" 6 and 7.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Validated', codes: [1] },
  { key: '2', label: 'Approved', codes: [2] },
  { key: '3', label: 'Ordered', codes: [3] },
  { key: '3,4', label: 'To receive', codes: [3, 4] },
  { key: '5', label: 'Received', codes: [5] },
  { key: '6,7', label: 'Canceled', codes: [6, 7] },
]

const EXPORT_HEADERS = ['Ref', 'Ref. Order Vendor', 'Request Author', 'Third-Party', 'City', 'Zip Code', 'Order Date', 'Planned Date Of Delivery', 'Amount (Excl. Tax)', 'Status', 'Billed']

function matchesSearch(order: PurchaseOrderRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [order.ref, order.refOrderVendor, order.requestAuthor, order.thirdParty, order.city, order.zipCode, order.status, String(order.amountExclTax), formatMoney(order.amountExclTax)].some((field) => field.toLowerCase().includes(q))
}

export function PurchaseOrdersList({ summary }: { summary: PurchaseOrdersSummary }) {
  const [status, setStatus] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  // Vendor-scoping filter — reads PurchaseOrderRow.socid (the list row's supplier.id).
  // Lets a vendor's own Related Items tab ("View all" on Supplier orders)
  // link here instead of the legacy backend's own filtered list.php.
  const customerIdParam = searchParams.get('customerId')
  const customerId = customerIdParam ? Number(customerIdParam) : null

  const customerScoped = useMemo(() => (customerId ? summary.orders.filter((o) => o.socid === customerId) : summary.orders), [summary.orders, customerId])
  const customerName = customerId ? customerScoped[0]?.thirdParty : null
  const dateRange = useDateRange()
  // the tabs and the date range filter here; the search and the paging are the table's
  const filteredOrders = useMemo(() => customerScoped.filter((o) => matchesStatus(STATUS_TABS, status, o.statusCode) && dateRange.inRange(o.orderDate)), [customerScoped, status, dateRange])

  const columns = useMemo<DataColumn<PurchaseOrderRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        fit: true,
        cell: (o) =>
          o.id ? (
            <Link to={ROUTES.purchaseOrderDetail.replace(':id', String(o.id))} className="text-brand hover:underline">
              {o.ref}
            </Link>
          ) : (
            o.ref
          ),
      },
      { key: 'refOrderVendor', header: 'Ref. Order Vendor', sort: true },
      { key: 'requestAuthor', header: 'Request Author', sort: true },
      {
        key: 'thirdParty',
        header: 'Third-Party',
        sort: true,
        fit: true,
        cell: (o) =>
          o.socid ? (
            <Link to={`${ROUTES.customerDetail.replace(':id', String(o.socid))}?tab=vendor`} className="hover:underline">
              {o.thirdParty}
            </Link>
          ) : (
            o.thirdParty
          ),
      },
      { key: 'city', header: 'City', sort: true, fit: true },
      { key: 'zipCode', header: 'Zip Code', sort: true, fit: true },
      { key: 'orderDate', header: 'Order Date', sort: true, fit: true },
      { key: 'plannedDelivery', header: 'Planned Date Of Delivery', sort: true, fit: true },
      { key: 'amountExclTax', header: 'Amount (Excl. Tax)', sort: true, num: true, cell: (o) => `${formatMoney(o.amountExclTax)} ZMW` },
      { key: 'status', header: 'Status', sort: true, fit: true },
      { key: 'billed', header: 'Billed', sort: true, fit: true, value: (o) => (o.billed ? 1 : 0), cell: (o) => (o.billed ? 'Yes' : 'No') },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="sticky -top-6 z-10 -mx-6 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-6 py-3 dark:bg-gray-950">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <FileEdit size={20} className="text-brand" /> List Of Purchase Orders
        </h2>
        <Link to={ROUTES.purchaseOrderCreate} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New order
        </Link>
      </div>

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        {customerId && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm">
            <span className="text-text!">
              Showing only purchase orders for <span className="font-semibold">{customerName ?? `vendor #${customerId}`}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete('customerId')
                setSearchParams(next)
              }}
              className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <XIcon size={12} /> Clear filter
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card className="!p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Total Purchase Orders</p>
              <p className="text-xl font-bold text-text! mt-1">{summary.totalOrders}</p>
              <p className="text-xs text-text-faint mt-0.5">All purchase order records</p>
            </div>
            <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.blue}`}>
              <ShoppingCart size={20} />
            </span>
          </Card>
          <Card className="!p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Purchase Orders This Month</p>
              <p className="text-xl font-bold text-text! mt-1">{summary.ordersThisMonth}</p>
              <p className="text-xs text-text-faint mt-0.5">Created this month</p>
            </div>
            <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.cyan}`}>
              <CalendarPlus size={20} />
            </span>
          </Card>
          <Card className="!p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Total Purchase Amount</p>
              <p className="text-xl font-bold text-text! mt-1">{fmtZMW(summary.totalPurchaseAmount)}</p>
              <p className="text-xs text-text-faint mt-0.5">Total purchase value</p>
            </div>
            <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.green}`}>
              <DollarSign size={20} />
            </span>
          </Card>
          <TwoValueStatCard label="Order Status" primary={summary.approvedCount} primaryLabel="Approved" secondary={summary.pendingCount} secondaryLabel="Pending" icon={FileText} color="indigo" />
        </div>

        <DataTable
          mode="client"
          columns={columns}
          rows={filteredOrders}
          getRowId={(o) => String(o.id || o.ref)}
          searchPlaceholder="Search ref, vendor ref, supplier, amount…"
          searchMatch={(o, text) => matchesSearch(o, text)}
          resetKey={`${status}|${dateRange.key}|${dateRange.customFrom}|${dateRange.customTo}`}
          emptyTitle="No purchase orders"
          emptyText="Adjust the filters or create a new purchase order."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={<DateRangeButton state={dateRange} />}
          canClear={status !== ''}
          onClear={() => setStatus('')}
          exportTitle="List Of Purchase Orders"
          exportData={(list) => ({
            headers: EXPORT_HEADERS,
            rows: list.map((o) => [o.ref, o.refOrderVendor, o.requestAuthor, o.thirdParty, o.city, o.zipCode, o.orderDate, o.plannedDelivery, `${formatMoney(o.amountExclTax)} ZMW`, o.status, o.billed ? 'Yes' : 'No']),
          })}
        />
      </div>
    </div>
  )
}
