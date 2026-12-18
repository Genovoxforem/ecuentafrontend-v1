import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { X as XIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { ListDateRange, ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import { isoInRange, usDateToIso } from '../../../utils/dates'
import type { PurchaseOrderRow, PurchaseOrdersSummary } from '../purchaseOrders.queries'

// The live list (fourn/commande/list.php + fourn/commande/js/purchaseorder-list.js, AcwsList config read 18 Dec 2026): status tabs
// (param statut; "To receive" is 3 and 4, "Canceled" 6 and 7), search, "Order date from / to", four cards that count what the table
// holds, the columns below and a "Filtered totals (N orders)" footer. Title and "+ New order" are in the page banner.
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
const HEADERS = ['Ref', 'Ref. Vendor', 'Request Author', 'Third-party', 'City', 'Zip Code', 'Order Date', 'Delivery Date', 'Amount (excl. tax)', 'Status', 'Billed']

function matchesSearch(order: PurchaseOrderRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [order.ref, order.refOrderVendor, order.thirdParty, String(order.amountExclTax), formatMoney(order.amountExclTax)].some((field) => field.toLowerCase().includes(q))
}

export function PurchaseOrdersList({ summary }: { summary: PurchaseOrdersSummary }) {
  const [status, setStatus] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  // A vendor's own Related Items tab ("View all" on Supplier orders) links here with ?customerId=.
  const customerIdParam = searchParams.get('customerId')
  const customerId = customerIdParam ? Number(customerIdParam) : null
  const customerName = customerId ? summary.orders.find((o) => o.socid === customerId)?.thirdParty : null

  const rows = useMemo(
    () => summary.orders.filter((o) => (customerId === null || o.socid === customerId) && matchesStatus(STATUS_TABS, status, o.statusCode) && isoInRange(usDateToIso(o.orderDate), dateFrom, dateTo)),
    [summary.orders, customerId, status, dateFrom, dateTo],
  )
  // Like the live cards, these count what the table holds: tab, dates and search.
  const shown = rows.filter((o) => matchesSearch(o, search))
  const cards = {
    suppliers: new Set(shown.map((o) => o.socid || o.thirdParty)).size,
    draft: shown.filter((o) => o.statusCode === 0).length,
    validated: shown.filter((o) => o.statusCode === 1).length,
    ttc: shown.reduce((sum, o) => sum + o.amountInclTax, 0),
    billed: shown.filter((o) => o.billed).length,
  }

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
      { key: 'refOrderVendor', header: 'Ref. Vendor', sort: true },
      { key: 'requestAuthor', header: 'Request Author' },
      {
        key: 'thirdParty',
        header: 'Third-party',
        sort: true,
        cell: (o) =>
          o.socid ? (
            <Link to={`${ROUTES.customerDetail.replace(':id', String(o.socid))}?tab=vendor`} className="text-brand hover:underline">
              {o.thirdParty}
            </Link>
          ) : (
            o.thirdParty
          ),
      },
      { key: 'city', header: 'City' },
      { key: 'zipCode', header: 'Zip Code' },
      { key: 'orderDate', header: 'Order Date', sort: true, fit: true, value: (o) => usDateToIso(o.orderDate) },
      { key: 'plannedDelivery', header: 'Delivery Date', sort: true, fit: true, value: (o) => usDateToIso(o.plannedDelivery) },
      { key: 'amountExclTax', header: 'Amount (excl. tax)', sort: true, num: true, cell: (o) => formatMoney(o.amountExclTax) },
      { key: 'status', header: 'Status', sort: true, fit: true },
      { key: 'billed', header: 'Billed', fit: true, value: (o) => (o.billed ? 1 : 0), cell: (o) => (o.billed ? 'Yes' : 'No') },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as QuotationsList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Supplier purchase orders with delivery dates and billing status.</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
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
        <ListKpiRow count={4}>
          <ListKpiCard label="Suppliers" value={formatNumber(cards.suppliers)} caption="vendors in this view" />
          <ListKpiCard label="Orders" value={formatNumber(shown.length)} caption={`Draft: ${cards.draft} · Validated: ${cards.validated}`} />
          <ListKpiCard label="Total TTC" value={fmtZMW(cards.ttc)} caption="filtered set" />
          <ListKpiCard label="Billed" value={formatNumber(cards.billed)} caption="orders with invoice created" tone="ok" />
        </ListKpiRow>

        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          getRowId={(o) => String(o.id || o.ref)}
          initialQuery={{ sort: 'orderDate', dir: 'desc' }}
          searchPlaceholder="Search ref, vendor ref, supplier, amount…"
          searchMatch={(o, text) => matchesSearch(o, text)}
          onSearch={setSearch}
          resetKey={`${status}|${dateFrom}|${dateTo}|${customerId ?? ''}`}
          emptyTitle="No purchase orders"
          emptyText="Adjust the filters or create a new purchase order."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={<ListDateRange fromLabel="Order date from" toLabel="Order date to" from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} />}
          canClear={Boolean(status || dateFrom || dateTo)}
          onClear={() => {
            setStatus('')
            setDateFrom('')
            setDateTo('')
          }}
          exportTitle="List of purchase orders"
          exportData={(list) => ({
            headers: HEADERS,
            rows: list.map((o) => [o.ref, o.refOrderVendor, o.requestAuthor, o.thirdParty, o.city, o.zipCode, o.orderDate, o.plannedDelivery, formatMoney(o.amountExclTax), o.status, o.billed ? 'Yes' : 'No']),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={8} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(list.length)} orders)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, o) => sum + o.amountExclTax, 0))}</th>
              <th colSpan={2} />
            </tr>
          )}
        />
      </div>
    </div>
  )
}
