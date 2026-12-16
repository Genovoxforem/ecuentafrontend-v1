import { useMemo, useState } from 'react'
import { HandCoins } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useLoanRows, type LoanListRow } from '../loans.data'

// The live Loans page (loan/list.php on newecuenta): Ref., Label, Third Party, Receipt, Project, principal, Start date, Valid Date, Status, with a search and
// rows per page. The rows come from loan/fapi/loans.php (loans.data.ts); with no loan the page shows the empty state.
export function LoanList() {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 15, q: '', sort: '', dir: 'asc' })
  const { data, isLoading, isFetching, error, refetch } = useLoanRows({ page: query.page, limit: query.per, search: query.q.trim() })

  const columns = useMemo<DataColumn<LoanListRow>[]>(
    () => [
      { key: 'ref', header: 'Ref.', cell: (l) => l.ref },
      { key: 'label', header: 'Label', cell: (l) => l.label },
      { key: 'thirdParty', header: 'Third Party', cell: (l) => l.thirdParty },
      { key: 'receipt', header: 'Receipt', cell: (l) => l.receipt },
      { key: 'project', header: 'Project', cell: (l) => l.project },
      { key: 'principal', header: 'principal', num: true, cell: (l) => l.principal },
      { key: 'start', header: 'Start date', cell: (l) => l.start },
      { key: 'valid', header: 'Valid Date', cell: (l) => l.valid },
      { key: 'status', header: 'Status', num: true, cell: (l) => l.status },
    ],
    [],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <HandCoins size={20} className="text-brand" /> Loans
      </h2>
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : data?.rows}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
        perPageOptions={[15, 25, 50, 100]}
        searchPlaceholder="Search..."
        exportTitle="Loans"
        exportData={(list) => ({ headers: ['Ref.', 'Label', 'Third Party', 'Receipt', 'Project', 'principal', 'Start date', 'Valid Date', 'Status'], rows: list.map((l) => [l.ref, l.label, l.thirdParty, l.receipt, l.project, l.principal, l.start, l.valid, l.status]) })}
      />
    </div>
  )
}
