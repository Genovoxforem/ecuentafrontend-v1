import { useQuery } from '@tanstack/react-query'

// The shape of a classic create/setup form (its fields, option lists and layout), filled from a JSON endpoint by `load` and rendered by the
// form page. The classic HTML reader and its form POST were removed on 3 Dec 2026: the account card, their last user, reads
// accountancy/fapi/coa.php (action=account_form) and saves with action=account_save.

export interface LegacyFormField {
  tag: 'input' | 'select' | 'textarea'
  type: string
  name: string
  value: string
  options: { value: string; label: string }[]
}

// The form's own arrangement: section separators and the fields in order, each with its label.
export type LegacyFormLayoutItem = { kind: 'separator'; label: string } | { kind: 'field'; name: string; label: string; required: boolean }

export interface LegacyFormData {
  hidden: Record<string, string>
  fields: Record<string, LegacyFormField>
  layout: LegacyFormLayoutItem[]
  // The note above the form, and the name on its submit button.
  intro: string
  submitLabel: string
}

export function useLegacyForm(key: readonly unknown[], load: () => Promise<LegacyFormData>) {
  return useQuery({
    queryKey: ['generalLedger', 'legacyForm', ...key],
    queryFn: load,
    staleTime: 0,
  })
}
