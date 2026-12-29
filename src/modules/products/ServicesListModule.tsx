import { ProductsListModule } from './ProductsListModule'
import { ROUTES } from '../../routes'

// The classic "Service List" entry opens the same "Products & Services" list as "Product List", with type Services (type=1) and "New" creating a service.
export function ServicesListModule() {
  return <ProductsListModule createPath={ROUTES.serviceCreate} initialKind="service" />
}
