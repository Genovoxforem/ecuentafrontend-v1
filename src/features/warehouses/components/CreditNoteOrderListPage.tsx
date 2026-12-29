import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Eye, Search } from 'lucide-react'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { sortPageRows } from '../../../shared/autoSort'
import { ROUTES } from '../../../routes'
import { useReturnCreditNotes, type ReturnCreditRow } from '../returnOrders.data'
import { shortDay } from '../inventoryList.data'

const CONTROL = 'h-[32px] rounded-md border border-input-border bg-input-bg px-3 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

// The live ReturnOrders page, "Credit notes (returns)" (retunorder/card.php?action=list): Search (reference or
// customer) with Apply / Reset, then Reference, Source invoice, Customer, Date, Amount (inc. tax), Status (always
// "Refund" on the live page) and two buttons: the invoice card and the return details. Rows from retunorder/fapi/list.php.
// The live "Return details" view (per-line move back to a warehouse) and the "New credit note" tab are not built here:
// both buttons open the credit note's invoice page.
export function CreditNoteOrderListPage() {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: '', dir: 'asc' })
  const [draft, setDraft] = useState('')
  const [search, setSearch] = useState('')
  const { data, isLoading, isFetching, error, refetch } = useReturnCreditNotes({ page: query.page, limit: query.per, q: search.trim() })

  const columns = useMemo<DataColumn<ReturnCreditRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Reference',
        sort: true,
        cell: (r) => (
          <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">
            {r.ref}
          </Link>
        ),
      },
      { key: 'sourceRef', header: 'Source invoice', sort: true, cell: (r) => r.sourceRef },
      {
        key: 'company',
        header: 'Customer',
        sort: true,
        cell: (r) =>
          r.socid ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="text-brand hover:underline">
              {r.company}
            </Link>
          ) : (
            r.company
          ),
      },
      { key: 'date', header: 'Date', sort: true, cell: (r) => shortDay(r.date) },
      { key: 'totalTtc', header: 'Amount (inc. tax)', sort: true, num: true, cell: (r) => money(r.totalTtc) },
      { key: 'status', header: 'Status', fit: true, cell: () => <span className="rounded bg-sky-500/15 px-2 py-0.5 text-xs font-medium text-sky-600">Refund</span> },
      {
        key: 'actions',
        header: '',
        fit: true,
        cell: (r) => (
          <span className="flex gap-1">
            <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} title="Open the invoice card" className="rounded-md border border-border p-1.5 text-brand hover:bg-surface-hover">
              <ExternalLink size={14} />
            </Link>
            <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} title="Return details" className="rounded-md border border-border p-1.5 text-brand hover:bg-surface-hover">
              <Eye size={14} />
            </Link>
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <h2 className="text-base font-semibold text-text!">Credit notes (returns)</h2>
      <form
        role="search"
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(draft)
          setQuery((q) => ({ ...q, page: 1 }))
        }}
      >
        <label className="flex w-80 flex-col gap-1 text-xs text-text-muted">
          Search
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Reference or customer…" className={CONTROL} />
        </label>
        <button type="submit" className="inline-flex h-[32px] items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover">
          <Search size={14} /> Apply
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft('')
            setSearch('')
            setQuery((q) => ({ ...q, page: 1 }))
          }}
          className="inline-flex h-[32px] items-center rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover"
        >
          Reset
        </button>
      </form>
      <DataTable
        mode="server"
        columns={columns}
        rows={isLoading ? undefined : sortPageRows(data?.rows, query.sort, query.dir)}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined}
        perPageOptions={[10, 25, 50, 100]}
        emptyTitle="No credit notes yet."
      />
    </div>
  )
}
