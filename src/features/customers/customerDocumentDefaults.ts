import type { QueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { thirdPartyRecordOptions } from './customerDetail.queries'

// What a new sales order or invoice picks up when its customer is chosen, read from key APIs only:
// - societe/fapi/get.php: the same cached record the customer card reads (bank account, shipping method, currency, notes, outstanding);
// - accountancy/fapi/currency.php?code=: the currency's latest rate against the base currency.
// This replaces the old /api/salesorder/?action=get_customer call. On 28 Dec 2026 the two gave the same bank account, shipping method,
// currency, rate (ZMW 1, USD 0.5), notes, payment term and payment mode for all 8 third parties on newecuenta.
// get.php has no default-warehouse field. get_customer's warehouse_id was empty for all 8, so nothing is pre-filled for the warehouse.
export interface CustomerDocumentDefaults {
  fkAccount: number | null
  bankAccountName: string
  shippingMethodId: number | null
  shippingMethodName: string
  multicurrencyCode: string | null
  multicurrencyTx: number
  notePublic: string | null
  notePrivate: string | null
  // Societe::getOutstandingBills()['opened'] as get.php reports it; undefined when the record has no figure
  outstanding: number | undefined
}

interface RecordFields {
  profile?: { multicurrency_code?: string | null; note_public?: string | null; note_private?: string | null }
  extended?: { fk_account?: number | string | null; shipping_method_id?: number | string | null }
  labels?: { bank_account?: string | null; shipping_method?: string | null }
  outstanding?: { opened?: number }
  outstanding_balance?: number
}

// currency.php answers 404 "No rate found for currency" when the currency has no rate; the form then keeps 1, as it did with get_customer.
export async function loadCurrencyRateValue(code: string): Promise<number> {
  const res = await fapi.get<{ success?: boolean; data?: { rate?: number; found?: boolean } | null }>('/accountancy/fapi/currency.php', {
    params: { code },
    validateStatus: (s) => s === 200 || s === 404,
  })
  const d = res.data?.data
  return res.status === 200 && d?.found && Number(d.rate) > 0 ? Number(d.rate) : 1
}

const positiveId = (v: number | string | null | undefined) => (Number(v) > 0 ? Number(v) : null)
const text = (v: string | null | undefined) => (v ? v : null)

export async function loadCustomerDocumentDefaults(queryClient: QueryClient, socid: string): Promise<CustomerDocumentDefaults> {
  const record = (await queryClient.fetchQuery(thirdPartyRecordOptions(socid))) as unknown as RecordFields
  const code = record.profile?.multicurrency_code || ''
  const rate = code ? await loadCurrencyRateValue(code) : 1
  return {
    fkAccount: positiveId(record.extended?.fk_account),
    bankAccountName: record.labels?.bank_account ?? '',
    shippingMethodId: positiveId(record.extended?.shipping_method_id),
    shippingMethodName: record.labels?.shipping_method ?? '',
    multicurrencyCode: code || null,
    multicurrencyTx: rate,
    notePublic: text(record.profile?.note_public),
    notePrivate: text(record.profile?.note_private),
    // the invoice form always skipped an outstanding_balance of exactly 1 (a flag on older builds, not an amount); kept as it was
    outstanding:
      record.outstanding?.opened ??
      (typeof record.outstanding_balance === 'number' && record.outstanding_balance !== 1 ? record.outstanding_balance : undefined),
  }
}
