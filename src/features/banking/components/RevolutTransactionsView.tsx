import { Banknote } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { useRevolutTransactions } from '../revolutTransactions.data'

// The classic Revolut Transaction Details table (custom/revolut/revolutindex.php): Transaction Id, Type, Status, completed_at, Amount, Currency.
type TransactionRow = string[]
const HEADERS = ['Transaction Id', 'Type', 'Status', 'completed_at', 'Amount', 'Currency']
const COLUMNS: DataColumn<TransactionRow>[] = HEADERS.map((header, i) => ({
  key: `c${i}`,
  header,
  sort: true,
  num: header === 'Amount',
  value: (r: TransactionRow) => r[i] ?? '',
  cell: (r: TransactionRow) => r[i] ?? '',
}))

export function RevolutTransactionsView() {
  const q = useRevolutTransactions()

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <Banknote size={20} className="text-brand" /> Revolut Transaction Details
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
        emptyTitle="None"
        exportTitle="Revolut Transaction Details"
        exportData={() => ({ headers: HEADERS, rows: q.data ?? [] })}
      />
    </div>
  )
}
