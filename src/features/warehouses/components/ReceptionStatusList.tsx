import { Link } from 'react-router-dom'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { ROUTES } from '../../../routes'
import { useReceptionList, type ReceptionListRow } from '../receptionList.queries'

// reception/list.php (List of receptions, and its Draft / Validated / Processed variants through ?viewstatut). The live list has the search box, the rows
// per page (15 / 50 / 100 / All) and these eight columns, and says "Nothing here yet" when empty. See receptionList.queries.ts for the data.
export function ReceptionStatusList({ title = 'List Of Receptions', statusFilter }: { title?: string; statusFilter?: number }) {
  const { data, isLoading, isFetching, error, refetch } = useReceptionList(statusFilter)

  const columns: DataColumn<ReceptionListRow>[] = [
    { key: 'ref', header: 'Ref.', sort: true },
    { key: 'refVendor', header: 'Ref. Vendor', sort: true, cell: (r) => r.refVendor || '—' },
    {
      key: 'thirdPartyName',
      header: 'Third-Party',
      sort: true,
      cell: (r) =>
        r.socid ? (
          <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="text-brand hover:underline">
            {r.thirdPartyName || '—'}
          </Link>
        ) : (
          r.thirdPartyName || '—'
        ),
    },
    { key: 'city', header: 'City', sort: true, cell: (r) => r.city || '—' },
    { key: 'zip', header: 'Zip Code', sort: true, cell: (r) => r.zip || '—' },
    { key: 'plannedDeliveryDate', header: 'Planned Date Of Delivery', sort: true, cell: (r) => r.plannedDeliveryDate || '—' },
    { key: 'status', header: 'Status', sort: true },
    { key: 'billed', header: 'Billed', sort: true },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DataTable
        mode="client"
        columns={columns}
        rows={data}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        loadingText="Loading receptions…"
        getRowId={(r) => String(r.id)}
        perPageOptions={[15, 50, 100, -1]}
        searchPlaceholder="Search…"
        searchMatch={(r, q) => {
          const t = q.trim().toLowerCase()
          return !t || r.ref.toLowerCase().includes(t) || r.thirdPartyName.toLowerCase().includes(t) || r.refVendor.toLowerCase().includes(t)
        }}
        exportTitle={title}
        exportData={(rows) => ({
          headers: ['Ref.', 'Ref. Vendor', 'Third-Party', 'City', 'Zip Code', 'Planned Date Of Delivery', 'Status', 'Billed'],
          rows: rows.map((r) => [r.ref, r.refVendor || '—', r.thirdPartyName || '—', r.city || '—', r.zip || '—', r.plannedDeliveryDate || '—', r.status, r.billed]),
        })}
      />
    </div>
  )
}
