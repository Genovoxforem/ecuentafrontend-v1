// Shared helpers for the POS Admin tabs (Parameters, Appearance, Receipt, Bar, Other, Terminal N), all on takepos/fapi/settings.php since 3 Dec 2026
// (POS-1). The classic takepos/admin/*.php pages are no longer read or posted to.
//   GET ?terminal=N  -> {settings (every TAKEPOS_* / CASHDESK_* constant), fields {setup|appearance|receipt|bar|other|terminal: [{name, label, type,
//                       options, value, selected, checked, visible, save}]}, options {<list>: [{value, label, none?}], bank_accounts: [{mode, const, options}]},
//                       actions {set_numbering, set_print_method}}; every list equals the classic select (139/139 checked by the backend)
//   POST {terminal, values: {CONST: value}}   writes only the constants sent, as the classic handlers (admin only); 422 lists every bad value, nothing saved
//   POST {action: set_numbering | set_print_method, value}
// Terminal constants carry the terminal number for every terminal, 1 included (CASHDESK_ID_WAREHOUSE1); user keys use "-N" (CASHDESK_ID_USER-1).

import { fapiGet, fapiPost } from '../../api/fapiEnvelope'

const SETTINGS = '/takepos/fapi/settings.php'

export type PosConsts = Record<string, string | null>

export interface PosField {
  name: string
  label: string
  type: string
  options: string | null
  value: string | null
  selected?: string | null
  checked?: boolean
  visible?: boolean
  save?: string
}

export interface PosOption {
  value: string
  label: string
  none?: boolean
  [key: string]: unknown
}

export interface PosSettings {
  num_terminals: number
  terminal: number
  settings: PosConsts
  fields: Record<string, PosField[]>
  options: Record<string, unknown>
  actions: Record<string, { const: string; value: string; active?: string }>
}

export async function loadPosSettings(terminal = 1): Promise<PosSettings> {
  return fapiGet<PosSettings>(SETTINGS, { terminal })
}

// Every constant of the entity (terminal count, current values): the same endpoint.
export async function loadPosConsts(): Promise<PosConsts | null> {
  try {
    return (await fapiGet<{ settings: PosConsts }>(SETTINGS)).settings
  } catch {
    return null
  }
}

export function posField(set: PosSettings, name: string): PosField | undefined {
  for (const list of Object.values(set.fields)) {
    const f = list.find((x) => x.name === name)
    if (f) return f
  }
  return undefined
}

// The constant's value as its select / input shows it ('' when never set): the field's selected value, else the stored constant.
export function posValue(set: PosSettings, name: string, fallback = ''): string {
  const f = posField(set, name)
  const v = f?.selected ?? f?.value ?? set.settings[name]
  return v === null || v === undefined || v === '' ? fallback : String(v)
}

// A switch: on when the field says checked (the constant holds anything but '' or '0').
export function posOn(set: PosSettings, name: string): boolean {
  const f = posField(set, name)
  if (f && typeof f.checked === 'boolean') return f.checked
  const v = f?.value ?? set.settings[name]
  return v != null && v !== '' && v !== '0'
}

export interface OptionRow {
  id: string
  label: string
}

// The choices of a select field (its `options` key, e.g. "root_categories" or "bank_accounts.CASH"), without the "none" choice the select adds itself.
export function posOptions(set: PosSettings, name: string): OptionRow[] {
  const key = posField(set, name)?.options
  if (!key) return []
  let list: unknown = set.options[key]
  if (key.startsWith('bank_accounts.')) {
    const mode = key.slice('bank_accounts.'.length)
    list = (set.options.bank_accounts as Array<{ mode: string; options: PosOption[] }> | undefined)?.find((b) => b.mode === mode)?.options
  }
  return ((list as PosOption[] | undefined) ?? []).filter((o) => !o.none && o.value !== '-1').map((o) => ({ id: String(o.value), label: String(o.label).split('\n')[0] }))
}

// Saves the constants of one tab (only those sent); a refusal (422) names every bad constant.
export async function savePosSettings(terminal: number, values: Record<string, string>): Promise<void> {
  await fapiPost(SETTINGS, { terminal, values })
}

export async function posAction(action: 'set_numbering' | 'set_print_method', value: string): Promise<void> {
  await fapiPost(SETTINGS, { action, value })
}
