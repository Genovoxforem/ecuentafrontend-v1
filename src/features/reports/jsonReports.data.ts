import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import { getProductPopularity, getStockAtDate, type PopularityMode } from '../../api/products'
import { ROUTES } from '../../routes'
import { loadAllAccounts } from '../generalLedger/accountList.data'
import { formatDateTimeAmPm } from '../../utils/format'
import { usDate } from './reportFormat'
import { loadTerminalStockReport, terminalStockTable } from './terminalStockReport.data'
import { loadExpenseCategory, loadExpenseEmployee, loadSalesPaymentReport } from './paymentExpenseReports.data'
import { EXPENSE_REPORT_STATUS_OPTIONS, mapClassicExpenseItem, type FapiClassicExpenseItem } from '../expenseReports/expenseReportsList.queries'
import type { ClassicOption } from './receivablesClassic.data'
import type { ReportPeriod, StatementCell, StatementTable, TableReportPage } from './classicReports.data'

// Reports Center pages that have a JSON endpoint: they read it (key-authenticated, no classic session) and print the columns of the classic page.
//   Stock Movement      product/stock/fapi/movements.php   date_from / date_to, or period=all (the classic page opens on every movement)
//   Stock at date       product/stock/fapi/stock_at_date.php   date, product, warehouse
//   Products by popularity  product/fapi/popularity.php    mode = facture | commande | propal | all
//   Product List / Service list  product/fapi/list.php     type = 0 | 1, every page (checked 20 Nov 2026: the same 114 products and 2 services, in the same order, as the classic lists)
//   Tax Accounts        accountancy/fapi/vat_accounts.php   (22 Nov 2026: the same 9 VAT rates as the classic page)
//   Recurring Invoice Details  compta/facture/fapi/recurring_invoices.php   (22 Nov 2026: the same template as the classic page)
// The classic Stock Movement list prints an "Environment" column: the entity's own name ("Master entity"). movements.php answers `environment` (the company name,
// "KASAMAFLAMES") and, since 21 Nov 2026, `entity_label` (the entity's own name), which is what the column shows (checked live 21 Nov: "Master entity" on the row read).
// Likewise product/fapi/list.php answers `entity_label` and `duration` (21 Nov 2026; compared with the classic Product List and Service list: Environment and Stock limit
// for alert agree on all 114 products, Environment on both services).

const PAGE = 200

async function allPages<T>(read: (page: number) => Promise<{ items: T[]; pages: number }>): Promise<T[]> {
  const first = await read(1)
  const rest = await loadRemainingPages(first.pages, async (page) => (await read(page)).items)
  return first.items.concat(...rest)
}

// ---- Stock Movement -------------------------------------------------------------------------------------------------------------------------------

interface FapiMovementRow {
  id: number
  date: string
  product_id: number
  product_ref: string
  product_label: string
  warehouse_id: number
  warehouse_ref: string
  qty: number
  type_label: string
  label: string
  inventory_code: string | null
  batch: string | null
  origin_ref: string | null
  origin_route: string | null
  entity?: number | null
  environment?: string | null
  // the entity's own name ("Master entity"): what the classic Environment column prints (movements.php, 21 Nov 2026)
  entity_label?: string | null
  direction?: 'in' | 'out'
  value?: number | null
}

// The live cards and filters of Stock movements (16 Dec 2026). Every movement of the period is loaded, so Warehouse / Product / Movement type / Direction
// narrow the loaded rows; the cards add up the rows shown (movements.php stats.period gives the same counts when nothing is narrowed).
export async function loadStockMovements(period: ReportPeriod | null, filters: Record<string, string> = {}): Promise<TableReportPage> {
  const scope = period ? { date_from: period.start, date_to: period.end } : { period: 'all' }
  let types: Array<{ label: string; direction?: string; source?: string }> = []
  const rows = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiMovementRow[]; pagination: { pages: number }; movement_types?: Array<{ label: string; direction?: string; source?: string }> }>('/product/stock/fapi/movements.php', { ...scope, limit: PAGE, page })
    if (page === 1) types = d.movement_types ?? []
    return { items: d.items, pages: d.pagination.pages }
  })
  const shown = rows.filter(
    (m) =>
      (!filters.warehouse || String(m.warehouse_id) === filters.warehouse) &&
      (!filters.product || String(m.product_id) === filters.product) &&
      (!filters.type || m.type_label === filters.type) &&
      (!filters.direction || (m.direction ?? (m.qty < 0 ? 'out' : 'in')) === filters.direction),
  )
  const unitsIn = shown.reduce((n, m) => n + (m.qty > 0 ? Number(m.qty) : 0), 0)
  const unitsOut = shown.reduce((n, m) => n + (m.qty < 0 ? -Number(m.qty) : 0), 0)
  const valueMoved = shown.reduce((n, m) => n + (m.qty < 0 ? -1 : 1) * Math.abs(Number(m.value) || 0), 0)
  const uniq = <T,>(list: T[], key: (t: T) => string) => [...new Map(list.map((t) => [key(t), t])).values()]
  // the classic list prints the oldest movement first
  const sorted = [...shown].sort((a, b) => a.id - b.id)
  const environment = (m: FapiMovementRow) => m.entity_label ?? ''
  return {
    table: {
      headers: ['Ref.', 'Date', 'Product ref.', 'Product label', 'Lot/Serial', 'Warehouse', 'Inv./Mov. code', 'Label of movement', 'Type of movement', 'Origin', 'Qty', 'Environment'],
      rows: sorted.map((m) => [String(m.id), formatDateTimeAmPm(m.date), `${m.product_label} Ref: ${m.product_ref}`, m.product_label, m.batch ?? '', m.warehouse_ref, m.inventory_code ?? '', m.label, m.type_label, m.origin_ref ?? '', String(m.qty), environment(m)]),
      links: sorted.map((m) => [null, null, ROUTES.productDetail.replace(':id', String(m.product_id)) + '?tab=Stock', null, null, ROUTES.warehouseDetail.replace(':id', String(m.warehouse_id)), null, null, null, m.origin_route, null, null]),
      footers: [],
    },
    cards: [
      { label: 'Movements', value: String(shown.length), sub: `${new Set(shown.map((m) => m.product_id)).size} products` },
      { label: 'Units in', value: groupedBetween(unitsIn, 0, 4), sub: 'stock increases' },
      { label: 'Units out', value: groupedBetween(unitsOut, 0, 4), sub: 'stock decreases' },
      { label: 'Net change', value: groupedBetween(unitsIn - unitsOut, 0, 4), sub: 'in less out' },
      { label: 'Value moved', value: `${groupedBetween(valueMoved, 2, 2)} ZMW`, sub: 'units × unit cost, net' },
    ],
    options: {
      warehouse: uniq(rows, (m) => String(m.warehouse_id)).map((m) => ({ value: String(m.warehouse_id), label: m.warehouse_ref })),
      product: uniq(rows, (m) => String(m.product_id)).map((m) => ({ value: String(m.product_id), label: `${m.product_ref} - ${m.product_label}` })),
      // the live wording of each movement type (16 Dec 2026); the value stays the endpoint label the rows carry
      type: types.map((t) => ({ value: t.label, label: t.source === 'manual' ? (t.direction === 'in' ? 'Increase by correction/transfer' : 'Decrease by correction/transfer') : t.label })),
      direction: [
        { value: 'in', label: 'Stock in only' },
        { value: 'out', label: 'Stock out only' },
      ],
    },
  }
}

// ---- Stock at date --------------------------------------------------------------------------------------------------------------------------------

const money = (n: number | null | undefined) => (typeof n === 'number' ? n.toFixed(2) : '')

export async function loadStockAtDate(period: ReportPeriod | null, filters: Record<string, string>): Promise<TableReportPage> {
  const date = period?.start ?? new Date().toISOString().slice(0, 10)
  const mode: 'past' | 'future' = filters.mode === 'future' ? 'future' : 'past'
  const params = { date, mode, product: filters.productid ? Number(filters.productid) : undefined, warehouse: filters.search_fk_warehouse || undefined }
  const [items, warehouses, products] = await Promise.all([
    allPages(async (page) => {
      const d = await getStockAtDate({ ...params, page, limit: 500 })
      return { items: d.items, pages: d.pagination.pages }
    }),
    fapiGet<{ items: Array<{ id: number; ref: string }> }>('/product/stock/fapi/warehouses.php', { limit: 200 }),
    fapiGet<{ items: Array<{ id: number; ref: string; label: string }> }>('/product/fapi/list.php', { limit: 500 }),
  ])
  const options: Record<string, ClassicOption[]> = {
    productid: products.items.map((p) => ({ value: String(p.id), label: `${p.ref} - ${p.label}` })),
    search_fk_warehouse: warehouses.items.map((w) => ({ value: String(w.id), label: w.ref })),
    mode: [{ value: 'future', label: 'Virtual stock at a future date' }],
  }
  const qty = (n: number | null | undefined) => (typeof n === 'number' ? String(n) : '')
  const sum = (f: (i: (typeof items)[number]) => number | null | undefined) => items.reduce((n, i) => n + Number(f(i) || 0), 0)
  const atDate = sum((i) => i.stock_at_date)
  const stockValue = sum((i) => i.value_at_pmp)
  const sellValue = sum((i) => i.sell_value)
  const current = sum((i) => i.current_stock)
  return {
    // the live page (product/stock/stockatdate.php?noworkspace=1, read 18 Dec 2026): five tiles, the columns Product / Label / Stock at date / Estimated stock value /
    // Estimated sell value / Movements since / Current stock and a TOTAL row over all rows. Live 117 rows: 672 / 69,469.76 / 79,570.72 / 0 / 672 (equal to this sum).
    // Not built: the Category, Ref, Label and Hide zero stock filters of the live page (stock_at_date.php takes ref and label, not a category or a zero filter).
    cards: [
      { label: 'Products', value: String(items.length) },
      { label: 'Units at date', value: groupedBetween(atDate, 0, 4) },
      { label: 'Stock value at date', value: `${groupedBetween(stockValue, 2, 2)} ZMW` },
      { label: 'Sell value at date', value: `${groupedBetween(sellValue, 2, 2)} ZMW` },
      { label: 'Current stock', value: groupedBetween(current, 0, 4) },
    ],
    table: {
      headers: ['Product', 'Label', 'Stock at date', 'Estimated stock value', 'Estimated sell value', 'Movements since', 'Current stock'],
      rows: items.map((i) => [i.ref, i.label, qty(i.stock_at_date), money(i.value_at_pmp), money(i.sell_value), qty(i.movements_since), qty(i.current_stock)]),
      links: items.map((i) => [ROUTES.productDetail.replace(':id', String(i.id)), null, null, null, null, null, null]),
      footers: items.length ? [['TOTAL', '', groupedBetween(atDate, 0, 4), groupedBetween(stockValue, 2, 2), groupedBetween(sellValue, 2, 2), groupedBetween(sum((i) => i.movements_since), 0, 4), groupedBetween(current, 0, 4)]] : [],
    },
    options,
  }
}

// ---- Non Movement Stock and Stocks by lot/serial -------------------------------------------------------------------------------------------------------
// product/fapi/productnonmovement.php and custom/reports/fapi/batchwisestock.php (built by the backend 26 Nov 2026 from the classic product/productnonmovement.php and
// custom/reports/batchwisestock.php). Checked live on newecuenta, 26 Nov 2026, GET only, against the classic pages:
//   Non Movement Stock: the default (not sold, from 01/01) 103 / 103 rows in the same order; not sold for November 110 / 110; sold for November the same 6 rows with the same
//   quantities (the three rows with quantity 1 come in another order: the classic page and the endpoint order ties differently). The classic page has no thead, its header
//   row is Ref. | Type | Label | Qty, and each ref links to product/stats/card.php (the product page here).
//   Stocks by lot/serial: 17 / 17 products with stock, the same warehouse rows and the same Total row per product (units, weighted average price, stock value, selling price,
//   value for sell), in the classic order (product id); 633 units and 77,885.35 value for sell equal the Warehouse Summary. The endpoint answers ordered by ref and pages over
//   ALL products (not over those with stock), so the page asks every page and sorts by product id. Not shown: the lot / serial rows under a warehouse row (newecuenta has no
//   lot-tracked product, so their fields were never seen: a line says how many there are), the classic batch / eat-by / sell-by / "with stock" filters, and the classic
//   second header row (batch_number | EatByDate | SellByDate). The classic page has no grand total row.
interface FapiNonMovement {
  product_id: number
  ref: string
  type_label: string
  label: string
  qty: number
}

export async function loadNonMovementStock(period: ReportPeriod | null, filters: Record<string, string>): Promise<TableReportPage> {
  const type = filters.producttype === 'sold' ? 'sold' : 'notsold'
  const all = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiNonMovement[]; pagination: { pages: number } }>('/product/fapi/productnonmovement.php', { type, date_from: period?.start, date_to: period?.end, page, limit: 200 })
    return { items: d.items, pages: d.pagination.pages }
  })
  const items = filters.ptype ? all.filter((p) => p.type_label.toLowerCase().startsWith(filters.ptype)) : all
  const sold = type === 'sold'
  return {
    // the live cards (16 Dec 2026); Units in stock and Stock value are not in productnonmovement.php, so those two cards are not shown
    cards: [
      { label: 'Products', value: String(items.length), sub: sold ? 'sold in the period' : 'not sold in the period' },
      { label: 'Units sold', value: groupedBetween(items.reduce((n, p) => n + Number(p.qty), 0), 0, 4), sub: 'in the period' },
    ],
    table: {
      headers: ['Ref', 'Type', 'Label', 'Qty sold'],
      rows: items.map((p) => [p.ref, p.type_label, p.label, String(Number(p.qty))]),
      links: items.map((p) => [ROUTES.productDetail.replace(':id', String(p.product_id)), null, null, null]),
      footers: [],
    },
    options: {
      producttype: [{ value: 'sold', label: 'Sold products' }],
      ptype: [
        { value: 'product', label: 'Products' },
        { value: 'service', label: 'Services' },
      ],
    },
  }
}

interface FapiBatchWarehouse {
  warehouse_id: number
  ref: string
  units: number
  pmp: number | null
  stock_value: number | null
  sell_price: number | null
  sell_value: number
  lots: unknown[]
}
interface FapiBatchProduct {
  product_id: number
  ref: string
  label: string
  warehouses: FapiBatchWarehouse[]
  totals: { units: number; pmp_avg: number | null; stock_value: number | null; sell_price_avg: number | null; sell_value: number }
}

const groupedBetween = (n: number | null | undefined, min: number, max: number) => (typeof n === 'number' ? n.toLocaleString('en-US', { minimumFractionDigits: min, maximumFractionDigits: max }) : '')

export async function loadBatchwiseStock(_period: ReportPeriod | null, filters: Record<string, string>): Promise<TableReportPage> {
  const [found, warehouses, products] = await Promise.all([
    allPages(async (page) => {
      const d = await fapiGet<{ items: FapiBatchProduct[]; pagination: { pages: number } }>('/custom/reports/fapi/batchwisestock.php', { product: filters.product || undefined, warehouse: filters.warehouse || undefined, with_stock: filters.with_stock || undefined, subject_to_lot_serial: filters.subject_to_lot_serial || undefined, page, limit: 200 })
      return { items: d.items, pages: d.pagination.pages }
    }),
    fapiGet<{ items: Array<{ id: number; ref: string }> }>('/product/stock/fapi/warehouses.php', { limit: 200 }),
    fapiGet<{ items: Array<{ id: number; ref: string; label: string }> }>('/product/fapi/list.php', { limit: 500 }),
  ])
  // the live layout (16 Dec 2026): one row per product and warehouse with its number of lots, then the cards; the per-product Total rows of the older page are gone
  const rows: string[][] = []
  const links: Array<Array<string | null>> = []
  let units = 0
  let stockValue = 0
  let sellValue = 0
  for (const p of [...found].sort((a, b) => a.product_id - b.product_id)) {
    for (const w of p.warehouses) {
      rows.push([`${p.ref} - ${p.label}`, w.ref, String(w.lots.length), groupedBetween(w.units, 0, 4), groupedBetween(w.pmp, 2, 2), groupedBetween(w.stock_value, 2, 2), groupedBetween(w.sell_price, 2, 2), groupedBetween(w.sell_value, 2, 2)])
      links.push([ROUTES.productDetail.replace(':id', String(p.product_id)), ROUTES.warehouseDetail.replace(':id', String(w.warehouse_id)), null, null, null, null, null, null])
      units += Number(w.units) || 0
      stockValue += Number(w.stock_value) || 0
      sellValue += Number(w.sell_value) || 0
    }
  }
  return {
    // Lots expiring in 30 days (eat-by date) is not shown: newecuenta has no lot-tracked product, so the lot fields were never seen
    cards: [
      { label: 'Stock lines', value: String(rows.length), sub: `${found.length} products` },
      { label: 'Units', value: groupedBetween(units, 0, 4), sub: 'in these warehouses' },
      { label: 'Stock value', value: `${groupedBetween(stockValue, 2, 2)} ZMW`, sub: 'units × average cost (PMP)' },
      { label: 'Sell value', value: `${groupedBetween(sellValue, 2, 2)} ZMW`, sub: 'units × selling price' },
    ],
    table: { headers: ['Product', 'Warehouse', 'Lots', 'Units', 'Average cost (PMP)', 'Stock value', 'Selling price', 'Sell value'], rows, links, footers: [] },
    options: {
      product: products.items.map((p) => ({ value: String(p.id), label: `${p.ref} - ${p.label}` })),
      warehouse: warehouses.items.map((w) => ({ value: String(w.id), label: w.ref })),
      with_stock: [
        { value: '1', label: 'With stock' },
        { value: '0', label: 'Without stock' },
      ],
      subject_to_lot_serial: [{ value: '1', label: 'Yes' }],
    },
  }
}

// ---- Warehouse Summary ----------------------------------------------------------------------------------------------------------------------------

// Classic product/stock/warehousesummaryreport.php: Ref. | Short name location | Value for sell (read on newecuenta 20 Nov 2026: one warehouse, "Warehouse | Warehouse | 77,885.3536").
// The list (warehouses.php) has no values; warehouse.php?id= answers stock.value_at_sale (77885.35362 for the same warehouse, product.price x qty), so one call per
// warehouse adds it. The classic page also offers a date range and a warehouse category filter; the JSON has neither, so they are not offered (one warehouse on
// newecuenta, so what they change could not be compared).
interface FapiWarehouseRow {
  id: number
  ref: string
  location?: string | null
}

const sellValue = (n: number | undefined) => (typeof n === 'number' ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '')

export async function loadWarehouseSummary(): Promise<TableReportPage> {
  const warehouses = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiWarehouseRow[]; pagination: { pages: number } }>('/product/stock/fapi/warehouses.php', { limit: PAGE, page })
    return { items: d.items, pages: d.pagination.pages }
  })
  const values = await Promise.all(
    warehouses.map(async (w) => (await fapiGet<{ stock?: { value_at_sale?: number } }>('/product/stock/fapi/warehouse.php', { id: w.id })).stock?.value_at_sale),
  )
  return {
    table: {
      headers: ['Ref.', 'Short name location', 'Value for sell'],
      rows: warehouses.map((w, i) => [w.ref, w.location ?? '', sellValue(values[i])]),
      links: warehouses.map((w) => [ROUTES.warehouseDetail.replace(':id', String(w.id)), null, null]),
      footers: [],
    },
    options: {},
  }
}

// ---- Products/Services by popularity ----------------------------------------------------------------------------------------------------------------

export async function loadPopularity(filters: Record<string, string>): Promise<TableReportPage> {
  const mode = (filters.mode || 'facture') as PopularityMode
  const first = await getProductPopularity({ mode, page: 1, limit: 200 })
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await getProductPopularity({ mode, page, limit: 200 })).items)
  const items = first.items.concat(...rest)
  const modes = (first as unknown as { modes?: Record<string, string> }).modes ?? {}
  return {
    table: {
      headers: ['Ref.', 'Type', 'Label', 'Qty'],
      rows: items.map((i) => [i.ref, i.type === 1 ? 'Service' : 'Product', i.label, String(i.qty)]),
      links: items.map((i) => [ROUTES.productDetail.replace(':id', String(i.product_id)), null, null, null]),
      footers: [],
    },
    options: { mode: Object.entries(modes).map(([value, label]) => ({ value, label })) },
  }
}

// ---- Product List and Service list -----------------------------------------------------------------------------------------------------------------
// Checked on newecuenta, 20 Nov 2026, against product/listreport.php?type=0 (114 rows) and listreportservices.php?type=1 (2 rows), field by field: ref, label, barcode,
// selling price (price_ttc with "Inc. tax" when price_base_type is TTC, else price with "Excl. tax"), stock limit for alert and physical stock agree; a product with no stock
// figure (null) prints 0, as the classic list does. Since 21 Nov 2026 the JSON also has entity_label (Environment) and duration (Service "Duration"); both are shown, in
// the classic column order (Product List: ... Physical Stock | Environment | Availability; Service list: Ref | Label | Barcode | Duration | Selling price | Environment).
// Not in the JSON, so not shown: Availability (no field defines it: tosell / tobuy are 1 on every row while the classic list says Not Available on 97). The classic list
// prints a price excluding tax with up to 5 decimals (73.2759); the JSON has 2 (73.28). stock_alert is null when no reorder level is set (an empty cell, as classic).

interface FapiProductRow {
  id: number
  ref: string
  label: string
  barcode: string | null
  price: number
  price_ttc: number
  price_base_type: string
  stock: number | null
  stock_alert: number | null
  entity_label?: string | null
  duration?: string | null
}

const grouped = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const sellingPrice = (p: FapiProductRow) => (p.price_base_type === 'TTC' ? `${grouped(p.price_ttc)} Inc. tax` : `${grouped(p.price)} Excl. tax`)

async function listProducts(type: 0 | 1): Promise<FapiProductRow[]> {
  return allPages(async (page) => {
    const d = await fapiGet<{ items: FapiProductRow[]; pagination: { pages: number } }>('/product/fapi/list.php', { type, limit: PAGE, page })
    return { items: d.items, pages: d.pagination.pages }
  })
}

export async function loadProductList(): Promise<TableReportPage> {
  const rows = await listProducts(0)
  return {
    table: {
      headers: ['Ref.', 'Label', 'Barcode', 'Selling price', 'Stock limit for alert', 'Physical Stock', 'Environment'],
      rows: rows.map((p) => [`${p.label} Ref: ${p.ref}`, p.label, p.barcode ?? '', sellingPrice(p), p.stock_alert == null ? '' : String(p.stock_alert), String(p.stock ?? 0), p.entity_label ?? '']),
      links: rows.map((p) => [ROUTES.productDetail.replace(':id', String(p.id)), null, null, null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

export async function loadServiceList(): Promise<TableReportPage> {
  const rows = await listProducts(1)
  return {
    table: {
      headers: ['Ref.', 'Label', 'Barcode', 'Duration', 'Selling price', 'Environment'],
      rows: rows.map((p) => [`${p.label} Ref: ${p.ref}`, p.label, p.barcode ?? '', p.duration ?? '', sellingPrice(p), p.entity_label ?? '']),
      links: rows.map((p) => [ROUTES.productDetail.replace(':id', String(p.id)), null, null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

// ---- Best Selling Products --------------------------------------------------------------------------------------------------------------------------
// compta/resultat/fapi/best_product.php (built 25 Nov 2026, the first report fapi that reproduces a classic report query): every product on a non-draft customer invoice, with
// the number of invoices and the quantity sold, most invoices first, all time. Checked live on newecuenta, 25 Nov 2026, against compta/resultat/best_product.php: the same 11
// products with the same invoice counts and quantities (Beer 73 / 101, BLACK LABLE 5 / 5.1 ...); only the order among products with equal counts differs. The classic page's
// period box does not filter (a posted period gives the same 11 rows), so there is no period here. The classic "View" link opens the product's margins page, which the React
// product page does not have (no Margins tab), so that column is not shown; the product name links to the product. The "Product Id" column of the classic page holds the ref.

interface FapiBestProductRow {
  product_id: number
  ref: string
  label: string
  invoice_count: number
  qty_sold: number
  total_ttc: number
  total_ht?: number
}

// The live page also has Top N and Quantity / Revenue / Margin ordering (14 Dec 2026): applied here to the rows of the fapi (Margin is not in the answer).
// Its period, sales rep, invoice status and customer filters are not parameters of best_product.php / best_service.php (GET-checked 14 Dec 2026: ignored).
const BEST_OPTIONS = {
  top: [10, 20, 50, 100].map((n) => ({ value: String(n), label: `Top ${n}` })),
  sort: [{ value: 'revenue', label: 'Revenue' }],
}
function pickBest(rows: FapiBestProductRow[], filters: Record<string, string>) {
  // the live page ranks by Quantity by default (16 Dec 2026)
  const sorted = !filters.sort || filters.sort === 'qty' ? [...rows].sort((a, b) => b.qty_sold - a.qty_sold) : filters.sort === 'revenue' ? [...rows].sort((a, b) => b.total_ttc - a.total_ttc) : rows
  return filters.top ? sorted.slice(0, Number(filters.top)) : sorted
}

export async function loadBestProducts(filters: Record<string, string> = {}): Promise<TableReportPage> {
  const all = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiBestProductRow[]; pagination: { pages: number } }>('/compta/resultat/fapi/best_product.php', { limit: PAGE, page })
    return { items: d.items, pages: d.pagination.pages }
  })
  const rows = pickBest(all, filters)
  return {
    // the live cards (16 Dec 2026); Margin is not in best_product.php, so that card and column are not shown
    cards: [
      { label: 'Products sold', value: String(rows.length), sub: 'in this period' },
      { label: 'Units sold', value: grouped(rows.reduce((n, p) => n + Number(p.qty_sold), 0)) },
      { label: 'Revenue', value: `${grouped(rows.reduce((n, p) => n + Number(p.total_ht ?? 0), 0))} ZMW`, sub: 'excl. VAT' },
    ],
    table: {
      headers: ['#', 'Product', 'Qty', 'Invoices', 'Revenue'],
      rows: rows.map((p, i) => [String(i + 1), `${p.label}\n${p.ref}`, String(p.qty_sold), String(p.invoice_count), grouped(Number(p.total_ht ?? 0))]),
      links: rows.map((p) => [null, ROUTES.productDetail.replace(':id', String(p.product_id)), null, null, null]),
      footers: [],
    },
    options: BEST_OPTIONS,
  }
}

// ---- Best Selling Services --------------------------------------------------------------------------------------------------------------------------
// compta/resultat/fapi/best_service.php (built 25 Nov 2026, same shape as best_product.php, services only). Checked live on newecuenta, 25 Nov 2026, against
// compta/resultat/best_service.php: the same 2 services in the same order with the same invoice counts, quantities and totals (PW-SVC-INST 24 / 142 / 164,720.00,
// PW-INTEREST 7 / 7 / 812.00). The classic "Service Amount" column prints 0.00 on both rows and no JSON field equals it (price_ttc says 1160 for PW-SVC-INST), so that column
// is not shown; the classic "View" link opens the product's margins page, which the React product page does not have, so it is not shown either.

export async function loadBestServices(): Promise<TableReportPage> {
  const rows = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiBestProductRow[]; pagination: { pages: number } }>('/compta/resultat/fapi/best_service.php', { limit: PAGE, page })
    return { items: d.items, pages: d.pagination.pages }
  })
  return {
    table: {
      headers: ['Service Name', 'Service Id', 'No of Invoice', 'Sold', 'Total Sold Price'],
      rows: rows.map((p) => [p.label, p.ref, String(p.invoice_count), String(p.qty_sold), grouped(p.total_ttc)]),
      links: rows.map((p) => [ROUTES.productDetail.replace(':id', String(p.product_id)), null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

// ---- Invoiced By Internal User ----------------------------------------------------------------------------------------------------------------------
// compta/stats/fapi/cabyuser.php (built 25 Nov 2026): the classic cabyuser.php query for the invoiced mode (CREANCES-DETTES): non-draft customer invoices per author, most invoices
// first, ?start= / ?end= (YYYY-MM-DD); with no period the current fiscal year, as the classic page does. Checked live on newecuenta, 25 Nov 2026, against compta/stats/cabyuser.php:
// the same 3 authors with the same invoice counts, amounts excluding and including tax, percentages and totals (164,657.0629 / 191,002.19), for the fiscal year and for 1-30 Nov
// (Admin 26 / 142,988.7931 / 165,867.00). Not in the JSON, so not shown: the "conversion Amount (INR)" column (the multicurrency artefact of BUG-134), the empty "Other statistics"
// column and the Currency filter (multicurrency_code is ignored by the endpoint). The collected mode (RECETTES-DEPENSES) answers 422, so only the invoiced mode exists here.

interface FapiTurnoverUser {
  user_id: number
  name: string
  invoice_count: number
  amount_ht: number
  amount_ttc: number
  percent: number
}

// the classic list prints an amount excluding tax with up to 4 decimals (21,957.0629; 142,700.00) and one including tax with 2
const upToFourDecimals = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })

export async function loadTurnoverUsers(period: ReportPeriod | null): Promise<TableReportPage> {
  const d = await fapiGet<{ items: FapiTurnoverUser[]; totals: { amount_ht: number; amount_ttc: number } }>('/compta/stats/fapi/cabyuser.php', period ? { start: period.start, end: period.end } : {})
  return {
    table: {
      headers: ['User', 'Amount (excl. tax)', 'Invoice Count', 'Amount (inc. tax)', 'Percentage'],
      rows: d.items.map((u) => [u.name, upToFourDecimals(u.amount_ht), String(u.invoice_count), grouped(u.amount_ttc), `${Number(u.percent.toFixed(2))}%`]),
      links: d.items.map(() => [null, null, null, null, null]),
      footers: d.items.length ? [['Total', upToFourDecimals(d.totals.amount_ht), '', grouped(d.totals.amount_ttc), '']] : [],
    },
    options: {},
    // the live cards (16 Dec 2026); live's Conversion amount card and column are not in the JSON (multicurrency omitted)
    cards: [
      { label: 'Users', value: String(d.items.length) },
      { label: 'Amount (inc. tax)', value: grouped(d.totals.amount_ttc), sub: 'Total' },
      ...(d.items.length ? [[...d.items].sort((a, b) => b.amount_ttc - a.amount_ttc)[0]].map((u) => ({ label: 'Top user', value: u.name, sub: grouped(u.amount_ttc) })) : []),
    ],
  }
}

// ---- Invoiced By Third Parties ----------------------------------------------------------------------------------------------------------------------
// compta/stats/fapi/turnovertprepo.php (built 25 Nov 2026): the classic turnovertprepo.php query for the invoiced mode (CREANCES-DETTES): non-draft customer invoices per third party,
// with no period the current fiscal year, as the classic page does. Checked live on newecuenta, 25 Nov 2026, against compta/stats/turnovertprepo.php: the same 2 third parties with the
// same amounts excluding and including tax, percentages (86.66 / 13.34) and totals (164,657.0629 / 191,002.19). The classic page lists the third parties by company name (its own sort
// inputs are sortfield=nom, sortorder=asc; name descending reverses it) while the endpoint answers them by id, so the rows are sorted by name here. Not shown: the classic "Other
// statistics" column (icons that open statistics pages, no text). The collected mode (RECETTES-DEPENSES) answers 422, so only the invoiced mode exists here.

interface FapiTurnoverThirdParty {
  socid: number
  name: string
  zip: string | null
  town: string | null
  country: string | null
  amount_ht: number
  amount_ttc: number
  percent: number
}

export async function loadTurnoverThirdParties(): Promise<TableReportPage> {
  const d = await fapiGet<{ items: FapiTurnoverThirdParty[]; totals: { amount_ht: number; amount_ttc: number } }>('/compta/stats/fapi/turnovertprepo.php', {})
  const items = [...d.items].sort((a, b) => a.name.localeCompare(b.name))
  return {
    table: {
      headers: ['Company', 'Zip Code', 'City', 'Country', 'Amount (excl. tax)', 'Amount (inc. tax)', 'Percentage'],
      rows: items.map((t) => [t.name, t.zip ?? '', t.town ?? '', t.country ?? '', upToFourDecimals(t.amount_ht), grouped(t.amount_ttc), `${Number(t.percent.toFixed(2))}%`]),
      links: items.map((t) => [ROUTES.customerDetail.replace(':id', String(t.socid)), null, null, null, null, null, null]),
      footers: items.length ? [['Total', '', '', '', upToFourDecimals(d.totals.amount_ht), grouped(d.totals.amount_ttc), '']] : [],
    },
    options: {},
  }
}

// ---- Purchase Turnover By vendor --------------------------------------------------------------------------------------------------------------------
// compta/stats/fapi/supplier_turnover_by_thirdparty.php (built 26 Nov 2026): the classic supplier_turnover_by_thirdparty.php query for the invoiced mode (CREANCES-DETTES): non-draft
// vendor invoices per vendor. Checked live on newecuenta, 26 Nov 2026: the endpoint answers 0 vendors and totals 0, and the classic page prints the same header row with no data
// ("No data available in table"), so only the empty state is verified; real rows are untested until purchase invoices exist. Same columns and layout as Invoiced By Third Parties (the
// customer mirror); the classic "Other statistics" column (icons only) is not shown. The endpoint also takes name / zip / town / country / socid / category filters and a period
// (date_from / date_to); the page offers none of them yet, so none are sent. BOOKKEEPING answers 400 (only CREANCES-DETTES and RECETTES-DEPENSES exist).

interface FapiSupplierTurnoverRow {
  socid: number
  name: string
  zip: string | null
  town: string | null
  country: string | null
  amount_ht: number
  amount_ttc: number
  percent: number
}

export async function loadTurnoverVendors(): Promise<TableReportPage> {
  const d = await fapiGet<{ items: FapiSupplierTurnoverRow[]; totals: { amount_ht: number; amount_ttc: number } }>('/compta/stats/fapi/supplier_turnover_by_thirdparty.php', { modecompta: 'CREANCES-DETTES' })
  const items = [...d.items].sort((a, b) => a.name.localeCompare(b.name))
  return {
    table: {
      headers: ['Company', 'Zip Code', 'City', 'Country', 'Amount (excl. tax)', 'Amount (inc. tax)', 'Percentage'],
      rows: items.map((t) => [t.name, t.zip ?? '', t.town ?? '', t.country ?? '', upToFourDecimals(t.amount_ht), grouped(t.amount_ttc), percentText(t.percent)]),
      links: items.map((t) => [ROUTES.customerDetail.replace(':id', String(t.socid)), null, null, null, null, null, null]),
      footers: items.length ? [['Total', '', '', '', upToFourDecimals(d.totals.amount_ht), grouped(d.totals.amount_ttc), '']] : [],
    },
    options: {},
  }
}

// ---- By product and service -------------------------------------------------------------------------------------------------------------------------
// compta/stats/fapi/cabyprodserv.php (built 25 Nov 2026): the classic cabyprodserv.php query for the invoiced mode (CREANCES-DETTES): invoice lines per product or service (credit-note
// quantities subtracted), with no period the current fiscal year, as the classic page does. Checked live on newecuenta, 25 Nov 2026, against compta/stats/cabyprodserv.php: the same 14
// rows in the same order with the same quantity, percentages and amounts excluding and including tax (13 of 14 identically formatted) and the same totals (243.9 / 164,662.5447 /
// 191,008.55). The row of payments that belong to no product carries the endpoint's own label ("Payments not linked to a product"; the classic page says "Payment not linked to any
// product / service") and its last percentage is 0 where the classic page prints "-0%". Not shown: the classic category / sub-category and type filters (the endpoint has `type` 0 | 1
// but the page offers no filter) and the 100% of the total row. The collected mode (RECETTES-DEPENSES) answers 422, so only the invoiced mode exists here.

interface FapiTurnoverProduct {
  product_id: number
  ref: string
  label: string
  qty: number
  amount_ht: number
  amount_ttc: number
  qty_percent: number
  amount_percent: number
}

const percentText = (n: number) => `${Number(n.toFixed(2))}%`

export async function loadTurnoverProducts(): Promise<TableReportPage> {
  const d = await fapiGet<{ items: FapiTurnoverProduct[]; totals: { qty: number; amount_ht: number; amount_ttc: number } }>('/compta/stats/fapi/cabyprodserv.php', {})
  return {
    table: {
      headers: ['Product', 'Quantity', 'Percentage', 'Amount (excl. tax)', 'Amount (inc. tax)', 'Percentage'],
      rows: d.items.map((p) => [p.label, String(Number(p.qty)), percentText(p.qty_percent), upToFourDecimals(p.amount_ht), grouped(p.amount_ttc), percentText(p.amount_percent)]),
      links: d.items.map((p) => [p.product_id > 0 ? ROUTES.productDetail.replace(':id', String(p.product_id)) : null, null, null, null, null, null]),
      footers: d.items.length ? [['Total', String(Number(d.totals.qty.toFixed(4))), '', upToFourDecimals(d.totals.amount_ht), grouped(d.totals.amount_ttc), '']] : [],
    },
    options: {},
  }
}

// ---- Turnover invoiced by sale tax rate -------------------------------------------------------------------------------------------------------------
// compta/stats/fapi/byratecountry.php (built 25 Nov 2026, the classic byratecountry.php queries for the invoiced mode): checked live on newecuenta, 25 Nov 2026, against
// compta/stats/byratecountry.php?modecompta=CREANCES-DETTES: the same 2 sales rows (16 / Product / 21,963.4068 and 16 / Service / 142,699.1379) with the same 12 monthly amounts and
// totals, the same total row (164,662.5447) and the same empty purchases block. Differences: the country name is the DB label in French ("Zambie"; the classic page prints "Zambia"), so
// the English name of the country code is used, as the product card does for the origin country; the endpoint also returns the VAT code dictionary (vat_rates), which the classic
// page does not print, so it is not shown. `months` are keyed by calendar month and `fiscal_month_start` says where the classic page starts its columns (1 on newecuenta, so Jan..Dec;
// another start was not seen live). The collected mode (RECETTES-DEPENSES) answers 422.

interface FapiRateItem {
  vat_rate: number
  product_type: number
  country_code: string | null
  country: string | null
  months: Record<string, number>
  total_ht: number
}
interface FapiRateBlock {
  items: FapiRateItem[]
  per_month: Record<string, number>
  total_ht: number
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const statementCell = (text: string, head = false): StatementCell => ({ text, colSpan: 1, rowSpan: 1, head })

function englishCountry(code: string | null, label: string | null): string {
  if (code) {
    try {
      const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code)
      if (name && name !== code) return name
    } catch {
      /* an unknown code: fall back to the label the endpoint sent */
    }
  }
  return label ?? ''
}

export async function loadTurnoverTaxRate(): Promise<StatementTable[]> {
  const d = await fapiGet<{ fiscal_month_start: number; sales: FapiRateBlock; purchases: FapiRateBlock }>('/compta/stats/fapi/byratecountry.php', {})
  const start = d.fiscal_month_start >= 1 && d.fiscal_month_start <= 12 ? d.fiscal_month_start : 1
  const order = Array.from({ length: 12 }, (_, i) => ((start - 1 + i) % 12) + 1)
  const amounts = (months: Record<string, number>) => order.map((m) => upToFourDecimals(Number(months[String(m)] ?? 0)))
  const header = (title: string) => [statementCell(title, true), statementCell('Product or Service', true), statementCell('Country', true), ...order.map((m) => statementCell(MONTH_NAMES[m - 1], true)), statementCell('Total (excl. tax)', true)]
  const block = (title: string, b: FapiRateBlock) => [
    header(title),
    ...b.items.map((r) => [statementCell(String(Number(r.vat_rate))), statementCell(r.product_type === 1 ? 'Service' : 'Product'), statementCell(englishCountry(r.country_code, r.country)), ...amounts(r.months).map((a) => statementCell(a)), statementCell(upToFourDecimals(r.total_ht))]),
    [statementCell(''), statementCell(''), statementCell(''), ...amounts(b.per_month).map((a) => statementCell(a)), statementCell(upToFourDecimals(b.total_ht))],
  ]
  return [[...block('Turnover invoiced by sale tax rate', d.sales), ...block('Purchase by sale tax rate', d.purchases)]]
}

export const STATEMENT_LOADERS: Record<string, () => Promise<StatementTable[]>> = {
  'turnover-tax-rate': () => loadTurnoverTaxRate(),
}

// ---- Unpaid Customer List ---------------------------------------------------------------------------------------------------------------------------
// compta/facture/fapi/due_payments.php ("customers owed, with ageing", as of ?date=, default today): the validated unpaid invoices (status 1, not paid) with days overdue and an
// ageing bucket, remaining = total - paid - credited. The bucket names are the ones of aging.php (current, 1-30, 31-60, 61-90, 90+). Checked live on newecuenta, 20 Nov 2026: 27
// invoices, 2 customers, remaining 78,382.80. The classic Aging pages count other invoices (108,184.80; AN-187), which is why this list is not a copy of them.

interface FapiDueRow {
  invoice_id: number
  ref: string
  socid: number
  third_party_name: string
  invoice_date: string
  due_date: string
  days_overdue: number
  aging_bucket: string
  total_ttc: number
  paid: number
  credited: number
  remaining: number
  currency: string
}

const AGING_LABELS: Record<string, string> = { current: 'Current', d1_30: '1-30 days', d31_60: '31-60 days', d61_90: '61-90 days', d90_plus: '90+ days' }

export async function loadUnpaidCustomers(period: ReportPeriod | null): Promise<TableReportPage> {
  const date = period?.start ?? new Date().toISOString().slice(0, 10)
  const rows = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiDueRow[]; pagination: { pages: number } }>('/compta/facture/fapi/due_payments.php', { date, limit: PAGE, page })
    return { items: d.items, pages: d.pagination.pages }
  })
  const sum = (pick: (r: FapiDueRow) => number) => grouped(rows.reduce((total, r) => total + pick(r), 0))
  return {
    table: {
      headers: ['Invoice', 'Customer', 'Invoice date', 'Due date', 'Days overdue', 'Ageing', 'Amount (inc. tax)', 'Paid', 'Credited', 'Remaining'],
      rows: rows.map((r) => [r.ref, r.third_party_name, r.invoice_date, r.due_date, String(r.days_overdue), AGING_LABELS[r.aging_bucket] ?? r.aging_bucket, grouped(r.total_ttc), grouped(r.paid), grouped(r.credited), grouped(r.remaining)]),
      links: rows.map((r) => [ROUTES.invoiceDetail.replace(':id', String(r.invoice_id)), ROUTES.customerDetail.replace(':id', String(r.socid)), null, null, null, null, null, null, null, null]),
      footers: rows.length ? [['Total', '', '', '', '', '', sum((r) => r.total_ttc), sum((r) => r.paid), sum((r) => r.credited), sum((r) => r.remaining)]] : [],
    },
    options: {},
  }
}

// ---- Accountant: General Ledger, the four journals and the list of accounting accounts ----------------------------------------------------------------------
// accountancy/fapi/list.php (one row per ledger line: piece_num, code_journal, doc_date, doc_ref, numero_compte, subledger_account, label_operation, debit,
// credit, cur_debit, cur_credit, currency_code, currency_amo, date_export) and accountancy/fapi/coa.php?action=list. The classic reports print these columns;
// with no period chosen the page lists every line (nofiscalyear), as the classic page does.

interface FapiLedgerReportLine {
  piece_num: string
  piece_url: string
  code_journal: string
  doc_date: string | null
  doc_ref: string
  doc_url: string
  numero_compte: string
  subledger_account: string
  label_operation: string
  debit: number
  credit: number
  cur_debit: number
  cur_credit: number
  currency_code: string
  currency_amo: number
  date_export: string | null
}

const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '')
const amount = (n: number | null | undefined) => (typeof n === 'number' ? n.toFixed(2) : '')

async function ledgerLines(period: ReportPeriod | null, journal?: string): Promise<FapiLedgerReportLine[]> {
  const scope: Record<string, string | number> = period ? { search_date_start: period.start, search_date_end: period.end } : { nofiscalyear: 1 }
  if (journal) scope.search_ledger_code = journal
  return allPages(async (page) => {
    const d = await fapiGet<{ items: FapiLedgerReportLine[]; pagination: { page: number; pages: number } }>('/accountancy/fapi/list.php', { ...scope, limit: 200, page: page - 1 })
    return { items: d.items, pages: d.pagination.pages }
  })
}

const pieceRoute = (l: FapiLedgerReportLine) => (l.piece_num ? ROUTES.ledgerPieceDetail.replace(':pieceNum', l.piece_num) : null)

export async function loadGeneralLedger(period: ReportPeriod | null): Promise<TableReportPage> {
  const lines = await ledgerLines(period)
  return {
    table: {
      headers: ['Num. transaction', 'Journal', 'Date', 'Accounting Doc.', 'Label', 'Conversion Debit', 'Conversion Credit', 'currency Code', 'Currency Amount', 'Debit(ZMW)', 'Credit(ZMW)', 'Date export'],
      rows: lines.map((l) => [l.piece_num, l.code_journal, day(l.doc_date), l.doc_ref, `${l.numero_compte} ${l.label_operation}`.trim(), amount(l.cur_debit), amount(l.cur_credit), l.currency_code, amount(l.currency_amo), amount(l.debit), amount(l.credit), day(l.date_export)]),
      links: lines.map((l) => [pieceRoute(l), null, null, null, null, null, null, null, null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

export async function loadJournalReport(journal: string, period: ReportPeriod | null): Promise<TableReportPage> {
  const lines = await ledgerLines(period, journal)
  return {
    table: {
      headers: ['Num. transaction', 'Journal', 'Date', 'Accounting Doc.', 'Account', 'Subledger account', 'Label', 'Debit', 'Credit'],
      rows: lines.map((l) => [l.piece_num, l.code_journal, day(l.doc_date), l.doc_ref, l.numero_compte, l.subledger_account, l.label_operation, amount(l.debit), amount(l.credit)]),
      links: lines.map((l) => [pieceRoute(l), null, null, null, null, null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

// The classic list prints Account number | Label | Short label | Parentcategory | Group of account | Reconcilable. Parentcategory (the sub-group, "Non-current assets-Fixed
// assets") is not in coa.php?action=list, so that column is left out rather than filled with the parent account (which an earlier version printed under that
// heading); Group of account is the answer's pcg_type (ASSETS, EXPENSE ...) as in the classic list.
export async function loadChartOfAccounts(): Promise<TableReportPage> {
  const rows = await loadAllAccounts()
  return {
    table: {
      headers: ['Account number', 'Label', 'Short label', 'Group of account', 'Reconcilable'],
      rows: rows.map((a) => [a.account_number, a.label, a.labelshort, a.pcg_type, a.reconcilable ? 'Yes' : 'No']),
      links: rows.map((a) => [ROUTES.ledgerAccountCard.replace(':id', String(a.id)), null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

// ---- Tax Accounts -----------------------------------------------------------------------------------------------------------------------------------
// The classic entry admin/dictreport.php?id=10&from=accountancy is the "Vat accounts" dictionary (llx_c_tva), the same rows General Ledger > Setup > Vat accounts reads from
// accountancy/fapi/vat_accounts.php. Compared on newecuenta on 22 Nov 2026: the same 9 rates (code, rate, note) in the same order (by code). The report page prints Include tax 2 /
// Rate 2 / Include tax 3 / Rate 3 empty when the local tax type is 0 (all 9 rows) and the stored accounting codes (all empty). NPR: the report page prints "unknown" for 0, the
// standard dictionary page admin/dict.php?id=10 prints "No" for the same field; Yes / No is used here. Country: both classic pages print "ZM - Zambia"; vat_accounts.php answers
// the code (ZM) and the label "Zambie", so this list prints "ZM - Zambie" (backend gap).

interface FapiVatAccountRow {
  rowid: number
  code: string
  rate: number | string
  country: string | null
  country_code: string | null
  recuperableonly: number | string
  note: string | null
  accountancy_code_sell: string | null
  accountancy_code_buy: string | null
  localtax1: string | number | null
  localtax1_type: string | number | null
  localtax2: string | number | null
  localtax2_type: string | number | null
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v))
// a local tax of type 0 is not used: the classic report leaves its type and rate empty
const localTax = (type: unknown, rate: unknown): [string, string] => (text(type) === '' || text(type) === '0' ? ['', ''] : [text(type), text(rate)])

export async function loadTaxAccounts(): Promise<TableReportPage> {
  const d = await fapiGet<{ items: FapiVatAccountRow[] }>('/accountancy/fapi/vat_accounts.php', { options: 0 })
  const rows = [...d.items].sort((a, b) => text(a.country_code).localeCompare(text(b.country_code)) || text(a.code).localeCompare(text(b.code), 'en', { numeric: true }))
  return {
    table: {
      headers: ['Country', 'Code', 'Rate', 'Include tax 2', 'Rate 2', 'Include tax 3', 'Rate 3', 'NPR', 'Sale account. code', 'Purchase account. code', 'Note'],
      rows: rows.map((r) => [
        [text(r.country_code), text(r.country)].filter(Boolean).join(' - '),
        text(r.code),
        text(r.rate),
        ...localTax(r.localtax1_type, r.localtax1),
        ...localTax(r.localtax2_type, r.localtax2),
        Number(r.recuperableonly) === 1 ? 'Yes' : 'No',
        text(r.accountancy_code_sell),
        text(r.accountancy_code_buy),
        text(r.note),
      ]),
      footers: [],
    },
    options: {},
  }
}

// ---- Recurring Invoice Details --------------------------------------------------------------------------------------------------------------------
// The classic entry compta/facture/invoicetemplate_list.php ("Recurring invoices") fills its table from the session-only compta/sales/api/recurring_invoices_list.php;
// compta/facture/fapi/recurring_invoices.php answers the same templates (the Template Invoices page reads it too). Compared on newecuenta on 22 Nov 2026: one template, the
// same on both (t, Walking, 0.00 / 0.00 / 0.00, recurring, 1 m, 0 generated, no latest generation, next 11/05/2026, Active). The classic Third-party cell also prints the
// customer code (CU2609-00001), which the answer does not carry (backend gap); the Events column is empty on the classic page.

interface FapiRecurringRow {
  id: number
  ref: string
  socid: number | null
  thirdparty_name: string | null
  total_ht: number
  total_vat: number
  total_ttc: number
  frequency: number
  unit_frequency: string | null
  nb_gen_done: number
  nb_gen_max: number
  date_last_gen: string | null
  date_when: string | null
  status_label: string
  suspended?: number
}

const usDay = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? usDate(iso.slice(0, 10)) : '—')

const UNIT_LABEL: Record<string, string> = { d: 'Day', m: 'Month', y: 'Year' }

export async function loadRecurringInvoices(filters: Record<string, string> = {}): Promise<TableReportPage> {
  // totals.pending (round 20, BUG-245): the templates due to run, which live prints as "1 pending" beside its Run recurring button (newecuenta, 28 Dec
  // 2026). Run recurring itself is a write with no key API, so it is not offered.
  let pending: number | null = null
  const all = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiRecurringRow[]; pagination: { pages: number }; totals?: { pending?: number } }>('/compta/facture/fapi/recurring_invoices.php', { limit: PAGE, page, status: filters.status || undefined })
    if (page === 1 && d.totals?.pending != null) pending = Number(d.totals.pending)
    return { items: d.items, pages: d.pagination.pages }
  })
  const rows = all.filter((r) => (!filters.recurring || (r.frequency > 0) === (filters.recurring === '1')) && (!filters.unit || r.unit_frequency === filters.unit))
  const next = rows.map((r) => r.date_when).filter((d): d is string => Boolean(d)).sort()[0] ?? null
  return {
    note: pending != null ? `${pending} pending` : undefined,
    // the live cards (16 Dec 2026)
    cards: [
      { label: 'Templates', value: String(rows.length), sub: 'in this view' },
      { label: 'Active', value: String(rows.filter((r) => r.status_label === 'Active').length), sub: 'recurring & running' },
      { label: 'Suspended', value: String(rows.filter((r) => r.status_label === 'Suspended').length), sub: 'paused templates' },
      { label: 'Total TTC', value: `${grouped(rows.reduce((n, r) => n + Number(r.total_ttc), 0))} ZMW`, sub: next ? `next run: ${usDay(next)}` : undefined },
    ],
    table: {
      // the live Actions column (row buttons) is not built; the older Events column is gone on live
      headers: ['Ref', 'Third-party', 'Amount HT', 'VAT', 'Amount TTC', 'Recurring', 'Frequency', 'Gen. Done', 'Last Generation', 'Next Execution', 'Status'],
      rows: rows.map((r) => {
        const recurring = r.frequency > 0
        return [
          r.ref,
          r.thirdparty_name ?? '',
          grouped(r.total_ht),
          grouped(r.total_vat),
          grouped(r.total_ttc),
          recurring ? 'Yes' : 'No',
          // live: '1 × Month'
          recurring ? `${r.frequency} × ${UNIT_LABEL[r.unit_frequency ?? ''] ?? r.unit_frequency ?? ''}`.trim() : '',
          recurring ? `${r.nb_gen_done}${r.nb_gen_max > 0 ? ` / ${r.nb_gen_max}` : ''}` : '',
          usDay(r.date_last_gen),
          usDay(r.date_when),
          r.status_label,
        ]
      }),
      links: rows.map((r) => [null, r.socid ? ROUTES.customerDetail.replace(':id', String(r.socid)) : null, null, null, null, null, null, null, null, null, null]),
      // the live totals row
      footers: rows.length ? [[`Filtered totals (${rows.length} templates)`, '', grouped(rows.reduce((n, r) => n + Number(r.total_ht), 0)), grouped(rows.reduce((n, r) => n + Number(r.total_vat), 0)), grouped(rows.reduce((n, r) => n + Number(r.total_ttc), 0)), '', '', '', '', '', '']] : [],
    },
    options: {
      status: [
        { value: '0', label: 'Draft' },
        { value: '1', label: 'Active' },
        { value: '-1', label: 'Suspended' },
      ],
      recurring: [
        { value: '1', label: 'Yes' },
        { value: '0', label: 'No' },
      ],
      unit: [
        { value: 'd', label: 'Day' },
        { value: 'm', label: 'Month' },
        { value: 'y', label: 'Year' },
      ],
    },
  }
}

// ---- List of expense reports ------------------------------------------------------------------------------------------------------------------------
// The classic report (expensereport/expensereport.php, table #example) lists llx_expensereport; expensereport/fapi/list.php lists the same table
// (it already feeds the Expense reports page, expenseReportsList.queries.ts). The proposed report fapi (expensereport/fapi/expensereport.php) answers
// 404 on newecuenta (25 Nov 2026), so the list is read instead. The status filter is sent to the fapi; the period is applied to the start date here.
// The classic "Category Name" and "User Details" filters have no list parameter documented, so they are not offered. newecuenta holds no expense
// report, so a row has not been compared with the classic page.
export async function loadExpenseReports(period: ReportPeriod | null, filters: Record<string, string>): Promise<TableReportPage> {
  const status = filters.search_status && filters.search_status !== '-1' ? filters.search_status : undefined
  const items = await allPages(async (page) => {
    const d = await fapiGet<{ items: FapiClassicExpenseItem[]; pagination: { pages: number } }>('/expensereport/fapi/list.php', { page, limit: PAGE, status })
    return { items: d.items, pages: d.pagination.pages }
  })
  const inPeriod = (iso: string) => !period || !iso || (iso.slice(0, 10) >= period.start && iso.slice(0, 10) <= period.end)
  const rows = items.filter((r) => inPeriod(r.date_debut)).map(mapClassicExpenseItem)
  return {
    table: {
      headers: ['Ref.', 'User', 'Start date', 'End date', 'Amount (excl. tax)', 'VAT', 'Amount (inc. tax)', 'Status'],
      rows: rows.map((r) => [r.ref, r.user, r.dateStart, r.dateEnd, r.totalHt, r.totalTva, r.totalTtc, r.status]),
      links: rows.map((r) => [ROUTES.expenseReportDetail.replace(':id', String(r.id)), null, null, null, null, null, null, null]),
      footers: [],
    },
    options: { search_status: EXPENSE_REPORT_STATUS_OPTIONS.filter((o) => o.value !== '') },
    // the live cards (16 Dec 2026). Waiting approval = status Validated, Approved, not paid = status Approved, read from status_label: newecuenta has no
    // expense report, so the label match is NOT VERIFIED on real rows.
    cards: expenseReportCards(items.filter((r) => inPeriod(r.date_debut))),
  }
}

function expenseReportCards(items: Array<{ total_ht: number; total_tva: number; total_ttc: number; status_label: string }>) {
  const zmw = (n: number) => `${grouped(n)} ZMW`
  const add = (list: typeof items, f: (r: (typeof items)[number]) => number) => list.reduce((a, r) => a + (Number(f(r)) || 0), 0)
  const waiting = items.filter((r) => /^validated/i.test(r.status_label))
  const approved = items.filter((r) => /^approved/i.test(r.status_label))
  return [
    { label: 'Amount (inc. tax)', value: zmw(add(items, (r) => r.total_ttc)), sub: `${items.length} expense reports` },
    { label: 'Amount (excl. tax)', value: zmw(add(items, (r) => r.total_ht)), sub: 'all listed reports' },
    { label: 'VAT', value: zmw(add(items, (r) => r.total_tva)), sub: 'all listed reports' },
    { label: 'Waiting approval', value: zmw(add(waiting, (r) => r.total_ttc)), sub: `${waiting.length} report(s)` },
    { label: 'Approved, not paid', value: zmw(add(approved, (r) => r.total_ttc)), sub: `${approved.length} report(s)` },
  ]
}

// The JSON loaders of the Reports Center pages, by report key (see TABLE_REPORTS).
export const JSON_LOADERS: Record<string, (period: ReportPeriod | null, filters: Record<string, string>) => Promise<TableReportPage>> = {
  'stock-movement': (period, filters) => loadStockMovements(period, filters),
  'terminal-stock': async (period, filters) => {
    if (!period) throw new Error('Choose a date range for Terminal Wise Stock.')
    return terminalStockTable(await loadTerminalStockReport(period, filters))
  },
  'stock-at-date': (period, filters) => loadStockAtDate(period, filters),
  'warehouse-summary': () => loadWarehouseSummary(),
  popularity: (_period, filters) => loadPopularity(filters),
  'best-products': (_period, filters) => loadBestProducts(filters),
  'best-services': () => loadBestServices(),
  'turnover-users': (period) => loadTurnoverUsers(period),
  'turnover-third-parties': () => loadTurnoverThirdParties(),
  'purchase-turnover-vendors': () => loadTurnoverVendors(),
  'turnover-products': () => loadTurnoverProducts(),
  'non-movement-stock': (period, filters) => loadNonMovementStock(period, filters),
  'batchwise-stock': (period, filters) => loadBatchwiseStock(period, filters),
  'unpaid-customers': (period) => loadUnpaidCustomers(period),
  'product-list': () => loadProductList(),
  'service-list': () => loadServiceList(),
  'general-ledger': (period) => loadGeneralLedger(period),
  'journal-purchase': (period) => loadJournalReport('AC', period),
  'journal-sales': (period) => loadJournalReport('VT', period),
  'journal-expense': (period) => loadJournalReport('ER', period),
  'journal-finance': (period) => loadJournalReport('BQ', period),
  'chart-of-accounts': () => loadChartOfAccounts(),
  'tax-accounts': () => loadTaxAccounts(),
  'recurring-invoices': (_period, filters) => loadRecurringInvoices(filters),
  'expense-reports': (period, filters) => loadExpenseReports(period, filters),
  'sales-payment': (_period, filters) => loadSalesPaymentReport(filters),
  'expenses-by-category': (period, filters) => loadExpenseCategory(period, filters),
  'expenses-by-employee': (period, filters) => loadExpenseEmployee(period, filters),
}
