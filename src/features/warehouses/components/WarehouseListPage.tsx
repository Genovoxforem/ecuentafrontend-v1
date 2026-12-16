import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Warehouse, Boxes, Package, CircleDollarSign } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { ROUTES } from '../../../routes'
import { useWarehouseSummary } from '../warehouses.queries'
import { useWarehouseList, type WarehouseListRow } from '../warehouseExtras.queries'
import { useWarehouseMovementFigures, useWarehouseProductLines, type WarehouseProductLine } from '../warehouseProducts.data'
import { formatMoney } from '../../../utils/format'

const BTN = 'rounded-md border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-hover'
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

function StatTile({ label, value, icon: Icon, lines = [] }: { label: string; value: string | number; icon: typeof Warehouse; lines?: string[] }) {
  return (
    <Card className="!p-3 !flex-row items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">{label}</p>
        <p className="text-xl font-bold text-text! mt-1">{value}</p>
        {lines.map((l) => (
          <p key={l} className="text-xs text-text-muted mt-0.5">
            {l}
          </p>
        ))}
      </div>
      <span className="shrink-0 w-9 h-9 rounded-lg flex items-center justify-center bg-brand/10 text-brand">
        <Icon size={18} />
      </span>
    </Card>
  )
}

const PRODUCT_SORT: Record<string, string> = { product: 'product', qty: 'qty', pmp: 'pmp', cost: 'cost', price: 'price', sale: 'sale' }

// The panel the live "Product list" button opens under a warehouse row: Product use for sale, Total product sold, Total
// purchase done, Stock correction (Total / Today), then the products in the warehouse with their totals.
function WarehouseProductsPanel({ warehouseId }: { warehouseId: number }) {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 15, q: '', sort: 'product', dir: 'asc' })
  const figures = useWarehouseMovementFigures(warehouseId)
  const { data, isLoading, isFetching, error, refetch } = useWarehouseProductLines(warehouseId, {
    page: query.page,
    limit: query.per,
    search: query.q.trim(),
    sortfield: PRODUCT_SORT[query.sort] ?? 'product',
    sortorder: query.dir === 'desc' ? 'DESC' : 'ASC',
  })
  const columns = useMemo<DataColumn<WarehouseProductLine>[]>(
    () => [
      {
        key: 'product',
        header: 'Product',
        sort: 'product',
        cell: (p) => (
          <Link to={ROUTES.productDetail.replace(':id', String(p.id))} className="block text-brand hover:underline">
            <span className="block font-semibold">{p.label || p.ref}</span>
            {p.ref && <small className="text-text-muted">{p.ref}</small>}
          </Link>
        ),
      },
      { key: 'qty', header: 'Units', sort: 'qty', num: true, cell: (p) => num(p.qty) },
      { key: 'pmp', header: 'Weighted average price', sort: 'pmp', num: true, cell: (p) => num(p.pmp) },
      { key: 'cost', header: 'Input stock value', sort: 'cost', num: true, cell: (p) => num(p.costValue) },
      { key: 'price', header: 'Selling unit price', sort: 'price', num: true, cell: (p) => num(p.price) },
      { key: 'sale', header: 'Value for sell', sort: 'sale', num: true, cell: (p) => num(p.saleValue) },
    ],
    [],
  )
  const f = figures.data
  const cards: [string, [number, number] | undefined][] = [
    ['Product use for sale', f?.saleUse],
    ['Total product sold', f?.sold],
    ['Total purchase done', f?.purchase],
    ['Stock correction', f?.correction],
  ]
  return (
    <section aria-label="Warehouse products" className="space-y-3 p-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {cards.map(([label, v]) => (
          <div key={label} className="rounded-md border border-border bg-surface px-3 py-2">
            <div className="text-[11px] font-semibold uppercase text-text-muted">{label}</div>
            <div className="mt-1 flex gap-6">
              <div>
                <div className="text-sm font-semibold text-text!">{v ? num(v[0]) : '…'}</div>
                <div className="text-[11px] text-text-muted">Total</div>
              </div>
              <div>
                <div className="text-sm font-semibold text-text!">{v ? num(v[1]) : '…'}</div>
                <div className="text-[11px] text-text-muted">Today</div>
              </div>
            </div>
          </div>
        ))}
      </div>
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
        searchPlaceholder="Search products"
        emptyTitle="No products in this warehouse."
        footerRow={() =>
          data ? (
            <tr className="border-t border-border font-semibold text-text">
              <th scope="row" className="px-4 py-2 text-left">
                Total
              </th>
              <td className="px-4 py-2 text-right tabular-nums">{num(data.totals.qty)}</td>
              <td />
              <td className="px-4 py-2 text-right tabular-nums">{num(data.totals.cost)}</td>
              <td />
              <td className="px-4 py-2 text-right tabular-nums">{num(data.totals.sale)}</td>
            </tr>
          ) : null
        }
      />
    </section>
  )
}

// The live Warehouse Details list (product/stock/list.php): the four tiles, then Ref., Short name location, Environment,
// Input stock value, Value for sell, Status and the Edit / View stock movements / Product list buttons, with a Total
// row. Warehouses and tiles come from product/stock/fapi (warehouses.php + dashboard.php).
export function WarehouseListPage() {
  const { warehouses, isLoading, isError, error, refetch } = useWarehouseList()
  const { data: summary } = useWarehouseSummary()
  const c = summary.cards
  const [open, setOpen] = useState<Set<number>>(new Set())
  const toggle = (id: number) =>
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const columns = useMemo<DataColumn<WarehouseListRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref.',
        sort: true,
        cell: (w) => (
          <Link to={ROUTES.warehouseDetail.replace(':id', String(w.id))} className="font-medium text-brand hover:underline">
            {w.ref}
          </Link>
        ),
      },
      { key: 'shortName', header: 'Short name location', sort: true },
      { key: 'environment', header: 'Environment', sort: true },
      { key: 'inputStockValue', header: 'Input stock value', sort: true, num: true, cell: (w) => (w.inputStockValue ? formatMoney(w.inputStockValue) : '') },
      { key: 'valueForSell', header: 'Value for sell', sort: true, num: true, cell: (w) => formatMoney(w.valueForSell) },
      {
        key: 'statusLabel',
        header: 'Status',
        sort: true,
        fit: true,
        cell: (w) => (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${/open/i.test(w.statusLabel) ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{w.statusLabel}</span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        fit: true,
        cell: (w) => (
          <div className="flex gap-2">
            <Link to={`${ROUTES.warehouseDetail.replace(':id', String(w.id))}?edit=1`} className={BTN}>
              Edit
            </Link>
            <Link to={`${ROUTES.stockMovementsList}?warehouse=${w.id}`} className={`${BTN} text-brand`}>
              View stock movements
            </Link>
            <button type="button" aria-expanded={open.has(w.id)} onClick={() => toggle(w.id)} className={BTN}>
              Product list
            </button>
          </div>
        ),
      },
    ],
    [open],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <p className="text-xs text-text-muted">Warehouses, stock levels and valuations across the entity.</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* the classic tiles and their second lines (product/stock/list.php fills them from the same figures dashboard.php summary_cards sends) */}
        <StatTile label="Total Warehouses" value={c ? num(c.warehouses) : warehouses.length} icon={Warehouse} lines={c ? [`This month active: ${num(c.monthActiveWarehouses)}`] : []} />
        <StatTile label="Total Products" value={num(c ? c.products : summary.totalProductsInStock)} icon={Boxes} lines={c ? [`This month active: ${num(c.monthActiveProducts)}`] : []} />
        <StatTile
          label="Total Stock"
          value={num(c ? c.stock : summary.totalStockQuantity)}
          icon={Package}
          lines={c ? [`Purchased: ${num(c.purchased)}`, `This month purchased: ${num(c.monthPurchased)} Qty`] : []}
        />
        <StatTile
          label="Total Stock Value"
          value={`${formatMoney(c ? c.stockValue : summary.totalStockCost)} ZMW`}
          icon={CircleDollarSign}
          lines={c ? [`Sales: ${num(c.sales)}`, `This month sales: ${num(c.monthSales)} Qty`] : []}
        />
      </div>
      <DataTable
        mode="client"
        columns={columns}
        rows={isLoading ? undefined : warehouses}
        loading={isLoading}
        error={isError ? error : undefined}
        onRetry={() => void refetch()}
        getRowId={(w) => String(w.id)}
        perPageOptions={[15, 50, 100]}
        searchPlaceholder="Search…"
        isExpanded={(w) => open.has(w.id)}
        renderExpanded={(w) => <WarehouseProductsPanel warehouseId={w.id} />}
        exportTitle="Warehouse Details"
        exportData={(list) => ({
          headers: ['Ref.', 'Short name location', 'Environment', 'Input stock value', 'Value for sell', 'Status'],
          rows: list.map((w) => [w.ref, w.shortName, w.environment, w.inputStockValue ? formatMoney(w.inputStockValue) : '', formatMoney(w.valueForSell), w.statusLabel]),
        })}
        footerRow={(list) => (
          <tr className="border-t border-border bg-surface-hover/50 font-semibold text-text">
            <td className="px-4 py-3" colSpan={3}>
              Total
            </td>
            <td className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((s, w) => s + w.inputStockValue, 0))}</td>
            <td className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((s, w) => s + w.valueForSell, 0))}</td>
            <td className="px-4 py-3" colSpan={2} />
          </tr>
        )}
      />
    </div>
  )
}
