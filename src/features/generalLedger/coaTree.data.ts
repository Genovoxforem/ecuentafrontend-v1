import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// accountancy/fapi/coa_tree.php, the data of the live chart of accounts: ?action=tree (accounts with their own and subtree sums),
// ?action=ledger&id= (rows of an account and everything under it) and ?action=nextnumber&parent= (suggested number of a new account).

const PATH = '/accountancy/fapi/coa_tree.php'
export const COA_KEY = ['generalLedger', 'chartOfAccounts'] as const

export interface CoaSum {
  debit: number
  credit: number
  balance: number
  count: number
}

export interface CoaAccount {
  id: number
  number: string
  label: string
  parent: number
  active: number
  depth: number
  children: number
  sub: CoaSum
}

export interface CoaPeriodInfo {
  start: string
  end: string
  all: boolean
}

export interface CoaTreeData {
  period: CoaPeriodInfo
  chart: { id: number; pcg_version: string }
  fiscal_years: Array<{ id: number; label: string; start: string; end: string }>
  currency: string
  accounts: CoaAccount[]
  totals: CoaSum
  unmapped: { debit: number; credit: number; count: number; accounts: Array<string | number> }
}

export interface CoaLedgerRow {
  id: number
  piece_num: string
  doc_date: string
  doc_ref: string
  doc_type: string
  fk_doc: number
  journal: string
  account: string
  subledger: string
  label: string
  debit: number
  credit: number
}

export interface CoaLedgerData {
  accounts: string[]
  period: CoaPeriodInfo
  totals: CoaSum
  by_account: Array<CoaSum & { number: string; label: string }>
  rows: CoaLedgerRow[]
  pagination?: { page: number; pages: number; total: number }
}

export interface CoaPeriod {
  mode: 'default' | 'all' | 'fy' | 'range'
  start?: string
  end?: string
}

export function periodParams(p: CoaPeriod): Record<string, string | number> {
  if (p.mode === 'all') return { all: 1 }
  if (p.mode === 'fy' || p.mode === 'range') return { date_start: p.start ?? '', date_end: p.end ?? '' }
  return {}
}

export function periodText(p: CoaPeriodInfo): string {
  return p.all ? 'All time' : `${p.start || '…'} → ${p.end || '…'}`
}

export function childrenByParent(accounts: CoaAccount[]): Map<number, CoaAccount[]> {
  const kids = new Map<number, CoaAccount[]>()
  for (const a of accounts) {
    const list = kids.get(a.parent)
    if (list) list.push(a)
    else kids.set(a.parent, [a])
  }
  return kids
}

// The rows the live tree draws, depth first. Without a search only the children of opened accounts show; with a search (or "With movements only")
// the matches and the accounts above them show, plus the children of anything opened by hand while filtering.
export function visibleAccounts(
  accounts: CoaAccount[],
  open: ReadonlySet<number>,
  drill: ReadonlySet<number>,
  search: string,
  movementsOnly: boolean,
): Array<{ account: CoaAccount; open: boolean }> {
  const kids = childrenByParent(accounts)
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const q = search.trim().toLowerCase()
  const filtering = !!q || movementsOnly
  const keep = new Set<number>()
  if (filtering) {
    for (const a of accounts) {
      if (q && !`${a.number} ${a.label}`.toLowerCase().includes(q)) continue
      if (movementsOnly && a.sub.count === 0) continue
      for (let x: CoaAccount | undefined = a; x && !keep.has(x.id); x = byId.get(x.parent)) keep.add(x.id)
    }
  }
  const shown = new Set<number>()
  const rows: CoaAccount[] = []
  const walk = (parent: number, parentShown: boolean, parentOpen: boolean) => {
    for (const a of kids.get(parent) ?? []) {
      const visible = filtering ? keep.has(a.id) || (parentShown && drill.has(parent)) : parentOpen
      if (visible) {
        shown.add(a.id)
        rows.push(a)
      }
      walk(a.id, visible, visible && open.has(a.id))
    }
  }
  walk(0, true, true)
  return rows.map((account) => ({
    account,
    open: filtering ? (kids.get(account.id) ?? []).some((k) => shown.has(k.id)) : open.has(account.id),
  }))
}

export function useCoaTree(period: CoaPeriod) {
  const params = periodParams(period)
  return useQuery({
    queryKey: [...COA_KEY, 'sums', params],
    queryFn: ({ signal }) => fapiGet<CoaTreeData>(PATH, { action: 'tree', ...params }, signal),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
  })
}

export function useCoaLedger(id: number | null, page: number, period: CoaPeriod) {
  const params = periodParams(period)
  return useQuery({
    queryKey: [...COA_KEY, 'ledger', id, page, params],
    queryFn: ({ signal }) => fapiGet<CoaLedgerData>(PATH, { action: 'ledger', id: id ?? 0, page, ...params }, signal),
    enabled: id !== null,
    placeholderData: (previous, query) => (query?.queryKey[3] === id ? previous : undefined),
  })
}

export async function fetchNextAccountNumber(parent: number): Promise<string> {
  const data = await fapiGet<{ account_number?: string }>(PATH, { action: 'nextnumber', parent })
  return data.account_number ?? ''
}
