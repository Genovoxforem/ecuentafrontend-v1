import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../../shared/components/table/DataTable'
import { SearchableSelect } from '../../../../shared/components/forms/SearchableSelect'
import { ROUTES } from '../../../../routes'
import { formatMoney, formatNumber } from '../../../../utils/format'
import { useCompanyCurrency } from '../../../reports/turnoverReports.data'
import { useProductOptions } from '../../../products/products.queries'
import { everyRow, fetchValuation, useCostAnalysis, useValuation, type CostRow, type ValuationRow } from '../../workspaceStock.data'
import { KpiStrip } from './KpiStrip'
import { CONTROL } from './controls'

type View = 'value' | 'cost'
const NONE = { ref: '', status: '' }
const dayFrom = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}

// The live "Valuation" tab: two sub-tabs, "Stock value by warehouse" and "Cost price & margin analysis". Data: product/stock/fapi/valuation.php
// (action=warehouses | cost_products | cost_movements; page is 0-based).
export function ValuationTab() {
  const [view, setView] = useState<View>('value')
  const pill = (key: View, text: string) => (
    <button type="button" aria-pressed={view === key} onClick={() => setView(key)} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${view === key ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'}`}>
      {text}
    </button>
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div data-banner-keep className="flex w-fit gap-1 rounded-lg border border-border bg-surface-alt p-1">
        {pill('value', 'Stock value by warehouse')}
        {pill('cost', 'Cost price & margin analysis')}
      </div>
      {view === 'value' ? <StockValue /> : <CostAnalysis />}
    </div>
  )
}

function StockValue() {
  const [filters, setFilters] = useState(NONE)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 50, q: '', sort: 'ref', dir: 'asc' })
  const currency = useCompanyCurrency().data || ''
  const money = (v: number) => `${currency} ${formatMoney(v)}`.trim()
  const change = (patch: Partial<typeof NONE>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const base = { search_ref: filters.ref, search_all: query.q, status: filters.status, sort: query.sort || 'ref', dir: query.dir === 'desc' ? 'DESC' : 'ASC' }
  const { data, isLoading, isFetching, error, refetch } = useValuation({ ...base, page: query.page - 1, limit: query.per })
  const top = Math.max(1, ...(data?.rows ?? []).map((r) => r.valuePmp))

  const columns: DataColumn<ValuationRow>[] = [
    { key: 'ref', header: 'Ref', sort: 'ref', cell: (r) => <Link to={ROUTES.warehouseDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">{r.ref}</Link> },
    { key: 'location', header: 'Location' },
    { key: 'products', header: 'Products', num: true, cell: (r) => formatNumber(r.products) },
    { key: 'qty', header: 'Units', num: true, cell: (r) => formatNumber(r.qty) },
    {
      key: 'valuePmp',
      header: 'Estimated stock value',
      num: true,
      cell: (r) => (
        <span className="block">
          {money(r.valuePmp)}
          <span className="mt-1 block h-1.5 rounded-full bg-surface-hover"><span className="block h-1.5 rounded-full bg-brand" style={{ width: `${Math.max(0, (r.valuePmp / top) * 100)}%` }} /></span>
        </span>
      ),
    },
    { key: 'valueSell', header: 'Estimated value at sell price', num: true, cell: (r) => money(r.valueSell) },
    { key: 'status', header: 'Status', fit: true, cell: (r) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.status === 1 ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>{r.statusLabel}</span> },
  ]

  return (
    <>
      {data && (
        <KpiStrip
          tiles={[
            { label: 'Stock value (PMP)', value: money(data.valuePmp), note: `${formatNumber(data.total)} warehouse(s)` },
            { label: 'Value at sell price', value: money(data.valueSell), note: `potential margin ${money(data.valueSell - data.valuePmp)}` },
            { label: 'Units in stock', value: formatNumber(data.qty) },
          ]}
        />
      )}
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
        perPageOptions={[25, 50, 100, 250]}
        searchPlaceholder="Search (ref, location, address, town)"
        getRowId={(r) => String(r.id)}
        emptyTitle="No warehouse matches"
        emptyText="Change the filters."
        canClear={JSON.stringify(filters) !== JSON.stringify(NONE)}
        onClear={() => change(NONE)}
        filters={
          <>
            <input aria-label="Warehouse ref" placeholder="Warehouse ref" value={filters.ref} onChange={(e) => change({ ref: e.target.value })} className={`${CONTROL} w-36`} />
            <select aria-label="Status" value={filters.status} onChange={(e) => change({ status: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              <option value="1">Open</option>
              <option value="0">Closed</option>
            </select>
          </>
        }
        footerRow={() =>
          data ? (
            <tr className="bg-surface-alt text-sm font-semibold text-text">
              <td className="px-4 py-2.5" colSpan={3}>Total</td>
              <td className="px-4 py-2.5 text-right">{formatNumber(data.qty)}</td>
              <td className="px-4 py-2.5 text-right">{money(data.valuePmp)}</td>
              <td className="px-4 py-2.5 text-right">{money(data.valueSell)}</td>
              <td />
            </tr>
          ) : null
        }
        exportTitle="Stock value by warehouse"
        exportData={async () => {
          const all = await everyRow((page) => fetchValuation({ ...base, page: page - 1, limit: 200 }))
          return {
            headers: ['Ref', 'Location', 'Products', 'Units', 'Estimated stock value', 'Estimated value at sell price', 'Status'],
            rows: all.map((r) => [r.ref, r.location, String(r.products), String(r.qty), String(r.valuePmp), String(r.valueSell), r.statusLabel]),
          }
        }}
      />
    </>
  )
}

// Live: a product select and a From / To date (the last 7 days by default), then two lists: "Cost price variations (last 7 per product)" and
// "Movements with cost price". Neither list has returned a row yet, so the rows are printed with the server's own field names.
function CostAnalysis() {
  const [product, setProduct] = useState('')
  const [from, setFrom] = useState(() => dayFrom(-7))
  const [to, setTo] = useState(() => dayFrom(0))
  const { data: products } = useProductOptions()
  const { data, isLoading, error, refetch } = useCostAnalysis({ product, date_start: from, date_end: to })
  return (
    <>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-alt p-3">
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
          Product
          <div className="w-64 normal-case">
            <SearchableSelect value={product} onChange={setProduct} placeholder="— select —" options={(products ?? []).map((p) => ({ value: String(p.id), label: `${p.ref} — ${p.label}` }))} />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={CONTROL} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={CONTROL} />
        </label>
      </div>
      {error ? (
        <p className="text-sm text-danger">
          Could not load the cost analysis.{' '}
          <button type="button" className="underline" onClick={() => void refetch()}>Retry</button>
        </p>
      ) : (
        <>
          <CostList title="Cost price variations (last 7 per product)" rows={data?.products} loading={isLoading} empty="No cost prices recorded in this period" />
          <CostList title="Movements with cost price" rows={data?.movements} loading={isLoading} empty="No movements with a cost price in this period" />
        </>
      )}
    </>
  )
}

function CostList({ title, rows, loading, empty }: { title: string; rows?: CostRow[]; loading: boolean; empty: string }) {
  const keys = rows && rows.length ? Object.keys(rows[0]) : []
  return (
    <section className="rounded-xl border border-border bg-surface-alt">
      <h3 className="border-b border-border px-4 py-3 text-sm font-bold text-text!">{title}</h3>
      {loading ? (
        <p className="p-6 text-center text-sm text-text-muted">Loading…</p>
      ) : !rows || rows.length === 0 ? (
        <p className="p-6 text-center text-sm font-semibold text-text-muted">{empty}</p>
      ) : (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">{keys.map((k) => <th key={k} className="px-4 py-2 text-left text-xs font-semibold uppercase text-text-muted">{k}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border last:border-0">{keys.map((k) => <td key={k} className="px-4 py-2 text-text">{r[k] == null ? '' : String(r[k])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
