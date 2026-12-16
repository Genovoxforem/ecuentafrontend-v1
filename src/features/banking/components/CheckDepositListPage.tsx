import { useMemo, useState } from 'react'
import { ListChecks } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useCheckDeposits, type DepositRow } from '../checkDeposits.data'

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const PER_PAGE = [15, 25, 50, 100]

// The live Check Deposits list (compta/paiement/cheque/list.php): Ref., Creation date, Account, NbOfCheques, Amount, Status; filters Search By Ref, Search By
// Date (month and year), the bank account, Search By Amount. The year choices are the live list's (this year + 5 down to this year - 20). The rows come from the
// JSON (checkDeposits.data.ts); the filters are asked of the server.
export function CheckDepositListPage() {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: '', dir: 'asc' })
  const [account, setAccount] = useState('')
  const [amount, setAmount] = useState('')
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const { data, isLoading, isFetching, error, refetch } = useCheckDeposits({ page: query.page, limit: query.per, search: query.q.trim(), account, amount: amount.trim(), month: month.trim(), year })

  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: 26 }, (_, i) => String(thisYear + 5 - i))
  const columns = useMemo<DataColumn<DepositRow>[]>(
    () => [
      { key: 'ref', header: 'Ref.', cell: (r) => r.ref },
      { key: 'date', header: 'Creation Date', cell: (r) => r.date },
      { key: 'account', header: 'Account', cell: (r) => r.account },
      { key: 'checks', header: 'NbOfCheques', num: true, cell: (r) => r.checks },
      { key: 'amount', header: 'Amount', num: true, cell: (r) => r.amount },
      { key: 'status', header: 'Status', num: true, cell: (r) => r.status },
    ],
    [],
  )
  const reset = (patch: Partial<DataTableQuery> = {}) => setQuery((q) => ({ ...q, page: 1, ...patch }))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <ListChecks size={20} className="text-brand" /> Check Deposits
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
        perPageOptions={PER_PAGE}
        searchPlaceholder="Search By Ref"
        emptyTitle="None"
        canClear={Boolean(account || amount || month || year)}
        onClear={() => {
          setAccount('')
          setAmount('')
          setMonth('')
          setYear('')
        }}
        filters={
          <>
            <input aria-label="Month" inputMode="numeric" maxLength={2} value={month} onChange={(e) => { setMonth(e.target.value.replace(/\D/g, '')); reset() }} placeholder="Search By Date" className={`${CONTROL} w-36`} />
            <select aria-label="Year" value={year} onChange={(e) => { setYear(e.target.value); reset() }} className={`${CONTROL} w-24`}>
              <option value="" />
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select aria-label="Bank account" value={account} onChange={(e) => { setAccount(e.target.value); reset() }} className={`${CONTROL} w-56`}>
              <option value="">Select A Bank Account</option>
              {(data?.accounts ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <input aria-label="Amount" value={amount} onChange={(e) => { setAmount(e.target.value); reset() }} placeholder="Search By Amount" className={`${CONTROL} w-44`} />
          </>
        }
        exportTitle="Check Deposits"
        exportData={(list) => ({ headers: ['Ref.', 'Creation Date', 'Account', 'NbOfCheques', 'Amount', 'Status'], rows: list.map((r) => [r.ref, r.date, r.account, r.checks, r.amount, r.status]) })}
      />
    </div>
  )
}
