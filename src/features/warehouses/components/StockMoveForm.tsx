import { useState, type ReactNode, type SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { ROUTES } from '../../../routes'
import { formatNumber } from '../../../utils/format'
import { useCorrectStock, useProductOptions, useProductStockOverview, useTransferStock } from '../../products/products.queries'
import { useWarehousePickerOptions } from '../warehouseExtras.queries'

// The Correct / Transfer tab of the live Warehouse Workspace (product/stock/workspace/index.php#/correction): one form with a "Correct stock" /
// "Transfer stock" switch. It saves through the same calls the product's Stock tab makes. The fields those calls do not accept (unit, project id,
// sub-product choice, eat-by / sell-by dates, and the inventory code of a transfer) are shown switched off.
const INPUT = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30 disabled:opacity-60'
const NOT_SENT = 'Not available in the API'

// A native select drawn like the searchable Product box next to it: same chevron, normal weight, grey while nothing is chosen.
function SelectBox({ className = '', ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const empty = rest.value === ''
  return (
    <span className="relative block">
      <select {...rest} className={`${INPUT} appearance-none pr-9 font-normal ${empty ? 'text-text-faint' : ''} ${className}`} />
      <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-faint" />
    </span>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm text-text-muted">
      <span className="mb-1 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs">{hint}</span>}
    </label>
  )
}

export function StockMoveForm({ mode }: { mode: 'correct' | 'transfer' }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: products } = useProductOptions()
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const correct = useCorrectStock()
  const transfer = useTransferStock()
  const correcting = mode === 'correct'

  const [productId, setProductId] = useState(params.get('product') ?? '')
  const [from, setFrom] = useState(params.get('warehouse') ?? '')
  const [to, setTo] = useState('')
  const [movement, setMovement] = useState<'0' | '1'>('0')
  const [qty, setQty] = useState('')
  const [label, setLabel] = useState(correcting ? 'Stock correction' : 'Stock transfer')
  const [code, setCode] = useState('')
  const [price, setPrice] = useState('')
  const [batch, setBatch] = useState('')
  const [error, setError] = useState('')

  const stock = useProductStockOverview(productId || undefined).data
  const tracked = stock?.hasBatch ?? false
  const saving = correct.isPending || transfer.isPending
  const inWarehouse = stock?.warehouses.find((w) => String(w.id) === from)?.units ?? 0

  const done = () => {
    queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
    navigate(`${ROUTES.stockMovementsList}?product=${productId}${correcting ? `&warehouse=${from}` : ''}`)
  }
  const onError = (err: unknown) => setError(err instanceof Error ? err.message : correcting ? 'The stock correction failed.' : 'The stock transfer failed.')

  function save() {
    if (!productId) return setError('Product is required.')
    if (!from) return setError(correcting ? 'Warehouse is required.' : 'Source warehouse is required.')
    if (!correcting && !to) return setError('Target warehouse is required.')
    if (!correcting && to === from) return setError('Target warehouse must be different from the source warehouse.')
    if (!(Number(qty) > 0)) return setError('Quantity must be a positive number.')
    if (!label.trim()) return setError('Movement label is required.')
    if (tracked && !batch.trim()) return setError('Lot / serial is required for lot/serial tracked products.')
    setError('')
    if (correcting) {
      correct.mutate(
        { id: productId, warehouseId: from, qty, mouvement: movement, label: label.trim(), unitPrice: movement === '0' ? price : '', batchNumber: batch.trim(), inventoryCode: code },
        { onSuccess: done, onError },
      )
    } else {
      transfer.mutate({ id: productId, warehouseFrom: from, warehouseTo: to, qty, label: label.trim(), batchNumber: batch.trim() }, { onSuccess: done, onError })
    }
  }

  const kept = params.toString()
  const tab = (to: string, text: string, active: boolean) => (
    <Link to={`${to}${kept ? `?${kept}` : ''}`} aria-current={active ? 'page' : undefined} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${active ? 'bg-brand !text-white' : 'text-text-muted hover:bg-surface-hover'}`}>
      {text}
    </Link>
  )
  const options = (list: typeof warehouses) => [
    <option key="" value="">— select —</option>,
    ...list.map((w) => <option key={w.id} value={String(w.id)}>{w.label}</option>),
  ]

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Correct or transfer" data-banner-keep className="flex w-fit gap-1 rounded-lg border border-border bg-surface-alt p-1">
        {tab(ROUTES.stockCorrection, 'Correct stock', correcting)}
        {tab(ROUTES.stockTransfer, 'Transfer stock', !correcting)}
      </nav>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
        className="w-full rounded-xl border border-border bg-surface-alt p-4"
      >
        <h3 className="mb-3 text-sm font-bold text-text">{correcting ? 'Stock correction' : 'Transfer stock to another warehouse'}</h3>
        {error && <p role="alert" className="mb-3 text-sm font-medium text-danger">{error}</p>}
        <div className="grid grid-cols-1 items-start gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Product *" hint={productId ? undefined : 'Current stock is shown after selection.'}>
            <SearchableSelect
              value={productId}
              onChange={setProductId}
              options={(products ?? []).filter((p) => p.type === 'product').map((p) => ({ value: String(p.id), label: `${p.ref} — ${p.label}` }))}
              placeholder="— select —"
              className="[&>button]:h-9 [&>button]:rounded-md [&>button]:py-0"
            />
          </Field>
          <Field label={correcting ? 'Warehouse *' : 'Source warehouse *'} hint={correcting ? 'Closed warehouses can only be decreased.' : undefined}>
            <SelectBox value={from} onChange={(e) => setFrom(e.target.value)}>{options(warehouses)}</SelectBox>
          </Field>
          {correcting ? (
            <Field label="Movement *">
              <SelectBox value={movement} onChange={(e) => setMovement(e.target.value as '0' | '1')}>
                <option value="0">Add (increase stock)</option>
                <option value="1">Remove (decrease stock)</option>
              </SelectBox>
            </Field>
          ) : (
            <Field label="Target warehouse *" hint="Only open warehouses can receive stock.">
              <SelectBox value={to} onChange={(e) => setTo(e.target.value)}>{options(warehouses.filter((w) => w.open))}</SelectBox>
            </Field>
          )}
          <Field label="Quantity *">
            <input type="number" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} className={INPUT} />
          </Field>
          <Field label="Unit" hint={NOT_SENT}>
            <SelectBox disabled><option>Base unit</option></SelectBox>
          </Field>
          <Field label="Movement label *">
            <input value={label} onChange={(e) => setLabel(e.target.value)} className={INPUT} />
          </Field>
          {tracked && (
            <Field label="Lot / serial *">
              <input value={batch} onChange={(e) => setBatch(e.target.value)} className={INPUT} />
            </Field>
          )}
          <Field label="Inventory code" hint={correcting ? 'Groups the movements (left empty → generated for transfers).' : NOT_SENT}>
            <input value={code} onChange={(e) => setCode(e.target.value)} disabled={!correcting} className={INPUT} />
          </Field>
          {correcting && (
            <>
              <Field label="Unit purchase price" hint="Used to recompute the weighted average price (PMP) on input.">
                <input type="number" min={0} step="any" value={price} onChange={(e) => setPrice(e.target.value)} disabled={movement === '1'} className={INPUT} />
              </Field>
              <Field label="Project id" hint={NOT_SENT}>
                <input disabled className={INPUT} />
              </Field>
              <Field label="Kits" hint={NOT_SENT}>
                <span className="flex h-[32px] items-center gap-2"><input type="checkbox" disabled /> Do not change stock of sub-products</span>
              </Field>
            </>
          )}
        </div>
        {productId && stock && (
          <p className="mt-3 text-sm text-text-muted">
            Total stock: <b className="text-text">{formatNumber(stock.physicalStock)}</b>
            {stock.pricing.pmp && <> · PMP {stock.pricing.pmp}</>}
            {from && <> · in selected warehouse: <b className="text-text">{formatNumber(inWarehouse)}</b></>}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Link to={ROUTES.stockMovementsList} className="inline-flex h-[32px] items-center rounded-lg border border-input-border px-4 text-sm font-medium text-text-muted hover:bg-surface-hover">Cancel</Link>
          <button type="submit" disabled={saving} className="inline-flex h-[32px] items-center rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            {saving ? 'Saving…' : correcting ? 'Save correction' : 'Transfer'}
          </button>
        </div>
      </form>
    </div>
  )
}
