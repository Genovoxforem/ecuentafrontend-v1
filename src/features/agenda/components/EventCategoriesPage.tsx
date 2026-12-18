import { CategoriesPage } from '../../customers/components/CategoriesPage'

// Agenda > Tags/Categories: the classic categories/index.php?type=actioncomm page ("Events Categories": four cards, the tree, the picked tag), the same shared page as
// the customer / user tags, on categories/fapi/list.php?type=actioncomm (answers since fapi round 15, 17 Dec 2026; 0 event tags on newecuenta, so rows are not seen).
export function EventCategoriesPage() {
  return <CategoriesPage type={10} title="Events Categories" />
}
