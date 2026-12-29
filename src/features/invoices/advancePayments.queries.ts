/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { fetchAllPages, isoDate, pickNum, pickNumOrNull, pickStr } from '../../api/fapiRow'
import { loadUserDirectory } from '../users/userDirectory.data'

export interface AdvancePaymentRow {
  // The ref link on the classic list is "#" (no id), so rows are keyed by ref.
  ref: string
  date: string // yyyy-MM-dd
  thirdParty: string | null
  socid: number | null
  amount: number
  // remaining_amt: what the classic "Remaining" card adds up ("unused balance")
  remaining: number
  paymentTypeLabel: string | null
  author: string | null
  authorId: number | null
  // the live Action cell's View / Download of the advance receipt (advances.php receipt_url / download_url)
  receiptUrl: string | null
  downloadUrl: string | null
}

// compta/facture/fapi/advances.php (15 Oct 2026): every advance payment (llx_paiement_advance: amount / used_amt /
// remaining_amt, the columns the classic list read), searchable and paged by the server. Rows are read by their likely
// field names because the reference only shows an empty answer.
export function advanceFromApi(r: any): AdvancePaymentRow {
  return {
    ref: pickStr(r, 'ref', 'label'),
    date: isoDate(r.date ?? r.datec ?? r.date_creation),
    thirdParty: pickStr(r, 'third_party_name', 'thirdparty.name', 'customer.name', 'company') || null,
    socid: pickNumOrNull(r, 'socid', 'fk_soc', 'customer.id'),
    amount: pickNum(r, 'amount'),
    remaining: pickNum(r, 'remaining_amount', 'remaining_amt'),
    paymentTypeLabel: pickStr(r, 'payment_mode', 'payment_mode_label', 'payment_type', 'mode_label') || null,
    author: pickStr(r, 'author.name', 'author', 'author_name', 'user_name', 'author_login') || null,
    authorId: pickNumOrNull(r, 'author.id', 'author_id', 'fk_user'),
    receiptUrl: pickStr(r, 'receipt_url') || null,
    downloadUrl: pickStr(r, 'download_url') || null,
  }
}

export function useAdvancePayments() {
  return useQuery({
    queryKey: ['invoices', 'advance-payments'],
    queryFn: async (): Promise<{ items: AdvancePaymentRow[]; total: number }> => {
      const items = (await fetchAllPages((page) => fapiGet<any>('/compta/facture/fapi/advances.php', { page, limit: 100, sort: 'date' }))).map(advanceFromApi)
      // advances.php sends author_id / author_login only; live prints the user's name ("Voxforem Admin"), so it is read from the user list
      const users = await loadUserDirectory().catch(() => [])
      const nameOf = new Map(users.map((u) => [Number(u.id), [u.firstname, u.lastname].filter(Boolean).join(' ') || u.fullname || u.name || u.login]))
      for (const it of items) if (it.authorId && nameOf.get(it.authorId)) it.author = nameOf.get(it.authorId) ?? it.author
      return { items, total: items.length }
    },
  })
}
