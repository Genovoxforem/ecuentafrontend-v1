import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useBankAccountDictionary, usePaymentModeDictionary } from '../../api/lookups'
import { fapi } from '../../api/axios'
import { customerLookupsQuery, type CustomerLookups } from '../customers/thirdPartyOptions.queries'
import { loadCustomerDocumentDefaults } from '../customers/customerDocumentDefaults'

// ── Dictionary options (same pattern as OrderCreateForm's useDictionary) ──

interface DictionaryOption {
  id: string
  text: string
}


// GET /api/payment_types.php — real Dolibarr dictionary (llx_c_paiement),
// works via X-API-Key auth. Same endpoint OrderCreateForm uses.
export function usePaymentModes() {
  return usePaymentModeDictionary()
}

// GET /api/bank_accounts.php — real Dolibarr dictionary (llx_bank_account),
// works via X-API-Key auth. Same endpoint OrderCreateForm uses.
export function useBankAccountOptions() {
  return useBankAccountDictionary()
}

// Payment terms (llx_c_payment_term) from societe/api/meta.php's
// wizard_options, the same rows/ids/order as the legacy order-create page's
// <select name="cond_reglement_id">.
const toPaymentTermOptions = (lookups: CustomerLookups): DictionaryOption[] => lookups.paymentTerms.map((t) => ({ id: String(t.id), text: t.label }))

export function usePaymentTerms() {
  return useQuery({ ...customerLookupsQuery, select: toPaymentTermOptions })
}

// ── Customer defaults (auto-fill on customer selection) ──────────────────
// Mirrors the PHP workflow: when a customer is selected, fetch their
// stored bank account, currency, rate, notes, etc. (the PHP invoice.php
// does the same via /core/ajax/thirdparty.php). Read from key APIs only,
// through loadCustomerDocumentDefaults (societe/fapi/get.php +
// accountancy/fapi/currency.php), the same reader OrderCreateForm uses.

export interface CustomerInvoiceDefaults {
  fkAccount: string | null
  bankAccountName: string
  multicurrencyCode: string | null
  multicurrencyTx: number
  notePublic: string | null
  notePrivate: string | null
  outstandingBalance: number
  advanceAmount: number
  tpin: string | null
  branch: string | null
}

export function useCustomerInvoiceDefaults(socid: string) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['invoice', 'customer-defaults', socid],
    queryFn: async (): Promise<CustomerInvoiceDefaults> => {
      // The two reads do not depend on each other, so they go out together.
      // What the customer still owes (societe/fapi/get.php, Societe::getOutstandingBills(); the same cached record as the customer card)
      // and the advance payments they have left (compta/facture/fapi/advances.php totals); the classic page shows both on its customer card.
      const advanceCall = fapi
        .get<{ data?: { totals?: { remaining_amount?: number } } }>('/compta/facture/fapi/advances.php', { params: { socid, limit: 1 } })
        .then((r) => Number(r.data?.data?.totals?.remaining_amount) || 0)
        .catch(() => 0)
      const [d, advance] = await Promise.all([loadCustomerDocumentDefaults(queryClient, socid), advanceCall])
      return {
        fkAccount: d.fkAccount != null ? String(d.fkAccount) : null,
        bankAccountName: d.bankAccountName,
        multicurrencyCode: d.multicurrencyCode,
        multicurrencyTx: d.multicurrencyTx,
        notePublic: d.notePublic,
        notePrivate: d.notePrivate,
        outstandingBalance: d.outstanding ?? 0,
        advanceAmount: advance,
        tpin: null,
        branch: null,
      }
    },
    enabled: socid !== '',
    staleTime: 1000 * 30,
  })
}

// The instance's configured currencies (llx_multicurrency), from the same
// wizard_options response — the same codes and labels as the classic create
// page's <select name="multicurrency_code">, without downloading that page a
// second time (fetchInvoiceCreateContext already loads it once).
const toCurrencyOptions = (lookups: CustomerLookups): DictionaryOption[] => lookups.currencies.map((c) => ({ id: c.code, text: c.name }))

export function useInvoiceCurrencies() {
  return useQuery({ ...customerLookupsQuery, select: toCurrencyOptions })
}
