import type { ReactNode } from 'react'

// The field-driven form of the Lead Management dialogs (LDUI.formDialog of leads-ui.js): field specs, the values a form submits and the
// required-field check. The dialog component itself is components/LeadFormDialog.tsx.

export type FormVal = string | string[]
export type LeadFormValues = Record<string, FormVal>

export interface Opt {
  id: string | number
  label: string
}
export interface OptGroup {
  group: string
  items: Opt[]
}
export type Options = Array<Opt | OptGroup>

type Dyn<T> = T | ((v: LeadFormValues) => T)

// 'state': the State / province list of the country in the form's country_id (leads_ajax.php?action=states&country_id=)
export type LeadFieldType = 'text' | 'email' | 'tel' | 'num' | 'date' | 'time' | 'select' | 'search' | 'multiselect' | 'textarea' | 'customer' | 'lead' | 'readonly' | 'state'

export interface LeadField {
  key: string
  label: Dyn<string>
  type?: LeadFieldType
  options?: Dyn<Options>
  // select: the text of the empty first choice; none when left out
  blank?: Dyn<string | undefined>
  required?: Dyn<boolean>
  placeholder?: string
  hint?: string
  full?: boolean
  show?: (v: LeadFormValues) => boolean
  // customer / lead pickers: the text of the value the form opens with
  pickedLabel?: string
  // fields emptied when this one changes (the country empties the state)
  clears?: string[]
}
export interface LeadSection {
  section: string
}
export type LeadFormItem = LeadField | LeadSection

export const isLeadSection = (i: LeadFormItem): i is LeadSection => 'section' in i

export function dyn<T>(x: Dyn<T>, v: LeadFormValues): T {
  return typeof x === 'function' ? (x as (v: LeadFormValues) => T)(v) : x
}

export const isGroup = (o: Opt | OptGroup): o is OptGroup => 'group' in o

export const str = (v: FormVal | undefined): string => (Array.isArray(v) ? v.join(',') : (v ?? ''))

// The values a form submits: only the fields that are shown (a field hidden by its type is not sent), text trimmed, a list kept as a list.
export function shownValues(items: LeadFormItem[], values: LeadFormValues): LeadFormValues {
  const out: LeadFormValues = {}
  for (const i of items) {
    if (isLeadSection(i) || i.type === 'readonly') continue
    if (i.show && !i.show(values)) continue
    const v = values[i.key]
    out[i.key] = Array.isArray(v) ? v : String(v ?? '').trim()
  }
  return out
}

export function missingRequired(items: LeadFormItem[], values: LeadFormValues): Record<string, string> {
  const missing: Record<string, string> = {}
  for (const i of items) {
    if (isLeadSection(i) || !dyn(i.required ?? false, values)) continue
    if (i.show && !i.show(values)) continue
    const v = values[i.key]
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) missing[i.key] = 'Required'
  }
  return missing
}

export const opts = (list: Array<{ id: string | number; label?: string; name?: string }> | undefined): Opt[] =>
  (list ?? []).map((x) => ({ id: x.id, label: x.label ?? x.name ?? String(x.id) }))

export const pairs = (list: Array<[string, string]>): Opt[] => list.map(([id, label]) => ({ id, label }))

// A dialog the page renders: the title, the fields, the starting values, the button label, an intro block, and what Save does.
export interface FormDialogSpec {
  title: string
  items: LeadFormItem[]
  initial: LeadFormValues
  okLabel?: string
  intro?: ReactNode
  // a warning line above the form (e.g. "Possible existing customer" when converting)
  warning?: string
  danger?: boolean
  onSave: (values: LeadFormValues) => Promise<unknown>
}
