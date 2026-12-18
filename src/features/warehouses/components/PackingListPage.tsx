import { useState } from 'react'
import { Trash2, Eye, LoaderCircle, AlertTriangle } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { usePackingList, useUpdatePackingDeliveryStatus, useDeletePacking, DELIVERY_STATUS_LABEL, type PackingRow } from '../packingList.queries'
import { PackingDetailModal } from './PackingDetailModal'

function StatusSelect({ row }: { row: PackingRow }) {
  const update = useUpdatePackingDeliveryStatus()
  return (
    <div className="flex items-center gap-2">
      <select
        value={row.deliveryStatus}
        disabled={update.isPending}
        onChange={(e) => update.mutate({ packId: row.packId, deliveryStatus: Number(e.target.value) })}
        className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5 disabled:opacity-50"
      >
        {Object.entries(DELIVERY_STATUS_LABEL).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      {update.isPending && <LoaderCircle size={14} className="animate-spin text-text-faint" />}
    </div>
  )
}

// Live delivery/card.php?action=pack_list ("Packing Details"): the search box, the rows per page (15 / 50 / 100 / All), the six columns below and
// "Nothing here yet" when empty. A packing record is made from a shipment, not from this list, so the list has no create control. See
// packingList.queries.ts for the exact SELECT / UPDATE / DELETE this reproduces. The packing_view page has no React page, so "View" opens the
// packers and printable list in a dialog.
export function PackingListPage() {
  const { data: rows, isLoading, isFetching, isError, error, refetch } = usePackingList()
  const deletePacking = useDeletePacking()
  const confirm = useConfirm()
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [openPackId, setOpenPackId] = useState<number | null>(null)
  const openRow = rows?.find((r) => r.packId === openPackId) ?? null

  async function handleDelete(packId: number) {
    if (!(await confirm({ title: 'Delete Packing Record?', message: 'Are you sure you want to delete this packing record?' }))) return
    setDeletingId(packId)
    deletePacking.mutate(packId, { onSettled: () => setDeletingId(null) })
  }

  const columns: DataColumn<PackingRow>[] = [
    { key: 'no', header: 'Sl.No', fit: true, cell: (_r, i) => i + 1 },
    { key: 'ref', header: 'Ref.Id', sort: true },
    { key: 'orderStatus', header: 'Order Status', sort: true, cell: (r) => <span className="inline-flex items-center rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-fg">{r.orderStatus}</span> },
    { key: 'packingDate', header: 'Packing Date', sort: true },
    { key: 'deliveryStatus', header: 'Update Delivery Status', cell: (r) => <StatusSelect row={r} /> },
    {
      key: 'action',
      header: 'Action',
      fit: true,
      cell: (r) => (
        <div className="flex items-center gap-1">
          <button type="button" disabled={deletingId === r.packId} onClick={() => handleDelete(r.packId)} title="Delete" className="p-1.5 rounded-md text-text-faint hover:bg-danger-bg hover:text-danger-fg disabled:opacity-50">
            {deletingId === r.packId ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}
          </button>
          <button type="button" onClick={() => setOpenPackId(r.packId)} title="Packers and printable packing list" className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-brand">
            <Eye size={14} />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {deletePacking.isError && (
        <Card className="!bg-danger-bg border-danger/40 flex items-start gap-3">
          <AlertTriangle size={18} className="text-danger-fg shrink-0 mt-0.5" />
          <p className="text-sm text-danger-fg">{deletePacking.error instanceof Error ? deletePacking.error.message : 'Could not delete this packing record.'}</p>
        </Card>
      )}
      <DataTable
        mode="client"
        columns={columns}
        rows={rows}
        loading={isLoading}
        fetching={isFetching}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        loadingText="Loading packing details…"
        getRowId={(r) => String(r.packId)}
        perPageOptions={[15, 50, 100, -1]}
        searchPlaceholder="Search…"
        searchMatch={(r, q) => {
          const t = q.trim().toLowerCase()
          return !t || r.ref.toLowerCase().includes(t) || r.orderStatus.toLowerCase().includes(t) || r.packingDate.toLowerCase().includes(t)
        }}
        exportTitle="Packing Details"
        exportData={(list) => ({ headers: ['Sl.No', 'Ref.Id', 'Order Status', 'Packing Date'], rows: list.map((r, i) => [String(i + 1), r.ref, r.orderStatus, r.packingDate]) })}
      />
      {openRow && <PackingDetailModal row={openRow} onClose={() => setOpenPackId(null)} />}
    </div>
  )
}
