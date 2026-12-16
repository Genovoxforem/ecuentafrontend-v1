import { ClipboardList } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney } from '../../../utils/format'
import { useWithdrawalReceipts, type WithdrawalReceipt } from '../withdrawalReceipts.data'

const COLUMNS: DataColumn<WithdrawalReceipt>[] = [
  { key: 'ref', header: 'Withdrawal Receipts', sort: true, value: (r) => r.ref, cell: (r) => r.ref },
  { key: 'date', header: 'Date', sort: true, value: (r) => r.date ?? '', cell: (r) => r.date ?? '' },
  { key: 'amount', header: 'Amount', sort: true, num: true, value: (r) => formatMoney(r.amount), cell: (r) => formatMoney(r.amount) },
  { key: 'status', header: 'Status', sort: true, value: (r) => r.status_label, cell: (r) => r.status_label },
]

// The classic compta/prelevement/bons.php: the direct debit withdrawal receipts. The classic page has no filter fields.
export function WithdrawalReceiptsView() {
  const q = useWithdrawalReceipts()

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <ClipboardList size={20} className="text-brand" /> Withdrawal Receipts
      </h2>

      <DataTable
        mode="client"
        columns={COLUMNS}
        rows={q.data}
        loading={q.isLoading}
        error={q.error}
        onRetry={() => void q.refetch()}
        initialQuery={{ per: 15 }}
        perPageOptions={[15, 25, 50, 100]}
        searchPlaceholder="Search..."
        exportTitle="Withdrawal Receipts"
        exportData={() => ({
          headers: COLUMNS.map((c) => c.header as string),
          rows: (q.data ?? []).map((r) => [r.ref, r.date ?? '', formatMoney(r.amount), r.status_label]),
        })}
      />
    </div>
  )
}
