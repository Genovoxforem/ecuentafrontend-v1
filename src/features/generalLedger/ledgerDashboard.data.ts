/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadAllAccounts } from './accountList.data'
import { loadJournalNames } from './journalNames.data'

// Data of the "Ledger overview" dashboard. Everything is computed here from three key-authenticated reads:
//   accountancy/fapi/list.php           every ledger line (zero-based pages, 200 a page; include_exported=1 so exported lines count too)
//   accountancy/fapi/coa.php?action=list the chart of accounts (pcg_type puts an account in a class)
//   accountancy/fapi/fiscal_periods.php  the fiscal years, accountancy/fapi/financial_closure.php the closure state of a locked year
// The classic page loaded the same figures from a session-only call, so none of its numbers is sent by the backend: they are rebuilt from the
// lines and checked against the live page (newecuenta, 9 Dec 2026: 523,541.16 debit = credit, 58 lines, 24 transactions, 19 accounts).

export interface LedgerLine {
  id: number
  pieceNum: string
  docRef: string
  journal: string
  journalLabel: string
  date: string // YYYY-MM-DD
  account: string
  accountLabel: string
  label: string
  debit: number
  credit: number
  exported: boolean
  validated: boolean
}

export interface FiscalYearOption {
  key: string
  // "FY 2026 (current)", "dfgfdg (08/02/2025 – 15/02/2025)": the text of the select
  optionLabel: string
  // "FY 2026", "dfgfdg": the name in the page header
  name: string
  start: string
  end: string
}

export interface PeriodOption {
  key: string
  label: string
  start: string
  end: string
}

export type LedgerClassKey = 'assets' | 'liabilities' | 'equity' | 'income' | 'expenses'

const CLASS_LABELS: Record<LedgerClassKey, string> = { assets: 'Assets', liabilities: 'Liabilities', equity: 'Equity', income: 'Income', expenses: 'Expenses' }
export const CLASS_ORDER: LedgerClassKey[] = ['assets', 'liabilities', 'equity', 'income', 'expenses']
export const classLabel = (k: LedgerClassKey) => CLASS_LABELS[k]

// An account's class from its pcg_type in the chart. Read on newecuenta: ASSETS, INVENTORY, "EQUITY AND LIABILITI(ES)", EQUITY, "RESERVE & SURPLUS", the long-term
// liability types, INCOME, "INCOME - P&L A/C", EXPENSE(S), "DIRECT EXPENSE", WAGE. Verified against the live page for ASSETS, "EQUITY AND LIABILITI", "RESERVE & SURPLUS",
// INCOME and EXPENSE only (13 / 1 / 1 / 1 / 3 accounts); the other types are placed by their name. An account missing from the chart (411 on newecuenta) is counted
// under Expenses, which is where the live page counts it (3 accounts) — inferred from that count, not documented.
export function accountClass(pcgType: string | undefined): LedgerClassKey {
  const t = (pcgType ?? '').toUpperCase()
  if (!t) return 'expenses'
  if (t.includes('LIAB') || t.includes('BORROW')) return 'liabilities'
  if (t.includes('EQUITY') || t.includes('RESERVE')) return 'equity'
  if (t.includes('INCOME')) return 'income'
  if (t.includes('ASSET') || t.includes('INVENTORY')) return 'assets'
  return 'expenses'
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = MONTHS_LONG.map((m) => m.slice(0, 3))
const ymd = (s: string) => ({ y: Number(s.slice(0, 4)), m: Number(s.slice(5, 7)), d: Number(s.slice(8, 10)) })

// "01 Jan 2026"
export const longDay = (s: string) => {
  const { y, m, d } = ymd(s)
  return `${pad(d)} ${MONTHS_SHORT[m - 1]} ${y}`
}
// "15 Nov"
export const shortDay = (s: string) => {
  const { m, d } = ymd(s)
  return `${pad(d)} ${MONTHS_SHORT[m - 1]}`
}
const ddmmyyyy = (s: string) => {
  const { y, m, d } = ymd(s)
  return `${pad(d)}/${pad(m)}/${y}`
}

// The select of fiscal years: the one that holds today (the calendar year when no fiscal period does) marked "(current)", then the fiscal periods of
// fiscal_periods.php. Read on newecuenta: "FY 2026 (current)", "dfgfdg (08/02/2025 – 15/02/2025)".
export function fiscalYearOptions(periods: Array<{ label?: string; ref?: string; date_start?: string; date_end?: string }>, today: string): FiscalYearOption[] {
  const real = periods
    .filter((p) => p.date_start && p.date_end)
    .map((p, i): FiscalYearOption => {
      const name = String(p.label || p.ref || `Fiscal year ${i + 1}`)
      const start = String(p.date_start).slice(0, 10)
      const end = String(p.date_end).slice(0, 10)
      return { key: `fp-${i}`, optionLabel: `${name} (${ddmmyyyy(start)} – ${ddmmyyyy(end)})`, name, start, end }
    })
  const holdingToday = real.find((o) => o.start <= today && today <= o.end)
  if (holdingToday) {
    const current = { ...holdingToday, optionLabel: `${holdingToday.name} (current)` }
    return [current, ...real.filter((o) => o !== holdingToday)]
  }
  const year = Number(today.slice(0, 4))
  const current: FiscalYearOption = { key: `cy-${year}`, optionLabel: `FY ${year} (current)`, name: `FY ${year}`, start: iso(year, 1, 1), end: iso(year, 12, 31) }
  return [current, ...real]
}

// Whole year, the quarters (only when the year is longer than a quarter) and every month of the fiscal year. The live select for FY 2026:
// "Q1 (Jan – Mar 2026)" ... "January 2026" ... "December 2026". Quarters of other fiscal years are calendar quarters — not verified on live.
export function periodOptions(fy: FiscalYearOption): PeriodOption[] {
  const out: PeriodOption[] = [{ key: 'year', label: 'Whole year', start: fy.start, end: fy.end }]
  const s = ymd(fy.start)
  const e = ymd(fy.end)
  const months: PeriodOption[] = []
  for (let y = s.y, m = s.m; y < e.y || (y === e.y && m <= e.m); m === 12 ? ((m = 1), y++) : m++) {
    const start = y === s.y && m === s.m ? fy.start : iso(y, m, 1)
    const end = y === e.y && m === e.m ? fy.end : iso(y, m, lastDay(y, m))
    months.push({ key: `m-${y}-${m}`, label: `${MONTHS_LONG[m - 1]} ${y}`, start, end })
  }
  if (months.length > 3) {
    for (let y = s.y; y <= e.y; y++) {
      for (let q = 0; q < 4; q++) {
        const qs = iso(y, q * 3 + 1, 1)
        const qe = iso(y, q * 3 + 3, lastDay(y, q * 3 + 3))
        const start = qs < fy.start ? fy.start : qs
        const end = qe > fy.end ? fy.end : qe
        if (start > end) continue
        out.push({ key: `q-${y}-${q + 1}`, label: `Q${q + 1} (${MONTHS_SHORT[q * 3]} – ${MONTHS_SHORT[q * 3 + 2]} ${y})`, start, end })
      }
    }
  }
  return out.concat(months)
}

export interface LedgerDashboardModel {
  totalDebit: number
  totalCredit: number
  difference: number
  debitLines: number
  creditLines: number
  lineCount: number
  accountCount: number
  transactionCount: number
  unbalancedCount: number
  notExportedCount: number
  notValidatedCount: number
  lastEntry: string | null
  months: Array<{ key: string; label: string; debit: number; credit: number; lines: number }>
  classes: Array<{ key: LedgerClassKey; label: string; accounts: number; balance: number; side: 'Dr' | 'Cr' | null }>
  netResult: number
  topAccounts: Array<{ number: string; label: string; amount: number; side: 'Dr' | 'Cr'; className: string; lines: number; share: number }>
  journals: Array<{ code: string; name: string; debit: number; credit: number; entries: number; transactions: number }>
  latest: LedgerLine[]
  unknownAccounts: string[]
  sharedPieceLines: number
}

const SHARED_PIECE = '2147483647'
const sideOf = (bal: number): 'Dr' | 'Cr' | null => (Math.abs(bal) < 0.005 ? null : bal > 0 ? 'Dr' : 'Cr')

// `lines` are every line up to the end of the period (earlier years included): the balance-sheet classes (assets, liabilities, equity) are the balance at
// the end of the period, as the live note says ("balance at 31 Dec 2026"); everything else counts the lines inside [start, end].
// `journalNames`: the translated journal names (OD -> "Miscellaneous journal"); list.php's own journal_label is the stored text ("Opening Balance" for OD).
export function buildLedgerDashboard(lines: LedgerLine[], pcgTypes: Map<string, string>, start: string, end: string, journalNames: Map<string, string> = new Map()): LedgerDashboardModel {
  const upTo = lines.filter((l) => l.date <= end)
  const inRange = upTo.filter((l) => l.date >= start)

  let totalDebit = 0
  let totalCredit = 0
  let debitLines = 0
  let creditLines = 0
  const accounts = new Set<string>()
  const pieces = new Map<string, number>()
  for (const l of inRange) {
    totalDebit += l.debit
    totalCredit += l.credit
    if (l.debit > 0) debitLines++
    if (l.credit > 0) creditLines++
    accounts.add(l.account)
    pieces.set(l.pieceNum, (pieces.get(l.pieceNum) ?? 0) + l.debit - l.credit)
  }
  const unbalancedCount = [...pieces.values()].filter((b) => Math.abs(b) > 0.005).length
  const notValidated = inRange.filter((l) => !l.validated)
  const lastEntry = notValidated.reduce<string | null>((max, l) => (max === null || l.date > max ? l.date : max), null)

  // one bar group per month of the period
  const s = ymd(start)
  const e = ymd(end)
  const months: LedgerDashboardModel['months'] = []
  for (let y = s.y, m = s.m; y < e.y || (y === e.y && m <= e.m); m === 12 ? ((m = 1), y++) : m++) {
    const prefix = `${y}-${pad(m)}`
    const rows = inRange.filter((l) => l.date.startsWith(prefix))
    months.push({
      key: prefix,
      label: s.y === e.y ? MONTHS_SHORT[m - 1] : `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`,
      debit: rows.reduce((a, l) => a + l.debit, 0),
      credit: rows.reduce((a, l) => a + l.credit, 0),
      lines: rows.length,
    })
  }

  // balance per account: the balance-sheet classes use every line up to the end, the rest the period's lines
  const byAccount = (source: LedgerLine[]) => {
    const map = new Map<string, { label: string; bal: number; n: number }>()
    for (const l of source) {
      const a = map.get(l.account) ?? { label: l.accountLabel, bal: 0, n: 0 }
      a.bal += l.debit - l.credit
      a.n++
      if (!a.label && l.accountLabel) a.label = l.accountLabel
      map.set(l.account, a)
    }
    return map
  }
  const periodAccounts = byAccount(inRange)
  const cumulativeAccounts = byAccount(upTo)
  const classTotals = new Map<LedgerClassKey, { accounts: number; bal: number }>(CLASS_ORDER.map((k) => [k, { accounts: 0, bal: 0 }]))
  for (const [number, a] of cumulativeAccounts) {
    const k = accountClass(pcgTypes.get(number))
    if (k === 'income' || k === 'expenses') continue
    const t = classTotals.get(k)!
    t.accounts++
    t.bal += a.bal
  }
  for (const [number, a] of periodAccounts) {
    const k = accountClass(pcgTypes.get(number))
    if (k !== 'income' && k !== 'expenses') continue
    const t = classTotals.get(k)!
    t.accounts++
    t.bal += a.bal
  }
  const classes = CLASS_ORDER.map((key) => {
    const t = classTotals.get(key)!
    return { key, label: CLASS_LABELS[key], accounts: t.accounts, balance: Math.abs(t.bal), side: sideOf(t.bal) }
  })
  // net result = income - expenses (income is a credit balance, expenses a debit balance)
  const netResult = -(classTotals.get('income')!.bal) - classTotals.get('expenses')!.bal

  const ranked = [...periodAccounts.entries()].sort((a, b) => Math.abs(b[1].bal) - Math.abs(a[1].bal) || a[0].localeCompare(b[0], undefined, { numeric: true })).slice(0, 8)
  const maxAbs = ranked.length ? Math.abs(ranked[0][1].bal) : 0
  const topAccounts = ranked.map(([number, a]) => ({
    number,
    label: a.label,
    amount: Math.abs(a.bal),
    side: (a.bal >= 0 ? 'Dr' : 'Cr') as 'Dr' | 'Cr',
    className: CLASS_LABELS[accountClass(pcgTypes.get(number))],
    lines: a.n,
    share: maxAbs > 0 ? Math.abs(a.bal) / maxAbs : 0,
  }))

  const journalMap = new Map<string, { name: string; debit: number; credit: number; entries: number; pieces: Set<string> }>()
  for (const l of inRange) {
    const j = journalMap.get(l.journal) ?? { name: l.journalLabel || l.journal, debit: 0, credit: 0, entries: 0, pieces: new Set<string>() }
    j.debit += l.debit
    j.credit += l.credit
    j.entries++
    j.pieces.add(l.pieceNum)
    journalMap.set(l.journal, j)
  }
  const journals = [...journalMap.entries()]
    .map(([code, j]) => ({ code, name: journalNames.get(code) ?? j.name, debit: j.debit, credit: j.credit, entries: j.entries, transactions: j.pieces.size }))
    .sort((a, b) => b.entries - a.entries || a.code.localeCompare(b.code))

  const latest = [...inRange].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 10)
  const unknownAccounts = [...accounts].filter((a) => !pcgTypes.has(a)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  return {
    totalDebit,
    totalCredit,
    difference: totalDebit - totalCredit,
    debitLines,
    creditLines,
    lineCount: inRange.length,
    accountCount: accounts.size,
    transactionCount: pieces.size,
    unbalancedCount,
    notExportedCount: inRange.filter((l) => !l.exported).length,
    notValidatedCount: notValidated.length,
    lastEntry,
    months,
    classes,
    netResult,
    topAccounts,
    journals,
    latest,
    unknownAccounts,
    sharedPieceLines: inRange.filter((l) => l.pieceNum === SHARED_PIECE).length,
  }
}

export const SHARED_PIECE_NUMBER = SHARED_PIECE

// "Closure started, not approved yet": the state of a locked year on financial_closure.php (fiscal_year_ending.work_status / approval). Only that pair was seen on
// newecuenta; any other state shows the bare fact that the year is locked.
export function closureNote(closure: { work_status?: string; approval?: string } | null | undefined): string {
  if (closure?.work_status === 'started' && closure.approval === 'notapprove') return 'Closure started, not approved yet'
  return 'The fiscal year is locked'
}

const toLine = (r: any): LedgerLine => ({
  id: Number(r.id),
  pieceNum: String(r.piece_num ?? ''),
  docRef: String(r.doc_ref ?? ''),
  journal: String(r.code_journal ?? ''),
  journalLabel: String(r.journal_label ?? ''),
  date: String(r.doc_date ?? '').slice(0, 10),
  account: String(r.numero_compte ?? ''),
  accountLabel: String(r.account_label ?? ''),
  label: String(r.label_operation ?? ''),
  debit: Number(r.debit) || 0,
  credit: Number(r.credit) || 0,
  exported: !!r.date_export,
  validated: !!r.date_validated,
})

// Every ledger line up to a date. list.php pages are zero-based and capped at 200 a page.
export async function fetchLedgerLinesUpTo(end: string): Promise<{ lines: LedgerLine[]; yearLocked: boolean }> {
  const read = (page: number) => fapiGet<any>('/accountancy/fapi/list.php', { limit: 200, page, include_exported: 1, nofiscalyear: 1, search_date_end: end })
  const first = await read(0)
  const pages = Math.min(Number(first.pagination?.pages) || 1, 50)
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => read(i + 1)))
  const items = [first, ...rest].flatMap((d) => (d.items ?? []) as any[])
  return { lines: items.map(toLine), yearLocked: !!first.year_locked }
}

const DAY = 1000 * 60 * 5

export function useLedgerLines(end: string | undefined) {
  return useQuery({ queryKey: ['ledgerDashboard', 'lines', end], queryFn: () => fetchLedgerLinesUpTo(end!), enabled: !!end, staleTime: 1000 * 30 })
}

export function useChartTypes() {
  return useQuery({
    queryKey: ['ledgerDashboard', 'chartTypes'],
    queryFn: async () => new Map((await loadAllAccounts()).map((a) => [a.account_number, a.pcg_type] as const)),
    staleTime: DAY,
  })
}

export function useJournalNames() {
  return useQuery({ queryKey: ['ledgerDashboard', 'journalNames'], queryFn: () => loadJournalNames(), staleTime: DAY })
}

export function useFiscalPeriods() {
  return useQuery({
    queryKey: ['ledgerDashboard', 'fiscalPeriods'],
    queryFn: async () => ((await fapiGet<any>('/accountancy/fapi/fiscal_periods.php', { limit: 100 })).items ?? []) as Array<{ label?: string; ref?: string; date_start?: string; date_end?: string }>,
    staleTime: DAY,
  })
}

export function useClosureNote(year: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['ledgerDashboard', 'closure', year],
    queryFn: async () => closureNote((await fapiGet<any>('/accountancy/fapi/financial_closure.php', { year })).fiscal_year_ending),
    enabled: enabled && !!year,
    staleTime: DAY,
  })
}
