import { useState } from 'react'
import { Download, Plus, Search, Tag as TagIcon, Upload } from 'lucide-react'
import { salonGet } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { SalonCategoryManager, type ServiceCategory } from './SalonCategories'
import { useSalonRight } from './SalonPickers'
import { SALON_BTN_PRIMARY, Empty, Field, Panel, SALON_BTN, SALON_INPUT, SalonModal, SalonPager, ScreenHead, TD, TDR, TH, THR, downloadCsv, fmtDT, money, qtyFmt, useDebounced } from './SalonUi'

// Salon & Spa > Products (classic #/products, titled "Products & stock"): the salon's retail products with their stock read live from the Ecuenta stock
// (action=productList: filters, sort, paging, KPI tiles that double as the stock filter) and the stock movements of one product (action=productMovements).
// Wired: Categories (serviceCategorySave / serviceCategoryDelete, the same window as Services) and Export CSV (every page of the filter, like the live app).
// Bulk upload, New product, View and Edit are shown but not wired: the live product form posts to Ecuenta's own product page and registers the item with ZRA.
interface Product {
  id: number
  ref: string
  label: string
  barcode?: string | null
  category?: string | null
  on_sale: boolean
  price: number
  price_ttc: number
  price_base_type: string
  vat: number
  stock: number
  unit?: string | null
  alert?: number | null
  stock_status: 'in' | 'low' | 'out' | string
}
interface ProductList {
  items: Product[]
  pagination: { page: number; limit: number; total: number; pages: number }
  warehouses: Array<{ id: number; label: string }>
  salon_warehouse?: number | null
  summary: { all: number; in: number; low: number; out: number; stock_value: number }
}
interface Movements {
  product: { ref: string; label: string; stock: number; unit?: string | null; alert?: number | null; price: number; price_base_type: string; vat: number; unit_cost: number }
  by_warehouse: Array<{ warehouse: string; qty: number }>
  items: Array<{ date: string; warehouse: string; type: string; qty: number; unit_price?: number; label?: string; code?: string; source?: string; user?: string }>
  pagination: { page: number; limit: number; total: number; pages: number }
}

const BLANK = { category_id: '', warehouse_id: '', stock: '', on_sale: '' }

export function stockTag(s: string) {
  const [cls, text] = s === 'out' ? ['bg-danger-bg text-danger-fg', 'Out of stock'] : s === 'low' ? ['bg-warning-bg text-warning-fg', 'Low'] : ['bg-success-bg text-success-fg', 'In stock']
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{text}</span>
}

function ProductMovements({ id, warehouses, onClose }: { id: number; warehouses: Array<{ id: number; label: string }>; onClose: () => void }) {
  const [f, setF] = useState({ warehouse_id: '', direction: '', date_from: '', date_to: '' })
  const [page, setPage] = useState(1)
  const q = useSalonQuery<Movements>('productMovements', { product_id: id, page, limit: 20, ...f })
  const d = q.data
  const p = d?.product
  const setFilter = (k: keyof typeof f, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'date_from' && v && n.date_to && n.date_to < v) n.date_to = v
      if (k === 'date_to' && v && n.date_from && n.date_from > v) n.date_from = v
      return n
    })
    setPage(1)
  }
  return (
    <SalonModal
      wide
      title={p ? `Stock movements · ${p.label}` : 'Stock movements'}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className={`${SALON_BTN} mr-auto`}
            disabled={!d || !d.items.length}
            onClick={() => d && p && downloadCsv(`stock-movements-${p.ref}.csv`, ['Date', 'Warehouse', 'Type', 'Qty', 'Unit price', 'Label', 'Code', 'Source', 'User'], d.items.map((m) => [m.date, m.warehouse, m.type, m.qty, m.unit_price, m.label, m.code, m.source, m.user]))}
          >
            <Download size={14} /> Export CSV
          </button>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Unknown error.'}
        </p>
      ) : !d || !p ? (
        <Empty big="Loading…" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <span>
              <span className="text-text-muted">Ref </span>
              <b>{p.ref}</b>
            </span>
            <span>
              <span className="text-text-muted">In stock </span>
              <b className={p.stock <= 0 ? 'text-danger-fg' : ''}>
                {qtyFmt(p.stock)} {p.unit || ''}
              </b>
            </span>
            <span>
              <span className="text-text-muted">Alert level </span>
              {p.alert ? qtyFmt(p.alert) : '—'}
            </span>
            <span>
              <span className="text-text-muted">Price </span>
              <b>K{money(p.price)}</b> <span className="text-text-muted">{p.price_base_type === 'TTC' ? 'incl.' : 'excl.'} VAT {p.vat}%</span>
            </span>
            <span>
              <span className="text-text-muted">Avg cost </span>K{money(p.unit_cost)}
            </span>
          </div>
          {d.by_warehouse.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {d.by_warehouse.map((w) => (
                <span key={w.warehouse} className="rounded-full border border-border px-3 py-1 text-xs text-text-muted">
                  {w.warehouse}: <b className="text-text!">{qtyFmt(w.qty)}</b>
                </span>
              ))}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Warehouse">
              <select value={f.warehouse_id} onChange={(e) => setFilter('warehouse_id', e.target.value)} className={SALON_INPUT}>
                <option value="">All</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Direction">
              <select value={f.direction} onChange={(e) => setFilter('direction', e.target.value)} className={SALON_INPUT}>
                <option value="">In &amp; out</option>
                <option value="in">In only</option>
                <option value="out">Out only</option>
              </select>
            </Field>
            <Field label="From">
              <input type="date" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} className={SALON_INPUT} />
            </Field>
            <Field label="To">
              <input type="date" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} className={SALON_INPUT} />
            </Field>
          </div>
          <Panel>
            {d.items.length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-alt">
                    <th className={TH}>Date</th>
                    <th className={TH}>Warehouse</th>
                    <th className={TH}>Type</th>
                    <th className={THR}>Qty</th>
                    <th className={THR}>Unit price</th>
                    <th className={TH}>Label</th>
                    <th className={TH}>User</th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((m, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className={`${TD} whitespace-nowrap`}>{fmtDT(m.date)}</td>
                      <td className={TD}>{m.warehouse}</td>
                      <td className={TD}>{m.type}</td>
                      <td className={TDR}>{qtyFmt(m.qty)}</td>
                      <td className={TDR}>{m.unit_price != null ? money(m.unit_price) : '—'}</td>
                      <td className={TD}>{m.label || m.code || '—'}</td>
                      <td className={TD}>{m.user || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty big="No movements." />
            )}
            <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} />
          </Panel>
        </div>
      )}
    </SalonModal>
  )
}

export function SalonProducts() {
  const [f, setF] = useState(BLANK)
  const [qDraft, setQDraft] = useState('')
  const qs = useDebounced(qDraft)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [sort, setSort] = useState({ by: 'label', dir: 'asc' as 'asc' | 'desc' })
  const [mv, setMv] = useState<number | null>(null)
  const [manageCats, setManageCats] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportErr, setExportErr] = useState('')
  const canEdit = useSalonRight()('product.edit')
  const cats = useSalonQuery<{ categories: ServiceCategory[] }>('serviceCategoryList').data?.categories ?? []
  const list = useSalonQuery<ProductList>('productList', { ...f, q: qs, page, limit, sort: sort.by, dir: sort.dir })
  const d = list.data
  const whs = d?.warehouses ?? []
  const sm = d?.summary
  const whName = f.warehouse_id ? whs.find((w) => String(w.id) === f.warehouse_id)?.label || 'warehouse' : 'all warehouses'
  const active = (Object.keys(BLANK) as Array<keyof typeof BLANK>).filter((k) => f[k]).length + (qs ? 1 : 0)
  const setFilter = (k: keyof typeof BLANK, v: string) => {
    setF((x) => ({ ...x, [k]: v }))
    setPage(1)
  }
  const clear = () => {
    setF(BLANK)
    setQDraft('')
    setPage(1)
  }
  // Export CSV: every page of the current filter (1000 rows a page), not only the page on screen.
  const exportCsv = async () => {
    setExporting(true)
    setExportErr('')
    try {
      const all: Product[] = []
      for (let pg = 1; pg <= 50; pg++) {
        const r = await salonGet<ProductList>('productList', { ...f, q: qs, sort: sort.by, dir: sort.dir, export: 1, page: pg, limit: 1000 })
        all.push(...r.items)
        if (pg >= (r.pagination?.pages ?? 1)) break
      }
      if (!all.length) return setExportErr('Nothing to export for these filters.')
      downloadCsv(
        `salon-products_${new Date().toISOString().slice(0, 10)}.csv`,
        ['Ref', 'Product', 'Category', 'Price', 'Price basis', 'VAT %', 'Stock', 'Unit', 'Alert', 'Status', 'On sale'],
        all.map((r) => [r.ref, r.label, r.category ?? '', r.price_base_type === 'TTC' ? r.price_ttc : r.price, r.price_base_type, r.vat, r.stock, r.unit ?? '', r.alert ?? '', r.stock_status, r.on_sale ? 'yes' : 'no']),
      )
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : 'Could not export.')
    } finally {
      setExporting(false)
    }
  }
  const sortBy = (by: string) => setSort((s) => ({ by, dir: s.by === by && s.dir === 'asc' ? 'desc' : 'asc' }))
  const th = (label: string, by: string, right?: boolean) => (
    <th className={right ? THR : TH} aria-sort={sort.by === by ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => sortBy(by)} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text">
        {label}
        {sort.by === by ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
      </button>
    </th>
  )
  const tile = (key: string, label: string, value: string, sub: string, tone?: string) => (
    <button key={label} type="button" aria-pressed={f.stock === key} onClick={() => setFilter('stock', f.stock === key && key !== '' ? '' : key)} className={`flex min-w-36 flex-1 flex-col items-start rounded-xl border px-4 py-3 text-left ${f.stock === key ? 'border-brand bg-brand/5' : 'border-border bg-surface hover:bg-surface-hover'}`}>
      <span className="text-xs font-semibold text-text-muted">{label}</span>
      <span className={`text-2xl font-bold ${tone ?? 'text-text!'}`}>{value}</span>
      <span className="text-xs text-text-faint">{sub}</span>
    </button>
  )

  return (
    <div className="space-y-4">
      <ScreenHead
        sub={`Stock is read live from Ecuenta · showing ${whName}`}
        actions={
          <>
            <button type="button" className={SALON_BTN} disabled={!d || !d.items.length || exporting} onClick={() => void exportCsv()}>
              <Download size={14} /> {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
            <button type="button" className={SALON_BTN} onClick={() => setManageCats(true)}>
              <TagIcon size={14} /> Categories
            </button>
            {canEdit && (
              <>
                <button type="button" className={SALON_BTN} disabled title="Not wired yet: the live import checks every line against ZRA codes">
                  <Upload size={14} /> Bulk upload
                </button>
                <button type="button" className={SALON_BTN_PRIMARY} disabled title="Not wired yet: the live form saves through Ecuenta's own product page and registers the product with ZRA">
                  <Plus size={14} /> New product
                </button>
              </>
            )}
          </>
        }
      />
      {exportErr && (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {exportErr}
        </p>
      )}
      {manageCats && <SalonCategoryManager categories={cats} onClose={() => setManageCats(false)} />}
      <div className="flex flex-wrap gap-3" role="group" aria-label="Stock summary and filter">
        {tile('', 'All products', sm ? sm.all.toLocaleString() : '—', 'matching search & filters')}
        {tile('in', 'In stock', sm ? sm.in.toLocaleString() : '—', 'quantity above zero', 'text-success-fg')}
        {tile('low', 'Low stock', sm ? sm.low.toLocaleString() : '—', 'at or below alert level', 'text-warning-fg')}
        {tile('out', 'Out of stock', sm ? sm.out.toLocaleString() : '—', 'zero or negative', 'text-danger-fg')}
        <div className="flex min-w-36 flex-1 flex-col rounded-xl border border-border bg-surface px-4 py-3">
          <span className="text-xs font-semibold text-text-muted">Stock value</span>
          <span className="text-2xl font-bold text-text!">K{sm ? money(sm.stock_value) : '—'}</span>
          <span className="text-xs text-text-faint">at average cost</span>
        </div>
      </div>
      <Panel>
        <div className="flex flex-wrap items-center gap-3 p-4">
          <label className="relative w-72">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Search ref, name or barcode…" aria-label="Search products" value={qDraft} onChange={(e) => { setQDraft(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <select aria-label="Category" value={f.category_id} onChange={(e) => setFilter('category_id', e.target.value)} className={SALON_INPUT}>
            <option value="">All categories</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select aria-label="Warehouse" value={f.warehouse_id} onChange={(e) => setFilter('warehouse_id', e.target.value)} className={SALON_INPUT}>
            <option value="">All warehouses (total)</option>
            {whs.map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
                {d?.salon_warehouse === w.id ? ' — salon' : ''}
              </option>
            ))}
          </select>
          <select aria-label="Sale status" value={f.on_sale} onChange={(e) => setFilter('on_sale', e.target.value)} className={SALON_INPUT}>
            <option value="">On sale or not</option>
            <option value="1">On sale</option>
            <option value="0">Not on sale</option>
          </select>
          {active > 0 && (
            <button type="button" onClick={clear} className="text-sm text-brand hover:underline">
              Clear {active} filter{active === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </Panel>
      <Panel>
        <div className={`overflow-x-auto ${list.isFetching && d ? 'opacity-60' : ''}`} aria-busy={list.isFetching}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                {th('Product', 'label')}
                <th className={TH}>Category</th>
                {th('Price', 'price', true)}
                {th('Stock', 'stock', true)}
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={5}>
                    <Empty big="Couldn't load the products" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !d ? (
                <tr>
                  <td colSpan={5}>
                    <Empty big="Loading products…" />
                  </td>
                </tr>
              ) : !d.items.length ? (
                <tr>
                  <td colSpan={5}>
                    <Empty big="No products match" text={active ? undefined : 'Products created in Ecuenta appear here.'} />
                  </td>
                </tr>
              ) : (
                d.items.map((r) => (
                  <tr key={r.id} onClick={() => setMv(r.id)} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-hover">
                    <td className={TD}>
                      <b>{r.label}</b>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                        <span className="font-mono">{r.ref}</span>
                        {r.barcode && <span>{r.barcode}</span>}
                        {!r.on_sale && <span className="rounded-full bg-surface-hover px-2 py-0.5">Not on sale</span>}
                      </div>
                    </td>
                    <td className={TD}>{r.category || <span className="text-text-muted">—</span>}</td>
                    <td className={TDR}>
                      <b>K{money(r.price_base_type === 'TTC' ? r.price_ttc : r.price)}</b>
                      <div className="text-xs text-text-muted">
                        {r.price_base_type === 'TTC' ? 'incl.' : 'excl.'} VAT {r.vat}%
                      </div>
                    </td>
                    <td className={TDR}>
                      <b>{qtyFmt(r.stock)}</b> <span className="text-text-muted">{r.unit || ''}</span>
                      <div className="flex items-center justify-end gap-2 text-xs">
                        {stockTag(r.stock_status)}
                        {r.alert ? <span className="text-text-muted">alert {qtyFmt(r.alert)}</span> : null}
                      </div>
                    </td>
                    <td className={`${TD} whitespace-nowrap text-right`} onClick={(e) => e.stopPropagation()}>
                      <button type="button" disabled aria-label={`View ${r.label}`} title="Not wired yet: the product card is not built" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted opacity-50">
                        View
                      </button>
                      {canEdit && (
                        <button type="button" disabled aria-label={`Edit ${r.label}`} title="Not wired yet: the live form saves through Ecuenta's own product page and registers the product with ZRA" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted opacity-50">
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {d && <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />}
      </Panel>
      {mv != null && <ProductMovements id={mv} warehouses={whs} onClose={() => setMv(null)} />}
    </div>
  )
}
