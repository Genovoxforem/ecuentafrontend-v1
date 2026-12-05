import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { usDateFromIso } from '../../utils/dates'

// "New value credit note" table of one customer, built from JSON only (the classic page reads it from custom/zra/ajax/rebate_workspace.php, a session ajax):
//   invoices      compta/facture/fapi/list.php?socid=            standard invoices (type 0) that are not drafts (fk_statut >= 1), with total_ttc and zra_upload_error
//   credit notes  compta/facture/fapi/credit_notes.php?socid=    credited_ttc and the invoice each one corrects (corrects_invoice.id)
//   their ZRA     compta/facture/fapi/list.php?socid=&type=2     zra_upload_error of each credit note (credit_notes.php carries none)
//   value notes   custom/zra/fapi/rebate_list.php?socid=         the credit notes that are value credit notes (the others are goods-return credit notes)
//   offered       custom/zra/fapi/rebate_create.php?socid=       the invoices the JSON create call lists
// Rules, checked on newecuenta (18 Nov 2026) against the classic table row by row: customer 1 (Walking) 40 of 40 and customer 30 (PW Test Customer) 24 of 24
// invoices get the same Eligibility, the same Available To Credit and the same Previous Credits, except one amount: the value note CR-V-26-0001 is 2.50 in
// credit_notes.php (the document) while the classic page shows 2.45 (10% of the 24.50 invoice). This screen shows the document's 2.50.
//   Previous credit  = a credit note whose corrects_invoice is the invoice; a value credit note when rebate_list lists it, otherwise a goods-return credit
//                      note; "Applied" when its zra_upload_error is 000, otherwise "Not Accepted By ZRA"
//   Available        = invoice total minus every previous credit (accepted or not), never below 0
//   Eligibility      = Value Credit Note Already Linked (a value note exists) > No Uncredited Amount Remains (nothing left) > ZRA Acceptance And Receipt
//                      Required (zra_upload_error is not 000) > Available
export type Eligibility = 'Available' | 'Value Credit Note Already Linked' | 'No Uncredited Amount Remains' | 'ZRA Acceptance And Receipt Required'
export type CreditKind = 'Value Credit Note' | 'Goods-Return Credit Note'
export type CreditState = 'Applied' | 'Not Accepted By ZRA'

export interface InvoiceItem {
  id: number | string
  ref: string
  type?: number | string
  fk_statut?: number | string
  invoice_date?: string | null
  total_ttc?: number | string | null
  zra_upload_error?: string | number | null
}
export interface CreditNoteItem {
  id: number | string
  ref: string
  corrects_invoice?: { id?: number | string | null } | null
  credited_ttc?: number | string | null
}
export interface PreviousCredit {
  ref: string
  kind: CreditKind
  state: CreditState
  amount: number
}
export interface RebateInvoiceRow {
  id: string
  ref: string
  date: string
  total: number
  credits: PreviousCredit[]
  available: number
  eligibility: Eligibility
  // Available AND listed by rebate_create.php: the only invoices the JSON create call can take.
  selectable: boolean
}

const accepted = (v: unknown) => String(v) === '000'

export interface WorkspaceInput {
  invoices: InvoiceItem[]
  credits: CreditNoteItem[]
  creditZra: Record<string, string | number | null | undefined>
  valueCreditIds: Set<string>
  offeredIds: Set<string>
}

export function buildPreviousCredits(input: Pick<WorkspaceInput, 'credits' | 'creditZra' | 'valueCreditIds'>): Map<string, PreviousCredit[]> {
  const byInvoice = new Map<string, PreviousCredit[]>()
  for (const c of input.credits) {
    const invoiceId = c.corrects_invoice?.id
    if (invoiceId === undefined || invoiceId === null) continue
    const credit: PreviousCredit = {
      ref: c.ref,
      kind: input.valueCreditIds.has(String(c.id)) ? 'Value Credit Note' : 'Goods-Return Credit Note',
      state: accepted(input.creditZra[String(c.id)]) ? 'Applied' : 'Not Accepted By ZRA',
      amount: Number(c.credited_ttc ?? 0),
    }
    const list = byInvoice.get(String(invoiceId)) ?? []
    list.push(credit)
    byInvoice.set(String(invoiceId), list)
  }
  return byInvoice
}

export function buildRebateInvoiceRows(input: WorkspaceInput): RebateInvoiceRow[] {
  const credits = buildPreviousCredits(input)
  return input.invoices
    .filter((i) => Number(i.type ?? 0) === 0 && Number(i.fk_statut) >= 1)
    .map((i) => {
      const id = String(i.id)
      const previous = credits.get(id) ?? []
      const total = Number(i.total_ttc ?? 0)
      const available = Math.max(0, Math.round((total - previous.reduce((s, c) => s + c.amount, 0)) * 100) / 100)
      let eligibility: Eligibility
      if (previous.some((c) => c.kind === 'Value Credit Note')) eligibility = 'Value Credit Note Already Linked'
      else if (available <= 0.004) eligibility = 'No Uncredited Amount Remains'
      else if (!accepted(i.zra_upload_error)) eligibility = 'ZRA Acceptance And Receipt Required'
      else eligibility = 'Available'
      return { id, ref: i.ref, date: usDateFromIso(i.invoice_date), total, credits: previous, available, eligibility, selectable: eligibility === 'Available' && input.offeredIds.has(id) }
    })
}

// The goods-return credit notes ZRA accepted (the classic "Applied goods-return credits" card).
export function appliedGoodsReturnCount(input: Pick<WorkspaceInput, 'credits' | 'creditZra' | 'valueCreditIds'>): number {
  return input.credits.filter((c) => !input.valueCreditIds.has(String(c.id)) && accepted(input.creditZra[String(c.id)])).length
}

interface Page<T> {
  items?: T[]
  pagination?: { pages?: number }
}

async function allPages<T>(path: string, params: Record<string, string | number | undefined>): Promise<T[]> {
  const out: T[] = []
  for (let page = 1; page <= 30; page++) {
    const d = await fapiGet<Page<T>>(path, { ...params, limit: 100, page })
    out.push(...(d.items ?? []))
    if (page >= (d.pagination?.pages ?? 1)) break
  }
  return out
}

export interface RebateWorkspace {
  rows: RebateInvoiceRow[]
  availableCount: number
  appliedGoodsReturn: number
}

// valueCreditIds: the ids from rebate_list (useCustomerRebates); offeredIds: the ids rebate_create.php lists (useRebateCreateForm).
export function useRebateWorkspace(socid: string, valueCreditIds: Set<string>, offeredIds: Set<string>, ready: boolean) {
  return useQuery({
    queryKey: ['zra', 'rebates', 'workspace', socid],
    enabled: socid !== '' && ready,
    staleTime: 0,
    queryFn: async () => {
      const [invoices, credits, creditList] = await Promise.all([
        allPages<InvoiceItem>('/compta/facture/fapi/list.php', { socid, sort: 'date', direction: 'desc' }),
        allPages<CreditNoteItem>('/compta/facture/fapi/credit_notes.php', { socid }),
        allPages<{ id: number | string; zra_upload_error?: string | number | null }>('/compta/facture/fapi/list.php', { socid, type: 2 }),
      ])
      return { invoices, credits, creditZra: Object.fromEntries(creditList.map((c) => [String(c.id), c.zra_upload_error])) }
    },
    select: (raw): RebateWorkspace => {
      const input: WorkspaceInput = { ...raw, valueCreditIds, offeredIds }
      const rows = buildRebateInvoiceRows(input)
      return { rows, availableCount: rows.filter((r) => r.eligibility === 'Available').length, appliedGoodsReturn: appliedGoodsReturnCount(input) }
    },
  })
}
