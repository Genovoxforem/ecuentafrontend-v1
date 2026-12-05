import { useState } from 'react'
import { useAutomaticPurchaseList, type AutomaticPurchaseRow } from '../zraLists.queries'
import { BackendUnavailableInline, isBackendUnavailable } from '../../../shared/components/BackendUnavailable'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { formatMoney } from '../../../utils/format'
import { PurchaseItemsModal } from './PurchaseItemsModal'

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50, 100]
const EXPORT_HEADERS = ['Invoice No', 'Supplier Details', 'Receipt Type Code', 'Confirmation Date', 'Total Amount', 'Action']

const sub = (label: string, value: React.ReactNode) => (
  <div className="text-text-faint">
    <span className="text-text-muted">{label}:</span> {value}
  </div>
)

// ZRA Automatic Purchase (custom/zra/getpurchases_ajax.php): paged and searched by the server through the shared DataTable.
// No sort headers: the old client sort only reordered the rows of the current page, and the endpoint's own ordering is not verified.
export function AutomaticPurchaseList() {
  const [viewing, setViewing] = useState<number | null>(null)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: '', dir: 'asc' })
  const { data, isLoading, error, refetch, isFetching } = useAutomaticPurchaseList({ page: query.page, perPage: query.per, search: query.q.trim() })
  const total = data?.total ?? 0

  const columns: DataColumn<AutomaticPurchaseRow>[] = [
    {
      key: 'invoiceNo',
      header: 'Invoice No',
      cell: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-medium">{row.invoiceNo}</div>
          {sub('Sale Date', row.saleDate)}
          {sub('Item Count', row.itemCount)}
        </div>
      ),
    },
    {
      key: 'supplierName',
      header: 'Supplier Details',
      cell: (row) => (
        <div>
          <div>{row.supplierName}</div>
          {sub('Tpin', row.supplierTpin)}
          {sub('Branch', row.supplierBranch)}
        </div>
      ),
    },
    {
      key: 'receiptTypeCode',
      header: 'Receipt Type Code',
      cell: (row) => (
        <div className="whitespace-nowrap">
          <div>{row.receiptTypeCode}</div>
          {sub('Payment Type', row.paymentTypeCode)}
        </div>
      ),
    },
    {
      key: 'confirmationDate',
      header: 'Confirmation Date',
      cell: (row) => (
        <div className="whitespace-nowrap">
          <div>{row.confirmationDate}</div>
          {row.remark && <div className="text-text-faint">Remark: {row.remark}</div>}
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total Amount',
      num: true,
      cell: (row) => (
        <div className="whitespace-nowrap">
          <div className="font-medium">{formatMoney(row.totalAmount)}</div>
          {sub('Taxable', formatMoney(row.taxableAmount))}
          {sub('Tax', formatMoney(row.taxAmount))}
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Action',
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

  const getExportData = () => ({
    headers: EXPORT_HEADERS,
    rows: (data?.items ?? []).map((row) => [
      `${row.invoiceNo} (Sale Date: ${row.saleDate}, Item Count: ${row.itemCount})`,
      `${row.supplierName} (Tpin: ${row.supplierTpin}, Branch: ${row.supplierBranch})`,
      `${row.receiptTypeCode} (Payment Type: ${row.paymentTypeCode})`,
      row.remark ? `${row.confirmationDate} (Remark: ${row.remark})` : row.confirmationDate,
      `${formatMoney(row.totalAmount)} (Taxable: ${formatMoney(row.taxableAmount)}, Tax: ${formatMoney(row.taxAmount)})`,
    ]),
  })

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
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
        emptyTitle="No pending purchases found."
        getRowId={(row, i) => `${row.id ?? row.invoiceNo}-${i}`}
        actions={<TableExportButtons title="ZRA Automatic Purchase" getExportData={getExportData} />}
      />
      {viewing !== null && <PurchaseItemsModal invoiceId={viewing} onClose={() => setViewing(null)} />}
    </div>
  )
}
