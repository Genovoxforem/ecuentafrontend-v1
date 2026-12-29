import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapi } from '../../api/axios'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import { stripBackendPrefix } from './customerDetailTabs.queries'

// FAPI bug round 20 (28 Dec 2026, backend commit 344ad84e0), the customer card parts that had no key API before. Every GET below was read on
// newecuenta on 28 Dec 2026 with the X-API-Key (customers 39 and 43). The POSTs were NOT run: newecuenta is live and each one writes (a payment
// and its bank line, a statement file, a ZRA upload), so only the documented fields are sent.

// ---- Activities alerts (BUG-273) -----------------------------------------------------------------------------------------------------------
// societe/fapi/activities.php?action=alerts&socid=, the same figures live's heading reads from societe/api/activities.php?action=alerts.
export interface CustomerAlerts {
  counts: { today: number; upcoming: number; overdue: number; open: number }
  by_type: { task: number; meeting: number; calls: number }
}

export function useCustomerAlerts(socid: string | undefined) {
  return useQuery({
    queryKey: ['customers', 'alerts', socid],
    queryFn: () => fapiGet<CustomerAlerts>('/societe/fapi/activities.php', { action: 'alerts', socid }),
    enabled: !!socid,
    staleTime: 60_000,
  })
}

// ---- Advances (BUG-271, BUG-272) -----------------------------------------------------------------------------------------------------------
// societe/fapi/customer.php?socid=&action=advances: customer 43 -> ADV-000001, 2026-12-22, amount 10, used 0, remaining 10, Cash,
// multicurrency_amount 10, multicurrency_tx 1, base_currency ZMW.
export interface AdvanceRow {
  id: number
  ref: string
  date: string
  amount: number
  used_amt: number
  remaining_amt: number
  payment_mode: string
  note: string
  multicurrency_amount: number | null
  multicurrency_tx: number | null
}

export function useCustomerAdvances(socid: string | undefined) {
  return useQuery({
    queryKey: ['customers', 'advances', socid],
    queryFn: () => fapiGet<{ rows: AdvanceRow[]; base_currency: string; count: number }>('/societe/fapi/customer.php', { socid, action: 'advances' }),
    enabled: !!socid,
  })
}

// societe/fapi/payment.php?socid=&ptype=advance (API #677): the form data of live's "Add advance" dialog. Customer 39: title "Advance Payment -
// ajay", accountancy_code 1109 "Other Advance", subledger_account 411AJAY, sens_default 1 (Credit), 3 bank accounts, 13 payment types.
export interface AdvanceForm {
  soc: { id: number; name: string; is_vendor: boolean; is_customer: boolean; multicurrency_code: string }
  ptype: string
  title: string
  label: string
  stored_label: string
  amount: number
  advance_balance: number
  accountancy_code: string
  accountancy_label: string
  accountancy_missing: boolean
  accounting_accounts: { code: string; label: string }[]
  subledger_account: string
  sens_default: number
  sens_options: { id: number; label: string }[]
  default_account: number
  default_paymenttype: number
  default_currency: string
  company_currency: string
  accounts: { id: number; label: string; currency: string }[]
  payment_types: { id: number; code: string; label: string }[]
  projects: { id: number; label: string }[]
  flags: { banque: boolean; accounting: boolean; multicurrency: boolean; projet: boolean }
  can_create: boolean
}

export function useAdvanceForm(socid: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['customers', 'advance-form', socid],
    queryFn: () => fapiGet<AdvanceForm>('/societe/fapi/payment.php', { socid, ptype: 'advance' }),
    enabled: !!socid && enabled,
  })
}

// The fields live's dialog posts (societe/assets/js/components/payment-modal.js save(), read 28 Dec 2026).
export interface AdvanceInput {
  datep: string
  datev: string
  label: string
  amount: number
  accountid: number | ''
  paymenttype: number | ''
  num_payment: string
  accountancy_code: string
  subledger_account: string
  sens: number
  fk_project: number | ''
  multicurrency_code: string
}

// POST societe/fapi/payment.php: the documented body is {socid, ptype:"advance", datep, amount, accountid, paymenttype, confirm:true}, plus the
// other fields live's dialog sends. It writes only with confirm:true and answers {executed, id, advance{...}, bank_line_id, advance_balance,
// warnings}. Sending it twice records two payments, so the dialog's button is locked while it runs.
export function useSaveAdvance(socid: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: AdvanceInput) =>
      fapiPost<{ executed: boolean; id: number; advance_balance: number; warnings: string[] }>('/societe/fapi/payment.php', { socid: Number(socid), ptype: 'advance', ...input, confirm: true }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

// ---- Margins (BUG-272, API #678) -----------------------------------------------------------------------------------------------------------
// societe/fapi/margins.php?socid=&sortfield=date|ref|sold|bought|margin&sortorder=asc|desc; customer 39: 4 invoices, totals sold 83.3003,
// bought 0, margin 83.3003, margin_rate null (the classic "n/a"), mark_rate 100. 409 when the third party is not a customer.
export interface MarginRow {
  id: number
  ref: string
  ref_client: string
  date: string
  type: number
  sold_amount: number
  purchased_amount: number
  margin: number
  margin_rate: number | null
  mark_rate: number | null
  status: number
  paye: number
  status_label: string
}

export interface MarginsAnswer {
  socid: number
  name: string
  code_client: string
  currency: string
  show_margin_rates: boolean
  show_mark_rates: boolean
  rows: MarginRow[]
  totals: { sold_amount: number; purchased_amount: number; margin: number; margin_rate: number | null; mark_rate: number | null }
  count: number
}

export type MarginSort = 'date' | 'ref' | 'sold' | 'bought' | 'margin'

export function useCustomerMargins(socid: string | undefined, sortfield: MarginSort, sortorder: 'asc' | 'desc') {
  return useQuery({
    queryKey: ['customers', 'margins', socid, sortfield, sortorder],
    queryFn: () => fapiGet<MarginsAnswer>('/societe/fapi/margins.php', { socid, sortfield, sortorder }),
    enabled: !!socid,
  })
}

// ---- Account statement (BUG-273, API #679) -------------------------------------------------------------------------------------------------
// GET societe/fapi/account_statement.php?socid=&date_start=&date_end=&type=customer|supplier&currency=: customer 39, 2026: 4 invoices,
// current 96.8 / paid 50 / balance 46.8. The backend notes the classic PDF can count an invoice more than once (several payments and credits).
export interface StatementFigures {
  total_amount: number
  amount_paid: number
  balance: number
}

export interface StatementRow extends StatementFigures {
  id: number
  date: string
  ref: string
  extra_ref: string
  zra_invoice_no: string | null
  type: number
}

export interface StatementAnswer {
  socid: number
  name: string
  code: string
  type: string
  period: { date_start: string; date_end: string }
  currency: string
  company_currency: string
  rows: StatementRow[]
  capital: StatementFigures
  previous: StatementFigures
  advances: Array<Record<string, unknown>>
  advances_currency: string
  totals: { current: StatementFigures; previous: StatementFigures; to_date: StatementFigures }
  options: { types: { code: string; label: string }[]; currencies: string[]; formats: string[] }
}

export interface StatementParams {
  date_start: string
  date_end: string
  type: string
  currency: string
}

// p null = the server's own defaults (the current fiscal year, the customer type and currency), used to fill the dialog.
export function useAccountStatement(socid: string | undefined, p: StatementParams | null, enabled = true) {
  return useQuery({
    queryKey: ['customers', 'statement', socid, p],
    queryFn: () => fapiGet<StatementAnswer>('/societe/fapi/account_statement.php', { socid, ...(p ?? {}) }),
    enabled: !!socid && enabled,
  })
}

// POST {action:"generate", socid, format:"pdf"|"csv", confirm:true} (+ the period) makes the classic file and answers 201
// {file:{name,size,date,download_url}}. The file is then read through the key client (no direct link to a backend page). Not run on live.
export function useGenerateStatement(socid: string | undefined) {
  return useMutation({
    mutationFn: async (input: StatementParams & { format: string }) => {
      const d = await fapiPost<{ file?: { name: string; size: number; date: string; download_url: string } }>('/societe/fapi/account_statement.php', {
        action: 'generate',
        socid: Number(socid),
        ...input,
        confirm: true,
      })
      const file = d.file
      if (!file?.download_url) throw new Error('The server made no file.')
      const res = await fapi.get<Blob>(stripBackendPrefix(file.download_url), { responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.click()
      URL.revokeObjectURL(url)
      return file
    },
  })
}

// ---- ZRA sync of one third party (BUG-273) -------------------------------------------------------------------------------------------------
// POST societe/fapi/zra_sync.php {socid} (API #491, the same call the ZRA > Un-uploaded Customers upload uses): sends the third party to ZRA and
// answers {synced, total, results:[{id, name, ok, code, message}]}. get.php now sends actions.can_zra (1 for customers 39 and 43). Never run in
// testing: it is a ZRA upload.
export interface ZraSyncAnswer {
  synced: number
  total: number
  results: { id: number; name: string; ok: boolean; code: string; message: string }[]
}

export function useSyncThirdPartyZra(socid: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => fapiPost<ZraSyncAnswer>('/societe/fapi/zra_sync.php', { socid: Number(socid) }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}
