import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { loadAccountCard } from './accountCardFapi'
import { deleteCoaAccount } from './generalLedgerSetup.queries'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import type { LegacyFormData, LegacyFormField } from './legacyForm'

// The card is read from accountancy/fapi/coa.php (accountCardFapi.ts). Modify (GL-1, 3 Dec 2026) is on the same file: ?action=account_form answers
// the account and the three lists of the classic accountancy/admin/card.php form (parent accounts, report categories, personalized groups, and
// the account types in use as suggestions); ?action=account_save (POST {id, account_number, label, labelshort, account_parent, category_parent,
// account_category, pcg_type}) saves with the classic checks (422 before any write) and answers the full card. The classic card.php is no longer read.
const KEY = ['generalLedger', 'accountCard'] as const

export function useAccountCard(id: string | undefined) {
  return useQuery({ queryKey: [...KEY, id], queryFn: ({ signal }) => loadAccountCard(id ?? '', signal), enabled: !!id, staleTime: 0 })
}

// coa.php?action=delete, the same call the chart of accounts tree uses: status 300 is the backend's refusal (the account
// has child accounts or ledger lines), with its own message.
export function useDeleteAccountCard(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const result = await deleteCoaAccount(Number(id))
      if (result.status !== 200) throw new Error(result.message || 'The backend did not delete the account.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['generalLedger'] }),
  })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
interface FapiAccountForm {
  account: Record<string, any>
  fields: Array<{ key: string; label: string; type: string; required: boolean; options?: string }>
  parents: Array<{ id: number; text: string; none?: boolean }>
  categories: Array<{ id: number; label: string; none?: boolean }>
  account_categories: Array<{ id: number; label: string; none?: boolean }>
  pcg_types: Array<{ value: string; label: string; none?: boolean }>
  account_categories_message?: string
}

// The edit form as the generic form renderer of this page draws it (LegacyFormData): the fields in the classic order with their labels and lists.
export function accountFormData(d: FapiAccountForm): LegacyFormData {
  const lists: Record<string, Array<{ value: string; label: string }>> = {
    parents: d.parents.map((p) => ({ value: p.none ? '' : String(p.id), label: p.text })),
    categories: d.categories.map((c) => ({ value: c.none ? '' : String(c.id), label: c.label })),
    account_categories: d.account_categories.map((c) => ({ value: c.none ? '' : String(c.id), label: c.label })),
  }
  const fields: Record<string, LegacyFormField> = {}
  const layout: LegacyFormData['layout'] = []
  for (const f of d.fields) {
    // the personalized groups are left out when the chart has none (the classic page prints its message instead)
    if (f.key === 'account_category' && d.account_categories.filter((c) => !c.none).length === 0) continue
    const list = f.type === 'select' && f.options ? lists[f.options] ?? [] : []
    const raw = d.account[f.key]
    fields[f.key] = { tag: f.type === 'select' ? 'select' : 'input', type: f.type === 'select' ? 'select' : 'text', name: f.key, value: raw === null || raw === undefined || raw === 0 ? '' : String(raw), options: list }
    layout.push({ kind: 'field', name: f.key, label: f.label, required: f.required })
  }
  return { hidden: { id: String(d.account.id ?? '') }, fields, layout, intro: d.account_categories_message ?? '', submitLabel: 'Save' }
}

export const loadAccountForm = async (id: string): Promise<LegacyFormData> => accountFormData(await fapiGet<FapiAccountForm>('/accountancy/fapi/coa.php', { action: 'account_form', id }))

export function useSaveAccountCard() {
  const queryClient = useQueryClient()
  return useMutation({
    // a refusal (422 with the field errors) comes back from fapiPost as an error with the message
    mutationFn: async (values: Record<string, string>) => {
      const body: Record<string, unknown> = { ...values, id: Number(values.id) }
      for (const k of ['account_parent', 'category_parent', 'account_category']) if (k in body) body[k] = Number(body[k]) || 0
      return fapiPost<Record<string, unknown>>('/accountancy/fapi/coa.php', body, { action: 'account_save' })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['generalLedger'] }),
  })
}
