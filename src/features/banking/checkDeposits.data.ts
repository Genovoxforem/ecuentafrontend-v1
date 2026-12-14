import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// Check Deposits > Deposit List, from compta/paiement/fapi/cheque_deposits.php (GET, key header). The answer carries `deposits {items, total, page, limit, pages,
// totals, filters}` and takes the classic list's own filters (search = ref, account, amount, month, year, status), echoed back in `filters`; the bank accounts of
// the account choice come from `new_deposit.accounts`. Checked on newecuenta 9 Dec 2026: 0 deposits, so the FIELDS OF ONE ITEM ARE NOT VERIFIED: each column
// reads the name the classic column suggests and shows blank when the item has no such field (never a made-up value). Verify with the first real deposit.
export interface DepositFilters {
  page: number
  limit: number
  search: string
  account: string
  amount: string
  month: string
  year: string
}

type RawItem = Record<string, unknown>
interface FapiDeposits {
  deposits: { items: RawItem[]; total: number; page: number; pages: number; limit: number }
  new_deposit?: { accounts?: Array<{ id: number; label: string }> }
}

export interface DepositRow {
  ref: string
  date: string
  account: string
  checks: string
  amount: string
  status: string
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const pick = (o: RawItem, names: string[]) => text(names.map((n) => o[n]).find((v) => v !== undefined && v !== null && v !== ''))

export const mapDeposit = (o: RawItem): DepositRow => ({
  ref: pick(o, ['ref']),
  date: pick(o, ['date', 'date_creation', 'creation_date']),
  account: pick(o, ['account_label', 'bank_account_label', 'account']),
  checks: pick(o, ['nb_checks', 'nb_cheques', 'nbcheque', 'nb']),
  amount: pick(o, ['amount']),
  status: pick(o, ['status_label', 'status']),
})

export function useCheckDeposits(f: DepositFilters) {
  return useQuery({
    queryKey: ['banking', 'check-deposits', f],
    queryFn: async () => {
      const d = await fapiGet<FapiDeposits>('/compta/paiement/fapi/cheque_deposits.php', {
        page: f.page,
        limit: f.limit,
        ...(f.search ? { search: f.search } : {}),
        ...(f.account ? { account: f.account } : {}),
        ...(f.amount ? { amount: f.amount } : {}),
        ...(f.month ? { month: f.month } : {}),
        ...(f.year ? { year: f.year } : {}),
      })
      return {
        rows: d.deposits.items.map(mapDeposit),
        total: Number(d.deposits.total) || 0,
        page: Number(d.deposits.page) || 1,
        pages: Number(d.deposits.pages) || 1,
        accounts: (d.new_deposit?.accounts ?? []).map((a) => ({ id: String(a.id), label: a.label })),
      }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
    retry: false,
  })
}
