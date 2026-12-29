import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileText, Network, User, X as XIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { StatusTabs, type StatusTab } from '../../../shared/components/StatusTabs'
import { Avatar } from '../../../shared/components/Avatar'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ListDateRange, ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { isoInRange, usDateToIso } from '../../../utils/dates'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import { useOrderIdsForStatus, type OrderRow, type SalesOrdersSummary } from '../salesOrders.queries'

// commande/list.php since the Dec 2026 server update (commande/js/salesorder-list.js, an AcwsList over salesoredr_ajax_list.php): its status tabs,
// search, order-date range, four cards, columns and "Filtered totals" footer. Draft, Validated, Ordered, Delivered and Canceled are the order's own
// status code; "Processed" (4) and "To bill" (-3) are applied by the server (commande/fapi/list.php?status=…, same orders as the classic list).
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft' },
  { key: '1', label: 'Validated' },
  { key: '2', label: 'Ordered' },
  { key: '3', label: 'Delivered' },
  { key: '4', label: 'Processed' },
  { key: '-3', label: 'To bill' },
  { key: '-1', label: 'Canceled' },
]
const SERVER_TABS = new Set(['4', '-3'])

const STATUS_STYLES: Record<string, string> = {
  Validated: 'bg-warning-bg text-warning-fg',
  Cancelled: 'bg-neutral-bg text-neutral-fg',
  Canceled: 'bg-neutral-bg text-neutral-fg',
  Draft: 'bg-info-bg text-info-fg',
  Closed: 'bg-success-bg text-success-fg',
  'In Process': 'bg-info-bg text-info-fg',
  OrderToBill: 'bg-info-bg text-info-fg',
}

// The live list's status words (newecuenta 28 Dec 2026), which differ from commande/fapi/list.php's status_label: status 2 "In Process"
// (fapi "Processed") and status 3 not billed "OrderToBill" (fapi "Closed"; live prints this untranslated key, BUG-287). Other codes keep the fapi label.
function liveStatus(o: OrderRow): string {
  if (o.statusCode === 2) return 'In Process'
  if (o.statusCode === 3 && !o.billed) return 'OrderToBill'
  return o.status
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${STATUS_STYLES[status] ?? 'bg-neutral-bg text-neutral-fg'}`}>{status}</span>
}

function matchesSearch(order: OrderRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [order.ref, order.refCustomer, order.thirdParty, order.zipCode, String(order.amountExclTax), formatMoney(order.amountExclTax)].some((field) => field.toLowerCase().includes(q))
}

export function OrdersList({ summary }: { summary: SalesOrdersSummary }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  // ?customerId= (a customer's Related Items "View all") narrows the list to that customer, as the classic list's socid.
  const customerIdParam = searchParams.get('customerId')
  const customerId = customerIdParam ? Number(customerIdParam) : null
  // ?billed=0 (the customer card's "Bill orders") keeps the orders that are not billed yet, as the classic list's search_billed=0.
  const unbilledOnly = searchParams.get('billed') === '0'
  const serverIds = useOrderIdsForStatus(status, SERVER_TABS.has(status))

  const inView = useMemo(
    () => summary.orders.filter((o) => (customerId === null || o.socid === customerId) && (!unbilledOnly || !o.billed) && isoInRange(usDateToIso(o.orderDate), dateFrom, dateTo)),
    [summary.orders, customerId, unbilledOnly, dateFrom, dateTo],
  )
  const rows = useMemo(() => {
    if (!status) return inView
    if (SERVER_TABS.has(status)) return serverIds.data ? inView.filter((o) => serverIds.data.has(o.id)) : undefined
    return inView.filter((o) => o.statusCode === Number(status))
  }, [inView, status, serverIds.data])
  const customerName = customerId ? summary.orders.find((o) => o.socid === customerId)?.thirdParty : null

  // Like the classic cards, these count what the table holds: tab, dates and search.
  const shown = (rows ?? []).filter((o) => matchesSearch(o, search))
  const cards = {
    customers: new Set(shown.map((o) => o.socid ?? o.thirdParty)).size,
    draft: shown.filter((o) => o.statusCode === 0).length,
    // live "Validated: 5" counts every order past draft (validated, in process, delivered), not status 1 alone
    validated: shown.filter((o) => (o.statusCode ?? 0) >= 1).length,
    ttc: shown.reduce((sum, o) => sum + o.amountInclTax, 0),
    billed: shown.filter((o) => o.billed).length,
  }

  const columns = useMemo<DataColumn<OrderRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        fit: true,
        cell: (o) => (
          <Link to={ROUTES.orderDetail.replace(':id', String(o.id))} className="inline-flex items-center gap-1 text-brand hover:underline">
            <FileText size={13} /> {o.ref}
          </Link>
        ),
      },
      { key: 'refCustomer', header: 'Ref. Customer' },
      { key: 'projectRef', header: 'Project', cell: (o) => (o.projectRef ? <span className="inline-flex items-center gap-1"><Network size={13} className="text-brand" /> {o.projectRef}</span> : '') },
      {
        key: 'thirdParty',
        header: 'Third-party',
        sort: true,
        cell: (o) => {
          const name = (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Avatar name={o.thirdParty} size={22} color="bg-[#397db9]" className="text-[10px]" /> {o.thirdParty}
            </span>
          )
          return o.socid ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(o.socid))} className="text-brand hover:underline">
              {name}
            </Link>
          ) : (
            name
          )
        },
      },
      { key: 'city', header: 'City', fit: true },
      { key: 'zipCode', header: 'Zip Code', fit: true },
      { key: 'orderDate', header: 'Order Date', sort: true, fit: true, value: (o) => `${usDateToIso(o.orderDate)} ${String(o.id).padStart(9, '0')}` , cell: (o) => o.orderDate },
      { key: 'plannedDelivery', header: 'Delivery Date', sort: true, fit: true, value: (o) => usDateToIso(o.plannedDelivery), cell: (o) => o.plannedDelivery },
      { key: 'amountExclTax', header: 'Amount (excl. tax)', sort: true, num: true, cell: (o) => formatMoney(o.amountExclTax) },
      {
        key: 'author',
        header: 'Author',
        cell: (o) =>
          o.authorLogin ? (
            o.authorId ? (
              <Link to={ROUTES.userDetail.replace(':id', String(o.authorId))} className="inline-flex items-center gap-1 text-brand hover:underline">
                <User size={13} /> {o.authorLogin}
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1"><User size={13} /> {o.authorLogin}</span>
            )
          ) : null,
      },
      { key: 'billed', header: 'Billed', fit: true, cell: (o) => (o.billed ? 'Yes' : 'No') },
      { key: 'status', header: 'Status', sort: true, fit: true, value: (o) => liveStatus(o), cell: (o) => <StatusBadge status={liveStatus(o)} /> },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as InvoicesList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Customer orders with delivery dates and billing status.</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        {customerId && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm">
            <span className="text-text!">
              Showing only {unbilledOnly ? 'unbilled ' : ''}orders for <span className="font-semibold">{customerName ?? `customer #${customerId}`}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete('customerId')
                next.delete('billed')
                setSearchParams(next)
              }}
              className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <XIcon size={12} /> Clear filter
            </button>
          </div>
        )}
        <ListKpiRow count={4}>
          <ListKpiCard label="Customers" value={formatNumber(cards.customers)} caption="third-parties in this view" />
          <ListKpiCard label="Orders" value={formatNumber(shown.length)} caption={`Draft: ${cards.draft} · Validated: ${cards.validated}`} />
          <ListKpiCard label="Total TTC" value={fmtZMW(cards.ttc)} caption="filtered set" />
          <ListKpiCard label="Billed" value={formatNumber(cards.billed)} caption="orders with invoice created" tone="ok" />
        </ListKpiRow>

        {serverIds.isError && <p className="text-sm text-danger">Could not load this tab from the server.</p>}

        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          loading={SERVER_TABS.has(status) && serverIds.isLoading}
          getRowId={(o) => String(o.id)}
          initialQuery={{ sort: 'orderDate', dir: 'desc' }}
          searchPlaceholder="Search ref, customer ref, third-party, zip, amount…"
          searchMatch={(o, q) => matchesSearch(o, q)}
          onSearch={setSearch}
          resetKey={`${status}|${dateFrom}|${dateTo}|${customerId ?? ''}`}
          emptyTitle="No orders"
          emptyText="Adjust the filters or create a new order."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={<ListDateRange fromLabel="Order date from" toLabel="Order date to" from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} />}
          canClear={Boolean(status || dateFrom || dateTo)}
          onClear={() => {
            setStatus('')
            setDateFrom('')
            setDateTo('')
          }}
          exportTitle="Orders"
          exportData={(list) => ({
            headers: ['Ref', 'Ref. Customer', 'Project', 'Third-party', 'City', 'Zip Code', 'Order Date', 'Delivery Date', 'Amount (excl. tax)', 'Author', 'Billed', 'Status'],
            rows: list.map((o) => [o.ref, o.refCustomer, o.projectRef, o.thirdParty, o.city, o.zipCode, o.orderDate, o.plannedDelivery, formatMoney(o.amountExclTax), o.authorLogin, o.billed ? 'Yes' : 'No', liveStatus(o)]),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={8} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(list.length)} orders)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, o) => sum + o.amountExclTax, 0))}</th>
              <th colSpan={3} />
            </tr>
          )}
        />
      </div>
    </div>
  )
}
