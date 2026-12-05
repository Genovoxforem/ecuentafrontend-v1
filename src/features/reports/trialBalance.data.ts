import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { loadAllAccounts } from '../generalLedger/accountList.data'

// Reports Center > Business Overview > Trial Balance (classic compta/resultat/trial_balance_v2.php), from accountancy/fapi/balance.php instead of the classic
// session call compta/resultat/api/trial_balance_api.php.
//
// Read on newecuenta on 18 Nov 2026 for 2026-01-01 .. 2026-11-18: the classic page lists 19 accounts and the endpoint answers the same 19, with the same
// period debit and credit (523,541.16 on both sides) for every account. The endpoint gives one signed opening balance and one signed closing balance per
// account; the classic columns are Debit / Credit pairs, which are those balances split by their sign (positive = debit side, negative = credit side):
// the classic closing totals Dr 178,941.16 / Cr 178,941.16 are exactly that split of the 19 closing balances. The classic list is ordered by the length
// of the account number first (10, 101, 404, 411, 1010, 1014, ...), the endpoint by plain text order (10, 101, 1010, ...): the order is the classic one here.
// The classic page prints each label with the first letter of every word in capitals ("Non-Current Assets", "Cost Of Computers & Software").

export interface FapiBalanceAccount {
  numero_compte: string
  account_label: string
  opening_balance: number
  debit: number
  credit: number
  balance: number
  closing_balance: number
}

interface FapiBalanceAnswer {
  accounts: FapiBalanceAccount[]
  totals: { opening_balance: number; debit: number; credit: number; balance: number; closing_balance: number }
  filters: { date_start: string | null; date_end: string | null }
}

export interface TrialBalanceRow {
  code: string
  label: string
  openDebit: number
  openCredit: number
  periodDebit: number
  periodCredit: number
  closeDebit: number
  closeCredit: number
}

export interface TrialBalance {
  rows: TrialBalanceRow[]
  totals: Omit<TrialBalanceRow, 'code' | 'label'>
  difference: number
  start: string
  end: string
}

const round = (n: number) => Math.round(n * 100) / 100
const pos = (n: number) => (n > 0 ? round(n) : 0)
const neg = (n: number) => (n < 0 ? round(-n) : 0)

// "Non-current assets" -> "Non-Current Assets": the first letter of every word, the rest as it is (the classic page keeps "PLANT & MACHINERY").
export const titleCase = (s: string) => s.trim().replace(/\b\w/g, (c) => c.toUpperCase())

// By the length of the account number, then as text (the classic order).
export const byClassicOrder = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)

export function trialBalanceRow(a: FapiBalanceAccount): TrialBalanceRow {
  return {
    code: a.numero_compte,
    label: titleCase(a.account_label ?? ''),
    openDebit: pos(a.opening_balance),
    openCredit: neg(a.opening_balance),
    periodDebit: round(a.debit),
    periodCredit: round(a.credit),
    closeDebit: pos(a.closing_balance),
    closeCredit: neg(a.closing_balance),
  }
}

export function buildTrialBalance(d: FapiBalanceAnswer, extraAccounts: Array<{ code: string; label: string }> = [], search = ''): TrialBalance {
  let rows = d.accounts.map(trialBalanceRow)
  const have = new Set(rows.map((r) => r.code))
  // "Show for all accounts": the accounts of the chart that have no movement are listed with zeros
  for (const e of extraAccounts) if (!have.has(e.code)) rows.push({ code: e.code, label: titleCase(e.label), openDebit: 0, openCredit: 0, periodDebit: 0, periodCredit: 0, closeDebit: 0, closeCredit: 0 })
  rows.sort((a, b) => byClassicOrder(a.code, b.code))
  const q = search.trim().toLowerCase()
  if (q) rows = rows.filter((r) => `${r.code} ${r.label}`.toLowerCase().includes(q))
  const sum = (k: keyof Omit<TrialBalanceRow, 'code' | 'label'>) => round(rows.reduce((t, r) => t + r[k], 0))
  const totals = { openDebit: sum('openDebit'), openCredit: sum('openCredit'), periodDebit: sum('periodDebit'), periodCredit: sum('periodCredit'), closeDebit: sum('closeDebit'), closeCredit: sum('closeCredit') }
  return { rows, totals, difference: round(totals.periodDebit - totals.periodCredit), start: d.filters.date_start ?? '', end: d.filters.date_end ?? '' }
}

export function useTrialBalance(from: string, to: string, account: string, showAll: boolean) {
  return useQuery({
    queryKey: ['reports', 'trialBalance', from, to, account, showAll],
    queryFn: async () => {
      const [d, chart] = await Promise.all([
        fapiGet<FapiBalanceAnswer>('/accountancy/fapi/balance.php', { date_start: from, date_end: to, limit: 1000 }),
        showAll ? loadAllAccounts() : Promise.resolve([]),
      ])
      return buildTrialBalance(d, chart.map((c) => ({ code: c.account_number, label: c.label })), account)
    },
    staleTime: 60_000,
    retry: false,
  })
}

// The quick periods of the classic page. FiscalYear starts in the fiscal month of the company (compta/stats/fapi/turnover.php fiscal_month_start, 1 on newecuenta).
export type QuickPeriod = '' | 'ThisMonth' | 'Quarter' | 'FiscalYear' | 'PreviousFiscalYear' | 'Year'

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const lastDay = (y: number, m: number) => new Date(y, m, 0).getDate()

export function quickPeriod(p: QuickPeriod, fiscalStartMonth: number, now = new Date()): { start: string; end: string } | null {
  const y = now.getFullYear()
  const m = now.getMonth() + 1
  const todayIso = iso(y, m, now.getDate())
  if (p === 'ThisMonth') return { start: iso(y, m, 1), end: iso(y, m, lastDay(y, m)) }
  if (p === 'Quarter') {
    const q0 = Math.floor((m - 1) / 3) * 3 + 1
    return { start: iso(y, q0, 1), end: iso(y, q0 + 2, lastDay(y, q0 + 2)) }
  }
  if (p === 'Year') return { start: iso(y, 1, 1), end: iso(y, 12, 31) }
  if (p === 'FiscalYear' || p === 'PreviousFiscalYear') {
    const fy = m >= fiscalStartMonth ? y : y - 1
    const startYear = p === 'FiscalYear' ? fy : fy - 1
    const endYear = fiscalStartMonth === 1 ? startYear : startYear + 1
    const endMonth = fiscalStartMonth === 1 ? 12 : fiscalStartMonth - 1
    const end = iso(endYear, endMonth, lastDay(endYear, endMonth))
    return { start: iso(startYear, fiscalStartMonth, 1), end: p === 'FiscalYear' && end > todayIso ? todayIso : end }
  }
  return null
}

export function useFiscalStartMonth() {
  return useQuery({
    queryKey: ['reports', 'fiscalStartMonth'],
    queryFn: async () => (await fapiGet<{ fiscal_month_start?: number }>('/compta/stats/fapi/turnover.php')).fiscal_month_start ?? 1,
    staleTime: 10 * 60_000,
    retry: false,
  })
}
