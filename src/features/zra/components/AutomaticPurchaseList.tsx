import { useState } from 'react'
import { useAutomaticPurchaseList, type AutomaticPurchaseRow } from '../zraLists.queries'
import { BackendUnavailableInline, isBackendUnavailable } from '../../../shared/components/BackendUnavailable'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { formatMoney } from '../../../utils/format'
import { PurchaseItemsModal } from './PurchaseItemsModal'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'

// the classic choices (custom/zra/js/getpurchases-list.js, newecuenta 11 Dec 2026): 15 a page by default
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]
const EXPORT_HEADERS = ['Invoice No', 'Supplier Details', 'Receipt Type Code', 'Confirmation Date', 'Total Amount', 'Action']

// One line per cell: the main value first, its details after it (they wrap only when the column is too narrow).
const sub = (label: string, value: React.ReactNode) => (
  <span className="whitespace-nowrap text-text-faint">
    <span className="text-text-muted">{label}:</span> {value}
  </span>
)
const cellCls = 'flex flex-wrap items-baseline gap-x-3 gap-y-0.5'

// ZRA Automatic Purchase (custom/zra/getpurchases_ajax.php): paged and searched by the server through the shared DataTable.
// No sort headers: the old client sort only reordered the rows of the current page, and the endpoint's own ordering is not verified.
// Laid out as the classic "ZRA Purchases" page: its description, PDF / CSV, the search, and its empty note. Not built: the classic "Sync Purchases" title
// button (getpurchases.php?action=sync fetches from ZRA and stores the rows; there is no fapi for it, see the bug list).
export function AutomaticPurchaseList() {
  const [viewing, setViewing] = useState<number | null>(null)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 15, q: '', sort: '', dir: 'asc' })
  const { data, isLoading, error, refetch, isFetching } = useAutomaticPurchaseList({ page: query.page, perPage: query.per, search: query.q.trim() })
  const total = data?.total ?? 0

  const columns: DataColumn<AutomaticPurchaseRow>[] = [
    {
      key: 'invoiceNo',
      header: 'Invoice No',
      cell: (row) => (
        <div className={cellCls}>
          <span className="font-medium">{row.invoiceNo}</span>
          {sub('Sale Date', row.saleDate)}
          {sub('Item Count', row.itemCount)}
        </div>
      ),
    },
    {
      key: 'supplierName',
      header: 'Supplier Details',
      cell: (row) => (
        <div className={cellCls}>
          <span>{row.supplierName}</span>
          {sub('Tpin', row.supplierTpin)}
          {sub('Branch', row.supplierBranch)}
        </div>
      ),
    },
    {
      key: 'receiptTypeCode',
      header: 'Receipt Type Code',
      cell: (row) => (
        <div className={cellCls}>
          <span>{row.receiptTypeCode}</span>
          {sub('Payment Type', row.paymentTypeCode)}
        </div>
      ),
    },
    {
      key: 'confirmationDate',
      header: 'Confirmation Date',
      cell: (row) => (
        <div className={cellCls}>
          <span>{row.confirmationDate}</span>
          {row.remark && <span className="text-text-faint">Remark: {row.remark}</span>}
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total Amount',
      num: true,
      cell: (row) => (
        <div className={`${cellCls} justify-end`}>
          <span className="font-medium">{formatMoney(row.totalAmount)}</span>
          {sub('Taxable', formatMoney(row.taxableAmount))}
          {sub('Tax', formatMoney(row.taxAmount))}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      fit: true,
      cell: (row) => (
        <button
          type="button"
          disabled={row.id === null}
          onClick={() => row.id !== null && setViewing(row.id)}
          className="whitespace-nowrap rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-50"
        >
          View Invoice
        </button>
      ),
    },
  ]

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BannerNote>Supplier sales fetched from the ZRA server, pending local purchase invoices.</BannerNote>
      <DataTable
        mode="server"
        columns={columns}
        rows={data?.items}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: query.page, pages: Math.ceil(total / query.per), filtered: total } : undefined}
        perPageOptions={PAGE_SIZE_OPTIONS}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        renderError={(e) => (isBackendUnavailable(e) ? <BackendUnavailableInline feature="ZRA Automatic Purchase" /> : undefined)}
        searchPlaceholder="Search invoice no, supplier…"
        emptyTitle="No purchases"
        emptyText="Click Sync Purchases to fetch the latest supplier sales from ZRA."
        getRowId={(row, i) => `${row.id ?? row.invoiceNo}-${i}`}
        exportTitle="ZRA Purchases"
        exportFormats={['pdf', 'csv']}
        exportData={(list) => ({
          headers: EXPORT_HEADERS,
          rows: list.map((row) => [
            `${row.invoiceNo} (Sale Date: ${row.saleDate}, Item Count: ${row.itemCount})`,
            `${row.supplierName} (Tpin: ${row.supplierTpin}, Branch: ${row.supplierBranch})`,
            `${row.receiptTypeCode} (Payment Type: ${row.paymentTypeCode})`,
            row.remark ? `${row.confirmationDate} (Remark: ${row.remark})` : row.confirmationDate,
            `${formatMoney(row.totalAmount)} (Taxable: ${formatMoney(row.taxableAmount)}, Tax: ${formatMoney(row.taxAmount)})`,
          ]),
        })}
      />
      {viewing !== null && <PurchaseItemsModal invoiceId={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}
