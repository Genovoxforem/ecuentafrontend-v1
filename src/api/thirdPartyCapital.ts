import { fapi } from './axios'
import { fapiGet, fapiPost } from './fapiEnvelope'

// societe/fapi/capital.php — the "Capital payment" of a third party: the capital posted as a bank entry (default) or as a direct
// general-ledger posting. The live New Customer wizard (capital-posting.js, newecuenta 28 Dec 2026) reads `options` when it opens and,
// once the third party is saved, sends `post` with the panel's values. Shapes as answered by newecuenta (GET, 28 Dec 2026).
export interface CapitalSide {
  capital_account: string
  capital_account_label?: string
  configured: boolean
  setup_url?: string
}

export interface CapitalSummary {
  socid: number
  side: 'customer' | 'vendor'
  currency: string
  capital: number
  paid: number
  paid_bank: number
  paid_ledger: number
  remaining: number
}

export interface CapitalOptions {
  summary: CapitalSummary | null
  sides: { customer?: CapitalSide; vendor?: CapitalSide }
  bank_accounts: Array<{ id: number; label: string; currency: string; gl_account?: string }>
  payment_modes: Array<{ id: number; code?: string; label: string }>
  accounts: Array<{ code: string; label: string }>
  journals: Array<{ code: string; label: string; nature?: number }>
  default_journal: string
  default_other_account: string
  default_payment_mode: number
  default_bank_account: number
  company_currency: string
  flags: { bank: boolean; accounting: boolean }
  rights: { bank: boolean; ledger: boolean }
}

export function fetchCapitalOptions(socid?: number, signal?: AbortSignal): Promise<CapitalOptions> {
  return fapiGet<CapitalOptions>('/societe/fapi/capital.php', { action: 'options', socid: socid || '' }, signal)
}

export interface CapitalPayment {
  mode: 'bank' | 'ledger'
  amount: string
  date: string
  capital_account: string
  note: string
  bank: { account_id: string; payment_mode_id: string; number: string }
  ledger: { other_account: string; journal: string }
}

// The same body capital-posting.js sends (action post, socid, a request key that stops a double post). Not run on newecuenta (live).
export function postCapitalPayment(socid: number, payment: CapitalPayment, requestKey: string): Promise<{ message?: string }> {
  return fapiPost<{ message?: string }>('/societe/fapi/capital.php', { action: 'post', socid, request_key: requestKey, ...payment })
}

// The wizard's "Document upload" (live: documents.php action=upload after the save) — the same key endpoint the Documents tab uses.
export async function uploadThirdPartyDocument(socid: number, file: File): Promise<void> {
  const form = new FormData()
  form.append('socid', String(socid))
  form.append('file', file)
  await fapi.post('/societe/fapi/documents.php', form, { params: { action: 'upload', socid } })
}
