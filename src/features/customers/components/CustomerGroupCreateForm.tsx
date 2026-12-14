import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CircleCheck, LoaderCircle, X } from 'lucide-react'
import { ListPagination } from '../../../shared/components/ListPagination'
import { inputClasses } from '../../../shared/components/forms/FormField'
import {
  checkGroupLabel,
  useCustomerGroupDetail,
  useCreateCustomerGroup,
  useGroupProducts,
  useUpdateCustomerGroup,
  DISCOUNT_METHOD_OPTIONS,
  DISCOUNT_TYPE_OPTIONS,
  PRODUCTS_PAGE_SIZE,
} from '../customerGroups.queries'

const labelClass = 'mb-1 block text-sm font-medium text-text'

// The live page (societe/new_card.php, newecuenta 10 Dec 2026) creates and edits a group in a panel that slides over the right side of
// the list: "Create Customer Group" / "Edit Customer Group", Ref.* and Description, then Discount Method with Discount Percentage and
// Discount Type for Percentage, or a product search and price table for Product Price; one footer button, "Create Customer Group" /
// "Update Customer Group", and a close (x) in the header.
// Product Price: only products with a price typed in get a group price; the rest keep their normal selling price.
export function CustomerGroupFormPanel({ id, onClose }: { id?: string; onClose: () => void }) {
  const isEdit = Boolean(id)
  const { data: existing, isError: loadFailed, error: loadError } = useCustomerGroupDetail(id)
  const createGroup = useCreateCustomerGroup()
  const updateGroup = useUpdateCustomerGroup()

  const [label, setLabel] = useState('')
  const [discountMethod, setDiscountMethod] = useState(1)
  // the live create panel opens with an empty Discount Percentage and "Decrease" (0)
  const [discountValue, setDiscountValue] = useState('')
  const [discountType, setDiscountType] = useState(0)
  const [description, setDescription] = useState('')
  const [formError, setFormError] = useState('')
  const [labelNote, setLabelNote] = useState<{ ok: boolean; text: string } | null>(null)

  // Product Price grid: typed values by product id (strings so a half-typed number is kept as typed).
  const [prices, setPrices] = useState<Record<number, string>>({})
  const [productSearch, setProductSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [pageSize, setPageSize] = useState(PRODUCTS_PAGE_SIZE)

  useEffect(() => {
    if (!existing) return
    setLabel(existing.label)
    setDiscountMethod(existing.discountMethod || 1)
    setDiscountValue(String(existing.discount))
    setDiscountType(existing.discountType)
    setDescription(existing.description)
    setPrices(Object.fromEntries(existing.prices.map((p) => [p.productId, String(p.price)])))
  }, [existing])

  // The live search box has no button: it searches as you type.
  useEffect(() => {
    const t = setTimeout(() => {
      setOffset(0)
      setAppliedSearch(productSearch.trim())
    }, 300)
    return () => clearTimeout(t)
  }, [productSearch])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const products = useGroupProducts(discountMethod === 2 ? id : undefined, appliedSearch, offset, pageSize)
  const pending = createGroup.isPending || updateGroup.isPending

  async function verifyLabel() {
    const value = label.trim()
    if (!value) {
      setLabelNote(null)
      return true
    }
    try {
      const res = await checkGroupLabel(value, id)
      setLabelNote({ ok: res.available, text: res.message || (res.available ? 'Label is available' : 'Group label already exists') })
      return res.available
    } catch {
      setLabelNote(null)
      return true
    }
  }

  async function handleSubmit() {
    setFormError('')
    if (!label.trim()) {
      setFormError('Label is required.')
      return
    }
    const percent = Number(discountValue) || 0
    if (discountMethod === 1 && (percent < 0 || percent > 100)) {
      setFormError('A percentage discount must be between 0 and 100.')
      return
    }
    if (!(await verifyLabel())) {
      setFormError('Group label already exists.')
      return
    }
    const input = {
      label: label.trim(),
      discountMethod,
      discount: discountMethod === 1 ? percent : 0,
      discountType: discountMethod === 1 ? discountType : 0,
      description: description.trim(),
      prices: Object.entries(prices)
        .filter(([, v]) => v.trim() !== '' && Number.isFinite(Number(v)))
        .map(([productId, v]) => ({ productId: Number(productId), price: Number(v) })),
    }
    const handlers = { onSuccess: onClose, onError: (e: Error) => setFormError(e.message) }
    if (isEdit && id) updateGroup.mutate({ id: Number(id), input }, handlers)
    else createGroup.mutate(input, handlers)
  }

  const title = isEdit ? 'Edit Customer Group' : 'Create Customer Group'
  const rows = products.data?.rows ?? []

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex h-full w-full max-w-[720px] flex-col border-l border-border bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-text!">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-danger text-white hover:opacity-90">
            <X size={14} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3">
          {isEdit && loadFailed && <p className="text-sm text-danger">{loadError instanceof Error ? loadError.message : 'Customer group not found.'}</p>}

          <div className="grid grid-cols-1 gap-x-2 gap-y-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cgLabel" className={labelClass}>
                Ref.<span className="ml-0.5 text-danger">*</span>
              </label>
              <input
                id="cgLabel"
                type="text"
                value={label}
                onChange={(e) => {
                  setLabel(e.target.value)
                  setLabelNote(null)
                }}
                onBlur={verifyLabel}
                className={`${inputClasses} border-l-2 border-l-danger`}
              />
              {labelNote && <p className={`mt-1 text-xs ${labelNote.ok ? 'text-success-fg' : 'text-danger'}`}>{labelNote.text}</p>}
            </div>
            <div>
              <label htmlFor="cgDescription" className={labelClass}>
                Description
              </label>
              <textarea id="cgDescription" value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClasses} !h-auto resize-y`} rows={1} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-x-2 gap-y-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="cgDiscountMethod" className={labelClass}>
                Discount Method
              </label>
              <select id="cgDiscountMethod" value={discountMethod} onChange={(e) => setDiscountMethod(Number(e.target.value))} className={inputClasses}>
                {DISCOUNT_METHOD_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            {discountMethod === 1 && (
              <>
                <div>
                  <label htmlFor="cgDiscount" className={labelClass}>
                    Discount Percentage
                  </label>
                  <input id="cgDiscount" type="number" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className={inputClasses} min={0} max={100} />
                </div>
                <div>
                  <label htmlFor="cgDiscountType" className={labelClass}>
                    Discount Type
                  </label>
                  <select id="cgDiscountType" value={discountType} onChange={(e) => setDiscountType(Number(e.target.value))} className={inputClasses}>
                    {DISCOUNT_TYPE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>

          {isEdit && existing && existing.customersAssigned > 0 && (
            <p className="text-xs text-text-faint">
              {existing.customersAssigned} customer{existing.customersAssigned === 1 ? '' : 's'} currently use this group.
            </p>
          )}

          {discountMethod === 2 && (
            <div className="flex min-h-0 flex-col gap-2">
              <input value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search (ref / label / barcode)" aria-label="Search products" className={inputClasses} />
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-surface">
                  <tr className="border-b border-border text-left font-semibold text-text">
                    <th className="!bg-surface px-1 py-2 !text-sm !font-semibold !normal-case !text-text">Ref / Label</th>
                    <th className="!bg-surface px-1 py-2 !text-sm !font-semibold !normal-case !text-text">Selling Price (Inc. Tax)</th>
                    <th className="!bg-surface px-1 py-2 !text-sm !font-semibold !normal-case !text-text">Tax</th>
                    <th className="!bg-surface px-1 py-2 !text-sm !font-semibold !normal-case !text-text">Group Price</th>
                  </tr>
                </thead>
                <tbody>
                  {products.isLoading && (
                    <tr>
                      <td colSpan={4} className="px-1 py-6 text-center text-text-faint">
                        Loading products…
                      </td>
                    </tr>
                  )}
                  {products.isError && (
                    <tr>
                      <td colSpan={4} className="px-1 py-6 text-center text-danger">
                        {products.error instanceof Error ? products.error.message : 'Could not load the products.'}
                      </td>
                    </tr>
                  )}
                  {rows.map((p) => (
                    <tr key={p.productId} className="border-b border-border">
                      <td className="px-1 py-1.5 !text-sm">
                        {p.ref} {p.label}
                      </td>
                      <td className="px-1 py-1.5 !text-sm tabular-nums">{p.sellPrice.toFixed(2)}</td>
                      <td className="px-1 py-1.5 !text-sm tabular-nums">{`${p.taxRate} ${p.vatCode}`.trim()}</td>
                      <td className="px-1 py-1">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={prices[p.productId] ?? (p.groupPrice === null ? '' : String(p.groupPrice))}
                          onChange={(e) => setPrices((prev) => ({ ...prev, [p.productId]: e.target.value }))}
                          aria-label={`Group price for ${p.label}`}
                          className={inputClasses}
                        />
                      </td>
                    </tr>
                  ))}
                  {!products.isLoading && !products.isError && rows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-1 py-6 text-center text-text-faint">
                        No products found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <ListPagination
                page={Math.floor(offset / pageSize) + 1}
                perPage={pageSize}
                total={offset + rows.length + (products.data?.hasMore ? 1 : 0)}
                shown={rows.length}
                onPageChange={(page) => setOffset((page - 1) * pageSize)}
                onPerPageChange={(n) => {
                  setPageSize(n)
                  setOffset(0)
                }}
              />
            </div>
          )}

          {formError && <p className="text-sm text-danger">{formError}</p>}
        </div>

        <div className="flex justify-end border-t border-border px-4 py-3">
          <button
            type="button"
            disabled={pending || (isEdit && !existing)}
            onClick={handleSubmit}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            {pending ? <LoaderCircle size={14} className="animate-spin" /> : <CircleCheck size={14} />} {isEdit ? 'Update Customer Group' : 'Create Customer Group'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
