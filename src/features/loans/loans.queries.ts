import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fapiGet, fapiPost } from '../../api/fapiEnvelope'
import {
  type LoanManagementForm,
  type LoanManagementOption,
  type LoanProductInfo,
} from './loanManagementParser'

// The custom "Loan Management" Dolibarr plugin (custom/loanmanagement/, a
// third-party module distinct from the core Dolibarr "Loan" tracker under
// Banking). Its pages (loanmanagementlist.php, loan_product.php,
// repayment.php, loans_customer_list.php) are server-rendered HTML with no
// JSON/AJAX list endpoint of their own. Two things are reused here:
//
// 1. "Loan Type" (categories/loans.php) is the generic Dolibarr categories
//    system also used for Users Tags and Agenda Categories — type id 23
//    (Categorie::TYPE_LOANS). It is loaded from categories/fapi/list.php.
// 2. "Loan Customer" (loans_customer_list.php) tries to load its table via
//    societe/customer_ajax_list.php?type=c, which is absent from disk on
//    this backend (only under the dead societe_old/ tree), so the classic
//    page's DataTable 404s and shows nothing. The same llx_societe data
//    comes from societe/api/list.php (wired for the main Customers module —
//    see customers.queries.ts's useCustomersSummary()), reused as-is, since
//    "loan customer" has no separate table: loans_customer.php IS
//    Dolibarr's own societe/card.php.
//
// Loan Management's list and product catalogue read custom/loanmanagement/fapi (list.php, form_options.php, products.php);
// the New Loan drawer options, its dependent lookups and its create are on custom/loanmanagement/fapi (loanmanagementlist.php, load_subtypes.php).
// fapi/repayments.php needs one loan id and fapi/customers.php lists only borrowers who hold a loan, so the Repayment and
// Loan Customer pages (which list every unpaid instalment / every customer) are not moved to them.

export interface LoanTypeRow {
  id: number
  name: string
  color: string
  createdAt: string
}

interface FapiLoanTag {
  id: number
  label: string
  color?: string | null
  date_creation?: string | number | null
  date_modification?: string | number | null
  children?: FapiLoanTag[]
}

function categoryDate(value: string | number | null | undefined): string {
  if (typeof value === 'number') {
    if (value <= 0) return ''
    const date = new Date(value < 1e12 ? value * 1000 : value)
    return Number.isNaN(date.getTime()) ? '' : date.toISOString()
  }
  const date = value?.match(/^(\d{4}-\d{2}-\d{2})/)
  if (date) return date[1]
  return value ?? ''
}

export function mapLoanTagTree(tree: FapiLoanTag[]): LoanTypeRow[] {
  const rows: LoanTypeRow[] = []
  const visit = (tags: FapiLoanTag[]) => {
    for (const tag of tags) {
      rows.push({
        id: tag.id,
        name: tag.label,
        color: tag.color ?? '',
        createdAt: categoryDate(tag.date_creation),
      })
      visit(tag.children ?? [])
    }
  }
  visit(tree)
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}

export function useLoanTypesList() {
  return useQuery({
    queryKey: ['loans', 'types', 'list'],
    queryFn: async (): Promise<LoanTypeRow[]> => {
      const data = await fapiGet<{ tree: FapiLoanTag[] }>('/categories/fapi/list.php', { type: 'loans' })
      return mapLoanTagTree(data.tree)
    },
    staleTime: 1000 * 30,
  })
}

// ── Add Tag: categories/fapi/card.php (API #533, 4 Dec 2026), replacing the classic categories/card.php create form and its token. GET
// ?type=loans (= 23, Categorie::TYPE_LOANS; both answer the same, checked live) gives the parent choices with their full paths; POST {type,
// label, description, color, parent} = Categorie::create() (201); 409 for the same label under the same parent, 422 before any write. The
// backend compared the created rows with the classic card.php on whtest; no tag was created from here.
export interface LoanTypeFormContext {
  parentOptions: { value: string; label: string }[]
}

export function useLoanTypeCreateForm() {
  return useQuery({
    queryKey: ['loans', 'types', 'createForm'],
    queryFn: async (): Promise<LoanTypeFormContext> => {
      const d = await fapiGet<{ parents?: Array<{ id: number; label: string; fulllabel?: string }> }>('/categories/fapi/card.php', { type: 'loans' })
      return { parentOptions: (d.parents ?? []).map((p) => ({ value: String(p.id), label: p.fulllabel || p.label })) }
    },
    staleTime: 1000 * 30,
    retry: false,
  })
}

export interface NewLoanTypeInput {
  label: string
  description: string
  color: string
  parent: string
}

export function useCreateLoanType() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewLoanTypeInput) =>
      fapiPost('/categories/fapi/card.php', {
        type: 'loans',
        label: input.label,
        description: input.description,
        color: input.color,
        ...(input.parent && input.parent !== '-1' ? { parent: Number(input.parent) } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['loans', 'types'] }),
  })
}

// ── Loan Calculator ─────────────────────────────────────────────────────────
// Ported verbatim from loan_calculator.php's own real PHP (read directly,
// not reverse-engineered from output) — this is real, live business logic,
// not scraped/invented data, so it's safe to compute entirely client-side;
// there is no hidden server dependency (the legacy page itself does the
// exact same math with no other DB read).
export type LoanInterestType = 'flat_rate' | 'fixed_rate' | 'mortgage' | 'one_time' | 'reducing_amount'

// The Term Period <select> posts PHP strtotime()-style relative strings
// ("+1 day"/"+1 week"/"+1 month"/"+1 year"), not a fixed day count
// (loan_calculator.php, reducing_amount, term=5, +1 month,
// first_payment_date=2026-09-15 returns 09-15/10-15/11-15/12-15/2027-01-15,
// i.e. calendar-month steps, not flat +30-day steps that would drift).
export type LoanTermPeriod = 'day' | 'week' | 'month' | 'year'

export interface LoanScheduleRow {
  period: number
  date: string
  amountToPay: number
  penalty: number
  principal: number
  interest: number
  balance: number
}

export interface LoanCalculatorInput {
  applyAmount: number
  interestRate: number
  interestType: LoanInterestType
  term: number
  termPeriod: LoanTermPeriod
  latePaymentPenalties: number
  firstPaymentDate: string // yyyy-mm-dd
}

export interface LoanCalculatorResult {
  payableAmount: number
  schedule: LoanScheduleRow[]
}

// UTC-based (not local-time) so this never shifts by a day depending on the
// viewer's timezone offset — the previous local-midnight-then-toISOString
// approach silently shifted every date back by one day for any positive UTC
// offset (confirmed: addDays("2026-09-15", 0) returned "2026-09-14" at
// UTC+5:30). setUTCMonth/setUTCFullYear also naturally give calendar-correct
// steps (Sep 15 -> Oct 15 -> Nov 15, not a fixed 30-day drift).
function advanceDate(iso: string, unit: LoanTermPeriod): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  switch (unit) {
    case 'day':
      date.setUTCDate(date.getUTCDate() + 1)
      break
    case 'week':
      date.setUTCDate(date.getUTCDate() + 7)
      break
    case 'month':
      date.setUTCMonth(date.getUTCMonth() + 1)
      break
    case 'year':
      date.setUTCFullYear(date.getUTCFullYear() + 1)
      break
  }
  return date.toISOString().slice(0, 10)
}

export function calculateLoanSchedule(input: LoanCalculatorInput): LoanCalculatorResult {
  const { applyAmount, interestRate, interestType, term, termPeriod, latePaymentPenalties, firstPaymentDate } = input
  const penalty = (latePaymentPenalties / 100) * applyAmount
  const schedule: LoanScheduleRow[] = []
  let date = firstPaymentDate

  if (interestType === 'one_time') {
    const payableAmount = applyAmount + (interestRate / 100) * applyAmount
    schedule.push({ period: 1, date, amountToPay: payableAmount, penalty, principal: applyAmount, interest: payableAmount - applyAmount, balance: 0 })
    return { payableAmount, schedule }
  }

  if (interestType === 'flat_rate') {
    const principleAmount = applyAmount / term
    const amountToPay = principleAmount + (interestRate / 100) * principleAmount
    const interest = (interestRate / 100) * applyAmount / term
    const payableAmount = (interestRate / 100) * applyAmount + applyAmount
    // The displayed "Balance" is the remaining total obligation (principal +
    // interest still owed), so it starts at payableAmount, not applyAmount
    // (flat_rate, 12000 @ 12%, term=3: row 1 balance is 8,960 = 13,440
    // payable - 4,480 paid, not 12,000 - 4,480).
    let balance = payableAmount
    for (let i = 0; i < term; i++) {
      balance -= amountToPay
      schedule.push({ period: i + 1, date, amountToPay, penalty, principal: principleAmount, interest, balance: Math.max(balance, 0) })
      date = advanceDate(date, termPeriod)
    }
    return { payableAmount, schedule }
  }

  if (interestType === 'fixed_rate') {
    const principleAmount = applyAmount / term
    const amountToPay = principleAmount + (interestRate / 100) * applyAmount
    const interest = (interestRate / 100) * applyAmount
    const payableAmount = (interestRate / 100) * applyAmount * term + applyAmount
    // Same "remaining total obligation" balance semantics as flat_rate above
    // (fixed_rate, 12000 @ 12%, term=3: row 1 balance is 10,880 = 16,320
    // payable - 5,440 paid).
    let balance = payableAmount
    for (let i = 0; i < term; i++) {
      balance -= amountToPay
      schedule.push({ period: i + 1, date, amountToPay, penalty, principal: principleAmount, interest, balance: Math.max(balance, 0) })
      date = advanceDate(date, termPeriod)
    }
    return { payableAmount, schedule }
  }

  if (interestType === 'mortgage') {
    const monthlyRate = interestRate / 100 / 12
    const payment = monthlyRate === 0 ? applyAmount / term : (applyAmount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -term))
    let balance = applyAmount
    let payable = 0
    for (let i = 0; i < term; i++) {
      const interest = balance * monthlyRate
      const principal = payment - interest
      balance -= principal
      payable += payment
      schedule.push({ period: i + 1, date, amountToPay: payment, penalty, principal, interest, balance: Math.max(balance, 0) })
      date = advanceDate(date, termPeriod)
    }
    return { payableAmount: payable, schedule }
  }

  // reducing_amount
  const monthlyRate = interestRate / 100 / 12
  const monthlyPrincipal = applyAmount / term
  let balance = applyAmount
  let payable = 0
  for (let i = 0; i < term; i++) {
    const interest = balance * monthlyRate
    const amountToPay = interest + monthlyPrincipal
    balance -= monthlyPrincipal
    payable += amountToPay
    schedule.push({ period: i + 1, date, amountToPay, penalty, principal: monthlyPrincipal, interest, balance: Math.max(balance, 0) })
    date = advanceDate(date, termPeriod)
  }
  return { payableAmount: payable, schedule }
}

// ── Loan Management list + New Loan form ────────────────────────────────────
// The rows come from custom/loanmanagement/fapi/list.php and the Loan Product / Borrower dropdowns from form_options.php
// (key-authenticated JSON). Loan ID, Currency and Payment Type still come from the classic page, which is also what the
// create POST goes to, so a missing legacy session only leaves those three empty; the list and the two dropdowns still load.
// list.php items carry contact_no (AN-166); status is given as a number without a label, so status is shown as the number.
interface FapiLoanItem {
  id: number
  loan_id: string
  borrower?: { id?: number; name?: string } | null
  product?: { id?: number; name?: string } | null
  currency?: string
  applied_amount?: number
  release_date?: string
  status?: number
  contact_no?: string | null
}
interface FapiLoanFormOptions {
  products?: Array<{ id: number; name: string }>
  borrowers?: Array<{ id: number; name: string }>
}
interface FapiLoanDrawer {
  options?: {
    next_loan_id?: string
    currencies?: Array<{ code: string; label: string }>
    default_currency?: string
    payment_types?: Array<{ id: number; label: string }>
  }
}
const loanAmount = (n: number | undefined, currency: string | undefined) => (n === undefined ? '' : `${currency ? `${currency} ` : ''}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)

export function useLoanManagementForm() {
  return useQuery({
    queryKey: ['loans', 'management', 'form'],
    queryFn: async (): Promise<LoanManagementForm> => {
      const [list, options, legacy] = await Promise.all([
        fapiGet<{ items?: FapiLoanItem[] }>('/custom/loanmanagement/fapi/list.php', { limit: 100 }),
        fapiGet<FapiLoanFormOptions>('/custom/loanmanagement/fapi/form_options.php'),
        // the New Loan drawer options of the classic page: custom/loanmanagement/fapi/loanmanagementlist.php (API #527, 4 Dec 2026)
        fapiGet<FapiLoanDrawer>('/custom/loanmanagement/fapi/loanmanagementlist.php', { limit: 1 })
          .then((d) => d.options ?? null)
          // the list still shows when the drawer options cannot be read; the drawer's selects are then empty
          .catch(() => null),
      ])
      return {
        nextLoanId: legacy?.next_loan_id ?? '',
        productOptions: (options.products ?? []).map((p) => ({ value: String(p.id), label: p.name })),
        borrowerOptions: (options.borrowers ?? []).map((b) => ({ value: String(b.id), label: b.name })),
        currencyOptions: (legacy?.currencies ?? []).map((c) => ({ value: c.code, label: c.label })),
        currencySelected: legacy?.default_currency ?? '',
        paymentTypeOptions: (legacy?.payment_types ?? []).map((p) => ({ value: String(p.id), label: p.label })),
        rows: (list.items ?? []).map((l) => ({
          loanId: l.loan_id,
          loanProduct: l.product?.name ?? '',
          borrower: l.borrower?.name ?? '',
          contactNo: l.contact_no ?? '',
          releaseDate: l.release_date ?? '',
          appliedAmount: loanAmount(l.applied_amount, l.currency),
          status: l.status === undefined ? '' : String(l.status),
        })),
      }
    },
  })
}

// custom/loanmanagement/fapi/products.php: the loan product catalogue (Loan Product page).
export interface LoanProductRow {
  id: number
  name: string
  interestRate: number
  interestType: string
  term: number
  termPeriod: string
  // the columns the edit form needs
  minimumAmount: number
  maximumAmount: number
  loanTypeId: number
  loanSubtypeId: number
  latePenalties: number
  status: number
  description: string
}
interface FapiLoanProduct {
  id: number
  name: string
  interest_rate?: number
  interest_type?: string
  term?: number
  term_period?: string
  minimum_amount?: number
  maximum_amount?: number
  loan_type?: { id?: number } | null
  loan_subtype?: { id?: number } | null
  late_payment_penalties?: number
  status?: number
  description?: string | null
}
export function useLoanProducts() {
  return useQuery({
    queryKey: ['loans', 'products'],
    queryFn: async (): Promise<LoanProductRow[]> => {
      const d = await fapiGet<{ items?: FapiLoanProduct[] }>('/custom/loanmanagement/fapi/products.php', { limit: 100 })
      return (d.items ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        interestRate: Number(p.interest_rate) || 0,
        interestType: p.interest_type ?? '',
        term: Number(p.term) || 0,
        termPeriod: p.term_period ?? '',
        minimumAmount: Number(p.minimum_amount) || 0,
        maximumAmount: Number(p.maximum_amount) || 0,
        loanTypeId: Number(p.loan_type?.id) || 0,
        loanSubtypeId: Number(p.loan_subtype?.id) || 0,
        latePenalties: Number(p.late_payment_penalties) || 0,
        status: Number(p.status) === 0 ? 0 : 1,
        description: p.description ?? '',
      }))
    },
    staleTime: 1000 * 30,
  })
}

// ── Loan product create / update / delete: custom/loanmanagement/fapi/products.php (POST, L-1, 5 Dec 2026) ─────────────────────────────
// A loan type is a top-level loan tag (llx_categorie type 23) and the sub type one of its children, as categories/fapi/list.php?type=loans gives them.
export interface LoanTagOption {
  value: string
  label: string
  subtypes: Array<{ value: string; label: string }>
}
export function useLoanTagOptions() {
  return useQuery({
    queryKey: ['loans', 'types', 'options'],
    queryFn: async (): Promise<LoanTagOption[]> => {
      const data = await fapiGet<{ tree: FapiLoanTag[] }>('/categories/fapi/list.php', { type: 'loans' })
      return (data.tree ?? []).map((t) => ({
        value: String(t.id),
        label: t.label,
        subtypes: (t.children ?? []).map((c) => ({ value: String(c.id), label: c.label })),
      }))
    },
    staleTime: 1000 * 30,
  })
}

// The values the endpoint accepts (checked against its own validation message on newecuenta, 7 Dec 2026).
export const LOAN_INTEREST_TYPES: Array<{ value: LoanInterestType; label: string }> = [
  { value: 'flat_rate', label: 'Flat Rate' },
  { value: 'fixed_rate', label: 'Fixed Rate' },
  { value: 'mortgage', label: 'Mortgage amortization' },
  { value: 'reducing_amount', label: 'Reducing Amount' },
  { value: 'one_time', label: 'One-time payment' },
]
export const LOAN_PRODUCT_TERM_PERIODS = [
  { value: '+1 day', label: 'Day' },
  { value: '+1 week', label: 'Week' },
  { value: '+1 month', label: 'Month' },
  { value: '+1 year', label: 'Year' },
]

export interface LoanProductInput {
  name: string
  loan_type: number
  loan_subtype?: number
  minimum_amount: number
  maximum_amount: number
  interest_rate: number
  interest_type: string
  term: number
  term_period: string
  late_payment_penalties: number
  status: number
  description: string
}

export function useSaveLoanProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: LoanProductInput & { id?: number }) =>
      fapiPost('/custom/loanmanagement/fapi/products.php', id ? { action: 'update', id, ...input } : { action: 'create', ...input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['loans', 'products'] }),
  })
}

export function useDeleteLoanProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => fapiPost('/custom/loanmanagement/fapi/products.php', { action: 'delete', id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['loans', 'products'] }),
  })
}

// custom/loanmanagement/fapi/load_subtypes.php (API #526, 4 Dec 2026), replacing load_subtypes.php: the dependent lookups of the New Loan form as
// data (fns=productinfo: penal / min / max / description; fns=paymentbank: the borrower's bank accounts). The backend compared both with the
// classic answers on whtest. The classic paymentbank call lacked sel_id and always answered no options; the fapi lists the accounts.
const SUBTYPES = '/custom/loanmanagement/fapi/load_subtypes.php'

// Auto-fills Late Payment Penalties (and the Term/Min/Max blurb) when a
// Loan Product is picked — JSON, not a scraped HTML fragment like the rest
// of this file.
export function useLoanProductInfo(productId: string | undefined) {
  return useQuery({
    queryKey: ['loans', 'management', 'productInfo', productId],
    queryFn: async (): Promise<LoanProductInfo> => {
      const d = await fapiGet<{ penal?: number | string | null; min?: number | string | null; max?: number | string | null; des?: string | null }>(SUBTYPES, { fns: 'productinfo', type_id: productId })
      const s = (v: unknown) => (v == null ? '' : String(v))
      return { penal: s(d.penal), min: s(d.min), max: s(d.max), des: s(d.des) }
    },
    enabled: !!productId,
  })
}

// The Borrower-dependent Customer Account dropdown (fns=paymentbank). The option shape is not printed in the API document (newecuenta answers
// no account): value = value ?? id, label = label; not verified.
export function useCustomerAccountOptions(borrowerId: string | undefined) {
  return useQuery({
    queryKey: ['loans', 'management', 'customerAccounts', borrowerId],
    queryFn: async (): Promise<LoanManagementOption[]> => {
      const d = await fapiGet<{ options?: Array<{ value?: number | string; id?: number | string; label?: string }> }>(SUBTYPES, { fns: 'paymentbank', type_id: borrowerId })
      return (d.options ?? []).map((o) => ({ value: String(o.value ?? o.id ?? ''), label: o.label ?? '' })).filter((o) => o.value && o.value !== '-1')
    },
    enabled: !!borrowerId,
  })
}

export interface NewLoanManagementInput {
  loanId: string
  productId: string
  borrowerId: string
  currencyCode: string
  customerAccountId: string
  paymentTypeId: string
  bankAccountId: string
  firstPaymentDate: string // MM/DD/YYYY — this page's own datePic init wasn't found inline to confirm the exact format; matches the MM/DD/YYYY convention every other date field in this app uses
  releaseDate: string // MM/DD/YYYY
  appliedAmount: string
  latePaymentPenalties: string
  description: string
  remarks: string
}

// POST custom/loanmanagement/fapi/loanmanagementlist.php action=save_loan (API #527, 4 Dec 2026): the classic field names and the classic two
// inserts in one transaction; the classic browser checks (incl. the product minimum / maximum amount) run before any write as a 422 with the
// classic messages. The backend compared it with the classic create on whtest; not run on newecuenta. The dates are sent as the form holds
// them (MM/DD/YYYY, the classic field format); the fapi's date format is not printed in the API document: not verified.
export function useCreateLoanManagement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: NewLoanManagementInput): Promise<void> => {
      const body = new URLSearchParams({
        action: 'save_loan',
        loan_id: input.loanId,
        product_id: input.productId,
        socid: input.borrowerId,
        multicurrency_code: input.currencyCode,
        loan_account: input.customerAccountId,
        mode_reglement_id: input.paymentTypeId,
        fk_account: input.bankAccountId,
        first_payment_date: input.firstPaymentDate,
        release_date: input.releaseDate,
        applied_amount: input.appliedAmount,
        late_payment_penalties: input.latePaymentPenalties,
        description: input.description,
        remarks: input.remarks,
      })
      await fapiPost('/custom/loanmanagement/fapi/loanmanagementlist.php', body)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loans', 'management'] })
    },
  })
}
