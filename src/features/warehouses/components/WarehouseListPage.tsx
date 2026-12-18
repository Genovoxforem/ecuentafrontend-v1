import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { ROUTES } from '../../../routes'
import { useWarehouseList, type WarehouseListRow } from '../warehouseExtras.queries'
import { formatMoney, formatNumber } from '../../../utils/format'

// The Warehouses tab of the live Warehouse Workspace (product/stock/workspace/index.php#/warehouses): its default columns with a totals row,
// "Search all fields", the status filter, View / Edit and "+ New warehouse". Its column picker and the extra filter panel (address, zip,
// phone, country, tags) are not built. Rows from product/stock/fapi/warehouses.php, the figures from dashboard.php by_warehouse.
const BTN = 'rounded-md border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-hover'
const zmw = (v: number) => `ZMW ${formatMoney(v)}`
const total = (list: WarehouseListRow[], key: 'products' | 'qty' | 'inputStockValue' | 'valueForSell') => list.reduce((s, w) => s + (w[key] ?? 0), 0)

export function WarehouseListPage() {
  const { warehouses, isLoading, isError, error, refetch } = useWarehouseList()
  const [status, setStatus] = useState('')
  const rows = status ? warehouses.filter((w) => w.statusLabel === status) : warehouses

  const columns = useMemo<DataColumn<WarehouseListRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        cell: (w) => (
          <Link to={ROUTES.warehouseDetail.replace(':id', String(w.id))} className="font-semibold text-brand hover:underline">
            {w.ref}
          </Link>
        ),
      },
      { key: 'shortName', header: 'Short name of location', sort: true },
      { key: 'parentRef', header: 'Parent warehouse', sort: true },
      { key: 'town', header: 'Town', sort: true },
      { key: 'products', header: 'Products', sort: true, num: true, cell: (w) => formatNumber(w.products ?? 0) },
      { key: 'qty', header: 'Physical stock', sort: true, num: true, cell: (w) => formatNumber(w.qty ?? 0) },
      { key: 'inputStockValue', header: 'Estimated stock value', sort: true, num: true, cell: (w) => zmw(w.inputStockValue) },
      { key: 'valueForSell', header: 'Estimated value (sale)', sort: true, num: true, cell: (w) => zmw(w.valueForSell) },
      {
        key: 'statusLabel',
        header: 'Status',
        sort: true,
        fit: true,
        cell: (w) => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${w.statusLabel === 'Open' ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{w.statusLabel}</span>,
      },
      {
        key: 'actions',
        header: '',
        fit: true,
        cell: (w) => (
          <div className="flex gap-2">
            <Link to={ROUTES.warehouseDetail.replace(':id', String(w.id))} className={BTN}>View</Link>
            <Link to={`${ROUTES.warehouseDetail.replace(':id', String(w.id))}?edit=1`} className={BTN}>Edit</Link>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DataTable
        mode="client"
        columns={columns}
        rows={isLoading ? undefined : rows}
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        getRowId={(w) => String(w.id)}
        perPageOptions={[15, 25, 50, 100]}
        searchPlaceholder="Search all fields…"
        resetKey={status}
        canClear={status !== ''}
        onClear={() => setStatus('')}
        filters={
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text">
            <option value="">— Any status —</option>
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
          </select>
        }
        actions={
          <Link to={ROUTES.warehouseCreate} data-keep-visible className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
            <Plus size={14} /> New warehouse
          </Link>
        }
        emptyTitle="No warehouses match"
        exportTitle="Warehouses"
        exportData={(list) => ({
          headers: ['Ref', 'Short name of location', 'Parent warehouse', 'Town', 'Products', 'Physical stock', 'Estimated stock value', 'Estimated value (sale)', 'Status'],
          rows: list.map((w) => [w.ref, w.shortName, w.parentRef ?? '', w.town ?? '', String(w.products ?? 0), String(w.qty ?? 0), formatMoney(w.inputStockValue), formatMoney(w.valueForSell), w.statusLabel]),
        })}
        footerRow={(list) => (
          <tr className="border-t border-border bg-surface-hover/50 font-semibold text-text">
            <td className="px-4 py-3" colSpan={4}>Total ({list.length})</td>
            <td className="px-4 py-3 text-right tabular-nums">{formatNumber(total(list, 'products'))}</td>
            <td className="px-4 py-3 text-right tabular-nums">{formatNumber(total(list, 'qty'))}</td>
            <td className="px-4 py-3 text-right tabular-nums">{zmw(total(list, 'inputStockValue'))}</td>
            <td className="px-4 py-3 text-right tabular-nums">{zmw(total(list, 'valueForSell'))}</td>
            <td colSpan={2} />
          </tr>
        )}
      />
    </div>
  )
}
