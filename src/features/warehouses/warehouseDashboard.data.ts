import type { InvoiceStatusRow } from '../billing/billing.queries'
import type { OperationBarRow } from './components/OperationsBars'
import type { WarehouseSummary } from './warehouses.queries'

// "Stock value by warehouse": the warehouses that hold value, biggest first, the first six by name and the rest together as "Others" (the classic donut).
// The slice is the stock value; `count` carries the product count so the chart knows the warehouse has stock.
export function warehouseValueRows(warehouses: WarehouseSummary['byWarehouse']): InvoiceStatusRow[] {
  const round = (n: number) => Math.round(n * 100) / 100
  const held = warehouses.filter((w) => w.value > 0).sort((a, b) => b.value - a.value)
  const rows = held.slice(0, 6).map((w) => ({ status: w.ref, count: w.products, amount: round(w.value) }))
  const rest = held.slice(6)
  if (rest.length > 0) rows.push({ status: 'Others', count: rest.reduce((sum, w) => sum + w.products, 0), amount: round(rest.reduce((sum, w) => sum + w.value, 0)) })
  return rows
}

// "Operations by status": inventories, shipments and receptions split into draft, validated and the rest. The dashboard call gives inventories only a
// total and a draft count, so their remainder is shown as "Closed / other" (not confirmed on real inventories: newecuenta has none).
export function operationRows(s: Pick<WarehouseSummary, 'inventories' | 'shipments' | 'receptions'>): OperationBarRow[] {
  const split = (label: string, total: number, draft: number, validated: number): OperationBarRow => ({ label, draft, validated, other: Math.max(0, total - draft - validated) })
  return [
    split('Inventories', s.inventories.total, s.inventories.draft, 0),
    split('Shipments', s.shipments.total, s.shipments.draft, s.shipments.validated),
    split('Receptions', s.receptions.total, s.receptions.draft, s.receptions.validated),
  ]
}
