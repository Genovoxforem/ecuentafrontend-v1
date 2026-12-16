import { ProductArea } from '../../features/products/components/ProductArea'

export function ProductAreaModule({ type = 0 }: { type?: 0 | 1 }) {
  return <ProductArea type={type} />
}
