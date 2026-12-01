import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchLegacyDocument } from '../../shared/legacyHtmlFetch'
import { fapiGet } from '../../api/fapiEnvelope'
import { legacyAdminSend } from './legacyAdminRequest'
import { parseDefaultValuesPage, type DefaultValueRule, type DefaultValuesPage } from './defaultValuesParser'

// Setup > Default values/filters/sorting — admin/defaultvalues.php, one page per mode.
// Reading is the page itself; every change is the request the page's own controls send,
// confirmed by reading the mode's page again (the backend answers each with the whole page).

const PATH = '/admin/defaultvalues.php'

export const DEFAULT_VALUE_MODES = ['createform', 'filters', 'sortorder', 'focus', 'mandatory'] as const
export type DefaultValueMode = (typeof DEFAULT_VALUE_MODES)[number]

const key = (mode: DefaultValueMode) => ['settings', 'defaultValues', mode] as const

const fetchPage = async (mode: DefaultValueMode): Promise<DefaultValuesPage> => parseDefaultValuesPage(await fetchLegacyDocument(`${PATH}?mode=${mode}`))

// admin/fapi/defaultvalues.php (23 Nov 2026) lists the rules of three of the five modes (its `types`: createform, filters, sortorder), 200 a page. It
// has no "enable customization" switch, no focus / mandatory modes and no token, so those still come from the classic page, and so do the writes.
// newecuenta has no rule at all, so no item has been seen yet: the fields are read under the llx_default_values column names (rowid, type, page,
// param, value, entity) and the rows are kept to the asked mode here as well, whichever name the endpoint takes the mode under.
export const API_RULE_MODES: readonly DefaultValueMode[] = ['createform', 'filters', 'sortorder']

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

async function fetchApiRules(mode: DefaultValueMode, hasValue: boolean): Promise<DefaultValueRule[]> {
  const items: any[] = []
  let pages = 1
  for (let page = 1; page <= pages && page <= 20; page += 1) {
    const d = await fapiGet<{ items?: any[]; pagination?: { pages?: number } }>('/admin/fapi/defaultvalues.php', { type: mode, mode, page, limit: 200 })
    items.push(...(d.items ?? []))
    pages = Number(d.pagination?.pages ?? 1) || 1
  }
  return items.filter((i) => !i.type || i.type === mode).map((i) => mapApiRule(i, hasValue))
}

export type RulesSource = 'api' | 'classic'

export function useDefaultValuesPage(mode: DefaultValueMode) {
  return useQuery({
    queryKey: key(mode),
    queryFn: async (): Promise<DefaultValuesPage & { rulesSource: RulesSource }> => {
      const page = await fetchPage(mode)
      if (!API_RULE_MODES.includes(mode)) return { ...page, rulesSource: 'classic' }
      return { ...page, rules: await fetchApiRules(mode, page.hasValue), rulesSource: 'api' }
    },
    staleTime: 1000 * 30,
  })
}

const send = (init: RequestInit, query = '') => legacyAdminSend(PATH, init, query)

// The page keeps the URL without its leading slash.
const storedUrl = (url: string) => url.trim().replace(/^\//, '')

// The switch: a GET link whose `value` is the state to switch to.
export function useToggleDefaultValues(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (enable: boolean) => {
      const current = await fetchPage(mode)
      await send({ method: 'GET' }, `?action=setMAIN_ENABLE_DEFAULT_VALUES&token=${encodeURIComponent(current.token)}&value=${enable ? 1 : 0}&mode=${mode}`)
      if ((await fetchPage(mode)).enabled !== enable) throw new Error('The backend did not change this setting.')
    },
    // The switch is global to every mode, so every mode's page is stale.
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
      const before = await fetchPage(mode)
      const body = new URLSearchParams({ token: before.token, mode, formfilteraction: 'list', action: 'list', defaulturl: input.page, defaultkey: input.field, add: 'Add' })
      if (before.hasValue) body.set('defaultvalue', input.value)
      await send({ method: 'POST', body })
      const known = new Set(before.rules.map((r) => r.rowId))
      const after = await fetchPage(mode)
      const saved = after.rules.some((r) => !known.has(r.rowId) && r.page === storedUrl(input.page) && r.field === input.field.trim())
      if (!saved) throw new Error('The backend did not add this rule.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(mode) }),
  })
}

// The pencil turns a row into inputs; "Modify" posts `urlpage`, `key`, `value` and the row id.
export function useUpdateDefaultValue(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rowId, ...input }: DefaultValueInput & { rowId: string }) => {
      const before = await fetchPage(mode)
      const body = new URLSearchParams({ token: before.token, mode, rowid: rowId, urlpage: input.page, key: input.field, actionmodify: 'Modify' })
      if (before.hasValue) body.set('value', input.value)
      await send({ method: 'POST', body })
      const saved = (await fetchPage(mode)).rules.find((r) => r.rowId === rowId)
      if (!saved || saved.page !== input.page.trim() || saved.field !== input.field.trim()) throw new Error('The backend did not save this rule.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(mode) }),
  })
}

// The trashcan: a GET carrying a fresh token and the row's own entity, as the page's link does.
export function useDeleteDefaultValue(mode: DefaultValueMode) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ rowId, entity }: { rowId: string; entity: string }) => {
      const current = await fetchPage(mode)
      await send({ method: 'GET' }, `?rowid=${encodeURIComponent(rowId)}&entity=${encodeURIComponent(entity)}&mode=${mode}&action=delete&token=${encodeURIComponent(current.token)}`)
      if ((await fetchPage(mode)).rules.some((r) => r.rowId === rowId)) throw new Error('The backend did not delete this rule.')
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key(mode) }),
  })
}
