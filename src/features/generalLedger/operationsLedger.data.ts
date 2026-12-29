import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadBindableAccounts } from './bindingFapi'

// The redesigned live "Operations - Ledger" (accountancy/bookkeeping/list.php, newecuenta 29 Dec 2026). Live reads
// accountancy/bookkeeping/listbyaccount_ajax_api.php?group_by=flat (classic session only; the API key gets the login page, checked 29 Dec 2026).
// The app reads accountancy/fapi/list.php with the key: the same line fields (piece, journal, document, account, subledger, label, currency,
// converted amount @ rate, debit, credit, lettering, export date, can_edit / can_delete), sortfield / sortorder, period totals and year_locked.
// Live's single "Subledger account" box is that API's search_accountancy_aux_code. include_exported=1 is always sent: live has no such switch
// and lists every line. Not on the key API: the opening / closing balance of live's fourth card.

export const OL_SORTS = [
  { value: 't.doc_date', label: 'Doc Date' },
  { value: 't.rowid', label: 'Row Id' },
  { value: 't.piece_num', label: 'Piece Num' },
  { value: 't.code_journal', label: 'Journal' },
  { value: 't.doc_ref', label: 'Doc Ref' },
  { value: 't.label_operation', label: 'Label' },
  { value: 't.debit', label: 'Debit' },
  { value: 't.credit', label: 'Credit' },
  { value: 't.date_export', label: 'Export Date' },
]
export const OL_LIMITS = [25, 50, 100, 200]

export interface OlFilters {
  search_date_start: string
  search_date_end: string
  search_accountancy_code_start: string
  search_ledger_code: string
  search_subledger_account: string
  search_doc_ref: string
  // "More filters"
  search_not_reconciled: boolean
  search_accountancy_code_end: string
  search_label_operation: string
  search_mvt_num: string
  search_direction: string
  search_debit: string
  search_credit: string
  search_lettering_code: string
  search_date_export_start: string
  search_date_export_end: string
}
export const MORE_KEYS = [
  'search_accountancy_code_end',
  'search_label_operation',
  'search_mvt_num',
  'search_direction',
  'search_debit',
  'search_credit',
  'search_lettering_code',
  'search_date_export_start',
  'search_date_export_end',
] as const
// Live opens with empty dates: the API then lists the current fiscal year (as live's API does).
export const emptyFilters = (): OlFilters => ({
  search_date_start: '',
  search_date_end: '',
  search_accountancy_code_start: '',
  search_ledger_code: '',
  search_subledger_account: '',
  search_doc_ref: '',
  search_not_reconciled: false,
  search_accountancy_code_end: '',
  search_label_operation: '',
  search_mvt_num: '',
  search_direction: '',
  search_debit: '',
  search_credit: '',
  search_lettering_code: '',
  search_date_export_start: '',
  search_date_export_end: '',
})

export interface OlQuery {
  filters: OlFilters
  sortfield: string
  sortorder: 'ASC' | 'DESC'
  limit: number
  page: number // from 1 (the API counts from 0, as live's state.page)
}

interface RawLine {
  id: number
  piece_num: string
  code_journal: string
  doc_date: string | null
  doc_ref: string
  doc_url?: string
  doc_type?: string
  numero_compte: string
  subledger_account: string
  label_operation: string
  debit: number
  credit: number
  currency_code?: string
  currency_amo?: number
  cur_montant?: number
  lettering_code?: string
  date_export: string | null
  can_edit: boolean
  can_delete: boolean
}
interface RawList {
  items: RawLine[]
  pagination: { page: number; limit: number; total: number; pages: number }
  totals: { debit: number; credit: number; balance: number }
  year_locked?: boolean
}

export interface OlLine {
  id: string
  piece: string
  journal: string
  date: string
  docRef: string
  docUrl: string
  docType: string
  account: string
  subledger: string
  label: string
  currency: string
  converted: number
  rate: number
  debit: number
  credit: number
  lettering: string
  exported: string
  canEdit: boolean
  canDelete: boolean
}
export interface OlPage {
  lines: OlLine[]
  page: number
  pages: number
  total: number
  totals: { debit: number; credit: number; balance: number }
  yearLocked: boolean
}

export function mapLine(r: RawLine): OlLine {
  return {
    id: String(r.id),
    piece: String(r.piece_num ?? ''),
    journal: r.code_journal ?? '',
    date: (r.doc_date ?? '').slice(0, 10),
    docRef: r.doc_ref ?? '',
    docUrl: r.doc_url ?? '',
    docType: r.doc_type ?? '',
    account: r.numero_compte ?? '',
    subledger: r.subledger_account ?? '',
    label: r.label_operation ?? '',
    currency: r.currency_code ?? '',
    converted: Number(r.cur_montant) || 0,
    rate: Number(r.currency_amo) || 0,
    debit: Number(r.debit) || 0,
    credit: Number(r.credit) || 0,
    lettering: r.lettering_code ?? '',
    exported: (r.date_export ?? '').slice(0, 10),
    canEdit: !!r.can_edit,
    canDelete: !!r.can_delete,
  }
}

export function olParams(q: OlQuery, page = q.page, limit = q.limit): Record<string, string | number | undefined> {
  const f = q.filters
  const p: Record<string, string | number | undefined> = { page: page - 1, limit, sortfield: q.sortfield, sortorder: q.sortorder, include_exported: 1 }
  const put = (key: string, value: string) => {
    if (value.trim() !== '') p[key] = value.trim()
  }
  put('search_date_start', f.search_date_start)
  put('search_date_end', f.search_date_end)
  put('search_accountancy_code_start', f.search_accountancy_code_start)
  put('search_ledger_code', f.search_ledger_code)
  put('search_accountancy_aux_code', f.search_subledger_account)
  put('search_doc_ref', f.search_doc_ref)
  for (const k of MORE_KEYS) put(k, f[k])
  if (f.search_not_reconciled) p.search_not_reconciled = 'notreconciled'
  return p
}

const PATH = '/accountancy/fapi/list.php'

export async function fetchOperations(q: OlQuery, signal?: AbortSignal, page = q.page, limit = q.limit): Promise<OlPage> {
  const d = await fapiGet<RawList>(PATH, olParams(q, page, limit), signal)
  return {
    lines: (d.items ?? []).map(mapLine),
    page: d.pagination?.page != null ? d.pagination.page + 1 : page,
    pages: d.pagination?.pages ?? 1,
    total: d.pagination?.total ?? 0,
    totals: { debit: Number(d.totals?.debit) || 0, credit: Number(d.totals?.credit) || 0, balance: Number(d.totals?.balance) || 0 },
    yearLocked: !!d.year_locked,
  }
}

export function useOperations(q: OlQuery) {
  return useQuery({ queryKey: ['generalLedger', 'operationsLedger', q], queryFn: ({ signal }) => fetchOperations(q, signal), placeholderData: keepPreviousData, staleTime: 0 })
}

// The account pickers ("1 — ASSETS") and the journal list ("AC — ACCOUNTING_PURCHASE_JOURNAL"), as live labels them.
export function useLedgerAccounts() {
  return useQuery({ queryKey: ['generalLedger', 'bindableAccounts'], queryFn: loadBindableAccounts, staleTime: 1000 * 60 })
}
export function useLedgerJournals() {
  return useQuery({
    queryKey: ['generalLedger', 'journalsRaw'],
    queryFn: async () => (await fapiGet<{ items: Array<{ code: string; label: string }> }>('/accountancy/fapi/journals_admin.php', { limit: 500 })).items ?? [],
    staleTime: 1000 * 60 * 10,
  })
}

// live exportCsv(): every filtered line, 200 a request
export async function operationsCsv(q: OlQuery): Promise<string> {
  const head = ['Transaction', 'Journal', 'Date', 'Document', 'Account', 'Subledger', 'Label', 'Currency', 'Converted amount', 'Rate', 'Debit', 'Credit', 'Lettering', 'Export date']
  const rows: Array<Array<string | number>> = []
  for (let page = 1; page <= 500; page++) {
    const d = await fetchOperations(q, undefined, page, 200)
    for (const l of d.lines) rows.push([l.piece, l.journal, l.date, l.docRef, l.account, l.subledger, l.label, l.currency, l.converted.toFixed(2), l.rate, l.debit.toFixed(2), l.credit.toFixed(2), l.lettering, l.exported])
    if (page >= d.pages) break
  }
  const cell = (v: string | number) => {
    const s = String(v ?? '')
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '\ufeff' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')
}
