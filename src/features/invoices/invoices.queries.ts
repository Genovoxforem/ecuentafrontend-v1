import { loadUserDirectory } from '../users/userDirectory.data'
import { useQuery } from '@tanstack/react-query'
import { loadRemainingPages } from '../../api/paging'
import { fetchCreditNoteLinks, fetchInvoiceFormSettings, fetchInvoices, type InvoiceListParams, type InvoiceRow as FapiInvoiceRow } from '../../api/invoices'
import { fapiInvoiceToRow, type InvoiceListLookups } from './invoiceListMapper'

export interface InvoiceRow {
  id: number
  invoiceType: number
  invoiceStatus: number
  ref: string
  invoiceNo: string
  invoiceDate: string
  // The classic screen's own display strings for the date cell (MM/dd/yyyy) and
  // its "Due:" line — invoiceDate above stays ISO so rows sort/compare as text.
  invoiceDateLabel: string
  dueDate: string
  thirdParty: string
  socid: number | null
  // Avatar background colour the classic list gives this third party.
  thirdPartyColor: string
  city: string
  paymentType: string
  amountInclTax: number
  // The "HT: … | VAT: …" line under the total, as the classic screen prints it.
  amountHt: string
  // total_ht as a number (the statistics page sums it: its amounts are net of tax)
  totalHt: number
  vatAmount: string
  author: string
  authorId: number | null
  authorPhoto: string
  status: string
  paid: boolean
  balanceDue: number
  paymentTerms: string
  zraMessage: string
  zraCanRetry: boolean
  // The status badge's own wording (Draft / Not paid / Started / Paid / …) and
  // the currency line printed under it; status above is the normalised value
  // the rest of the app branches on.
  statusLabel: string
  currency: string
  zraStatus: string
  zraUploadError: string | null
  // ZRA verification link behind the QR icon (only on uploaded invoices).
  zraQrUrl: string
  canRecordPayment: boolean
  // Dolibarr fk_statut (0=draft, 1=validated/unpaid, 2=paid, 3=abandoned),
  // derived from the row's status badge — kept alongside the friendly status
  // so pages that need the exact code (Abandoned Invoices) don't have to
  // reverse-engineer it from the label.
  rawStatut: number
  // The live list's chips under the Ref (credit_notes.php corrects_invoice): on a credit note the invoice it corrects ("↩ IN-…"), on an invoice
  // the credit notes booked on it ("CN CR-…"). Empty when credit_notes.php does not answer.
  creditOf: { id: number; ref: string } | null
  creditNotes: Array<{ id: number; ref: string }>
}

export interface InvoicesSummary {
  clients: number
  invoices: number
  zraSignedStandardInvoices: number
  paidAmount: number
  unpaidAmount: number
  rows: InvoiceRow[]
}

// compta/facture/fapi/list.php — the JSON list of sales invoices (the classic
// screen's own source, compta/facture/invoice_ajax_list.php, returns every cell
// as HTML). Every field is mapped onto the row the screens render by
// invoiceListMapper.ts.
//
// Credit notes come with the invoices in one list (`type=all`, since 11 Nov 2026): the default list leaves them
// out, while the classic list shows them with the other invoices.
// The first page carries the page count; the rest load a few at a time, in page order.
async function fetchEveryInvoice(params: InvoiceListParams, signal?: AbortSignal): Promise<FapiInvoiceRow[]> {
  const first = await fetchInvoices({ ...params, page: 1, limit: 1000 }, signal)
  if (first.items.length === 0) return first.items
  const rest = await loadRemainingPages(first.pagination.pages, async (page) => (await fetchInvoices({ ...params, page, limit: 1000 }, signal)).items)
  return first.items.concat(...rest)
}

// Payment-type names and user ids/photos are not in the invoice rows. A lookup
// that fails only blanks that column (payment type) or the author's link and
// photo — it never fails the list.
async function fetchListLookups(): Promise<InvoiceListLookups> {
  const [modes, users] = await Promise.allSettled([
    fetchInvoiceFormSettings(),
    loadUserDirectory().then((items) => ({ items })),
  ])
  const paymentModes = new Map<number, string>()
  if (modes.status === 'fulfilled') for (const m of modes.value.mode_options) paymentModes.set(m.id, m.label)
  const userMap = new Map<string, { id: number; photo: string }>()
  if (users.status === 'fulfilled') for (const u of users.value.items ?? []) userMap.set(String(u.login).toLowerCase(), { id: u.id, photo: u.photo ?? '' })
  return { paymentModes, users: userMap }
}

// One request fetches every row ("fetch once, page/filter client-side", same
// convention as ThirdPartyList.tsx). Client count is derived from the distinct
// third parties; Paid / Unpaid are the sums of the paid rows and the
// validated-but-owing rows. The Sales Invoices list counts its own cards from `rows` (invoiceListFilters.ts).
export async function fetchInvoicesSummary(signal?: AbortSignal): Promise<InvoicesSummary> {
  const [everyInvoice, lookups, links] = await Promise.all([
    fetchEveryInvoice({ type: 'all' }, signal),
    fetchListLookups(),
    // a failed read only leaves the chips out
    fetchCreditNoteLinks(signal).catch(() => []),
  ])
  const creditOf = new Map(links.map((l) => [l.id, { id: l.correctsId, ref: l.correctsRef }]))
  const creditNotes = new Map<number, Array<{ id: number; ref: string }>>()
  for (const l of links) creditNotes.set(l.correctsId, [...(creditNotes.get(l.correctsId) ?? []), { id: l.id, ref: l.ref }])
  const rows = everyInvoice
    .map((item) => ({ ...fapiInvoiceToRow(item, lookups), creditOf: creditOf.get(Number(item.id)) ?? null, creditNotes: creditNotes.get(Number(item.id)) ?? [] }))
    .sort((a, b) => (a.invoiceDate === b.invoiceDate ? b.id - a.id : a.invoiceDate < b.invoiceDate ? 1 : -1))
  const sum = (status: string) => rows.filter((r) => r.status === status).reduce((total, r) => total + r.amountInclTax, 0)
  return {
    clients: new Set(rows.map((r) => r.socid ?? r.thirdParty).filter(Boolean)).size,
    invoices: rows.length,
    zraSignedStandardInvoices: countZraSignedStandardInvoices(everyInvoice),
    paidAmount: sum('Paid'),
    unpaidAmount: sum('Unpaid'),
    rows,
  }
}

export function countZraSignedStandardInvoices(items: Pick<FapiInvoiceRow, 'type' | 'zra_upload_error'>[]): number {
  return items.filter((item) => item.type === 0 && item.zra_upload_error === '000').length
}

export function useInvoicesSummary(enabled = true) {
  return useQuery({ queryKey: ['invoices', 'summary'], queryFn: ({ signal }) => fetchInvoicesSummary(signal), staleTime: 1000 * 60, enabled })
}
