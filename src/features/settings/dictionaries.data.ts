import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// Setup > Dictionaries: admin/fapi/dict.php (API #469, key-authenticated, 3 Dec 2026), built from the classic admin/dict.php's own definitions.
//   GET                      the dictionaries: {items [{id, label, table, count, position, group, separator_before}], total} (37 on newecuenta, as the classic page)
//   GET ?id=N&page&limit     one dictionary: {dictionary {id, label, table}, columns [{key, label, type, ...}], items [{rowid, active, display {...}, ...}], pagination}
// The rows are shown with the endpoint's display values (the text the classic table prints). The writes of the endpoint (POST add | update | delete | toggle)
// are not used by this app yet.

export interface DictionaryEntry {
  id: number
  label: string
  table: string
  count: number
}

export interface DictionaryRows {
  label: string
  table: string
  columns: Array<{ key: string; label: string }>
  rows: Array<{ id: string; cells: string[]; active: boolean }>
  total: number
}

interface FapiDictRow {
  rowid?: number | string
  id?: number | string
  code?: string
  active?: number
  display?: Record<string, unknown>
  [key: string]: unknown
}

export function useDictionaries() {
  return useQuery({
    queryKey: ['settings', 'dictionaries'],
    queryFn: async (): Promise<DictionaryEntry[]> => {
      const d = await fapiGet<{ items: DictionaryEntry[] }>('/admin/fapi/dict.php')
      return d.items.map((i) => ({ id: i.id, label: i.label, table: i.table, count: Number(i.count) || 0 }))
    },
    staleTime: 1000 * 60,
  })
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v))

export async function loadDictionaryRows(id: number): Promise<DictionaryRows> {
  type Page = { dictionary: { label: string; table: string }; columns: Array<{ key: string; label: string }>; items: FapiDictRow[]; pagination?: { pages?: number; total?: number } }
  const first = await fapiGet<Page>('/admin/fapi/dict.php', { id, page: 1, limit: 200 })
  const items = [...first.items]
  for (let page = 2; page <= Math.min(Number(first.pagination?.pages ?? 1) || 1, 20); page++) items.push(...(await fapiGet<Page>('/admin/fapi/dict.php', { id, page, limit: 200 })).items)
  return {
    label: first.dictionary.label,
    table: first.dictionary.table,
    columns: first.columns.map((c) => ({ key: c.key, label: c.label })),
    rows: items.map((r, i) => ({
      id: text(r.rowid ?? r.id ?? r.code ?? i),
      cells: first.columns.map((c) => text(r.display?.[c.key] ?? r[c.key])),
      active: r.active === undefined || Number(r.active) === 1,
    })),
    total: Number(first.pagination?.total ?? items.length),
  }
}

export function useDictionaryRows(id: number | null) {
  return useQuery({ queryKey: ['settings', 'dictionaries', id], queryFn: () => loadDictionaryRows(id as number), enabled: id !== null, staleTime: 1000 * 60 })
}
