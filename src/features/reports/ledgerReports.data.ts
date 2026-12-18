import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadRemainingPages } from '../../api/paging'
import { loadAllAccounts } from '../generalLedger/accountList.data'
import type { ReportPeriod } from './classicReports.data'

// The redesigned live accounting reports (16 Dec 2026): the four journals (accountancy/bookkeeping/listreport.php, saleslistreport.php, expenselistreport.php,
// financelistreport.php: "Journal lines of type supplier_invoice | customer_invoice | expense_report | bank", read from reportsapi/<page>.php, classic session only)
// and "General ledger by account" (listbyaccountreport.php). The app reads accountancy/fapi/list.php, checked by GET on 16 Dec 2026:
//   search_doc_type=supplier_invoice -> 0 lines (live: 0), search_doc_type=asset_acquisition -> 9; search_ledger_code=AC -> the 1 opening-balance line live does
//   not list (its doc_type is empty), so the journals filter by document type, not by journal code;
//   search_accountancy_code_start / _end narrow by account (1010..1020 -> 4); include_exported=1; nofiscalyear=1 = every date;
//   no period sent = this fiscal year (2026-01-01 .. 2026-12-31), the live default; totals.debit / credit = 523,541.16 for the 58 lines (live: 58, 523,541.16).

export interface LedgerLine {
  id: number
  piece: string
  journal: string
  date: string
  docRef: string
  docType: string
  account: string
  accountLabel: string
  subledger: string
  subledgerLabel: string
  label: string
  debit: number
  credit: number
  curDebit: number
  curCredit: number
  currency: string
  currencyAmount: number
  dateExport: string
}

interface FapiLine {
  id: number
  piece_num: string
  code_journal: string
  doc_date: string | null
  doc_ref: string
  doc_type: string
  numero_compte: string
  account_label: string
  subledger_account: string
  subledger_label: string
  label_operation: string
  debit: number
  credit: number
  cur_debit: number
  cur_credit: number
  currency_code: string
  currency_amo: number
  date_export: string | null
}

export interface LedgerQuery {
  // null = every date
  period: ReportPeriod | null
  docType?: string
  accountFrom?: string
  accountTo?: string
  includeExported?: boolean
}

const n = (v: unknown) => Number(v) || 0

export async function loadLedgerLines(q: LedgerQuery): Promise<LedgerLine[]> {
  const params: Record<string, string | number | undefined> = {
    ...(q.period ? { search_date_start: q.period.start, search_date_end: q.period.end } : { nofiscalyear: 1 }),
    search_doc_type: q.docType || undefined,
    search_accountancy_code_start: q.accountFrom || undefined,
    search_accountancy_code_end: q.accountTo || undefined,
    include_exported: q.includeExported ? 1 : undefined,
  }
  // list.php counts its pages from 0
  const read = (page: number) => fapiGet<{ items: FapiLine[]; pagination: { pages: number } }>('/accountancy/fapi/list.php', { ...params, limit: 200, page })
  const first = await read(0)
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await read(page - 1)).items)
  return first.items.concat(...rest).map((l) => ({
    id: l.id,
    piece: String(l.piece_num ?? ''),
    journal: l.code_journal,
    date: (l.doc_date ?? '').slice(0, 10),
    docRef: l.doc_ref ?? '',
    docType: l.doc_type ?? '',
    account: l.numero_compte ?? '',
    accountLabel: l.account_label ?? '',
    subledger: l.subledger_account ?? '',
    subledgerLabel: l.subledger_label ?? '',
    label: l.label_operation ?? '',
    debit: n(l.debit),
    credit: n(l.credit),
    curDebit: n(l.cur_debit),
    curCredit: n(l.cur_credit),
    currency: l.currency_code ?? '',
    currencyAmount: n(l.currency_amo),
    dateExport: (l.date_export ?? '').slice(0, 10),
  }))
}

export function useLedgerLines(q: LedgerQuery) {
  return useQuery({ queryKey: ['reports', 'ledger', 'lines', q], queryFn: () => loadLedgerLines(q), staleTime: 30_000, placeholderData: (prev) => prev })
}

// account number -> label, from the chart of accounts (list.php leaves account_label empty on some lines)
export function useAccountLabels() {
  return useQuery({
    queryKey: ['reports', 'ledger', 'accounts'],
    queryFn: async () => {
      const rows = await loadAllAccounts()
      return { labels: new Map(rows.map((a) => [a.account_number, a.label])), options: rows.map((a) => ({ value: a.account_number, label: `${a.account_number} - ${a.label}` })) }
    },
    staleTime: 10 * 60_000,
  })
}

export function searchLines(lines: LedgerLine[], needle: string) {
  const s = needle.trim().toLowerCase()
  if (!s) return lines
  return lines.filter((l) => [l.piece, l.docRef, l.label, l.account, l.subledger, l.subledgerLabel].some((v) => v.toLowerCase().includes(s)))
}

export interface LedgerGroup {
  key: string
  title: string
  lines: LedgerLine[]
  debit: number
  credit: number
}

// lines grouped by general-ledger account (or by subledger account), in account order, each group by date
export function groupLines(lines: LedgerLine[], by: 'account' | 'subledger', labels?: Map<string, string>): LedgerGroup[] {
  const map = new Map<string, LedgerGroup>()
  for (const l of lines) {
    const key = by === 'account' ? l.account : l.subledger
    const label = by === 'account' ? l.accountLabel || labels?.get(l.account) || '' : l.subledgerLabel
    const g = map.get(key) ?? { key, title: label ? `${key} : ${label}` : key || '—', lines: [], debit: 0, credit: 0 }
    g.lines.push(l)
    g.debit += l.debit
    g.credit += l.credit
    map.set(key, g)
  }
  return [...map.values()]
    .sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: false }))
    .map((g) => ({ ...g, lines: [...g.lines].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id)) }))
}

export const ledgerTotals = (lines: LedgerLine[]) => {
  const debit = lines.reduce((a, l) => a + l.debit, 0)
  const credit = lines.reduce((a, l) => a + l.credit, 0)
  return { debit, credit, difference: debit - credit, entries: new Set(lines.map((l) => l.piece)).size }
}
