import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import type { ClassicOption } from './receivablesClassic.data'
import type { ReportPeriod, TableReportPage } from './classicReports.data'
import { fmt, usDate } from './reportFormat'

const URL = '/takeposnew/fapi/stock_movement_report.php'
const LIMIT = 200

export interface TerminalStockRow {
  product_id: number
  product_ref: string
  product_label: string
  warehouse_id: number
  warehouse_label: string
  terminal_names: string
  opening_stock: number
  stock_in: number
  stock_out: number
  pos_sales: number
  closing_stock: number
}

export interface TerminalStockTotals {
  opening_stock: number
  stock_in: number
  stock_out: number
  pos_sales: number
  closing_stock: number
}

export interface TerminalStockDayDetail {
  id?: number | string
  [key: string]: string | number | null | undefined
}

interface TerminalStockOptions {
  warehouses: ClassicOption[]
  terminals: ClassicOption[]
  product_scopes: ClassicOption[]
}

interface StockPage<T> {
  items: T[]
  pagination: { pages: number }
}

interface TerminalStockApiRow {
  product_id: number
  ref?: string
  product_ref?: string
  label?: string
  product_label?: string
  warehouse_id: number
  warehouse?: string
  warehouse_label?: string
  terminals?: Array<number | string> | string
  terminal_label?: string
  terminal_names?: string
  opening?: number
  opening_stock?: number
  stock_in: number
  stock_out: number
  pos_sales: number
  closing?: number
  closing_stock?: number
}

interface TerminalStockApiOption {
  id?: number | string
  value?: string
  label: string
}

interface TerminalStockApiOptions {
  warehouses: TerminalStockApiOption[]
  terminals: TerminalStockApiOption[]
  product_scopes?: TerminalStockApiOption[]
}

interface TerminalStockApiTotals {
  opening?: number
  opening_stock?: number
  stock_in: number
  stock_out: number
  pos_sales: number
  closing?: number
  closing_stock?: number
}

interface TerminalStockPage extends StockPage<TerminalStockApiRow> {
  totals: TerminalStockApiTotals
  options: TerminalStockApiOptions
}

interface TerminalStockDayDetailResponse {
  days: TerminalStockDayDetail[]
}

export interface TerminalStockReport {
  items: TerminalStockRow[]
  totals: TerminalStockTotals
  options: TerminalStockOptions
}

const dateRange = (period: ReportPeriod) => `${usDate(period.start)} - ${usDate(period.end)}`
const signed = (n: number, sign: '+' | '-') => `${sign}${fmt(Math.abs(n))}`

function requiredNumber(value: number | undefined, field: string): number {
  if (value === undefined || !Number.isFinite(value)) {
    throw new Error(`Terminal stock response is missing numeric field "${field}".`)
  }
  return value
}

function normalizeTerminalStockRow(row: TerminalStockApiRow): TerminalStockRow {
  const productRef = row.product_ref ?? row.ref
  const productLabel = row.product_label ?? row.label
  const warehouseLabel = row.warehouse_label ?? row.warehouse
  const terminalNames = row.terminal_names ?? row.terminal_label
    ?? (Array.isArray(row.terminals) ? row.terminals.join(', ') : row.terminals)

  if (productRef === undefined || productLabel === undefined || warehouseLabel === undefined || terminalNames === undefined) {
    throw new Error('Terminal stock response is missing a product, warehouse, or terminal label.')
  }

  return {
    product_id: row.product_id,
    product_ref: productRef,
    product_label: productLabel,
    warehouse_id: row.warehouse_id,
    warehouse_label: warehouseLabel,
    terminal_names: terminalNames,
    opening_stock: requiredNumber(row.opening_stock ?? row.opening, 'opening'),
    stock_in: requiredNumber(row.stock_in, 'stock_in'),
    stock_out: requiredNumber(row.stock_out, 'stock_out'),
    pos_sales: requiredNumber(row.pos_sales, 'pos_sales'),
    closing_stock: requiredNumber(row.closing_stock ?? row.closing, 'closing'),
  }
}

function normalizeTerminalStockOption(option: TerminalStockApiOption, field: string): ClassicOption {
  const value = option.value ?? option.id
  if (value === undefined || value === null) {
    throw new Error(`Terminal stock response option "${field}" is missing its value.`)
  }
  return { value: String(value), label: option.label }
}

function normalizeTerminalStockOptions(options: TerminalStockApiOptions): TerminalStockOptions {
  return {
    warehouses: options.warehouses.map((option) => normalizeTerminalStockOption(option, 'warehouses')),
    terminals: options.terminals.map((option) => normalizeTerminalStockOption(option, 'terminals')),
    product_scopes: (options.product_scopes ?? []).map((option) => normalizeTerminalStockOption(option, 'product_scopes')),
  }
}

function normalizeTerminalStockTotals(totals: TerminalStockApiTotals): TerminalStockTotals {
  return {
    opening_stock: requiredNumber(totals.opening_stock ?? totals.opening, 'totals.opening'),
    stock_in: requiredNumber(totals.stock_in, 'totals.stock_in'),
    stock_out: requiredNumber(totals.stock_out, 'totals.stock_out'),
    pos_sales: requiredNumber(totals.pos_sales, 'totals.pos_sales'),
    closing_stock: requiredNumber(totals.closing_stock ?? totals.closing, 'totals.closing'),
  }
}

export async function loadTerminalStockReport(period: ReportPeriod, filters: Record<string, string>, signal?: AbortSignal): Promise<TerminalStockReport> {
  const read = (page: number) =>
    fapiGet<TerminalStockPage>(
      URL,
      {
        daterange: dateRange(period),
        warehouse: filters.warehouse || undefined,
        terminal: filters.terminal || undefined,
        product_scope: filters.product_scope || undefined,
        page,
        limit: LIMIT,
      },
      signal,
    )
  const first = await read(1)
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await read(page)).items)
  return {
    items: [...first.items, ...rest.flat()].map(normalizeTerminalStockRow),
    totals: normalizeTerminalStockTotals(first.totals),
    options: normalizeTerminalStockOptions(first.options),
  }
}

export async function loadTerminalStockDayDetail(row: TerminalStockRow, period: ReportPeriod, signal?: AbortSignal): Promise<TerminalStockDayDetail[]> {
  const response = await fapiGet<TerminalStockDayDetailResponse>(
    URL,
    {
      action: 'daydetail',
      product_id: row.product_id,
      warehouse_id: row.warehouse_id,
      daterange: dateRange(period),
    },
    signal,
  )
  if (!Array.isArray(response.days)) {
    throw new Error('Terminal stock day-detail response is missing its days list.')
  }
  return response.days
}

export function terminalStockTable(report: TerminalStockReport): TableReportPage {
  const { totals } = report
  return {
    table: {
      headers: ['Product', 'Warehouse', 'Terminal', 'Opening Stock', 'Stock In', 'Stock Out', 'POS Sales', 'Closing / Balance'],
      rows: report.items.map((row) => [
        `${row.product_ref} ${row.product_label}`.trim(),
        row.warehouse_label,
        row.terminal_names,
        fmt(row.opening_stock),
        signed(row.stock_in, '+'),
        signed(row.stock_out, '-'),
        fmt(row.pos_sales),
        fmt(row.closing_stock),
      ]),
      footers: [['Totals', '', '', fmt(totals.opening_stock), signed(totals.stock_in, '+'), signed(totals.stock_out, '-'), fmt(totals.pos_sales), fmt(totals.closing_stock)]],
    },
    options: {
      warehouse: report.options.warehouses,
      terminal: report.options.terminals,
      product_scope: report.options.product_scopes,
    },
  }
}

export function useTerminalStockReport(period: ReportPeriod, filters: Record<string, string>) {
  return useQuery({
    queryKey: ['reports', 'terminalStock', period.start, period.end, filters],
    queryFn: ({ signal }) => loadTerminalStockReport(period, filters, signal),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  })
}

export function useTerminalStockDayDetail(row: TerminalStockRow | null, period: ReportPeriod) {
  return useQuery({
    queryKey: ['reports', 'terminalStock', 'daydetail', row?.product_id, row?.warehouse_id, period.start, period.end],
    queryFn: ({ signal }) => {
      if (!row) throw new Error('Select a stock row to load its day details.')
      return loadTerminalStockDayDetail(row, period, signal)
    },
    enabled: row !== null,
    staleTime: 30_000,
    retry: false,
  })
}
