import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { initialPeriod, TABLE_REPORTS, type ReportPeriod } from '../classicReports.data'
import { fmt } from '../reportFormat'
import { ReportError, ReportLoading } from './ReportWidgets'
import { FilterSelect, FilterText, PeriodFields, ProductCell, qtyText, Signed, StockReportPage } from './StockReportShell'
import { ROUTES } from '../../../routes'
import { useTerminalStockDayDetail, useTerminalStockReport, type TerminalStockDayDetail, type TerminalStockRow } from '../terminalStockReport.data'

const INITIAL_PERIOD = initialPeriod(TABLE_REPORTS['terminal-stock'])!
const DETAIL_ID_FIELDS = new Set(['id', 'product_id', 'warehouse_id', 'terminal_id'])

function detailLabel(key: string) {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function DayDetails({ row, period }: { row: TerminalStockRow; period: ReportPeriod }) {
  const query = useTerminalStockDayDetail(row, period)
  const first = query.data?.[0]
  const columns = first ? Object.keys(first).filter((key) => !DETAIL_ID_FIELDS.has(key)) : []

  if (query.isLoading) return <p className="p-3 text-sm text-text-faint">Loading day details…</p>
  if (query.isError) return <p className="p-3 text-sm text-danger-fg">{query.error instanceof Error ? query.error.message : 'Failed to load day details.'}</p>
  if (!query.data?.length) return <p className="p-3 text-sm text-text-faint">No day details available.</p>

  return (
    <div className="overflow-x-auto p-2">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border text-left text-text-faint">
            {columns.map((column) => <th key={column} className="px-2 py-1.5 font-medium">{detailLabel(column)}</th>)}
          </tr>
        </thead>
        <tbody>
          {query.data.map((detail, index) => (
            <tr key={detail.id ?? index} className="border-b border-border last:border-0">
              {columns.map((column) => <td key={column} className="px-2 py-1.5 text-text-muted">{detailCell(detail[column])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function detailCell(value: TerminalStockDayDetail[string]) {
  return typeof value === 'number' ? fmt(value) : value ?? ''
}

export function TerminalStockReportView() {
  const [period, setPeriod] = useState<ReportPeriod>(INITIAL_PERIOD)
  const [filters, setFilters] = useState({ warehouse: '', terminal: '', product_scope: '' })
  const [expandedKey, setExpandedKey] = useState('')
  const query = useTerminalStockReport(period, filters)
  const report = query.data
  const options = report?.options

  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const rows = (report?.items ?? []).filter((row) => !needle || `${row.product_ref} ${row.product_label}`.toLowerCase().includes(needle))
  const keyOf = (row: TerminalStockRow) => `${row.product_id}:${row.warehouse_id}:${row.terminal_names}`

  const reset = (fn: () => void) => {
    setExpandedKey('')
    fn()
  }
  const t = report?.totals
  const headers = ['Product', 'Warehouse', 'Terminal', 'Opening stock', 'Stock in', 'Stock out', 'POS sales', 'Closing balance']

  return (
    <StockReportPage
      active="terminal-wise-stock"
      title="POS stock movement"
      subtitle="Opening stock, stock in and out, point-of-sale sales and closing balance per product and warehouse. Open a row for the day-by-day view."
      cards={
        t
          ? [
              { label: 'Opening stock', value: qtyText(t.opening_stock), sub: 'at the start date' },
              { label: 'Stock in', value: qtyText(Math.abs(t.stock_in)), sub: 'units received' },
              { label: 'Stock out', value: qtyText(Math.abs(t.stock_out)), sub: 'units issued' },
              { label: 'POS sales', value: qtyText(t.pos_sales), sub: 'invoices less credit notes' },
              { label: 'Closing balance', value: qtyText(t.closing_stock), sub: 'at the end date' },
            ]
          : []
      }
      rowCount={rows.length}
      onClear={() =>
        reset(() => {
          setFilters({ warehouse: '', terminal: '', product_scope: '' })
          setSearch('')
          setPeriod(INITIAL_PERIOD)
        })
      }
      exportTitle="POS stock movement"
      getExportData={() => ({
        headers,
        rows: rows.map((r) => [`${r.product_ref} ${r.product_label}`.trim(), r.warehouse_label, r.terminal_names, qtyText(r.opening_stock), qtyText(Math.abs(r.stock_in)), qtyText(Math.abs(r.stock_out)), qtyText(r.pos_sales), qtyText(r.closing_stock)]),
      })}
      filters={
        <>
          <PeriodFields value={period} onChange={(p) => p && reset(() => setPeriod(p))} />
          <FilterSelect label="Warehouses" value={filters.warehouse} onChange={(warehouse) => reset(() => setFilters((current) => ({ ...current, warehouse })))} options={options?.warehouses ?? []} blank="All warehouses" />
          <FilterSelect label="Terminals" value={filters.terminal} onChange={(terminal) => reset(() => setFilters((current) => ({ ...current, terminal })))} options={options?.terminals ?? []} blank="All terminals" />
          {/* the live options (reportsapi meta); stock_movement_report.php product_scope=sold gives the products sold in the period (1 of 17 rows, 10-16 Dec 2026) */}
          <FilterSelect label="Products" value={filters.product_scope} onChange={(product_scope) => reset(() => setFilters((current) => ({ ...current, product_scope })))} options={[{ value: 'sold', label: 'Sold in the period only' }]} blank="All products with movements" />
          <FilterText label="Search" value={search} onChange={setSearch} placeholder="Search product…" />
        </>
      }
    >
      {query.isLoading && <ReportLoading label="Loading Terminal Wise Stock…" />}
      {query.isError && <ReportError error={query.error} onRetry={() => void query.refetch()} />}
      {report && (
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-text-faint">
                  <th className="w-8 px-2 py-2 text-left font-medium">Details</th>
                  {['Product', 'Warehouse', 'Terminal', 'Opening stock', 'Stock in', 'Stock out', 'POS sales', 'Closing balance'].map((column, index) => (
                    <th key={column} className={`whitespace-nowrap px-2 py-2 font-medium ${index >= 3 ? 'text-right' : 'text-left'}`}>{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr><td colSpan={9} className="px-3 py-5 text-center text-text-faint">No data available in table</td></tr>
                ) : rows.map((row) => {
                  const key = keyOf(row)
                  const expanded = expandedKey === key
                  return (
                    <Fragment key={key}>
                      <tr className="border-b border-border hover:bg-surface-hover">
                        <td className="px-2 py-2">
                          <button type="button" aria-label={`${expanded ? 'Hide' : 'Show'} day details for ${row.product_ref}`} onClick={() => setExpandedKey(expanded ? '' : key)} className="text-brand">
                            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </button>
                        </td>
                        <td className="px-2 py-2"><ProductCell href={ROUTES.productDetail.replace(':id', String(row.product_id))} code={row.product_ref} label={row.product_label} /></td>
                        <td className="px-2 py-2 text-text-muted">{row.warehouse_label}</td>
                        <td className="px-2 py-2 text-text-muted">{row.terminal_names}</td>
                        <td className="px-2 py-2 text-right tabular-nums"><Signed value={row.opening_stock} /></td>
                        <td className="px-2 py-2 text-right tabular-nums">{qtyText(Math.abs(row.stock_in))}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{qtyText(Math.abs(row.stock_out))}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{qtyText(row.pos_sales)}</td>
                        <td className="px-2 py-2 text-right tabular-nums font-semibold"><Signed value={row.closing_stock} /></td>
                      </tr>
                      {expanded && <tr className="border-b border-border bg-surface-hover"><td colSpan={9}><DayDetails row={row} period={period} /></td></tr>}
                    </Fragment>
                  )
                })}
              </tbody>
              {report && (
                <tfoot>
                  <tr className="border-t border-border bg-brand/10 font-semibold">
                    <td colSpan={4} className="px-2 py-2 text-right text-text!">Total</td>
                    <td className="px-2 py-2 text-right tabular-nums"><Signed value={report.totals.opening_stock} /></td>
                    <td className="px-2 py-2 text-right tabular-nums">{qtyText(Math.abs(report.totals.stock_in))}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{qtyText(Math.abs(report.totals.stock_out))}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{qtyText(report.totals.pos_sales)}</td>
                    <td className="px-2 py-2 text-right tabular-nums"><Signed value={report.totals.closing_stock} /></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}
    </StockReportPage>
  )
}
