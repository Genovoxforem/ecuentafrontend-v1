import { CategoriesPage } from '../../features/customers/components/CategoriesPage'

// Live "Bank account tags/categories" (categories/index.php?type=account) is the same tag tree as the other types
export function BankAccountCategoriesListModule() {
  return <CategoriesPage type={5} title="Bank accounts tags/categories area" />
}
