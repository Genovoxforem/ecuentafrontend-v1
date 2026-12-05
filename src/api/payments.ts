import { fapi } from './axios'
import type { Pagination } from './invoices'

export interface PaymentApiInvoice {
  id: number
  ref: string
  total_ttc: number
  amount_paid: number
  fk_statut: number
  paid: number
}

export interface PaymentApiRow {
  id: number
  ref: string
  date: string
  date_raw?: number
  amount: number
  status: number
  status_label: string
  // the bank line the payment created (read live on newecuenta: PAY2610-0036 -> 43), null when it has none
  bank_entry_id?: number | null
  num_payment: string
  type_code: string
  type_label: string
  bank_account: {
    id: number
    ref: string
    label: string
    number: string
    account_number: string
  } | null
  thirdparty: { id: number; name: string; email: string } | null
  invoices: PaymentApiInvoice[]
}

interface FapiSuccess<T> {
  success: boolean
  data: T
  message: string | null
  errors: unknown[]
}

interface FapiListResponse<T> extends FapiSuccess<{ items: T[]; pagination: Pagination }> {}

function unwrap<T>(response: FapiSuccess<T>): T {
  if (!response.success) {
    const errors = response.errors.map((error) => typeof error === 'string' ? error : JSON.stringify(error))
    throw new Error([response.message, ...errors].filter(Boolean).join(': ') || 'The payments API returned an unsuccessful response.')
  }
  return response.data
}

// POST compta/paiement/fapi/delete.php {id} (API #366, Paiement::delete(), no raw SQL): 200 {deleted: true, id}; 400 invalid id, 404 unknown payment, 409 with
// the reason when the period is closed or the bank line is reconciled ("Could not delete the payment: ..."). Error paths read live (nothing deleted).
export async function deletePayment(id: number): Promise<void> {
  const res = await fapi.post<{ success?: boolean; message?: string | null }>('/compta/paiement/fapi/delete.php', { id })
  if (res.data?.success === false) throw new Error(res.data.message || 'The payment was not deleted.')
}

export interface PaymentListParams {
  page?: number
  limit?: number
  socid?: number
  userid?: number
  search_ref?: string
  search_company?: string
  search_payment_num?: string
  search_paymenttype?: string
  search_account?: string
  search_amount?: string
  date_start?: string
  date_end?: string
  year?: number
  month?: number
  sort?: 'ref' | 'date' | 'amount' | 'thirdparty' | 'bank'
  direction?: 'asc' | 'desc'
}

export async function fetchPayments(params: PaymentListParams = {}): Promise<{
  items: PaymentApiRow[]
  pagination: Pagination
}> {
  const res = await fapi.get<FapiListResponse<PaymentApiRow>>('/compta/paiement/fapi/list.php', { params })
  return unwrap(res.data)
}

export interface PaymentStatsData {
  currency: string
  summary: {
    count: number
    total_amount: number
    average_amount: number
    first_date: string | null
    last_date: string | null
  }
  by_month: Array<{ month: string; count: number; total: number }>
  by_type: Array<{ code: string; label: string; count: number; total: number }>
  by_bank_account: Array<{ id: number; ref: string; label: string; count: number; total: number }>
  top_customers: Array<{ id: number; name: string; count: number; total: number }>
}

// compta/facture/fapi/due_payments.php: customers owed, with ageing. Replaces
// custom/customersowed/view/customers_owed_report.php, which is a 404. `remaining`
// is computed in SQL and agrees with Facture::getRemainToPay() to the cent
// (verify=1 makes the server confirm that row by row).
export interface DuePaymentRow {
  invoice_id: number
  ref: string
  ref_client: string
  socid: number
  third_party_name: string
  type: number
  invoice_date: string
  due_date: string
  days_overdue: number
  aging_bucket: 'current' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90_plus'
  total_ttc: number
  paid: number
  credited: number
  remaining: number
  currency: string
}

export interface DuePaymentsData {
  as_of: string
  items: DuePaymentRow[]
  totals: { remaining: number; overdue_remaining: number; customers: number; invoices: number }
  // the whole filtered set (since 21 Nov 2026: sums to totals.remaining); aging_page is the old figure for the rows of this page only
  aging: Record<DuePaymentRow['aging_bucket'], number>
  aging_page?: Record<DuePaymentRow['aging_bucket'], number>
  pagination?: { page: number; limit: number; total: number; pages: number }
}

const DUE_PAGE = 200

// Every page of the list: the totals and ageing already cover the whole set, so the table must show every row too (the default page is 25 of 27 invoices on newecuenta).
export async function fetchDuePayments(params: { date?: string; socid?: number; overdue_only?: boolean } = {}): Promise<DuePaymentsData> {
  const read = async (page: number) => {
    const res = await fapi.get<FapiSuccess<DuePaymentsData>>('/compta/facture/fapi/due_payments.php', {
      params: { ...params, overdue_only: params.overdue_only ? 1 : undefined, limit: DUE_PAGE, page },
    })
    return unwrap(res.data)
  }
  const first = await read(1)
  const pages = first.pagination?.pages ?? 1
  if (pages <= 1) return first
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => read(i + 2)))
  return { ...first, items: first.items.concat(...rest.map((r) => r.items)) }
}

export async function fetchPaymentStats(params: Omit<PaymentListParams, 'page' | 'limit' | 'sort' | 'direction'>): Promise<PaymentStatsData> {
  const res = await fapi.get<FapiSuccess<PaymentStatsData>>('/compta/paiement/fapi/stats.php', { params })
  return unwrap(res.data)
}
