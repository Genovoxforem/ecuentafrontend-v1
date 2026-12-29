import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { ROUTES } from '../../../routes'
import { useShipmentListEnriched, type ShipmentListRow } from '../shipmentListEnriched.queries'

// "Processed" (not "Closed") is the label the live list prints for status 2.
const STATUS_LABEL: Record<number, string> = { 0: 'Draft', 1: 'Validated', 2: 'Processed' }
const STATUS_CLASS: Record<number, string> = {
  0: 'bg-warning-bg text-warning-fg',
  1: 'bg-success-bg text-success-fg',
  2: 'bg-surface-hover text-text-muted',
}
const statusText = (s: ShipmentListRow) => STATUS_LABEL[s.statusCode] ?? `Status ${s.statusCode}`

// Live expedition/list.php (List of shipments, and its Draft / Validated / Processed variants through ?viewstatut=0/1/2): a "New shipment" button, the
// search box, the rows per page (15 / 50 / 100 / All) and these eleven columns; "Nothing here yet" when empty. The status variants are different menu
// pages, not a filter on the list, so the list has no status control of its own. See shipmentListEnriched.queries.ts for where each field comes from.
export function ShipmentStatusList({ title, statusFilter }: { title: string; statusFilter?: number }) {
  const { rows: allRows, isLoading, isError, error } = useShipmentListEnriched()
  const rows = isLoading ? undefined : allRows.filter((s) => statusFilter === undefined || s.statusCode === statusFilter)

  const columns: DataColumn<ShipmentListRow>[] = [
    { key: 'no', header: '#', fit: true, cell: (_r, i) => i + 1 },
    {
      key: 'ref',
      header: 'Ref.',
      sort: true,
      cell: (s) => (
        <Link to={ROUTES.shipmentCard.replace(':id', String(s.id))} className="text-brand hover:underline">
          {s.ref}
        </Link>
      ),
    },
    { key: 'customerRef', header: 'Ref. Customer', sort: true, value: (s) => s.customerRef ?? '', cell: (s) => s.customerRef ?? '—' },
    {
      key: 'thirdPartyName',
      header: 'Third-Party',
      sort: true,
      cell: (s) =>
        s.socid ? (
          <Link to={ROUTES.customerDetail.replace(':id', String(s.socid))} className="text-brand hover:underline">
            {s.thirdPartyName || '—'}
          </Link>
        ) : (
          s.thirdPartyName || '—'
        ),
    },
    { key: 'city', header: 'City', sort: true, cell: (s) => s.city || '—' },
    { key: 'zip', header: 'Zip Code', sort: true, cell: (s) => s.zip || '—' },
    { key: 'plannedDeliveryDate', header: 'Planned Date Of Delivery', sort: true, cell: (s) => s.plannedDeliveryDate || '—' },
    { key: 'trackingNumber', header: 'Tracking Number', sort: true, cell: (s) => s.trackingNumber || '—' },
    { key: 'deliveryRef', header: 'Ref Delivery', sort: true, cell: (s) => s.deliveryRef || '—' },
    { key: 'dateDeliveryReceived', header: 'Date Delivery Received', sort: true, cell: (s) => s.dateDeliveryReceived || '—' },
    {
      key: 'statusCode',
      header: 'Status',
      sort: true,
      fit: true,
      cell: (s) => <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[s.statusCode] ?? 'bg-surface-hover text-text-muted'}`}>{statusText(s)}</span>,
    },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <InBanner>
        <Link to={ROUTES.shipmentList} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New Shipment
        </Link>
      </InBanner>
      <DataTable
        mode="client"
        columns={columns}
        rows={rows}
        loading={isLoading}
        error={isError ? error : undefined}
        loadingText="Loading shipments…"
        getRowId={(s) => String(s.id)}
        perPageOptions={[15, 50, 100, -1]}
        searchPlaceholder="Search…"
        searchMatch={(s, q) => {
          const t = q.trim().toLowerCase()
          return !t || s.ref.toLowerCase().includes(t) || (s.customerRef ?? '').toLowerCase().includes(t) || s.thirdPartyName.toLowerCase().includes(t) || s.trackingNumber.toLowerCase().includes(t)
        }}
        exportTitle={title}
        exportData={(list) => ({
          headers: ['Ref.', 'Ref. Customer', 'Third-Party', 'City', 'Zip Code', 'Planned Date Of Delivery', 'Tracking Number', 'Ref Delivery', 'Date Delivery Received', 'Status'],
          rows: list.map((s) => [s.ref, s.customerRef ?? '—', s.thirdPartyName || '—', s.city || '—', s.zip || '—', s.plannedDeliveryDate || '—', s.trackingNumber || '—', s.deliveryRef || '—', s.dateDeliveryReceived || '—', statusText(s)]),
        })}
      />
    </div>
  )
}
