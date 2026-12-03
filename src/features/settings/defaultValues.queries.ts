import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import type { DefaultValueRule, DefaultValuesPage } from './defaultValuesParser'

// Setup > Default values/filters/sorting: admin/fapi/defaultvalues.php (updated 3 Dec 2026, key-authenticated), one call per mode. The classic
// admin/defaultvalues.php page is no longer read or posted to.
//   GET ?mode=createform|filters|sortorder|focus|mandatory -> {mode, enabled (MAIN_ENABLE_DEFAULT_VALUES), has_value, modes, columns, items, pagination}
//   POST action=add (mode, page, param, value) | update (rowid, + the same) | delete (rowid) | set_enabled (value 0|1) -> {rowid} / {enabled};
//   422 with the reason for a missing url / field, a duplicate rule or a bad mode.
// Every change is confirmed by reading the mode again. newecuenta has no rule, so the item fields are read under the llx_default_values names.

const PATH = '/admin/fapi/defaultvalues.php'

export const DEFAULT_VALUE_MODES = ['createform', 'filters', 'sortorder', 'focus', 'mandatory'] as const
export type DefaultValueMode = (typeof DEFAULT_VALUE_MODES)[number]

const key = (mode: DefaultValueMode) => ['settings', 'defaultValues', mode] as const

/* eslint-disable @typescript-eslint/no-explicit-any */
const text = (v: unknown) => (v == null ? '' : String(v)).trim()

export function mapApiRule(item: any, hasValue: boolean): DefaultValueRule {
  return {
    rowId: text(item.rowid ?? item.id),
    page: text(item.page ?? item.url ?? item.urlpage).replace(/^\//, ''),
    field: text(item.param ?? item.key ?? item.field),
    value: hasValue ? text(item.value) : null,
    entity: text(item.entity),
  }
}

interface FapiDefaultValues {
  mode: DefaultValueMode
  enabled: boolean
  has_value: boolean
  items: any[]
  pagination?: { pages?: number }
}

export type RulesSource = 'api'

export async function fetchDefaultValues(mode: DefaultValueMode): Promise<DefaultValuesPage & { rulesSource: RulesSource }> {
  const first = await fapiGet<FapiDefaultValues>(PATH, { mode, page: 1, limit: 200 })
  const items = [...first.items]
  const pages = Math.min(Number(first.pagination?.pages ?? 1) || 1, 20)
  for (let page = 2; page <= pages; page += 1) items.push(...(await fapiGet<FapiDefaultValues>(PATH, { mode, page, limit: 200 })).items)
  return { token: '', mode, enabled: !!first.enabled, hasValue: !!first.has_value, rules: items.map((i) => mapApiRule(i, !!first.has_value)), rulesSource: 'api' }
}

export function useDefaultValuesPage(mode: DefaultValueMode) {
  return useQuery({ queryKey: key(mode), queryFn: () => fetchDefaultValues(mode), staleTime: 1000 * 30 })
}

const send = (action: string, body: Record<string, unknown>) => fapiPost<unknown>(PATH, { action, ...body }, { action })

// The page keeps the URL without its leading slash.
const storedUrl = (url: string) => url.trim().replace(/^\//, '')

// The switch is global to every mode.
export function useToggleDefaultValues(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (enable: boolean) => {
      await send('set_enabled', { value: enable ? 1 : 0 })
      if ((await fetchDefaultValues(mode)).enabled !== enable) throw new Error('The backend did not change this setting.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['settings', 'defaultValues'] }),
  })
}

export interface DefaultValueInput {
  page: string
  field: string
  value: string
}

export function useAddDefaultValue(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: DefaultValueInput) => {
      const before = await fetchDefaultValues(mode)
      await send('add', { mode, page: storedUrl(input.page), param: input.field.trim(), ...(before.hasValue ? { value: input.value } : {}) })
      const known = new Set(before.rules.map((r) => r.rowId))
      const saved = (await fetchDefaultValues(mode)).rules.some((r) => !known.has(r.rowId) && r.page === storedUrl(input.page) && r.field === input.field.trim())
      if (!saved) throw new Error('The backend did not add this rule.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(mode) }),
  })
}

export function useUpdateDefaultValue(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rowId, ...input }: DefaultValueInput & { rowId: string }) => {
      const before = await fetchDefaultValues(mode)
      await send('update', { rowid: Number(rowId), mode, page: storedUrl(input.page), param: input.field.trim(), ...(before.hasValue ? { value: input.value } : {}) })
      const saved = (await fetchDefaultValues(mode)).rules.find((r) => r.rowId === rowId)
      if (!saved || saved.page !== storedUrl(input.page) || saved.field !== input.field.trim()) throw new Error('The backend did not save this rule.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(mode) }),
  })
}

export function useDeleteDefaultValue(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rowId }: { rowId: string; entity: string }) => {
      await send('delete', { rowid: Number(rowId) })
      if ((await fetchDefaultValues(mode)).rules.some((r) => r.rowId === rowId)) throw new Error('The backend did not delete this rule.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(mode) }),
  })
}
