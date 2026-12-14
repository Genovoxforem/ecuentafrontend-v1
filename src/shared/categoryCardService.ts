import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../api/fapiEnvelope'

// One tag / category of any llx_categorie type on key-authenticated categories/fapi/card.php (API #533, 4 Dec 2026), replacing the classic
// categories/card.php create form (and its token): GET ?type=<code> = the create form (parent choices with their full paths); POST {type,
// label, description, color, parent} = Categorie::create() (201); 409 for the same label under the same parent, 422 before any write. The
// backend compared the created rows with the classic card.php on whtest. The type codes are the classic ones (user, product, customer,
// bank_account, loans ...); GET ?type=user / loans / bank_account was read live on newecuenta (4 Dec 2026).
export interface CategoryCreateForm {
  title: string
  parentOptions: { value: string; label: string }[]
}

export function useCategoryCreateForm(type: string) {
  return useQuery({
    queryKey: ['categories', 'createForm', type],
    queryFn: async ({ signal }): Promise<CategoryCreateForm> => {
      const d = await fapiGet<{ type?: { title?: string }; parents?: Array<{ id: number; label: string; fulllabel?: string }> }>('/categories/fapi/card.php', { type }, signal)
      return { title: d.type?.title ?? '', parentOptions: (d.parents ?? []).map((p) => ({ value: String(p.id), label: p.fulllabel || p.label })) }
    },
    staleTime: 1000 * 30,
    retry: false,
  })
}

export interface NewCategoryInput {
  label: string
  description: string
  color: string // without "#"
  parent: string // '' or '-1' = none
}

export function useCreateCategory(type: string, listKey: QueryKey) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewCategoryInput) =>
      fapiPost('/categories/fapi/card.php', {
        type,
        label: input.label,
        description: input.description,
        color: input.color,
        ...(input.parent && input.parent !== '-1' ? { parent: Number(input.parent) } : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listKey })
      queryClient.invalidateQueries({ queryKey: ['categories', 'createForm', type] })
    },
  })
}
