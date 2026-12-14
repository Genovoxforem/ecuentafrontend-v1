import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ConciergeBell, SquarePen, Star, X } from 'lucide-react'
import { useProductDetailPanel } from '../products.queries'
import { NOT_SIGNED_IN_MESSAGE } from '../../../shared/legacyHtmlFetch'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <dt className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</dt>
      <dd className="flex items-center gap-2 text-right text-sm font-semibold tabular-nums text-text">{children}</dd>
    </div>
  )
}

function Status({ on, children }: { on: boolean; children: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${on ? 'bg-info-bg text-info-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{children}</span>
}

const TABS = [
  { key: 'images', label: 'Images' },
  { key: 'warehouse', label: 'Warehouse' },
] as const

// The panel a row click opens above the list, as on the live Products & Services page (product/load_product_image.php, checked 10 Dec 2026):
// the record's facts on the left, Edit and Close with the Images / Warehouse tabs on the right.
export function ProductDetailPanel({ productId, currency, onClose }: { productId: string; currency: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useProductDetailPanel(productId)
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('images')
  const ref = useRef<HTMLDivElement>(null)

  // a short window scrolls the page, so bring the panel into view when a row lower down is clicked
  useEffect(() => ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), [])

  const found = data && !data.notFound ? data : null

  return (
    <div ref={ref} className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_2fr]" role="region" aria-label="Product details">
      <Card className="!h-auto !p-3 !flex-col">
        {isLoading && <p className="text-sm text-text-faint">Loading product details…</p>}
        {isError && <p className="text-sm text-danger">{error instanceof Error ? error.message : NOT_SIGNED_IN_MESSAGE}</p>}
        {data?.notFound && <p className="text-sm text-text-faint">Product not found.</p>}
        {found && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-text-muted">
              {found.kind === 'service' ? <ConciergeBell size={13} aria-hidden="true" /> : <Star size={13} aria-hidden="true" />}
              {found.kind === 'service' ? 'Service' : 'Product'}
              <Status on={found.forSale}>{found.forSale ? 'For sale' : 'Not for sale'}</Status>
              <Status on={found.forPurchase}>{found.forPurchase ? 'Product status on buy' : 'Not for purchase'}</Status>
            </div>
            <p className="mt-1 text-base font-bold leading-tight text-text">{found.label}</p>
            <p className="font-mono text-xs text-text-muted">{found.ref}</p>
            <dl className="mt-2 border-t border-border pt-1">
              <Fact label="ZRA Product Code">
                <span className="font-mono font-normal">{found.zraProductCode || '—'}</span>
                <span className={`size-2.5 rounded-full ${found.zraCodeIsDefault ? 'bg-success' : 'bg-warning'}`} title={found.zraCodeIsDefault ? 'ZRA registered' : 'ZRA pending'} />
              </Fact>
              <Fact label="Product Price (Incl.tax)">
                {found.priceInclTax} {currency}
              </Fact>
              <Fact label="RRP">
                {found.rrp} {currency}
              </Fact>
              <Fact label="Classification Code">
                <span className="font-mono font-normal">{found.classificationCode || '—'}</span>
              </Fact>
            </dl>
          </>
        )}
      </Card>

      <div className="min-w-0">
        <div className="flex justify-end gap-2">
          {found?.canEdit && (
            <Link to={ROUTES.productEdit.replace(':id', productId)} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
              <SquarePen size={14} /> Edit
            </Link>
          )}
          <button type="button" onClick={onClose} aria-label="Close" title="Close" className="rounded-lg border border-border px-2 py-1.5 text-text-muted hover:bg-surface-hover hover:text-text">
            <X size={14} />
          </button>
        </div>

        <div role="tablist" className="flex gap-1 border-b border-border">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-3 py-1.5 text-sm font-medium ${tab === t.key ? 'border-brand text-text' : 'border-transparent text-text-muted hover:text-text'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {found && tab === 'images' && (
          <div className="flex flex-wrap gap-2 pt-2">
            {found.images.map((img, i) => (
              <a key={i} href={img.fullUrl} target="_blank" rel="noreferrer" className="block h-24 w-24 overflow-hidden rounded-lg border border-border bg-surface hover:shadow-sm">
                <img src={img.thumbUrl} alt="" className="h-full w-full object-contain" />
              </a>
            ))}
          </div>
        )}

        {found && tab === 'warehouse' && (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide">
                <th className="px-3 py-2 font-bold">Warehouse</th>
                <th className="px-3 py-2 text-right font-bold">Number of units</th>
              </tr>
            </thead>
            <tbody>
              {found.warehouseStock.map((w, i) => (
                <tr key={i} className="border-b border-border">
                  <td className="px-3 py-1.5 text-text">{w.warehouse}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums text-text">{w.quantity}</td>
                </tr>
              ))}
              <tr>
                <td className="px-3 py-1.5 text-right font-semibold text-text">Total:</td>
                <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-text">{found.totalStock}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
