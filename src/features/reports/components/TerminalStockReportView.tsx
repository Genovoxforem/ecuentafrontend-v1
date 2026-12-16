import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight, FileBarChart } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { initialPeriod, TABLE_REPORTS, type ReportPeriod } from '../classicReports.data'
import { fmt } from '../reportFormat'
import { RangeBar, ReportError, ReportLoading, SelectField } from './ReportWidgets'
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

  const rows = report?.items ?? []
  const keyOf = (row: TerminalStockRow) => `${row.product_id}:${row.warehouse_id}:${row.terminal_names}`

  return (
    <div className="space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <FileBarChart size={20} className="text-brand" /> Terminal Wise Stock
      </h2>
      <RangeBar
        key={`${period.start}|${period.end}`}
        start={period.start}
        end={period.end}
        label="Date range"
        buttonLabel="Apply"
        onApply={(start, end) => {
          setExpandedKey('')
          setPeriod({ start, end })
        }}
      >
        <SelectField label="Warehouses" value={filters.warehouse} onChange={(warehouse) => { setExpandedKey(''); setFilters((current) => ({ ...current, warehouse })) }} options={options?.warehouses ?? []} blank="All Warehouses" />
        <SelectField label="Terminals" value={filters.terminal} onChange={(terminal) => { setExpandedKey(''); setFilters((current) => ({ ...current, terminal })) }} options={options?.terminals ?? []} blank="All Terminals" />
        <SelectField label="Product scope" value={filters.product_scope} onChange={(product_scope) => { setExpandedKey(''); setFilters((current) => ({ ...current, product_scope })) }} options={options?.product_scopes ?? []} blank="All" />
      </RangeBar>

      <div className="text-center">
        <p className="text-base font-bold uppercase text-text!">POS stock movement</p>
        <p className="text-sm text-text-muted">For the period of {period.start} to {period.end}</p>
      </div>

      {query.isLoading && <ReportLoading label="Loading Terminal Wise Stock…" />}
      {query.isError && <ReportError error={query.error} onRetry={() => void query.refetch()} />}
      {report && (
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-text-faint">
                  <th className="w-8 px-2 py-2" aria-label="Details" />
                  {['Product', 'Warehouse', 'Terminal', 'Opening Stock', 'Stock In', 'Stock Out', 'POS Sales', 'Closing / Balance'].map((column, index) => (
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
                        <td className="px-2 py-2 text-text!">{`${row.product_ref} ${row.product_label}`.trim()}</td>
                        <td className="px-2 py-2 text-text-muted">{row.warehouse_label}</td>
                        <td className="px-2 py-2 text-text-muted">{row.terminal_names}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{fmt(row.opening_stock)}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-success-fg">+{fmt(Math.abs(row.stock_in))}</td>
                        <td className="px-2 py-2 text-right tabular-nums text-danger-fg">-{fmt(Math.abs(row.stock_out))}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{fmt(row.pos_sales)}</td>
                        <td className="px-2 py-2 text-right tabular-nums font-semibold text-text!">{fmt(row.closing_stock)}</td>
                      </tr>
                      {expanded && <tr className="border-b border-border bg-surface-hover"><td colSpan={9}><DayDetails row={row} period={period} /></td></tr>}
                    </Fragment>
                  )
                })}
              </tbody>
              {report && (
                <tfoot>
                  <tr className="border-t border-border bg-brand/10 font-semibold">
                    <td colSpan={4} className="px-2 py-2 text-right text-text!">Totals</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(report.totals.opening_stock)}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-success-fg">+{fmt(Math.abs(report.totals.stock_in))}</td>
                    <td className="px-2 py-2 text-right tabular-nums text-danger-fg">-{fmt(Math.abs(report.totals.stock_out))}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(report.totals.pos_sales)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{fmt(report.totals.closing_stock)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
