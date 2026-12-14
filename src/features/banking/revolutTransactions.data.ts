import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// custom/revolut/fapi/transactions.php (API #552): the classic revolutindex.php table as JSON. The classic page lists the 100 rows the connector
// fetches from Revolut, with no filter, and prints each value as it comes. 409 (not configured) and 503 (Revolut failed) carry their own message.
export interface RevolutTransaction {
  id: string
  type: string
  state: string
  completed_at: string | null
  amount: number
  currency: string
}

// Transaction Id, Type, Status, completed_at, Amount, Currency: the classic columns, in order.
export const revolutTransactionRow = (t: RevolutTransaction): string[] => [t.id, t.type, t.state, t.completed_at ?? '', String(t.amount), t.currency]

export const useRevolutTransactions = () =>
  useQuery({
    queryKey: ['banking', 'revolut', 'transactions'],
    queryFn: async () => (await fapiGet<{ items: RevolutTransaction[] }>('/custom/revolut/fapi/transactions.php', { limit: 100 })).items.map(revolutTransactionRow),
    retry: false,
    staleTime: 1000 * 60,
  })
