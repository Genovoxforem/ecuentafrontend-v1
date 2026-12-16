import { CategoriesPage } from '../../features/customers/components/CategoriesPage'

// Users > Tags/Categories: the classic categories/index.php?type=7 page ("Users tags/categories area": four cards, the tree, the picked
// tag), the same shared page as the customer / contact / vendor tags, on categories/fapi/list.php?type=user (12 Dec 2026).
export function TagsListModule() {
  return <CategoriesPage type={7} title="Users tags/categories area" />
}
