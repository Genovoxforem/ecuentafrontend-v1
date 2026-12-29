import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { formatDateTimeAmPm } from '../../../utils/format'
import type { ReportPeriod } from '../classicReports.data'
import {
  filterLotLines,
  filterMovements,
  MOVEMENT_TYPES,
  movementTotals,
  NO_LOT_FILTERS,
  NO_MOVEMENT_FILTERS,
  nonMovingLines,
  useLotStock,
  useNonMoving,
  useProductCatalog,
  useStockMovementRows,
  type LotServerFilters,
  type MovementFilters,
  type NonMovingFilters,
} from '../stockReports.data'
import { ReportError, ReportLoading } from './ReportWidgets'
import { FilterBox, FilterSelect, FilterText, moneyText, PeriodFields, presetPeriod, ProductCell, qtyText, Signed, StockReportPage, StockTable } from './StockReportShell'

// Stock movements, Non-moving products and Stock by lot / serial as the redesigned live pages (16 Dec 2026), from stockReports.data.ts.

const product = (id: number) => ROUTES.productDetail.replace(':id', String(id))
const warehouse = (id: number) => ROUTES.warehouseDetail.replace(':id', String(id))
const uniq = (list: Array<{ value: string; label: string }>) => [...new Map(list.map((o) => [o.value, o])).values()]
const NOTHING = { title: 'Nothing matches these filters', hint: 'Try a wider period or clear the filters.' }

// ---- Stock movements ----------------------------------------------------------------------------------------------------------------------------------

export function StockMovementsView() {
  const [period, setPeriod] = useState<ReportPeriod | null>(() => presetPeriod('today'))
  const [f, setF] = useState<MovementFilters>(NO_MOVEMENT_FILTERS)
  const text = useDeferredValue(f)
  const q = useStockMovementRows(period)
  const all = useMemo(() => q.data ?? [], [q.data])
  const rows = useMemo(() => filterMovements(all, text), [all, text])
  const t = movementTotals(rows)
  const set = (k: keyof MovementFilters) => (v: string) => setF((cur) => ({ ...cur, [k]: v }))
  const warehouses = uniq(all.map((m) => ({ value: String(m.warehouseId), label: m.warehouse })))
  const products = uniq(all.map((m) => ({ value: String(m.productId), label: `${m.productRef} - ${m.productLabel}` })))
  const headers = ['Ref', 'Date', 'Product', 'Lot', 'Warehouse', 'Inventory code', 'Movement label', 'Type', 'Origin', 'Qty', 'Unit cost']
  return (
    <StockReportPage
      active="stock-movement"
      title="Stock movements"
      subtitle="Every stock movement in the period — what came in, what went out, where and why — with totals."
      cards={[
        { label: 'Movements', value: String(t.movements), sub: `${t.products} products` },
        { label: 'Units in', value: qtyText(t.unitsIn), sub: 'stock increases' },
        { label: 'Units out', value: qtyText(t.unitsOut), sub: 'stock decreases' },
        { label: 'Net change', value: qtyText(t.net), sub: 'in less out' },
        { label: 'Value moved', value: `${moneyText(t.value)} ZMW`, sub: 'units × unit cost, net' },
      ]}
      rowCount={rows.length}
      onClear={() => {
        setF(NO_MOVEMENT_FILTERS)
        setPeriod(presetPeriod('today'))
      }}
      exportTitle="Stock movements"
      getExportData={() => ({
        headers,
        rows: rows.map((m) => [String(m.id), formatDateTimeAmPm(m.date), `${m.productRef} ${m.productLabel}`, m.batch, m.warehouse, m.inventoryCode, m.label, m.typeLabel, m.originRef, qtyText(m.qty), m.unitCost == null ? '' : moneyText(m.unitCost)]),
      })}
      filters={
        <>
          <PeriodFields value={period} onChange={setPeriod} />
          <FilterSelect label="Warehouse" value={f.warehouse} onChange={set('warehouse')} options={warehouses} blank="All warehouses" />
          <FilterSelect label="Product" value={f.product} onChange={set('product')} options={products} blank="Product…" />
          <FilterSelect label="Movement type" value={f.mtype} onChange={set('mtype')} options={MOVEMENT_TYPES} blank="All movement types" />
          <FilterSelect
            label="Direction"
            value={f.direction}
            onChange={set('direction')}
            options={[
              { value: 'in', label: 'Stock in only' },
              { value: 'out', label: 'Stock out only' },
            ]}
            blank="In and out"
          />
          <FilterText label="Product search" value={f.q} onChange={set('q')} placeholder="Product ref or label…" />
          <FilterText label="Movement label" value={f.label} onChange={set('label')} placeholder="Movement label…" />
          <FilterText label="Inventory code" value={f.inventorycode} onChange={set('inventorycode')} placeholder="Inventory code…" />
          <FilterText label="Lot / serial" value={f.batch} onChange={set('batch')} placeholder="Lot / serial…" />
          <FilterText label="User" value={f.author} onChange={set('author')} placeholder="User login…" />
        </>
      }
    >
      {q.isLoading && <ReportLoading label="Loading stock movements…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <StockTable
          columns={headers.map((label) => ({ label, right: label === 'Qty' || label === 'Unit cost' }))}
          rows={rows.map((m) => [
            m.id,
            <span key="c0" className="whitespace-nowrap">{formatDateTimeAmPm(m.date)}</span>,
            <ProductCell key="c1" href={`${product(m.productId)}?tab=Stock`} code={m.productRef} label={m.productLabel} />,
            m.batch,
            <Link key="c2" to={warehouse(m.warehouseId)} className="text-brand hover:underline">
              {m.warehouse}
            </Link>,
            m.inventoryCode,
            m.label,
            m.typeLabel,
            m.originRoute ? (
              <Link key="c3" to={m.originRoute} className="text-brand hover:underline">
                {m.originRef}
              </Link>
            ) : (
              m.originRef
            ),
            <Signed key="c4" value={m.qty} />,
            m.unitCost == null ? '' : moneyText(m.unitCost),
          ])}
          empty={NOTHING}
        />
      )}
    </StockReportPage>
  )
}

// ---- Non-moving products ----------------------------------------------------------------------------------------------------------------------------

const NO_NONMOVING: NonMovingFilters = { ptype: '', categ: '', instock: '', q: '' }

// Last sale as live prints it, "Dec 28, 2026" (the endpoint sends 2026-12-28)
const saleDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : iso)

export function NonMovingProductsView() {
  // null = the endpoint's own default period (live opens on 01/01 .. the 1st of the month), 'all' = every date
  const [period, setPeriod] = useState<ReportPeriod | 'all' | null>(null)
  const [scope, setScope] = useState<'notsold' | 'sold'>('notsold')
  const [f, setF] = useState<NonMovingFilters>(NO_NONMOVING)
  const needle = useDeferredValue(f.q)
  const q = useNonMoving(period, scope)
  const catalog = useProductCatalog()
  const rows = useMemo(() => (q.data && catalog.data ? nonMovingLines(q.data.rows, catalog.data, { ...f, q: needle }) : []), [q.data, catalog.data, f, needle])
  const shown: ReportPeriod | null = period === 'all' ? null : (period ?? q.data?.period ?? null)
  const sum = (k: 'qty' | 'stock' | 'value') => rows.reduce((a, r) => a + (r[k] ?? 0), 0)
  const set = (k: keyof NonMovingFilters) => (v: string) => setF((cur) => ({ ...cur, [k]: v }))
  const headers = ['Ref', 'Type', 'Label', 'Qty sold', 'Stock now', 'Stock value', 'Last sale']
  return (
    <StockReportPage
      active="non-movement-stock"
      title="Non-moving products"
      subtitle="Products with no sales on invoices in the period, or switch to the products that did sell, with their stock and value."
      cards={[
        { label: 'Products', value: String(rows.length), sub: scope === 'sold' ? 'sold in the period' : 'not sold in the period' },
        { label: 'Units sold', value: qtyText(sum('qty')), sub: 'in the period' },
        { label: 'Units in stock', value: qtyText(sum('stock')), sub: 'current physical stock' },
        { label: 'Stock value', value: `${moneyText(sum('value'))} ZMW`, sub: 'stock × average cost (PMP)' },
      ]}
      rowCount={rows.length}
      onClear={() => {
        setF(NO_NONMOVING)
        setScope('notsold')
        setPeriod(null)
      }}
      exportTitle="Non-moving products"
      getExportData={() => ({
        headers,
        rows: rows.map((r) => [r.ref, r.typeLabel, r.label, qtyText(r.qty), r.stock == null ? '' : qtyText(r.stock), r.value == null ? '' : moneyText(r.value), saleDate(r.lastSale)]),
      })}
      filters={
        <>
          <PeriodFields value={shown} onChange={(p) => setPeriod(p ?? 'all')} />
          <FilterSelect
            label="Show"
            value={scope}
            onChange={(v) => setScope(v === 'sold' ? 'sold' : 'notsold')}
            options={[
              { value: 'notsold', label: 'Not sold products' },
              { value: 'sold', label: 'Sold products' },
            ]}
          />
          <FilterSelect
            label="Type"
            value={f.ptype}
            onChange={set('ptype')}
            options={[
              { value: '0', label: 'Products' },
              { value: '1', label: 'Services' },
            ]}
            blank="Products and services"
          />
          <FilterSelect label="Category" value={f.categ} onChange={set('categ')} options={catalog.data?.categories ?? []} blank="All categories" />
          <FilterSelect
            label="Stock"
            value={f.instock}
            onChange={set('instock')}
            options={[
              { value: '1', label: 'In stock only' },
              { value: '0', label: 'No stock only' },
            ]}
            blank="Any stock"
          />
          <FilterText label="Search" value={f.q} onChange={set('q')} placeholder="Search ref or label…" />
        </>
      }
    >
      {(q.isLoading || catalog.isLoading) && <ReportLoading label="Loading non-moving products…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && catalog.data && (
        <StockTable
          columns={headers.map((label, i) => ({ label, right: i >= 3 && i <= 5 }))}
          rows={rows.map((r) => [
            <Link key="c5" to={product(r.id)} className="text-brand hover:underline">
              {r.ref}
            </Link>,
            r.typeLabel,
            r.label,
            qtyText(r.qty),
            r.stock == null ? '' : <Signed key="c6" value={r.stock} />,
            r.value == null ? '' : <Signed key="c7" value={r.value} money />,
            saleDate(r.lastSale),
          ])}
          empty={NOTHING}
        />
      )}
    </StockReportPage>
  )
}

// ---- Stock by lot / serial ------------------------------------------------------------------------------------------------------------------------------

export function StockByLotView() {
  const [server, setServer] = useState<LotServerFilters>(NO_LOT_FILTERS)
  const sent = useDeferredValue(server)
  const [categ, setCateg] = useState('')
  const [search, setSearch] = useState('')
  const needle = useDeferredValue(search)
  const q = useLotStock(sent)
  const catalog = useProductCatalog()
  const rows = useMemo(() => filterLotLines(q.data ?? [], catalog.data ?? { byId: new Map(), categories: [], products: [] }, categ, needle), [q.data, catalog.data, categ, needle])
  const sum = (k: 'units' | 'stockValue' | 'sellValue') => rows.reduce((a, r) => a + (r[k] ?? 0), 0)
  const set = (k: keyof LotServerFilters) => (v: string) => setServer((cur) => ({ ...cur, [k]: v }))
  const headers = ['Product', 'Warehouse', 'Lots', 'Units', 'Average cost (PMP)', 'Stock value', 'Selling price', 'Sell value']
  const money = (v: number | null) => (v == null ? '' : <Signed value={v} money />)
  return (
    <StockReportPage
      active="stocks-by-lot-serial"
      title="Stock by lot / serial"
      subtitle="Units in each warehouse with their lots, eat-by and sell-by dates, cost and sell value. Open a row to see its lots."
      cards={[
        { label: 'Stock lines', value: String(rows.length), sub: `${new Set(rows.map((r) => r.productId)).size} products` },
        { label: 'Units', value: qtyText(sum('units')), sub: 'in these warehouses' },
        { label: 'Stock value', value: `${moneyText(sum('stockValue'))} ZMW`, sub: 'units × average cost (PMP)' },
        { label: 'Sell value', value: `${moneyText(sum('sellValue'))} ZMW`, sub: 'units × selling price' },
      ]}
      rowCount={rows.length}
      onClear={() => {
        setServer(NO_LOT_FILTERS)
        setCateg('')
        setSearch('')
      }}
      exportTitle="Stock by lot / serial"
      getExportData={() => ({
        headers,
        rows: rows.map((r) => [`${r.ref} ${r.label}`, r.warehouse, String(r.lots), qtyText(r.units), r.pmp == null ? '' : moneyText(r.pmp), r.stockValue == null ? '' : moneyText(r.stockValue), r.price == null ? '' : moneyText(r.price), moneyText(r.sellValue)]),
      })}
      filters={
        <>
          <FilterSelect label="Product" value={server.product} onChange={set('product')} options={catalog.data?.products ?? []} blank="Product…" />
          <FilterSelect label="Warehouse" value={server.warehouse} onChange={set('warehouse')} options={uniq((q.data ?? []).map((r) => ({ value: String(r.warehouseId), label: r.warehouse })))} blank="All warehouses" />
          <FilterText label="Lot / serial" value={server.batch} onChange={set('batch')} placeholder="Lot / serial…" />
          <FilterText label="Eat-by from" type="date" value={server.eat_from} onChange={set('eat_from')} />
          <FilterText label="Eat-by to" type="date" value={server.eat_to} onChange={set('eat_to')} />
          <FilterText label="Sell-by from" type="date" value={server.sell_from} onChange={set('sell_from')} />
          <FilterText label="Sell-by to" type="date" value={server.sell_to} onChange={set('sell_to')} />
          <FilterSelect label="Category" value={categ} onChange={setCateg} options={catalog.data?.categories ?? []} blank="All categories" />
          <FilterSelect
            label="Product stock"
            value={server.searchstock}
            onChange={set('searchstock')}
            options={[
              { value: '1', label: 'With stock' },
              { value: '0', label: 'Without stock' },
            ]}
            blank="With or without stock"
          />
          <FilterText label="Search" value={search} onChange={setSearch} placeholder="Search product…" />
          <FilterBox label=" ">
            <label className="flex items-center gap-2 text-sm text-text">
              <input type="checkbox" checked={server.lotonly} onChange={(e) => setServer((cur) => ({ ...cur, lotonly: e.target.checked }))} />
              Products with lot/serial only
            </label>
          </FilterBox>
        </>
      }
    >
      {q.isLoading && <ReportLoading label="Loading stock by lot / serial…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <StockTable
          columns={headers.map((label, i) => ({ label, right: i >= 2 }))}
          rows={rows.map((r) => [
            <ProductCell key="c8" href={product(r.productId)} code={r.ref} label={r.label} />,
            <Link key="c9" to={warehouse(r.warehouseId)} className="text-brand hover:underline">
              {r.warehouse}
            </Link>,
            r.lots,
            <Signed key="c10" value={r.units} />,
            money(r.pmp),
            money(r.stockValue),
            money(r.price),
            <Signed key="c11" value={r.sellValue} money />,
          ])}
          empty={NOTHING}
        />
      )}
    </StockReportPage>
  )
}
