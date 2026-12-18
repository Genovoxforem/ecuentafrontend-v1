import { CategoriesPage } from '../../features/customers/components/CategoriesPage'
import { KnowledgeBaseScreen, type KnowledgeBaseScreenKind } from '../../features/tickets/components/KnowledgeBaseScreen'

export function KnowledgeBaseModule({ kind }: { kind: KnowledgeBaseScreenKind | 'categories' }) {
  // the title is the live page's own wording (categories/index.php?type=13)
  if (kind === 'categories') return <CategoriesPage type={13} title="KnowledgemanagementsCategoriesArea" />
  return <KnowledgeBaseScreen kind={kind} />
}
