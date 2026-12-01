import { Fragment, useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { User, FileText, Check, TriangleAlert, Search, CreditCard, X, LoaderCircle, QrCode } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card, ICON_STYLES, fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { DateRangeButton, useDateRange } from '../../../shared/components/DateRangeFilter'
import { Th, TheadRow, type SortState } from '../../../shared/components/table/SortableTh'
import { formatMoney } from '../../../utils/format'
import { Avatar } from '../../../shared/components/Avatar'
import { ZraQrDialog } from './ZraQrDialog'
import { fetchInvoicesForExport, useInvoiceCardTotals, useInvoiceClientCount, useInvoicesPage, useInvoicesSummary, useMarkInvoicePaid, useRecordInvoicePayment, type InvoiceRow } from '../invoices.queries'
import { filterInvoiceRows, type InvoiceDueDateFilter, type InvoiceStatusFilter, type InvoiceZraFilter } from '../invoiceListFilters'

type SortKey = 'ref' | 'invoiceNo' | 'invoiceDate' | 'thirdParty' | 'city' | 'paymentType' | 'amountInclTax' | 'author' | 'status' | 'zraStatus'

// "Actions" (Mark Paid / Pay…) has no underlying sortable field — its header
// is intentionally left out of COLUMNS/SortKey and rendered as a plain,
// non-clickable <Th> instead (see thead below), matching every other
// icon/action-only column across the app.
const COLUMNS: { label: string; key: SortKey }[] = [
  { label: 'Ref', key: 'ref' },
  { label: 'Invoice No', key: 'invoiceNo' },
  { label: 'Invoice Date', key: 'invoiceDate' },
  { label: 'Third-Party', key: 'thirdParty' },
  { label: 'City', key: 'city' },
  { label: 'Payment Type', key: 'paymentType' },
  { label: 'Amount (Incl. Tax)', key: 'amountInclTax' },
  { label: 'Author', key: 'author' },
  { label: 'Status', key: 'status' },
  { label: 'Zra Status', key: 'zraStatus' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

// The server sorts: these are the sort names of compta/facture/fapi/list.php for each column.
const SERVER_SORT: Record<SortKey, string> = {
  ref: 'ref',
  invoiceNo: 'invoice_no',
  invoiceDate: 'date',
  thirdParty: 'thirdparty',
  city: 'city',
  paymentType: 'payment_type',
  amountInclTax: 'total_ttc',
  author: 'author',
  status: 'status',
  zraStatus: 'zra',
}

function RecordPaymentForm({ row, onClose }: { row: InvoiceRow; onClose: () => void }) {
  const recordPayment = useRecordInvoicePayment()
  const [amount, setAmount] = useState(row.amountInclTax)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit() {
    setError('')
    if (amount <= 0) {
      setError('Amount must be greater than zero.')
      return
    }
    try {
      await recordPayment.mutateAsync({ invoiceId: row.id, amount, note })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment')
    }
  }

  return (
    <Card className="border-brand/40 mb-3">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-text!">Record Payment — {row.ref}</h3>
        <button type="button" onClick={onClose} className="p-1 rounded-md text-text-faint hover:bg-surface-hover">
          <X size={16} />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-text">Amount</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="text-sm rounded-md border border-input-border bg-input-bg text-text px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-text">Note</span>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="text-sm rounded-md border border-input-border bg-input-bg text-text px-3 py-2" />
        </label>
      </div>
      {error && <p className="text-sm text-danger mt-2">{error}</p>}
      <div className="flex justify-end mt-3">
        <button
          type="button"
          disabled={recordPayment.isPending}
          onClick={handleSubmit}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {recordPayment.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Submit payment
        </button>
      </div>
    </Card>
  )
}

// Two-letter initials badge, in the colour the classic list gives this third party.
function InitialsBadge({ name, color }: { name: string; color: string }) {
  const parts = name.split(' ').filter(Boolean)
  const initials = ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?'
  return (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: color || '#397db9' }}>
      {initials}
    </span>
  )
}

function RowActions({ row, payingRef, onTogglePay }: { row: InvoiceRow; payingRef: string | null; onTogglePay: (ref: string | null) => void }) {
  const markPaid = useMarkInvoicePaid()
  if (!row.canRecordPayment) return <span className="text-text-faint">-</span>
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={markPaid.isPending}
        onClick={() => markPaid.mutate(row.id)}
        className="flex items-center gap-1 text-xs font-medium text-success hover:underline disabled:opacity-60"
      >
        <Check size={12} /> Mark Paid
      </button>
      <button
        type="button"
        onClick={() => onTogglePay(payingRef === row.ref ? null : row.ref)}
        className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
      >
        <CreditCard size={12} /> Pay…
      </button>
    </div>
  )
}

const STATUS_TABS: { label: string; value: InvoiceStatusFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Draft', value: 'draft' },
  { label: 'Validated', value: 'validated' },
  { label: 'Paid', value: 'paid' },
  { label: 'Unpaid', value: 'unpaid' },
  { label: 'Abandoned', value: 'abandoned' },
]

function statusTabForCode(status: number | undefined): InvoiceStatusFilter {
  if (status === 0) return 'draft'
  if (status === 1) return 'validated'
  if (status === 2) return 'paid'
  if (status === 3) return 'abandoned'
  return 'all'
}

function invoiceSortValue(row: InvoiceRow, key: SortKey): string | number {
  switch (key) {
    case 'ref': return row.ref
    case 'invoiceNo': return row.invoiceNo
    case 'invoiceDate': return row.invoiceDate
    case 'thirdParty': return row.thirdParty
    case 'city': return row.city
    case 'paymentType': return row.paymentType
    case 'amountInclTax': return row.amountInclTax
    case 'author': return row.author
    case 'status': return row.statusLabel || row.status
    case 'zraStatus': return row.zraStatus
  }
}

function sortInvoiceRows(rows: InvoiceRow[], sort: SortState<SortKey>): InvoiceRow[] {
  const key = sort.key
  if (!key) return rows
  return [...rows].sort((a, b) => {
    const left = invoiceSortValue(a, key)
    const right = invoiceSortValue(b, key)
    const compared = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' })
    return sort.dir === 'asc' ? compared : -compared
  })
}

// `statusFilter` narrows the list to one Dolibarr invoice status (the classic page's
// list.php?search_status=N): the Abandoned Invoices page is this same list with 3.
// The summary cards stay overall figures, as on the classic page.
export function InvoicesList({ statusFilter }: { statusFilter?: number }) {
  // Invoices / Paid / Unpaid come from the summary endpoint, Clients from compta/facture/fapi/summary.php; the table is read one page at a time.
  const totals = useInvoiceCardTotals().data
  const clients = useInvoiceClientCount().data
  const [payingRef, setPayingRef] = useState<string | null>(null)
  const [qrRow, setQrRow] = useState<InvoiceRow | null>(null)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const dateRange = useDateRange()
  const [invoiceDateFrom, setInvoiceDateFrom] = useState('')
  const [invoiceDateTo, setInvoiceDateTo] = useState('')
  const [zraFilter, setZraFilter] = useState<InvoiceZraFilter>('all')
  const [dueDateFilter, setDueDateFilter] = useState<InvoiceDueDateFilter>('all')
  const [sort, setSort] = useState<SortState<SortKey>>({ key: null, dir: 'asc' })
  const [searchParams, setSearchParams] = useSearchParams()
  // Real customer-scoping filter — InvoiceRow.socid is a real plain field
  // straight off the JSON API (see invoices.queries.ts), no parsing needed.
  // Lets a customer's own Related Items tab ("View all" on Invoices) link
  // here instead of the legacy backend's own filtered list.php.
  const customerIdParam = searchParams.get('customerId')
  const customerId = customerIdParam ? Number(customerIdParam) : null
  // ?status=N — the classic list.php?search_status=N links (the dashboard's
  // "unpaid invoices" row is status 1: validated, not paid yet).
  const statusParam = searchParams.get('status')
  const urlStatus = statusParam !== null && /^[0-3]$/.test(statusParam) ? Number(statusParam) : undefined
  const activeStatus = statusFilter ?? urlStatus
  const requestedStatusTab = STATUS_TABS.find((tab) => tab.value === searchParams.get('invoiceTab'))?.value
  const selectedStatus = statusFilter !== undefined ? statusTabForCode(statusFilter) : requestedStatusTab ?? statusTabForCode(urlStatus)
  const dateFrom = invoiceDateFrom || dateRange.iso?.from || ''
  const dateTo = invoiceDateTo || dateRange.iso?.to || ''

  const filter = {
    search: deferredSearch,
    status: activeStatus,
    socid: customerId ?? undefined,
    sort: sort.key ? SERVER_SORT[sort.key] : undefined,
    direction: sort.dir,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  }
  const filterState = useMemo(
    () => ({
      status: selectedStatus,
      zra: zraFilter,
      dueDate: dueDateFilter,
      dateFrom,
      dateTo,
      search: deferredSearch,
      customerId,
    }),
    [selectedStatus, zraFilter, dueDateFilter, dateFrom, dateTo, deferredSearch, customerId],
  )
  const hasClientFilters = Boolean(
    selectedStatus !== 'all' ||
      zraFilter !== 'all' ||
      dueDateFilter !== 'all' ||
      dateFrom ||
      dateTo ||
      deferredSearch.trim() ||
      customerId ||
      activeStatus !== undefined,
  )
  const listQuery = useInvoicesPage({ ...filter, page, perPage }, !hasClientFilters)
  const allInvoicesQuery = useInvoicesSummary(hasClientFilters)
  const filteredRows = useMemo(
    () => filterInvoiceRows(allInvoicesQuery.data?.rows ?? [], filterState),
    [allInvoicesQuery.data?.rows, filterState],
  )
  const sortedFilteredRows = useMemo(() => sortInvoiceRows(filteredRows, sort), [filteredRows, sort])
  const listPage = listQuery.page
  const pageRows = hasClientFilters ? sortedFilteredRows.slice((page - 1) * perPage, page * perPage) : listPage?.rows ?? []
  const total = hasClientFilters ? sortedFilteredRows.length : listPage?.total ?? 0
  const isError = hasClientFilters ? allInvoicesQuery.isError : listQuery.isError
  const isListLoading = hasClientFilters ? allInvoicesQuery.isLoading : listQuery.isLoading
  const error = hasClientFilters ? allInvoicesQuery.error : listQuery.error
  const isFetching = hasClientFilters ? allInvoicesQuery.isFetching : listQuery.isFetching
  const refetch = hasClientFilters ? allInvoicesQuery.refetch : listQuery.refetch
  const payingRow = pageRows.find((r) => r.ref === payingRef)
  const customerName = customerId ? pageRows[0]?.thirdParty : null
  const hasClearableFilters = Boolean(
    search.trim() ||
      searchParams.has('invoiceTab') ||
      urlStatus !== undefined ||
      zraFilter !== 'all' ||
      dueDateFilter !== 'all' ||
      dateRange.key ||
      invoiceDateFrom ||
      invoiceDateTo,
  )

  function toggleSort(key: SortKey) {
    setSort((cur) => (cur.key === key ? { key, dir: cur.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))
    setPage(1)
  }

  useEffect(() => {
    setPage(1)
  }, [dateRange.key, dateRange.customFrom, dateRange.customTo, invoiceDateFrom, invoiceDateTo, customerId, activeStatus, selectedStatus, zraFilter, dueDateFilter, deferredSearch])

  useEffect(() => {
    if (dateRange.key) {
      setInvoiceDateFrom('')
      setInvoiceDateTo('')
    }
  }, [dateRange.key])

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }

  function selectStatus(tab: InvoiceStatusFilter) {
    const next = new URLSearchParams(searchParams)
    next.delete('status')
    if (tab === 'all') next.delete('invoiceTab')
    else next.set('invoiceTab', tab)
    setSearchParams(next)
    setPage(1)
  }

  function clearFilters() {
    setSearch('')
    setZraFilter('all')
    setDueDateFilter('all')
    setInvoiceDateFrom('')
    setInvoiceDateTo('')
    dateRange.clear()
    const next = new URLSearchParams(searchParams)
    next.delete('status')
    next.delete('invoiceTab')
    setSearchParams(next)
    setPage(1)
  }

  function handlePerPageChange(value: number) {
    setPerPage(value)
    setPage(1)
  }

  // The export buttons take the whole filtered list, read page by page when they are pressed.
  async function getExportData() {
    const source = hasClientFilters
      ? allInvoicesQuery.data?.rows ?? await fetchInvoicesForExport({ search: '' })
      : await fetchInvoicesForExport(filter)
    const all = hasClientFilters ? sortInvoiceRows(filterInvoiceRows(source, filterState), sort) : source
    const headers = [...COLUMN_LABELS.slice(0, 3), 'Due Date', ...COLUMN_LABELS.slice(3)]
    const rows = all.map((r) => [
      r.ref,
      r.invoiceNo,
      r.invoiceDateLabel || r.invoiceDate,
      r.dueDate,
      r.thirdParty,
      r.city,
      r.paymentType,
      `${formatMoney(r.amountInclTax)} ZMW`,
      r.author,
      r.statusLabel || r.status,
      r.zraStatus,
    ])
    return { headers, rows }
  }

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      {/* In the blue-metal theme the page banner carries this title and both buttons (PageBanner's BANNER_ACTIONS). */}
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        {customerId && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm">
            <span className="text-text!">
              Showing only invoices for <span className="font-semibold">{customerName ?? `customer #${customerId}`}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete('customerId')
                setSearchParams(next)
              }}
              className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <X size={12} /> Clear filter
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card className="invoice-summary-card !p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="invoice-summary-label text-xs font-semibold text-text-muted uppercase tracking-wide">Clients</p>
              <p className="invoice-summary-value text-xl font-bold text-text! mt-1">{clients ?? '-'}</p>
              <p className="invoice-summary-caption text-xs text-text-faint mt-0.5">Customer records</p>
            </div>
            <span className={`invoice-summary-icon shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.blue}`}>
              <User size={20} />
            </span>
          </Card>
          <Card className="invoice-summary-card !p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="invoice-summary-label text-xs font-semibold text-text-muted uppercase tracking-wide">Invoices</p>
              <p className="invoice-summary-value text-xl font-bold text-text! mt-1">{totals?.invoices ?? '-'}</p>
              <p className="invoice-summary-caption text-xs text-text-faint mt-0.5">Sales invoices</p>
            </div>
            <span className={`invoice-summary-icon shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.cyan}`}>
              <FileText size={20} />
            </span>
          </Card>
          <Card className="invoice-summary-card !p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="invoice-summary-label text-xs font-semibold text-text-muted uppercase tracking-wide">Paid</p>
              <p className="invoice-summary-value text-xl font-bold text-text! mt-1">{totals ? fmtZMW(totals.paidAmount) : '-'}</p>
              <p className="invoice-summary-caption text-xs text-text-faint mt-0.5">Collected amount</p>
            </div>
            <span className={`invoice-summary-icon shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.green}`}>
              <Check size={20} />
            </span>
          </Card>
          <Card className="invoice-summary-card !p-3 !flex-row items-center justify-between gap-3">
            <div>
              <p className="invoice-summary-label text-xs font-semibold text-text-muted uppercase tracking-wide">Unpaid</p>
              <p className="invoice-summary-value text-xl font-bold text-text! mt-1">{totals ? fmtZMW(totals.unpaidAmount) : '-'}</p>
              <p className="invoice-summary-caption text-xs text-text-faint mt-0.5">Outstanding amount</p>
            </div>
            <span className={`invoice-summary-icon shrink-0 w-10 h-10 rounded-lg flex items-center justify-center ${ICON_STYLES.rose}`}>
              <TriangleAlert size={20} />
            </span>
          </Card>
        </div>

        {payingRow && <RecordPaymentForm row={payingRow} onClose={() => setPayingRef(null)} />}

        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          {statusFilter === undefined && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2" role="group" aria-label="Invoice status filters">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={selectedStatus === tab.value}
                  onClick={() => selectStatus(tab.value)}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
                    selectedStatus === tab.value ? 'border-brand bg-brand text-white' : 'border-transparent text-text-muted hover:bg-surface-hover'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 p-4 pb-2">
            <select
              aria-label="Rows per page"
              value={perPage}
              onChange={(e) => handlePerPageChange(Number(e.target.value))}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
            <select
              aria-label="ZRA status filter"
              value={zraFilter}
              onChange={(e) => setZraFilter(e.target.value as InvoiceZraFilter)}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              <option value="all">ZRA: all</option>
              <option value="succeeded">ZRA: succeeded</option>
              <option value="error">ZRA: error</option>
              <option value="not_uploaded">ZRA: not uploaded</option>
            </select>
            <select
              aria-label="Due date filter"
              value={dueDateFilter}
              onChange={(e) => setDueDateFilter(e.target.value as InvoiceDueDateFilter)}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              <option value="all">All due dates</option>
              <option value="overdue">Overdue</option>
              <option value="today">Due today</option>
              <option value="next_7_days">Due in 7 days</option>
              <option value="next_30_days">Due in 30 days</option>
              <option value="no_due_date">No due date</option>
            </select>
            <TableExportButtons title="Sales Invoices" getExportData={getExportData} />
            {isFetching && <span className="text-xs text-text-faint">Updating…</span>}
          </div>
          <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 pb-4">
            <div className="relative min-w-[220px] flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search ref, customer, invoice no, amount..."
                aria-label="Search sales invoices"
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text pl-8 pr-3 py-1.5"
              />
            </div>
            <label className="flex flex-col gap-1 text-xs text-text-muted">
              Invoice date from
              <input
                type="date"
                aria-label="Invoice date from"
                value={invoiceDateFrom}
                onChange={(e) => {
                  dateRange.clear()
                  setInvoiceDateFrom(e.target.value)
                }}
                className="rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-text-muted">
              Invoice date to
              <input
                type="date"
                aria-label="Invoice date to"
                value={invoiceDateTo}
                onChange={(e) => {
                  dateRange.clear()
                  setInvoiceDateTo(e.target.value)
                }}
                className="rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text"
              />
            </label>
            <DateRangeButton state={dateRange} className="" />
            <button
              type="button"
              onClick={clearFilters}
              disabled={!hasClearableFilters}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover disabled:opacity-50"
            >
              <X size={14} /> Clear
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <TheadRow>
                  {COLUMNS.map((col) => (
                    <Fragment key={col.key}>
                      <Th sortKey={col.key} sort={sort} onSort={toggleSort}>
                        {col.label}
                      </Th>
                      {/* the classic list prints Due Date right after Invoice Date; no sort is offered for it */}
                      {col.key === 'invoiceDate' && <Th>Due Date</Th>}
                    </Fragment>
                  ))}
                  {/* Actions column has no underlying sortable data — plain, non-clickable header. */}
                  <Th>Actions</Th>
                </TheadRow>
              </thead>
              <tbody>
                {isError ? (
                  <tr>
                    <td className="px-4 py-4 text-danger" colSpan={COLUMN_LABELS.length + 2}>
                      Could not load the invoices. {error instanceof Error ? error.message : ''}{' '}
                      <button type="button" onClick={() => refetch()} className="underline">
                        Retry
                      </button>
                    </td>
                  </tr>
                ) : isListLoading ? (
                  <tr>
                    <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length + 2}>
                      Loading…
                    </td>
                  </tr>
                ) : total === 0 ? (
                  <tr>
                    <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length + 2}>
                      {hasClientFilters && deferredSearch.trim() ? `No invoices match "${deferredSearch.trim()}".` : 'No Data Available In Table'}
                    </td>
                  </tr>
                ) : (
                  pageRows.map((r) => (
                    <tr key={r.ref} className="border-b border-border">
                      <td className="px-4 py-3 text-brand">
                        <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} className="hover:underline">
                          {r.ref}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{r.invoiceNo}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-text-muted">
                        <div className="text-text!">{r.invoiceDateLabel || r.invoiceDate}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-text-muted">{r.dueDate}</td>
                      <td className="px-4 py-3">
                        {r.socid ? (
                          <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="inline-flex items-center gap-2 whitespace-nowrap text-brand hover:underline">
                            <InitialsBadge name={r.thirdParty} color={r.thirdPartyColor} />
                            {r.thirdParty}
                          </Link>
                        ) : (
                          <span className="inline-flex items-center gap-2 whitespace-nowrap text-text!">
                            <InitialsBadge name={r.thirdParty} color={r.thirdPartyColor} />
                            {r.thirdParty}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-text-muted">{r.city}</td>
                      <td className="px-4 py-3 text-text-muted">{r.paymentType}</td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <div className="font-bold text-text!">{formatMoney(r.amountInclTax)}</div>
                        {(r.amountHt || r.vatAmount) && (
                          <div className="text-xs text-text-faint">
                            HT: {r.amountHt} | VAT: {r.vatAmount}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.author && (
                          <span className="inline-flex items-center gap-2 whitespace-nowrap">
                            <Avatar photo={r.authorPhoto || undefined} name={r.author} size={24} color="bg-brand" />
                            {r.authorId ? (
                              <Link to={ROUTES.userDetail.replace(':id', String(r.authorId))} className="text-brand hover:underline">
                                {r.author}
                              </Link>
                            ) : (
                              <span className="text-text-muted">{r.author}</span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-block rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-text-muted">{r.statusLabel || r.status}</span>
                        {r.currency && <div className="mt-0.5 text-xs text-text-faint">Currency: {r.currency}</div>}
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap font-medium ${/succeed/i.test(r.zraStatus) ? 'text-success-fg' : /error|fail/i.test(r.zraStatus) ? 'text-warning-fg' : 'text-text-muted'}`}>
                        {r.zraStatus || '-'}
                        {r.zraQrUrl && (
                          <button type="button" onClick={() => setQrRow(r)} title="View QR code" className="ml-2 align-middle text-brand hover:opacity-70">
                            <QrCode size={15} />
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <RowActions row={r} payingRef={payingRef} onTogglePay={setPayingRef} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      {qrRow && <ZraQrDialog url={qrRow.zraQrUrl} invoiceRef={qrRow.ref} onClose={() => setQrRow(null)} />}
      <ListPagination page={page} perPage={perPage} total={total} onPageChange={setPage} edgeToEdge />
    </div>
  )
}
