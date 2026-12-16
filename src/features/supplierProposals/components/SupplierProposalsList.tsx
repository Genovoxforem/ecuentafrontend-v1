import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileBadge, Plus, FileText, CalendarPlus, DollarSign, ListChecks, Search, CalendarDays } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card, ICON_STYLES, TwoValueStatCard, fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { ListPagination } from '../../../shared/components/ListPagination'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { Th, TheadRow, useSortableRows } from '../../../shared/components/table/SortableTh'
import { formatMoney } from '../../../utils/format'
import type { SupplierProposalRange, SupplierProposalRow, SupplierProposalsSummary } from '../supplierProposals.queries'

// The status tabs of supplier_proposal/list.php (acws-list segs): the request's status codes.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Validated', codes: [1] },
  { key: '2', label: 'Signed', codes: [2] },
  { key: '3', label: 'Not signed', codes: [3] },
  { key: '4', label: 'Closed', codes: [4] },
]

type SortKey = 'ref' | 'thirdParty' | 'validationDate' | 'plannedDelivery' | 'amountExcl' | 'amountIncl' | 'author' | 'status'

const COLUMNS: { label: string; key: SortKey }[] = [
  { label: 'Ref.', key: 'ref' },
  { label: 'Third-Party', key: 'thirdParty' },
  { label: 'Validation Date', key: 'validationDate' },
  { label: 'Planned Date Of Delivery', key: 'plannedDelivery' },
  { label: 'Amount (Excl. Tax)', key: 'amountExcl' },
  { label: 'Amount (Inc. Tax)', key: 'amountIncl' },
  { label: 'Author', key: 'author' },
  { label: 'Status', key: 'status' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

function matchesSearch(proposal: SupplierProposalRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  // live supplier_proposal/list.php searches "ref, supplier, note, amount" (14 Dec 2026); the row has no note, so ref / supplier / amounts here
  return [proposal.ref, proposal.vendor, proposal.author, proposal.status, String(proposal.amountExclTax), String(proposal.amountInclTax)].some((field) => field.toLowerCase().includes(q))
}

function sortValue(p: SupplierProposalRow, key: SortKey): string | number {
  switch (key) {
    case 'ref':
      return p.ref
    case 'thirdParty':
      return p.vendor
    case 'validationDate':
      return p.validationIso
    case 'plannedDelivery':
      return p.plannedDeliveryIso
    case 'amountExcl':
      return p.amountExclTax
    case 'amountIncl':
      return p.amountInclTax
    case 'author':
      return p.author
    case 'status':
      return p.status
  }
}

export function SupplierProposalsList({ summary, range, onRangeChange }: { summary: SupplierProposalsSummary; range: SupplierProposalRange; onRangeChange: (range: SupplierProposalRange) => void }) {
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const filteredProposals = useMemo(() => summary.proposals.filter((p) => matchesSearch(p, search) && matchesStatus(STATUS_TABS, status, p.statusCode)), [summary.proposals, search, status])
  const { sorted: sortedProposals, sort, toggleSort } = useSortableRows<SupplierProposalRow, SortKey>(filteredProposals, sortValue)
  const pageProposals = sortedProposals.slice((page - 1) * perPage, page * perPage)

  function handleStatusChange(value: string) {
    setStatus(value)
    setPage(1)
  }

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }

  function handlePerPageChange(value: number) {
    setPerPage(value)
    setPage(1)
  }

  function getExportData() {
    const rows = sortedProposals.map((p) => [
      p.ref,
      p.vendor,
      p.validationDate,
      p.plannedDelivery,
      `${formatMoney(p.amountExclTax)} ZMW`,
      `${formatMoney(p.amountInclTax)} ZMW`,
      p.author,
      p.status,
    ])
    return { headers: COLUMN_LABELS, rows }
  }

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="sticky -top-6 z-10 -mx-6 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-6 py-3 dark:bg-gray-950">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <FileBadge size={20} className="text-brand" /> Vendor Quotation
        </h2>
        <Link to={ROUTES.supplierProposalCreate} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New Supplier Proposal
        </Link>
      </div>

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card className="!p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Total Supplier Proposals</p>
              <p className="text-xl font-bold text-text! mt-1">{summary.totalProposals}</p>
              <p className="text-xs text-text-faint mt-0.5">All supplier proposal records</p>
            </div>
            <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.blue}`}>
              <FileText size={20} />
            </span>
          </Card>
          <Card className="!p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Supplier Proposals This Month</p>
              <p className="text-xl font-bold text-text! mt-1">{summary.proposalsThisMonth}</p>
              <p className="text-xs text-text-faint mt-0.5">Created this month</p>
            </div>
            <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.cyan}`}>
              <CalendarPlus size={20} />
            </span>
          </Card>
          <Card className="!p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">Total Supplier Proposal Amount</p>
              <p className="text-xl font-bold text-text! mt-1">{fmtZMW(summary.totalProposalAmount)}</p>
              <p className="text-xs text-text-faint mt-0.5">Total supplier proposal value</p>
            </div>
            <span className={`shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.green}`}>
              <DollarSign size={20} />
            </span>
          </Card>
          <TwoValueStatCard label="Status Summary" primary={summary.validatedCount} primaryLabel="Validated" secondary={summary.draftCount} secondaryLabel="Draft" icon={ListChecks} color="indigo" />
        </div>

        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-border">
            <StatusTabs tabs={STATUS_TABS} value={status} onChange={handleStatusChange} />
            <select
              value={perPage}
              onChange={(e) => handlePerPageChange(Number(e.target.value))}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="relative w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search ref, supplier, amount…"
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text pl-8 pr-3 py-1.5"
              />
            </div>
            <TableExportButtons title="Vendor Quotation" getExportData={getExportData} />
            <div className="ml-auto flex items-center gap-2 text-sm text-text-muted">
              <CalendarDays size={14} />
              <input
                type="date"
                aria-label="Creation date from"
                title="Creation date from"
                value={range.from}
                max={range.to || undefined}
                onChange={(e) => {
                  onRangeChange({ ...range, from: e.target.value })
                  setPage(1)
                }}
                className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
              />
              <span>to</span>
              <input
                type="date"
                aria-label="Creation date to"
                title="Creation date to"
                value={range.to}
                min={range.from || undefined}
                onChange={(e) => {
                  onRangeChange({ ...range, to: e.target.value })
                  setPage(1)
                }}
                className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
              />
              <button
                type="button"
                onClick={() => {
                  onRangeChange({ from: '', to: '' })
                  handleSearchChange('')
                }}
                className="text-xs font-medium text-brand hover:underline"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-sm">
            <thead className="sticky top-0 z-10">
              <TheadRow>
                {COLUMNS.map((col) => (
                  <Th key={col.key} sortKey={col.key} sort={sort} onSort={toggleSort}>
                    {col.label}
                  </Th>
                ))}
              </TheadRow>
            </thead>
            <tbody>
              {summary.proposals.length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length}>
                    No Data Available In Table
                  </td>
                </tr>
              ) : filteredProposals.length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length}>
                    No supplier proposals match "{search}".
                  </td>
                </tr>
              ) : (
                pageProposals.map((p) => (
                  <tr key={p.id} className="border-b border-border">
                    <td className="px-4 py-3 font-medium">
                      <Link to={ROUTES.supplierProposalDetail.replace(':id', String(p.id))} className="text-brand hover:underline">
                        {p.ref}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-text!">
                      {p.vendorId ? (
                        <Link to={ROUTES.customerDetail.replace(':id', String(p.vendorId))} className="text-brand hover:underline">
                          {p.vendor}
                        </Link>
                      ) : (
                        p.vendor
                      )}
                    </td>
                    <td className="px-4 py-3 text-text-muted whitespace-nowrap">{p.validationDate}</td>
                    <td className="px-4 py-3 text-text-muted whitespace-nowrap">{p.plannedDelivery}</td>
                    <td className="px-4 py-3 text-text! text-right tabular-nums">{formatMoney(p.amountExclTax)} ZMW</td>
                    <td className="px-4 py-3 text-text! text-right tabular-nums">{formatMoney(p.amountInclTax)} ZMW</td>
                    <td className="px-4 py-3 text-text-muted">{p.author}</td>
                    <td className="px-4 py-3 text-text-muted">{p.status}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </Card>
      </div>
      <ListPagination page={page} perPage={perPage} total={filteredProposals.length} onPageChange={setPage} edgeToEdge />
    </div>
  )
}
