import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, Plus, Trash2 } from 'lucide-react'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { formatMoney } from '../../../utils/format'
import { getProductPriceList, productPriceListAction, type PriceListApplyResult } from '../../../api/products'
import { useProductOptions } from '../products.queries'

const inputCls = 'w-full text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand/30'

interface LineRow {
  line_id: number
  product_id: number
  product_ref: string
  product_label: string
  min_price: number | null
  max_price: number | null
  current_price: number
  current_price_ttc: number
  price_base_type: string
}

// The products of one saved price list (product/fapi/price_lists.php): put products on it, preview what applying it
// would change, then apply. Apply is a dry run first and only writes on confirm.
export function PriceListLines({ id, onChanged, onMessage }: { id: number; onChanged: () => void; onMessage: (m: string) => void }) {
  const queryClient = useQueryClient()
  const { data: products } = useProductOptions()
  const detail = useQuery({ queryKey: ['products', 'priceLists', 'detail', id], queryFn: () => getProductPriceList(id) })
  const [product, setProduct] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [minPrice, setMinPrice] = useState('')
  const [preview, setPreview] = useState<PriceListApplyResult | null>(null)
  const reload = () => {
    void queryClient.invalidateQueries({ queryKey: ['products', 'priceLists', 'detail', id] })
    onChanged()
  }
  const fail = (e: unknown) => onMessage(e instanceof Error ? e.message : 'The price list action failed.')

  const addLine = useMutation({
    mutationFn: () => productPriceListAction('add_line', { id, product: Number(product), ...(minPrice ? { min_price: Number(minPrice) } : {}), ...(maxPrice ? { max_price: Number(maxPrice) } : {}) }),
    onSuccess: () => { setProduct(''); setMaxPrice(''); setMinPrice(''); reload() },
    onError: fail,
  })
  const delLine = useMutation({ mutationFn: (lineId: number) => productPriceListAction('delete_line', { id, line_id: lineId }), onSuccess: reload, onError: fail })
  const dryRun = useMutation({ mutationFn: () => productPriceListAction<PriceListApplyResult>('apply', { id }), onSuccess: setPreview, onError: fail })
  const apply = useMutation({
    mutationFn: () => productPriceListAction<PriceListApplyResult>('apply', { id, confirm: true }),
    onSuccess: () => { setPreview(null); void queryClient.invalidateQueries({ queryKey: ['products'] }); reload() },
    onError: fail,
  })

  if (detail.isLoading) return <p className="text-sm text-text-faint">Loading…</p>
  if (detail.isError || !detail.data) return <p className="text-sm text-danger">Could not load this list.</p>
  const lines = detail.data.lines as unknown as LineRow[]
  const options = (products ?? []).map((p) => ({ value: p.id, label: p.label, description: p.ref, keywords: `${p.ref} ${p.barcode}` }))

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border bg-surface">
              <th className="font-medium px-3 py-2">Product</th>
              <th className="font-medium px-3 py-2 text-right">Current price</th>
              <th className="font-medium px-3 py-2 text-right">Min price</th>
              <th className="font-medium px-3 py-2 text-right">New price</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-3 text-text-faint italic">
                  No products on this list yet.
                </td>
              </tr>
            ) : (
              lines.map((l) => (
                <tr key={l.line_id} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 text-text!">
                    {l.product_ref} — {l.product_label}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-text-muted">
                    {formatMoney(l.price_base_type === 'TTC' ? l.current_price_ttc : l.current_price)} <span className="text-xs text-text-faint">{l.price_base_type === 'TTC' ? 'inc. tax' : 'excl. tax'}</span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-text-muted">{l.min_price ? formatMoney(l.min_price) : '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums font-medium text-text!">{l.max_price ? formatMoney(l.max_price) : '—'}</td>
                  <td className="px-2 text-center">
                    <button type="button" onClick={() => delLine.mutate(l.line_id)} title="Remove from the list" className="p-1 text-text-faint hover:text-danger">
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-72">
          <SearchableSelect value={product} onChange={setProduct} options={options} placeholder="Add a product…" />
        </div>
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          New price
          <input type="number" min={0} step="0.01" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className={`${inputCls} !w-28`} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-text-faint">
          Min price
          <input type="number" min={0} step="0.01" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className={`${inputCls} !w-28`} />
        </label>
        <button type="button" disabled={!product || (!maxPrice && !minPrice) || addLine.isPending} onClick={() => addLine.mutate()} className="flex items-center gap-1.5 rounded-md border border-brand/40 px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand/10 disabled:opacity-50">
          <Plus size={14} /> Add
        </button>
        <button type="button" disabled={lines.length === 0 || dryRun.isPending} onClick={() => dryRun.mutate()} className="ml-auto flex items-center gap-1.5 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50">
          {dryRun.isPending && <LoaderCircle size={14} className="animate-spin" />} Preview and apply
        </button>
      </div>

      {preview && (
        <div className="rounded-md border border-warning/40 bg-warning-bg/40 p-3 text-sm">
          <p className="font-medium text-text!">
            {preview.would_change ?? 0} of {preview.matched ?? 0} product price(s) would change. Nothing has been written yet.
          </p>
          <ul className="mt-2 space-y-0.5 text-xs text-text-muted">
            {(preview.rows ?? []).map((r, i) => (
              <li key={i}>
                {r.ref}: {formatMoney(r.price_from)} → {formatMoney(r.price_to)} {r.price_base === 'TTC' ? 'inc. tax' : 'excl. tax'} <span className="text-text-faint">({r.status.replace(/_/g, ' ')})</span>
              </li>
            ))}
          </ul>
          {(Array.isArray(preview.deactivates) ? preview.deactivates.length > 0 : !!preview.deactivates) && (
            <p className="mt-2 text-xs text-warning-fg">Only one list is active at a time: applying this one switches the current active list off.</p>
          )}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={apply.isPending} onClick={() => apply.mutate()} className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
              {apply.isPending ? 'Applying…' : 'Apply these prices'}
            </button>
            <button type="button" onClick={() => setPreview(null)} className="rounded-md border border-border px-4 py-1.5 text-sm text-text-muted hover:bg-surface-hover">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
