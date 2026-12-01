import { fapiGet } from './fapiEnvelope'

// The payment-mode and bank-account dropdowns that the Expenses payments and the POS payment screen read from /api/payment_types.php and
// /api/bank_accounts.php. Those two are session APIs: with the API key alone they answer the classic login page (checked live 28 Nov 2026).
// compta/bank/various_payment/fapi/meta.php answers both lists with the key (shape captured on newecuenta, tests/fixtures/accountancy-meta-*.json):
// payment_modes = llx_c_paiement {id, code, label} (id is what fk_typepayment takes) and bank_accounts = {id, ref, label}.
export interface IdText {
  id: string
  text: string
}

interface Meta {
  payment_modes?: Array<{ id: number; code: string; label: string }>
  bank_accounts?: Array<{ id: number; ref: string; label: string }>
}

let pending: Promise<Meta> | null = null
function loadMeta(): Promise<Meta> {
  pending ??= fapiGet<Meta>('/compta/bank/various_payment/fapi/meta.php').catch((e) => {
    pending = null
    throw e
  })
  return pending
}

// `code` is what the POS keys its payment methods by ("01" Cash ... "08" Bank transfer on newecuenta).
export async function loadPaymentTypeOptions(): Promise<Array<IdText & { code: string }>> {
  return ((await loadMeta()).payment_modes ?? []).map((m) => ({ id: String(m.id), text: m.label, code: m.code }))
}

// `label` is what the POS shows next to the account id.
export async function loadBankAccountOptions(): Promise<Array<{ id: number; text: string; label: string }>> {
  return ((await loadMeta()).bank_accounts ?? []).map((b) => ({ id: b.id, text: b.label || b.ref, label: b.label || b.ref }))
}
