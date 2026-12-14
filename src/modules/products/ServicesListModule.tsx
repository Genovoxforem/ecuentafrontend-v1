import { ProductsListModule } from './ProductsListModule'
import { ROUTES } from '../../routes'

// The classic "Service List" entry opens the same "Products & Services" list as "Product List"; only "New" differs.
export function ServicesListModule() {
  return <ProductsListModule createPath={ROUTES.serviceCreate} />
}
