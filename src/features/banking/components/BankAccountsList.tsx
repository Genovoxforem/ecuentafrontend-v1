import { useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { Link } from 'react-router-dom'
import { Landmark, Filter, AlertTriangle } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney } from '../../../utils/format'
import { useBankAccountsDetailedList, type BankAccountStatusFilter } from '../banking.queries'
import type { BankAccountListRow } from '../bankAccountsList.types'
import { ROUTES } from '../../../routes'
import { LegacyErrorCard } from '../../products/components/LegacyReportStates'

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]
const STATUS_OPTIONS: { value: BankAccountStatusFilter; label: string }[] = [
  { value: 'opened', label: 'Opened' },
  { value: 'closed', label: 'Closed' },
  { value: 'all', label: 'All' },
]

function reconcileText(a: BankAccountListRow): string {
  return a.toReconcile.kind === 'count' ? String(a.toReconcile.count) : a.toReconcile.text
}

function matchesSearch(a: BankAccountListRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [a.ref, a.label, a.type, a.number, a.accountingAccount, a.journal, a.statusLabel, a.balanceText].some((field) => field.toLowerCase().includes(q))
}

// Bank Management Details (compta/bank/list.php) — shown under both Banking and General Ledger
// > Setup > Bank accounts, since the backend has one page for both. Every cell is what that page
// prints; its own default is to list open accounts only, and the filter button changes that. The table is the shared DataTable, with the page's
// "Total" row under it (the sum of the balances listed).
export function BankAccountsList() {
  const [status, setStatus] = useState<BankAccountStatusFilter>('opened')
  const [showFilter, setShowFilter] = useState(false)
  const filterBtnRef = useRef<HTMLButtonElement>(null)
  const { data: accounts, isLoading, isError, error, refetch } = useBankAccountsDetailedList(status)

  const entriesLink = (id: string) => `${ROUTES.bankingEntries}?account=${id}`

  const columns = useMemo<DataColumn<BankAccountListRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Bank Accounts',
        sort: true,
        value: (a) => a.ref,
        cell: (a) => (
          <Link to={ROUTES.bankingAccountDetail.replace(':id', a.id)} className="flex items-center gap-1.5 whitespace-nowrap text-brand hover:underline">
            <Landmark size={13} className="shrink-0" /> {a.ref}
          </Link>
        ),
      },
      { key: 'label', header: 'Label', sort: true, value: (a) => a.label },
      { key: 'type', header: 'Type', sort: true, value: (a) => a.type, cell: (a) => a.type || '—' },
      { key: 'number', header: 'Number', sort: true, value: (a) => a.number, cell: (a) => a.number || '—' },
      { key: 'accountingAccount', header: 'Accounting Account', sort: true, value: (a) => a.accountingAccount, cell: (a) => a.accountingAccount || '—' },
      { key: 'journal', header: 'Accounting Code Journal', sort: true, value: (a) => a.journal, cell: (a) => a.journal || '—' },
      {
        key: 'reconcile',
        header: 'Entries To Reconcile',
        sort: true,
        value: (a) => (a.toReconcile.kind === 'count' ? a.toReconcile.count : -1),
        cell: (a) =>
          a.toReconcile.kind === 'count' ? (
            <span className="inline-flex items-center gap-1.5">
              <Link to={entriesLink(a.id)} title="Entries to reconcile" className="inline-block rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg hover:opacity-80">
                {a.toReconcile.count}
              </Link>
              {a.toReconcile.late > 0 && (
                <span title="Late" className="inline-flex items-center gap-1 rounded-full bg-danger-bg px-2 py-0.5 text-xs font-medium text-danger-fg">
                  <AlertTriangle size={11} /> {a.toReconcile.late}
                </span>
              )}
            </span>
          ) : (
            <span className="text-text-muted">{a.toReconcile.text || '—'}</span>
          ),
      },
      {
        key: 'status',
        header: 'Status',
        sort: true,
        fit: true,
        value: (a) => a.statusLabel,
        cell: (a) => <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${a.open ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{a.statusLabel}</span>,
      },
      {
        key: 'balance',
        header: 'Balance',
        num: true,
        sort: true,
        value: (a) => a.balance,
        cell: (a) => (
          <Link to={entriesLink(a.id)} className={`whitespace-nowrap hover:underline ${a.balance < 0 ? 'text-danger' : 'text-brand'}`}>
            {a.balanceText}
          </Link>
        ),
      },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <InBanner>
        <div className="relative flex items-center gap-2">
          <button
            ref={filterBtnRef}
            type="button"
            aria-label="Filter"
            aria-expanded={showFilter}
            onClick={() => setShowFilter((v) => !v)}
            className={`flex items-center justify-center w-9 h-9 rounded-lg border text-text-muted hover:bg-surface-hover ${status !== 'opened' ? 'border-brand text-brand' : 'border-input-border'}`}
          >
            <Filter size={14} />
          </button>
          {showFilter && filterBtnRef.current && createPortal(
            <div
              className="fixed z-[80] w-56 rounded-lg border border-border bg-surface p-3 shadow-xl"
              style={{ top: filterBtnRef.current.getBoundingClientRect().bottom + 8, right: window.innerWidth - filterBtnRef.current.getBoundingClientRect().right }}
            >
              <label className="block text-xs text-text-faint mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BankAccountStatusFilter)}
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>,
            document.body,
          )}
        </div>
      </InBanner>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        {isError && <LegacyErrorCard title="Couldn't load bank accounts" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
        <DataTable
          mode="client"
          columns={columns}
          rows={isLoading ? undefined : (accounts ?? [])}
          loading={isLoading}
          initialQuery={{ per: PAGE_SIZE_OPTIONS[0] }}
          perPageOptions={PAGE_SIZE_OPTIONS}
          searchPlaceholder="Search..."
          searchMatch={matchesSearch}
          getRowId={(a) => a.id}
          emptyTitle={`No ${status === 'all' ? '' : `${status === 'opened' ? 'open' : 'closed'} `}bank accounts found.`}
          exportTitle="Bank Accounts"
          exportData={(list) => ({
            headers: ['Bank Accounts', 'Label', 'Type', 'Number', 'Accounting Account', 'Accounting Code Journal', 'Entries To Reconcile', 'Status', 'Balance'],
            rows: list.map((a) => [a.ref, a.label, a.type, a.number, a.accountingAccount, a.journal, reconcileText(a), a.statusLabel, a.balanceText]),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border font-semibold">
              <td colSpan={columns.length - 1} className="px-4 py-2.5">
                Total
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(list.reduce((sum, a) => sum + a.balance, 0))}</td>
            </tr>
          )}
        />
      </div>
    </div>
  )
}
