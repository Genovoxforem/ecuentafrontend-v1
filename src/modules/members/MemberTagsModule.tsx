import { CategoriesPage } from '../../features/customers/components/CategoriesPage'

// Members tags/categories (classic categories/index.php?type=3) on categories/fapi type=member.
export function MemberTagsModule() {
  return <CategoriesPage type={3} title="Members tags/categories area" />
}
