import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// compta/prelevement/fapi/bons.php (API #553): the classic "Withdrawal Receipts" list (prelevement/bons.php: receipt, Date, Amount, Status).
// newecuenta has no receipt yet, so the row fields below are the ones the backend documents; no real row has been seen.
export interface WithdrawalReceipt {
  ref: string
  date: string | null
  amount: number
  status: number
  status_label: string
}

interface Answer {
  items: WithdrawalReceipt[]
  pagination: { pages: number }
}

const PATH = '/compta/prelevement/fapi/bons.php'

async function loadReceipts(): Promise<WithdrawalReceipt[]> {
  const first = await fapiGet<Answer>(PATH, { type: 'debit-order', page: 0, limit: 250 })
  const items = [...first.items]
  // pages are numbered from 0
  for (let page = 1; page < first.pagination.pages; page++) items.push(...(await fapiGet<Answer>(PATH, { type: 'debit-order', page, limit: 250 })).items)
  return items
}

export const useWithdrawalReceipts = () => useQuery({ queryKey: ['banking', 'directDebit', 'receipts'], queryFn: loadReceipts, retry: false, staleTime: 1000 * 60 })
