import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { listBankAccounts } from '../../api/bank'
import { fapiPost } from '../../api/fapiEnvelope'
import { loadTagRows } from '../customers/tagTree.data'
import type { BankAccountListRow } from './bankAccountsList.types'
import {
  addBankTransactionCategory,
  countUnreconciled,
  createBankAccount,
  createInternalTransfer,
  deleteBankTransactionCategory,
  deleteBankDocument,
  loadAccountOptions,
  loadAccountStates,
  loadBankAccountsDetailed,
  loadOpenAccountsRaw,
  mapBankAccountRow,
  sumUnreconciledAccounts,
  loadBankDocuments,
  loadBankAccountSummary,
  loadBankAccountCard,
  loadBankStatements,
  loadChequeArea,
  loadBankStatsDay,
  loadBankStatsMonth,
  loadBankStatsType,
  loadBankBudget,
  loadBankEntries,
  loadBankEntryDetail,
  reconcileBankEntry,
  uploadBankDocument,
  linkBankDocument,
  loadBankEntryLedger,
  loadBankEntryLog,
  loadBankTransactionCategories,
  loadLoanList,
  updateBankTransactionCategory,
  type NewBankAccountBody,
} from './bankingFapi'
import type { BankAccountFormContext } from './bankAccountForm.types'
import {
  splitMdy,
  type BankEntryDetail,
  type BankEntryLog,
  type BankEntryLedger,
} from './bankEntry.data'
import type { BankBudget } from './bankBudget.types'
import type { BankTransactionCategoryList } from './bankTransactionCateg.types'

// bank-sidebar-list-ajax.php and loan-sidebar-list-ajax.php are the generic
// *-sidebar-list-ajax.php template (Users Groups/Tags use it too): a
// hardcoded length=25 page size and no permission check (any logged-in user
// can call them). categories/tag-sidebarlist-ajax.php is the generic tag
// list used for Users Tags, here with type_id=5 (Categorie::TYPE_ACCOUNT).

// Shared by BankAccountDetail.tsx and BankEntriesList.tsx to turn a
// formatted amount cell (e.g. "1,234.56") from bankentries_list_ajax.php
// back into a number for client-side aggregation.
export function parseAmount(cell: string): number {
  const n = parseFloat(cell.replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

// ── Bank Accounts dropdown (compta/bank/fapi/list.php): open accounts with their bank name; used to enrich the detail page's "Bank Name" field (a closed account
// does not appear), not as a list source.
export interface BankAccountDropdownRow {
  id: number
  label: string
  ref: string
  bank: string
}
export function useBankAccountsDropdown() {
  return useQuery({
    queryKey: ['banking', 'accounts', 'dropdown'],
    queryFn: async (): Promise<BankAccountDropdownRow[]> => {
      // compta/bank/fapi/list.php carries the bank name too (the old /api/bank_accounts.php is no longer read).
      return (await listBankAccounts()).map((a) => ({ id: a.id, label: a.label, ref: a.ref, bank: a.bank ?? '' }))
    },
    staleTime: 1000 * 30,
  })
}

// ── Bank Accounts (compta/bank/fapi/list.php) ───────────────────────────
export interface BankAccountRow {
  id: number
  // The account's short ref (classic Bank Details card prints this, e.g. Cash_Account).
  ref: string
  label: string
  accountNumber: string
  currencyCode: string
  balance: number
}
// compta/bank/fapi/list.php answers with every account and its balance in one JSON call (the classic bank-sidebar-list-ajax.php, which paged 25 at a time, is no longer read).
async function fetchBankAccountsFromApi(): Promise<BankAccountRow[]> {
  return (await listBankAccounts({ withBalance: true })).map((a) => ({
    id: a.id,
    ref: a.ref ?? '',
    label: a.label,
    accountNumber: a.number || a.account_number || '',
    currencyCode: a.currency,
    balance: Number(a.balance ?? 0),
  }))
}

export function useBankAccountsList() {
  return useQuery({
    queryKey: ['banking', 'accounts', 'list'],
    queryFn: fetchBankAccountsFromApi,
    staleTime: 1000 * 30,
  })
}

// The open accounts in their raw form (list.php?detail=1): one read for the Home dashboard's balances and its unreconciled total, and for the bank list.
const OPEN_ACCOUNTS = { queryKey: ['banking', 'accounts', 'detailed-raw', 'opened'] as const, queryFn: ({ signal }: { signal: AbortSignal }) => loadOpenAccountsRaw(signal), staleTime: 1000 * 30 }

// The accounts for the Home dashboard.
export function useBankAccountsFirstPage() {
  return useQuery({
    ...OPEN_ACCOUNTS,
    select: (rows): BankAccountRow[] => rows.map((a) => ({ id: a.id, ref: a.ref ?? '', label: a.label, accountNumber: a.number || a.account_number || '', currencyCode: a.currency, balance: Number(a.balance ?? 0) })),
  })
}

// compta/bank/fapi/list.php?detail=1 — the Bank Management Details table with every column (type, accounting account, journal,
// entries to reconcile, status, balance). Only open accounts unless asked (`status=closed|all`).
export type BankAccountStatusFilter = 'opened' | 'closed' | 'all'

export function useBankAccountsDetailedList(status: BankAccountStatusFilter) {
  // compta/bank/fapi/list.php?detail=1 carries every column of the management table (see bankingFapi.ts); the open accounts are the shared raw read.
  const open = useQuery({ ...OPEN_ACCOUNTS, select: (rows): BankAccountListRow[] => rows.map(mapBankAccountRow), enabled: status === 'opened' })
  const other = useQuery({
    queryKey: ['banking', 'accounts', 'detailed', status],
    queryFn: (): Promise<BankAccountListRow[]> => loadBankAccountsDetailed(status),
    staleTime: 1000 * 30,
    enabled: status !== 'opened',
  })
  return status === 'opened' ? open : other
}

// ── List Entries (bankentries_list_ajax.php) — real DataTables, actively
// wired into the live bankentries_list.php page, proper permission checks ──
export interface BankEntryRow {
  // Row position in the current page — stable enough for a React key, but
  // NOT the real database id. Use rowid (below) for anything that needs to
  // identify the actual bank line (a route, a lookup).
  id: number
  // Real llx_bank.rowid, parsed off the Ref cell's own
  // compta/bank/line.php?rowid= link (see parseRefCell) — this is what
  // BankEntryDetail.tsx's route is keyed on.
  rowid: number
  refLabel: string
  description: string
  dateOps: string
  dateValue: string
  paymentType: string
  checkNum: string
  thirdParty: string
  // Real societe.rowid, parsed directly off the cell's own
  // societe/card.php?socid= link (see parseThirdPartyCell) — undefined when
  // the row has no third party or links to something other than a company
  // (e.g. an internal user for a salary/social-charge line).
  thirdPartySocid?: number
  // The cell's own trailing <small> subtitle (e.g. "Voxforem Technologies"
  // under a contact named "customer1") — the contact's parent company
  // affiliation. Undefined when the cell has none.
  thirdPartyCompany?: string
  bankAccount: string
  // Real llx_bank_account.rowid, parsed off the Bank Account cell's own
  // compta/bank/card.php?id= link (see parseAccountCell) — replaces the
  // previous name-matching workaround in BankEntriesList.tsx's findAccountId.
  bankAccountId?: number
  debit: string
  credit: string
  runningBalance: string
  accountStatement: string
  conciliated: boolean
}

export interface BankEntriesFilters {
  search?: string
  dateOpsFrom?: string
  dateOpsTo?: string
  dateValueFrom?: string
  dateValueTo?: string
  unreconciledOnly?: boolean
}
export function useBankEntriesList(accountId: number | undefined, page: number, length: number, filters?: BankEntriesFilters, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['banking', 'entries', 'fapi', accountId, page, length, filters ?? null],
    // compta/bank/fapi/entries.php: the lines newest first with their running balance, filtered by account, operation / value date, text and state
    queryFn: (): Promise<{ rows: BankEntryRow[]; total: number; filtered: number }> => loadBankEntries(accountId, page, length, filters),
  })
}

// ── Entries To Reconcile count — reuses bankentries_list_ajax.php's real,
// confirmed `search_conciliated` filter param (read directly in that file's
// PHP source: `if ($search_conciliated !== '' ...) $sqlWhere .= " AND
// b.rappro = ".((int) $search_conciliated);`). This is the exact same
// unreconciled-row count (b.rappro=0, scoped to one account) that
// Account::load_board()'s `nbtodo` computes for the real list.php page's
// orange "to reconcile" badge — fetched here with length=1 just to read
// `recordsFiltered` cheaply, no row data needed. The real page's second,
// red-triangle "late" sub-count (`nbtodolate`) additionally depends on a
// server config value (bank->rappro->warning_delay) that no JSON endpoint
// exposes, so it is not reproduced. Likewise, the real page suppresses this
// badge entirely for cash / non-reconcilable / closed accounts based on the
// account's `courant`/`rappro`/`clos` fields — none of which any confirmed
// JSON endpoint returns either — so this hook always returns the raw count
// for every account rather than replicating that per-type suppression.
// Total of unreconciled bank lines across ALL accounts in one request: the same
// list endpoint without `search_account` counts every account, so the Home
// dashboard needs no per-account request.
export function useUnreconciledEntriesTotal() {
  return useQuery({ ...OPEN_ACCOUNTS, select: (rows) => sumUnreconciledAccounts(rows) })
}

export function useReconcileCounts(accountIds: number[]) {
  return useQueries({
    queries: accountIds.map((id) => ({
      queryKey: ['banking', 'accounts', 'reconcile-count', 'fapi', id],
      queryFn: () => countUnreconciled(id),
      staleTime: 1000 * 30,
    })),
  })
}

// ── Categories (categories/fapi/list.php?type=account, tag type 5) — the generic llx_categorie tree, here for Categorie::TYPE_ACCOUNT. The tags carry no
// creation date, so Created stays empty. ────────────────────────────
export interface BankAccountCategoryRow {
  id: number
  name: string
  color: string
  createdAt: string
}
export function useBankAccountCategoriesList() {
  return useQuery({
    queryKey: ['banking', 'categories', 'list'],
    queryFn: async (): Promise<BankAccountCategoryRow[]> => {
      return (await loadTagRows('account')).map((t) => ({ id: t.id, name: t.fullLabel, color: t.color, createdAt: '' })).sort((a, b) => a.name.localeCompare(b.name))
    },
    staleTime: 1000 * 30,
  })
}

// ── Loan List (loan/loan-sidebar-list-ajax.php) ──────────────────────────
export interface LoanRow {
  id: number
  label: string
  amountLabel: string
  statusLabel: string
}
export function useLoanList() {
  return useQuery({
    queryKey: ['banking', 'loans', 'list', 'fapi'],
    // loan/fapi/loans.php (the row shape is the document's own: no loans on newecuenta to capture)
    queryFn: (): Promise<LoanRow[]> => loadLoanList(),
    staleTime: 1000 * 30,
  })
}

// The "Checks Awaiting Deposit" count of the cheque deposits area (compta/paiement/fapi/cheque_deposits.php)
export function useChequeArea() {
  return useQuery({
    queryKey: ['banking', 'cheques', 'area'],
    queryFn: loadChequeArea,
    staleTime: 1000 * 30,
  })
}

// ── Account Statements, Graphics and Monthly Reporting (compta/bank/fapi/statements.php and stats.php)
export function useBankStatements(accountId: number | undefined) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'statements'],
    queryFn: () => loadBankStatements(accountId as number),
    enabled: accountId !== undefined,
  })
}

export function useBankStatsDay(accountId: number | undefined, year: number, month: number) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'stats', 'day', year, month],
    queryFn: () => loadBankStatsDay(accountId as number, year, month),
    enabled: accountId !== undefined,
  })
}

export function useBankStatsMonth(accountId: number | undefined, year: number) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'stats', 'month', year],
    queryFn: () => loadBankStatsMonth(accountId as number, year),
    enabled: accountId !== undefined,
  })
}

export function useBankStatsType(accountId: number | undefined) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'stats', 'type'],
    queryFn: () => loadBankStatsType(accountId as number),
    enabled: accountId !== undefined,
  })
}

// ── Linked Files: the attached files are listed and removed through compta/bank/fapi/documents.php
// The account card's Today / Overall boxes and Payment Types (entries.php summary) and its nine own fields (account.php?id=).
export function useBankAccountSummary(accountId: number | undefined) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'summary'],
    queryFn: () => loadBankAccountSummary(accountId as number),
    enabled: accountId !== undefined,
    staleTime: 1000 * 30,
  })
}

export function useBankAccountCard(accountId: number | undefined, currency: string) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'card'],
    queryFn: () => loadBankAccountCard(accountId as number, currency),
    enabled: accountId !== undefined,
    staleTime: 1000 * 60,
    retry: false,
  })
}

export function useBankDocuments(accountId: number | undefined) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'detail', accountId, 'documents'],
    queryFn: () => loadBankDocuments(accountId as number),
    enabled: accountId !== undefined,
  })
}

export function useDeleteBankDocument(accountId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (file: string) => deleteBankDocument(accountId as number, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['banking', 'accounts', 'detail', accountId, 'documents'] }),
  })
}

// Upload and link stay on compta/bank/document.php — real actions from
// core/actions_linkedfiles.inc.php, the exact same generic upload/link
// handler already confirmed and used for Project Documents
// (see projectDocuments.queries.ts): document.php includes it directly
// (confirmed by reading the source) with no CSRF check either. Field names
// are the same generic ones: Upload = sendit=1 + userfile=<File>; Link =
// linkit=1 + link=<url> + label=<label>. documents.php documents no upload
// or link body.
export function useUploadBankDocument(accountId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    // compta/bank/fapi/documents.php?action=upload (multipart userfile)
    mutationFn: (file: File) => uploadBankDocument(accountId as number, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['banking', 'accounts', 'detail', accountId, 'documents'] }),
  })
}

export function useLinkBankDocument(accountId: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    // compta/bank/fapi/documents.php?action=link ({url, label})
    mutationFn: (input: { url: string; label: string }) => linkBankDocument(accountId as number, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['banking', 'accounts', 'detail', accountId, 'documents'] }),
  })
}

// ── New Financial Account (compta/bank/fapi/account.php): the form options (GET) and the create (POST ?action=create)
export function useBankAccountFormOptions() {
  return useQuery({
    queryKey: ['banking', 'accounts', 'createFormOptions', 'fapi'],
    queryFn: (): Promise<BankAccountFormContext> => loadAccountOptions(),
    staleTime: 1000 * 60 * 10,
  })
}

// The State/Province choices follow the chosen Account country, as on the classic form (form_options&country_id=, round 20).
export function useBankAccountStates(countryId: string) {
  return useQuery({
    queryKey: ['banking', 'accounts', 'createFormOptions', 'states', countryId],
    queryFn: () => loadAccountStates(countryId),
    enabled: !!countryId,
    staleTime: 1000 * 60 * 10,
  })
}

export type NewBankAccountInput = NewBankAccountBody

// Resolves with the new account's id when the answer carries one (it is not documented), else undefined.
export function useCreateBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewBankAccountInput): Promise<number | undefined> => createBankAccount(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['banking', 'accounts'] })
    },
  })
}

// ── Bank Entry Detail (classic compta/bank/line.php?rowid=N): read from compta/bank/fapi/entry.php, saved through compta/bank/fapi/line.php. "Bank entry" (action=update) edits the
// transaction's own fields; "Reconciliation" (action=setreconcile) is a
// separate form further down the same page for the statement number /
// reconciled flag — see bankEntry.data.ts. Both POST back to this
// same URL and Dolibarr redirects (302, followed transparently by fetch)
// back to it on success, so the POST response is parsed the exact same way
// as the initial GET rather than issuing a third round-trip.
export function useBankEntryDetail(rowid: number | undefined) {
  return useQuery({
    queryKey: ['banking', 'entries', 'detail', rowid],
    queryFn: async (): Promise<BankEntryDetail> => {
      if (rowid === undefined) throw new Error('Missing bank entry id.')
      // compta/bank/fapi/entry.php (+ entry.php?tab=form_options for the payment type, account and tag lists)
      return loadBankEntryDetail(rowid)
    },
    enabled: rowid !== undefined,
  })
}

export interface UpdateBankEntryInput {
  accountId: string
  paymentType: string
  checkNum: string
  transmitter: string
  bankOfCheck: string
  dateOps: string // MM/DD/YYYY, matching the real form's own text field
  dateValue: string // MM/DD/YYYY
  label: string
  amount: string
  categoryIds: string[]
}

export function useUpdateBankEntry(rowid: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: UpdateBankEntryInput): Promise<BankEntryDetail> => {
      if (rowid === undefined) throw new Error('Missing bank entry id.')
      // POST compta/bank/fapi/line.php action=update (API #525, 4 Dec 2026), replacing the classic page's form and its token: the classic fields
      // (payment type, cheque number, bank, transmitter, and unless the line is reconciled the label, amount and dates; the account moves only
      // when the line is neither reconciled nor accounted; custcats replaces the tags), the same statements in one transaction; 422 before any
      // write (the cash-account rule, an unknown account or tag, a bad amount or date). The backend compared it with the classic page on whtest
      // (identical rows); not run on newecuenta.
      const iso = (mdy: string) => {
        const d = splitMdy(mdy)
        return d.year && d.month && d.day ? `${d.year}-${d.month.padStart(2, '0')}-${d.day.padStart(2, '0')}` : ''
      }
      await fapiPost('/compta/bank/fapi/line.php', {
        action: 'update',
        rowid,
        accountid: Number(input.accountId),
        value: input.paymentType,
        num_chq: input.checkNum,
        emetteur: input.transmitter,
        banque: input.bankOfCheck,
        dateo: iso(input.dateOps),
        datev: iso(input.dateValue),
        label: input.label,
        amount: input.amount,
        custcats: input.categoryIds.map(Number),
      })
      // the entry is read again from the fapi, not from the page the backend answered
      return loadBankEntryDetail(rowid)
    },
    onSuccess: (detail) => {
      queryClient.setQueryData(['banking', 'entries', 'detail', rowid], detail)
      queryClient.invalidateQueries({ queryKey: ['banking', 'entries'] })
      queryClient.invalidateQueries({ queryKey: OPEN_ACCOUNTS.queryKey })
    },
  })
}

// ── Log tab (compta/bank/info.php?rowid=N) and LedgerEntry tab
// (compta/bank/ledgerentry.php?rowid=N) — the other two tabs BankEntryDetail.tsx
// shows alongside "Bank entry" above. Both real, read-only, no JSON API.
// Only fetched while their tab is actually open (enabled), not eagerly with
// the main detail — neither is needed for the default "Bank entry" tab.
export function useBankEntryLog(rowid: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['banking', 'entries', 'log', rowid],
    queryFn: (): Promise<BankEntryLog> => loadBankEntryLog(rowid as number),
    enabled: enabled && rowid !== undefined,
  })
}

export function useBankEntryLedger(rowid: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['banking', 'entries', 'ledger', rowid],
    queryFn: (): Promise<BankEntryLedger> => loadBankEntryLedger(rowid as number),
    enabled: enabled && rowid !== undefined,
  })
}

export interface ReconcileBankEntryInput {
  statement: string
  reconciled: boolean
}

export function useReconcileBankEntry(rowid: number | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    // compta/bank/fapi/entry.php?action=reconcile with confirm:true (no classic token, no line.php)
    mutationFn: async (input: ReconcileBankEntryInput): Promise<BankEntryDetail> => {
      if (rowid === undefined) throw new Error('Missing bank entry id.')
      return reconcileBankEntry(rowid, input)
    },
    onSuccess: (detail) => {
      queryClient.setQueryData(['banking', 'entries', 'detail', rowid], detail)
      queryClient.invalidateQueries({ queryKey: ['banking', 'entries'] })
      queryClient.invalidateQueries({ queryKey: OPEN_ACCOUNTS.queryKey })
    },
  })
}

// ── Bank entries by categories (compta/bank/budget.php) — no JSON API, a
// plain read-only report, no filters/mutations needed.
export function useBankBudget() {
  return useQuery({
    queryKey: ['banking', 'budget'],
    queryFn: (): Promise<BankBudget> => loadBankBudget(),
  })
}

// ── Internal Transfer (compta/bank/transfer.php) — no JSON API, but a
// genuine classic form-POST create, same category as useCreateBankAccount
// above. The From/To account dropdowns reuse the already-confirmed-real
// useBankAccountsList() data instead of re-scraping transfer.php's own
// <select> (same account set, same real ids) — only the CSRF token is
// scraped, fetched fresh at submit time.
export interface NewInternalTransferInput {
  accountFromId: string
  accountToId: string
  date: string // yyyy-mm-dd, converted to Dolibarr's day/month/year triplet below
  label: string
  amount: string
  // Only meaningful (and only sent) when the two accounts have different
  // currencies — the real form hides this field entirely otherwise.
  amountTo?: string
}

export function useCreateInternalTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    // compta/bank/fapi/transfer.php?action=create: two bank lines and their cross-links in one transaction (422 / 404 / 409 come back as messages)
    mutationFn: (input: NewInternalTransferInput): Promise<void> => createInternalTransfer(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['banking', 'accounts'] })
      queryClient.invalidateQueries({ queryKey: ['banking', 'entries'] })
    },
  })
}

// ── Tags/Categories Of Transactions (compta/bank/categ.php) — manages
// llx_bank_categ, distinct from the account-level Categories page
// (categories/fapi/list.php?type=account — see useBankAccountCategoriesList above). No JSON API here, but
// a genuine classic form-POST list with real add/edit/delete — see
// bankTransactionCateg.types.ts.
export function useBankTransactionCategories() {
  return useQuery({
    queryKey: ['banking', 'transactionCategories'],
    queryFn: (): Promise<BankTransactionCategoryList> => loadBankTransactionCategories(),
  })
}

export function useAddBankTransactionCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (label: string): Promise<void> => {
      await addBankTransactionCategory(label)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['banking', 'transactionCategories'] }),
  })
}

export function useUpdateBankTransactionCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, label }: { id: number; label: string }): Promise<void> => {
      await updateBankTransactionCategory(id, label)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['banking', 'transactionCategories'] }),
  })
}

// The real page's own delete link is a plain GET (categ.php?categid=N&
// action=delete&token=...) — no confirmation step server-side, so the UI
// layer is what's responsible for confirming before calling this.
export function useDeleteBankTransactionCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number): Promise<void> => {
      await deleteBankTransactionCategory(id)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['banking', 'transactionCategories'] }),
  })
}
