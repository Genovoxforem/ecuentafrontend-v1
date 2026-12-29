import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileSpreadsheet, FileText, Plus, Truck, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { DateRangeFilter, NO_DATE_RANGE, rangeBounds, type DateRangeValue } from '../../../shared/components/table/DateRangeFilter'
import { shortDay } from '../inventoryList.data'
import { Kpi, LcInvoiceLink, LcProductCell, LcSourceText } from './LandedCostParts'
import {
  LC_METHODS,
  downloadLandedCosts,
  lcMoney,
  lcPct,
  methodName,
  groupCosts,
  useLcFacets,
  useLcInvoice,
  useLcRegister,
  type LcByInvoice,
  type LcByProduct,
  type LcFilters,
  type LcMethod,
} from '../landedCost.data'

const CONTROL = 'h-9 rounded-md border border-input-border bg-input-bg px-3 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const PRIMARY = 'inline-flex h-9 items-center gap-1.5 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover'
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// "Details": the costs of one invoice and the real unit cost of its products (live detail()).
function DetailDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: d, error } = useLcInvoice(id)
  const th = 'px-3 py-2 font-medium'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="lc-detail-t" className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-lg border border-border bg-surface shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <h2 id="lc-detail-t" className="text-base font-semibold text-text!">{d ? `Landed cost of ${d.invoice.ref}` : 'Landed cost'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-text-faint hover:bg-surface-hover"><X size={16} /></button>
        </div>
        <div className="space-y-4 p-4 text-sm">
          {error && <p role="alert" className="text-danger">{error instanceof Error ? error.message : 'Could not load.'}</p>}
          {!d && !error && <p className="text-text-muted">Loading…</p>}
          {d && (
            <>
              <table className="w-full" aria-label="Costs">
                <thead className="bg-surface-alt text-left text-text-muted"><tr><th className={th}>Cost</th><th className={th}>Source</th><th className={th}>Spread by</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                <tbody>
                  {groupCosts(d.allocations).map((g) => (
                    <tr key={g.ids.join('-')} className="border-t border-border">
                      <td className="px-3 py-2">{g.description}<div className="text-xs text-text-muted">{shortDay(g.date)}{g.by ? ` · ${g.by}` : ''}</div></td>
                      <td className="px-3 py-2"><LcSourceText s={g.source} /></td>
                      <td className="px-3 py-2">{methodName(g.method)}</td>
                      <td className="px-3 py-2 text-right">{lcMoney(g.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <table className="w-full" aria-label="Real unit cost">
                <thead className="bg-surface-alt text-left text-text-muted"><tr><th className={th}>Product</th><th className={`${th} text-right`}>Qty</th><th className={`${th} text-right`}>Purchase unit cost</th><th className={`${th} text-right`}>Landed per unit</th><th className={`${th} text-right`}>Real unit cost</th><th className={`${th} text-right`}>Uplift</th></tr></thead>
                <tbody>
                  {d.effective.filter((e) => e.landedTotal > 0).map((e) => (
                    <tr key={e.product.id} className="border-t border-border">
                      <td className="px-3 py-2"><LcProductCell p={e.product} /></td>
                      <td className="px-3 py-2 text-right">{e.qty.toLocaleString('en-US')}</td>
                      <td className="px-3 py-2 text-right">{lcMoney(e.purchaseUnitCost, 4)}</td>
                      <td className="px-3 py-2 text-right">{lcMoney(e.landedUnitCost, 4)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{lcMoney(e.effectiveUnitCost, 4)}</td>
                      <td className="px-3 py-2 text-right">{lcPct(e.upliftPercent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="flex justify-end border-t border-border p-4"><button type="button" onClick={onClose} className={BTN}>Close</button></div>
      </div>
    </div>
  )
}

const EMPTY_F = { search: '', socid: '', product: '', method: '', range: NO_DATE_RANGE as DateRangeValue }

// The live Landed Cost List (fourn/facture/landedcostlist.php, fourn/facture/js/landed-cost.js registerPage, newecuenta
// 29 Dec 2026): the Landed cost / Invoices / Products tiles, the "Landed costs" card with By invoice | By product, Excel
// and PDF, the filters Search / Vendor / Product / Spread by / Invoice date with Reset, and the two column sets. All
// from fourn/facture/fapi/landed_costs.php?list=1 and landed_cost_options.php?facets=1.
export function LandedCostListPage() {
  const [group, setGroup] = useState<'invoice' | 'none'>('invoice')
  const [f, setF] = useState(EMPTY_F)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: 'date', dir: 'desc' })
  const [detail, setDetail] = useState<number | null>(null)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const bounds = rangeBounds(f.range)
  const filters: LcFilters = {
    group,
    search: f.search,
    socid: f.socid,
    product: f.product,
    method: f.method,
    date_from: bounds ? iso(bounds.from) : '',
    date_to: bounds ? iso(bounds.to) : '',
    sort: query.sort || 'date',
    direction: query.dir === 'asc' ? 'asc' : 'desc',
    page: query.page,
    limit: query.per,
  }
  const { data, isLoading, isFetching, error, refetch } = useLcRegister(filters)
  const { data: facets } = useLcFacets()
  const set = (next: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...next }))
    setQuery((q) => ({ ...q, page: 1 }))
  }
  // live: the search follows the typing (0.35 s)
  const timer = useRef(0)
  const onSearch = (v: string) => {
    setSearch(v)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => set({ search: v.trim() }), 350)
  }
  const exportFile = async (format: 'xlsx' | 'pdf') => {
    setBusy(format)
    try {
      await downloadLandedCosts(filters, format)
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'The file could not be made.')
    } finally {
      setBusy('')
    }
  }

  const invoiceCols = useMemo<DataColumn<LcByInvoice>[]>(
    () => [
      { key: 'date', header: 'Date', sort: 'date', cell: (i) => <span className="whitespace-nowrap">{shortDay(i.invoice.date)}</span> },
      { key: 'invoice', header: 'Invoice', sort: 'invoice', cell: (i) => <div><LcInvoiceLink i={i.invoice} />{i.invoice.refSupplier && <div className="text-xs text-text-muted">{i.invoice.refSupplier}</div>}</div> },
      { key: 'supplier', header: 'Vendor', sort: 'supplier', cell: (i) => i.supplier },
      { key: 'product', header: 'Products', sort: 'product', num: true, cell: (i) => i.products.toLocaleString('en-US') },
      { key: 'goods', header: 'Goods', num: true, cell: (i) => lcMoney(i.goodsTotalHt) },
      { key: 'amount', header: 'Landed cost', sort: 'amount', num: true, cell: (i) => lcMoney(i.landedTotal) },
      { key: 'uplift', header: 'Uplift', num: true, cell: (i) => lcPct(i.upliftPercent) },
      {
        key: 'actions',
        header: '',
        num: true,
        cell: (i) => (
          <div className="flex justify-end gap-1 whitespace-nowrap">
            <button type="button" aria-label={`Details of ${i.invoice.ref}`} onClick={() => setDetail(i.invoice.id)} className={BTN}>Details</button>
            <Link to={`${ROUTES.landedCostCreate}?purchase_id=${i.invoice.id}`} aria-label={`Edit ${i.invoice.ref}`} className={BTN}>Edit</Link>
          </div>
        ),
      },
    ],
    [],
  )
  const productCols = useMemo<DataColumn<LcByProduct>[]>(
    () => [
      { key: 'date', header: 'Date', sort: 'date', cell: (i) => <span className="whitespace-nowrap">{shortDay(i.invoice.date)}</span> },
      { key: 'invoice', header: 'Invoice', sort: 'invoice', cell: (i) => <LcInvoiceLink i={i.invoice} /> },
      { key: 'supplier', header: 'Vendor', sort: 'supplier', cell: (i) => i.supplier },
      { key: 'product', header: 'Product', sort: 'product', cell: (i) => <LcProductCell p={i.product} /> },
      { key: 'cost', header: 'Cost', cell: (i) => i.description },
      { key: 'source', header: 'Source', cell: (i) => <LcSourceText s={i.source} /> },
      { key: 'method', header: 'Spread by', cell: (i) => methodName(i.method) },
      { key: 'unit', header: 'Per unit', num: true, cell: (i) => lcMoney(i.costPerUnit, 4) },
      { key: 'amount', header: 'Landed cost', sort: 'amount', num: true, cell: (i) => lcMoney(i.allottedAmount) },
    ],
    [],
  )
  const s = data?.summary
  const newBtn = (
    <Link to={ROUTES.landedCostCreate} className={PRIMARY}>
      <Plus size={14} /> New landed cost
    </Link>
  )
  const empty = (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <Truck size={32} className="text-text-muted" aria-hidden="true" />
      <p className="text-base font-medium text-text">No landed costs found.</p>
      <Link to={ROUTES.landedCostCreate} data-keep-visible className={PRIMARY}>
        New landed cost
      </Link>
    </div>
  )
  const common = {
    mode: 'server' as const,
    loading: isLoading,
    fetching: isFetching,
    error,
    onRetry: () => void refetch(),
    query,
    onQueryChange: setQuery,
    pageInfo: data ? { page: data.page, pages: data.pages, filtered: data.total } : undefined,
    perPageOptions: [25, 50, 100],
    emptyView: empty,
  }
  const seg = (g: 'invoice' | 'none', label: string) => (
    <button
      type="button"
      aria-pressed={group === g}
      onClick={() => {
        setGroup(g)
        setQuery((q) => ({ ...q, page: 1 }))
      }}
      className={`h-8 rounded-md px-3 text-sm ${group === g ? 'bg-surface font-semibold text-text shadow-sm' : 'text-text-muted hover:text-text'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-muted">Every landed cost, by purchase invoice or by product.</p>
        {newBtn}
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <Kpi label="Landed cost" value={lcMoney(s?.totalAllotted ?? 0)} note={s?.currency ?? ''} />
        <Kpi label="Invoices" value={(s?.invoices ?? 0).toLocaleString('en-US')} note="carrying a landed cost" />
        <Kpi label="Products" value={(s?.products ?? 0).toLocaleString('en-US')} note="with a landed cost" />
        {!!s?.suspect && <Kpi label="Left out" value={s.suspect.toLocaleString('en-US')} note="rows whose invoice line is gone" tone="border-warning-border" />}
      </div>
      <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-text!">Landed costs</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Show" className="flex rounded-md bg-surface-alt p-0.5">
              {seg('invoice', 'By invoice')}
              {seg('none', 'By product')}
            </div>
            <button type="button" disabled={busy === 'xlsx'} onClick={() => void exportFile('xlsx')} className={BTN}><FileSpreadsheet size={14} /> Excel</button>
            <button type="button" disabled={busy === 'pdf'} onClick={() => void exportFile('pdf')} className={BTN}><FileText size={14} /> PDF</button>
          </div>
        </div>
        <form role="search" className="flex flex-wrap items-end gap-3 bg-surface-alt px-4 py-3" onSubmit={(e) => { e.preventDefault(); set({ search: search.trim() }) }}>
          <label className="flex w-60 flex-col gap-1 text-sm text-text-muted">
            Search
            <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Invoice, vendor, product, cost…" className={CONTROL} />
          </label>
          <label className="flex w-52 flex-col gap-1 text-sm text-text-muted">
            Vendor
            <select value={f.socid} onChange={(e) => set({ socid: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {(facets?.suppliers ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </label>
          <label className="flex w-52 flex-col gap-1 text-sm text-text-muted">
            Product
            <select value={f.product} onChange={(e) => set({ product: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {(facets?.products ?? []).map((p) => <option key={p.id} value={p.id}>{`${p.ref} — ${p.label}`}</option>)}
            </select>
          </label>
          <label className="flex w-52 flex-col gap-1 text-sm text-text-muted">
            Spread by
            <select value={f.method} onChange={(e) => set({ method: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {(Object.keys(LC_METHODS) as LcMethod[]).map((m) => <option key={m} value={m}>{LC_METHODS[m]}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1 text-sm text-text-muted [&_button]:!h-9 [&_button]:!min-h-9 [&_button]:!text-sm">
            <span>Invoice date</span>
            <DateRangeFilter value={f.range} onChange={(range) => set({ range })} placeholder="Any date" hint="Filter on the invoice date" />
          </div>
          <button type="button" onClick={() => { setSearch(''); set(EMPTY_F) }} className={BTN}>Reset</button>
        </form>
        {notice && <p role="status" className="px-4 pt-3 text-sm text-text">{notice}</p>}
        {group === 'invoice' ? (
          <DataTable {...common} columns={invoiceCols} rows={isLoading ? undefined : data?.byInvoice} getRowId={(r) => String(r.invoice.id)} />
        ) : (
          <DataTable {...common} columns={productCols} rows={isLoading ? undefined : data?.byProduct} />
        )}
      </section>
      {detail && <DetailDialog id={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}
