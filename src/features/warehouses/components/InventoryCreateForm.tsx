import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, LoaderCircle, Play } from 'lucide-react'
import { ROUTES } from '../../../routes'
import {
  useCreateInventory,
  useInventoryCategories,
  useInventoryScope,
  useInventoryWarehouses,
  useSuggestedInventoryRef,
  type InventoryProductOption,
} from '../inventoryList.data'
import { InventoryProductPicker } from './InventoryProductPicker'

const inputCls = 'w-full h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const BTN = 'inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-4 text-sm text-text hover:bg-surface-hover disabled:opacity-60'
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const num = (n: number, digits?: number) => n.toLocaleString('en-US', digits === undefined ? undefined : { minimumFractionDigits: digits, maximumFractionDigits: digits })

// "What will be counted" (live app.js preview): options.php?scope=1 for the chosen warehouse, product and categories.
function ScopePanel({ warehouse, product, categories }: { warehouse: string; product: string; categories: string }) {
  const { data: s, error } = useInventoryScope(warehouse, product, categories)
  const notes: string[] = []
  if (s) {
    if (!s.lines) notes.push('No stock is recorded in this scope. You can still start and add lines by hand.')
    if (s.withoutLot) notes.push(`${num(s.withoutLot, 0)} product(s) tracked by lot have stock without a lot. You can say which lot it is while counting.`)
    if (s.negativeLines) notes.push(`${num(s.negativeLines, 0)} line(s) have negative stock.`)
    if (s.productsWithoutCost) notes.push(`${num(s.productsWithoutCost, 0)} product(s) have no average cost, so their difference is valued at zero.`)
  }
  const line = (label: string, value: string) => (
    <div className="flex justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="mb-1 font-semibold text-text">{value}</dd>
    </div>
  )
  return (
    <section className="rounded-lg border border-border bg-surface">
      <h2 className="border-b border-border px-4 py-3 text-base font-semibold text-text!">What will be counted</h2>
      <div className="p-4 text-sm" aria-live="polite">
        {error ? (
          <p role="alert" className="text-danger">{error instanceof Error ? error.message : 'The scope could not be read.'}</p>
        ) : !s ? (
          <p className="text-text-muted">Loading…</p>
        ) : (
          <>
            <dl>
              {line('Lines', num(s.lines, 0))}
              {line('Products', num(s.products, 0))}
              {line('Warehouses', num(s.warehouses, 0))}
              {s.lots > 0 && line('Lots', num(s.lots, 0))}
              {line('Units in stock', num(s.units))}
              {line('Stock value', `${num(s.stockValue, 2)} ${s.currency}`)}
            </dl>
            {notes.map((n) => (
              <p key={n} className="mt-2 text-xs text-text-muted">{n}</p>
            ))}
            {s.overlapping.length > 0 && (
              <div role="alert" className="mt-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning-fg">
                Already being counted in{' '}
                {s.overlapping.map((o, i) => (
                  <span key={o.id}>
                    {i > 0 && ', '}
                    <Link to={ROUTES.inventoryDetail.replace(':id', String(o.id))} className="font-semibold underline">{o.ref}</Link>
                  </span>
                ))}
                . Recording both would correct the same stock twice.
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}

// The live "New inventory" form (product/inventory/list.php#/new, product/inventory/js/app.js, newecuenta 29 Dec 2026):
// Reference (empty = the suggested INV-year-number), Label, Warehouse (All warehouses), Value date (today), Single
// product, Product categories, then "Create and start counting" / "Save as draft" / Cancel, and "What will be counted"
// beside it. Everything is read from product/inventory/fapi/options.php; the create posts card.php as live does
// (inventoryList.data.ts) and was not run on the live server.
export function InventoryCreateForm() {
  const navigate = useNavigate()
  const createInventory = useCreateInventory()
  const { data: warehouses = [] } = useInventoryWarehouses()
  const { data: nextRef = '' } = useSuggestedInventoryRef()
  const { data: cats = [] } = useInventoryCategories()

  const [ref, setRef] = useState('')
  const [title, setTitle] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [product, setProduct] = useState<InventoryProductOption | null>(null)
  const [valueDate, setValueDate] = useState(today)
  const [picked, setPicked] = useState<number[]>([])
  const [error, setError] = useState('')
  const [pending, setPending] = useState<'start' | 'draft' | ''>('')
  const categories = picked.join(',')

  function submit(start: boolean) {
    setError('')
    setPending(start ? 'start' : 'draft')
    createInventory.mutate(
      { ref: ref.trim(), title: title.trim(), warehouseId, productId: product ? String(product.id) : '', categories, dateInventory: valueDate, start },
      {
        onSuccess: (r) => navigate(r.id ? `${ROUTES.inventoryDetail.replace(':id', String(r.id))}${start ? '?tab=inventory' : ''}` : ROUTES.inventoryList),
        onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create inventory.'),
        onSettled: () => setPending(''),
      },
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">Stock counts, adjustments and validation.</p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <section className="rounded-lg border border-border bg-surface lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-base font-semibold text-text!">New inventory</h2>
            <Link to={ROUTES.inventoryList} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border px-3 text-sm text-text hover:bg-surface-hover">
              <ArrowLeft size={14} /> Back to list
            </Link>
          </div>
          <form
            autoComplete="off"
            className="grid grid-cols-1 gap-x-4 gap-y-3 p-4 md:grid-cols-12"
            onSubmit={(e) => {
              e.preventDefault()
              submit(true)
            }}
          >
            {error && <p role="alert" className="text-sm font-medium text-danger md:col-span-12">{error}</p>}
            <div className="md:col-span-4">
              <label htmlFor="nRef" className="mb-1 block text-sm text-text-muted">Reference</label>
              <input id="nRef" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={48} placeholder={nextRef} className={inputCls} />
              {nextRef && <p className="mt-1 text-xs text-text-muted">{`Leave empty to use ${nextRef}.`}</p>}
            </div>
            <div className="md:col-span-8">
              <label htmlFor="nTitle" className="mb-1 block text-sm text-text-muted">Label</label>
              <input id="nTitle" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder="e.g. Year-end stock take" className={inputCls} />
            </div>
            <div className="md:col-span-6">
              <label htmlFor="nWh" className="mb-1 block text-sm text-text-muted">Warehouse</label>
              <select id="nWh" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={inputCls}>
                <option value="">All warehouses</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.ref}
                    {w.label ? ` · ${w.label}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-6">
              <label htmlFor="nDate" className="mb-1 block text-sm text-text-muted">Value date</label>
              <input id="nDate" type="date" value={valueDate} onChange={(e) => setValueDate(e.target.value)} className={inputCls} />
            </div>
            <div className="md:col-span-12">
              <label htmlFor="nProd" className="mb-1 block text-sm text-text-muted">Single product</label>
              <InventoryProductPicker id="nProd" value={product} onChange={setProduct} placeholder="All products, or search for one" />
            </div>
            {cats.length > 0 && (
              <fieldset className="md:col-span-12">
                <legend className="mb-1 text-sm text-text-muted">Product categories</legend>
                <div className="flex max-h-40 flex-wrap gap-x-4 gap-y-1 overflow-auto">
                  {cats.map((c) => (
                    <label key={c.id} className="flex items-center gap-1.5 whitespace-nowrap text-sm text-text">
                      <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} />
                      {c.label} <span className="text-xs text-text-muted">({num(c.products, 0)})</span>
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-xs text-text-muted">Leave all unticked to count every product.</p>
              </fieldset>
            )}
            <div className="flex flex-wrap items-center gap-2 md:col-span-12">
              <button type="submit" disabled={!!pending} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
                {pending === 'start' ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />} Create and start counting
              </button>
              <button type="button" disabled={!!pending} onClick={() => submit(false)} className={BTN}>
                {pending === 'draft' && <LoaderCircle size={14} className="animate-spin" />} Save as draft
              </button>
              <Link to={ROUTES.inventoryList} className="inline-flex h-9 items-center px-3 text-sm text-text hover:underline">
                Cancel
              </Link>
            </div>
          </form>
        </section>
        <ScopePanel warehouse={warehouseId} product={product ? String(product.id) : ''} categories={categories} />
      </div>
    </div>
  )
}
