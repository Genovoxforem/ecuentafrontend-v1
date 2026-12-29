import { lazy, Suspense } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Ruler } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useBoxBreakProducts, type BoxBreakProduct } from '../boxBreak.queries'

// The per-product editor is the same UOM Settings tab the product card shows —
// both are product/stock/uom/uom_manager.php's job on the backend, and both
// read and write through productinfo/api/uom_api.php.
const LazyTabRenderer = lazy(() => import('../../products/components/ProductDetailTabs').then((m) => ({ default: m.LazyTabRenderer })))

function Title() {
  return (
    <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
      <Ruler size={20} className="text-brand" /> UOM Manager
    </h2>
  )
}

// uom_manager.php's opening screen (live, 29 Dec 2026): a table of products — Ref. | Label | UOMConversions (count) | Events ("Manage") —
// searched by "Ref. or label". Live's "Import UOM" button opens a classic import page that has no key API, so it is not offered.
function ProductPicker({ onPick }: { onPick: (id: number) => void }) {
  const { data, isLoading, isFetching, error, refetch } = useBoxBreakProducts('')
  const columns: DataColumn<BoxBreakProduct>[] = [
    {
      key: 'ref',
      header: 'Ref.',
      sort: true,
      value: (p) => p.ref,
      cell: (p) => (
        <button type="button" onClick={() => onPick(p.id)} className="font-medium text-brand hover:underline">
          {p.ref}
        </button>
      ),
    },
    { key: 'label', header: 'Label', sort: true, value: (p) => p.label },
    {
      key: 'uom',
      header: 'UOMConversions',
      sort: true,
      value: (p) => p.uom_count,
      cell: (p) => <span className="inline-grid min-w-6 place-items-center rounded-full bg-brand/10 px-1.5 text-xs font-semibold text-brand">{p.uom_count}</span>,
    },
    {
      key: 'events',
      header: 'Events',
      fit: true,
      value: () => '',
      cell: (p) => (
        <button type="button" onClick={() => onPick(p.id)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs font-medium text-brand hover:bg-surface-hover">
          <Pencil size={12} /> Manage
        </button>
      ),
    },
  ]
  return (
    <DataTable
      mode="client"
      columns={columns}
      rows={data}
      loading={isLoading}
      fetching={isFetching}
      error={error}
      onRetry={() => void refetch()}
      getRowId={(p) => String(p.id)}
      searchPlaceholder="Ref. or label"
      searchMatch={(p, q) => `${p.ref} ${p.label}`.toLowerCase().includes(q.trim().toLowerCase())}
      emptyTitle="No products match."
    />
  )
}

export function UomManagerPage() {
  const [params, setParams] = useSearchParams()
  const productId = params.get('id') ?? ''
  // Only used to show the chosen product's ref/label above its editor.
  const { data: products } = useBoxBreakProducts('')
  const chosen = products?.find((p) => String(p.id) === productId)

  // The product list uses the same frame as the other lists: the pager sits in the page footer, also when the list is short.
  if (!productId) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <ProductPicker onPick={(id) => setParams({ id: String(id) })} />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Title />
      {
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-text-muted">
              Managing conversions for{' '}
              <span className="font-semibold text-text!">{chosen ? `${chosen.ref} — ${chosen.label}` : `product #${productId}`}</span>
            </p>
            <button
              type="button"
              onClick={() => setParams({})}
              className="flex items-center gap-1.5 rounded-md border border-input-border px-3 py-1.5 text-xs font-medium text-text-muted hover:bg-surface"
            >
              <ArrowLeft size={13} /> Change product
            </button>
          </div>
          <Suspense fallback={<LegacyLoadingCard label="Loading…" />}>
            <LazyTabRenderer tab="UOM" id={productId} />
          </Suspense>
        </>
      }
    </div>
  )
}
