import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { useZraStockList, type ZraStockListItem } from '../zra.queries'
import { BackendUnavailableInline, isBackendUnavailable } from '../../../shared/components/BackendUnavailable'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'

const dash = (v: string | number | null | undefined) => (v === '' || v === null || v === undefined ? '-' : v)

const PAGE_SIZE_OPTIONS = [10, 15, 25, 50, 100]

const COLUMNS: DataColumn<ZraStockListItem>[] = [
  { key: 'sno', header: 'S No', num: true },
  { key: 'itemCode', header: 'Item Code', sort: true, value: (i) => dash(i.itemCode) },
  { key: 'itemClassCode', header: 'Item Classification Code', sort: true, value: (i) => dash(i.itemClassCode) },
  { key: 'itemName', header: 'Item Name', sort: true, value: (i) => dash(i.itemName), cell: (i) => <span className="font-medium">{dash(i.itemName)}</span> },
  { key: 'quantity', header: 'Quantity', sort: true, num: true },
  { key: 'supplyAmount', header: 'Supply Amount', sort: true, num: true },
]

function DetailsModal({ item, onClose }: { item: ZraStockListItem; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-5xl max-h-[80vh] overflow-auto rounded-xl border border-border bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h3 className="font-semibold text-text!">Item Details</h3>
          <button type="button" onClick={onClose} className="text-text-faint hover:text-text!">
            <X size={18} />
          </button>
        </div>
        <div className="p-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                <th className="font-medium px-2 py-2">S No</th>
                <th className="font-medium px-2 py-2">Item Seq</th>
                <th className="font-medium px-2 py-2">Item Code</th>
                <th className="font-medium px-2 py-2">Item Class Code</th>
                <th className="font-medium px-2 py-2">Item Name</th>
                <th className="font-medium px-2 py-2">Package Unit</th>
                <th className="font-medium px-2 py-2">Package</th>
                <th className="font-medium px-2 py-2">Quantity Unit</th>
                <th className="font-medium px-2 py-2">Quantity</th>
                <th className="font-medium px-2 py-2">Price</th>
                <th className="font-medium px-2 py-2">Supply Amount</th>
                <th className="font-medium px-2 py-2">Total Discount</th>
                <th className="font-medium px-2 py-2">Taxable Amount</th>
                <th className="font-medium px-2 py-2">VAT</th>
                <th className="font-medium px-2 py-2">VAT Amount</th>
                <th className="font-medium px-2 py-2">Total Amount</th>
              </tr>
            </thead>
            <tbody>
              {item.details.map((d) => (
                <tr key={d.sno} className="border-t border-border">
                  <td className="px-2 py-2 text-text-muted">{d.sno}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.itemSeq)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.itemCode)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.itemClassCode)}</td>
                  <td className="px-2 py-2 text-text!">{dash(d.itemName)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.packageUnit)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.package)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.quantityUnit)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.quantity)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.price)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.supplyAmount)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.totalDiscountAmount)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.taxableAmount)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.vat)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.vatAmount)}</td>
                  <td className="px-2 py-2 text-text-muted">{dash(d.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

// Real "ZRA Stock List" page (custom/zra/stocklist.php) is a live, read-only lookup against the ZRA gateway's /stock/selectStockItems
// endpoint, grouped by item code (server-side here, matching the real page's own client-side groupAndAggregateItems()), with a "View More"
// action opening the per-movement breakdown, same as the real page's modal. The gateway returns every item in one answer, so the
// shared DataTable runs in browser mode (search, sort and paging over that array).
export function ZraStockList() {
  const { data, isLoading, error, refetch, isFetching } = useZraStockList()
  const [selected, setSelected] = useState<ZraStockListItem | null>(null)

  const columns = useMemo<DataColumn<ZraStockListItem>[]>(
    () => [
      ...COLUMNS,
      {
        key: 'actions',
        header: 'Actions',
        cell: (item) => (
          <button type="button" onClick={() => setSelected(item)} className="rounded px-2.5 py-1 text-xs font-medium bg-brand text-white hover:opacity-90">
            View More
          </button>
        ),
      },
    ],
    [],
  )

  const getExportData = () => ({
    headers: ['S No', 'Item Code', 'Item Classification Code', 'Item Name', 'Quantity', 'Supply Amount'],
    rows: (data?.items ?? []).map((item) => [String(item.sno), String(dash(item.itemCode)), String(dash(item.itemClassCode)), String(dash(item.itemName)), String(item.quantity), String(item.supplyAmount)]),
  })

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      {data?.resultMessage && (
        <p className={`text-sm ${data.resultCode === '000' ? 'text-text-faint' : 'text-warning-fg'}`}>
          {data.resultCode}-{data.resultMessage}
        </p>
      )}
      <DataTable
        mode="client"
        columns={columns}
        rows={data?.items}
        initialQuery={{ per: 25 }}
        perPageOptions={PAGE_SIZE_OPTIONS}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        renderError={(e) => (isBackendUnavailable(e) ? <BackendUnavailableInline feature="ZRA Stock List" /> : undefined)}
        searchPlaceholder="Search item code, class or name…"
        emptyTitle="No data available"
        getRowId={(i) => i.itemCode}
        actions={<TableExportButtons title="ZRA Stock List" getExportData={getExportData} />}
      />
      {selected && <DetailsModal item={selected} onClose={() => setSelected(null)} />}
    </div>
  )
}
