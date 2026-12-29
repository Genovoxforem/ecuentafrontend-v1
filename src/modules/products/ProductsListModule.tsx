import { useAllProductsRich, useProductsSummary, useZraEnabled } from '../../features/products/products.queries'
import { useProductFormOptions } from '../../features/products/productFormOptions.queries'
import { ProductsList } from '../../features/products/components/ProductsList'

// Live opens product/allproducts.php?type=0 from "Product List" and ?type=1 from "Service List" (menu links, 29 Dec 2026): the Product type
// select starts on Products / Services (all-products.js init search_type = ptype).
export function ProductsListModule({ createPath, initialKind = 'product' }: { createPath?: string; initialKind?: 'product' | 'service' }) {
  const { data: summary, isError } = useProductsSummary()
  // The list needs these too, and ProductsList only mounts once the summary has arrived. Asking for them here (same query
  // keys, so the list reads the cached answers) sends the calls together instead of one after the other.
  const { data: richRows } = useAllProductsRich(0)
  useProductFormOptions()
  useZraEnabled(summary?.products[0]?.id ?? richRows?.[0]?.id)

  return (
    <>
      {isError && <p className="text-sm text-danger">Could not load the product list.</p>}
      {!summary && !isError && <p className="text-sm text-text-muted">Loading…</p>}
      {summary && <ProductsList summary={summary} createPath={createPath} initialKind={initialKind} />}
    </>
  )
}
