import { useEffect, useRef, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Check, LoaderCircle, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useCreateInventory, useInventoryProductSearch, useInventoryWarehouses, type InventoryProductOption } from '../inventoryList.data'
import { Card } from '../../../shared/components/dashboard/DashboardKit'

const inputCls = 'w-full h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const hintCls = 'mt-1 text-xs text-text-muted'

function Field({ label, required, children, hint, className = '' }: { label: string; required?: boolean; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <div className={className}>
      <label className="mb-1 block text-sm text-text-muted">
        {label}
        {required && <span className="text-danger"> *</span>}
      </label>
      {children}
      {hint && <p className={hintCls}>{hint}</p>}
    </div>
  )
}

// "Search product (optional)": a typed search against options.php that lists "ref — label · barcode", and a clear button.
function ProductPicker({ value, onChange }: { value: InventoryProductOption | null; onChange: (p: InventoryProductOption | null) => void }) {
  const [text, setText] = useState(value ? `${value.ref} — ${value.label}` : '')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = setTimeout(() => setSearch(text), 250)
    return () => clearTimeout(t)
  }, [text])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const { data: options = [], isFetching } = useInventoryProductSearch(search, open)

  return (
    <div ref={root} className="relative">
      <div className="flex">
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            onChange(null)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search product (optional)"
          autoComplete="off"
          className={`${inputCls} rounded-r-none`}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Clear"
          onClick={() => {
            setText('')
            onChange(null)
          }}
          className="rounded-r-md border border-l-0 border-input-border px-3 text-text-muted hover:bg-surface-hover"
        >
          <X size={14} />
        </button>
      </div>
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-md border border-border bg-surface shadow-lg">
          {options.length === 0 ? (
            <div className="px-3 py-2 text-xs text-text-muted">{isFetching ? 'Loading…' : 'No product found'}</div>
          ) : (
            options.map((p) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  onChange(p)
                  setText(`${p.ref} — ${p.label}`)
                  setOpen(false)
                }}
                className="block w-full px-3 py-2 text-left text-sm text-text hover:bg-surface-hover"
              >
                {p.ref} — {p.label}
                {p.barcode && <span className="text-xs text-text-muted"> · {p.barcode}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

// The live "New inventory" form (product/inventory/list.php#/new): Ref.* (e.g. INV-2026-001), Label (e.g. Year-end
// stock take), Warehouse (optional, "leave empty for all"), Product (optional search), Value date (YYYY-MM-DD), then
// Create / Cancel and a Back link. Warehouses and products come from product/inventory/fapi/options.php; Create posts
// what the live form posts (inventoryList.data.ts) and opens the new inventory, as the live page does.
export function InventoryCreateForm() {
  const navigate = useNavigate()
  const createInventory = useCreateInventory()
  const { data: warehouses = [] } = useInventoryWarehouses()

  const [ref, setRef] = useState('')
  const [title, setTitle] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [product, setProduct] = useState<InventoryProductOption | null>(null)
  const [valueDate, setValueDate] = useState('')
  const [error, setError] = useState('')

  function handleCreate(e: React.SubmitEvent) {
    e.preventDefault()
    if (!ref.trim()) return setError('The reference is required')
    setError('')
    createInventory.mutate(
      { ref: ref.trim(), title: title.trim(), warehouseId, productId: product ? String(product.id) : '', dateInventory: valueDate },
      {
        onSuccess: (r) => navigate(r.id ? ROUTES.inventoryDetail.replace(':id', String(r.id)) : ROUTES.inventoryList),
        onError: (err) => setError(err instanceof Error ? err.message : 'Failed to create inventory.'),
      },
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-text-muted">Stock counts, adjustments and validation.</p>
      <Card className="!p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-text!">New inventory</h2>
          <Link to={ROUTES.inventoryList} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-brand hover:bg-surface-hover">
            <ArrowLeft size={14} /> Back
          </Link>
        </div>
        <form onSubmit={handleCreate} autoComplete="off" className="grid grid-cols-1 gap-x-4 gap-y-3 p-4 md:grid-cols-3">
          {error && <p className="text-sm font-medium text-danger md:col-span-3">{error}</p>}
          <Field label="Ref." required>
            <input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={64} required placeholder="e.g. INV-2026-001" className={inputCls} />
          </Field>
          <Field label="Label" className="md:col-span-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder="e.g. Year-end stock take" className={inputCls} />
          </Field>
          <Field label="Warehouse" hint="Restrict the inventory to one warehouse; leave empty for all.">
            <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={inputCls}>
              <option value="">— Select a warehouse (optional) —</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.ref}
                  {w.label ? ` · ${w.label}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Product" hint="Restrict to a single product.">
            <ProductPicker value={product} onChange={setProduct} />
          </Field>
          <Field label="Value date">
            <input type="date" value={valueDate} onChange={(e) => setValueDate(e.target.value)} placeholder="YYYY-MM-DD" className={inputCls} />
          </Field>
          <div className="flex gap-2 md:col-span-3">
            <button type="submit" disabled={createInventory.isPending} className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
              {createInventory.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} Create
            </button>
            <Link to={ROUTES.inventoryList} className="rounded-md border border-border px-4 py-2 text-sm text-brand hover:bg-surface-hover">
              Cancel
            </Link>
          </div>
        </form>
      </Card>
    </div>
  )
}
