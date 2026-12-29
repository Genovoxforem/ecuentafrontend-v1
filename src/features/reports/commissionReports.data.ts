import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ClassicOption } from './receivablesClassic.data'

// Combined Commission Report and Combined Commission Detailed Report, read from compta/resultat/fapi/commissionreport.php and commission_det_report.php (built by the backend
// 25 Nov 2026; the classic pages compta/resultat/commissionreport.php and commission_det_report.php are no longer read). Checked live on newecuenta, 25 Nov 2026, GET only,
// for 1-30 Nov 2026 against the classic pages: one entity with Sales 40,935.00 / Expense 0.00 / Profit 40,935.00, the same 9 sales rows (ref, customer ref, amount) and the same
// totals; sel_pay=expense / sales and sel_entity=1 / 9999 give the same lists and totals as kind=expense / sales and entity=1 / 9999. Differences the page keeps as the endpoint
// answers them: the entity's own label is "Master entity" where the classic
// page prints the entity cell of a row and of the summary as "Master Entity". Not verified: an expense row (the live data has none), the `commission` block (empty live) and an
// entity filter with more than one entity (newecuenta has one).
// 30 Nov 2026: each row also carries `datetime` (the creation date and time the report filters on, "2026-11-10 13:19:15" for IN-V-26-0072, the value the classic page prints; all 9
// November rows have it, checked live), so the Date column prints it; `date` (date only) stays as the fallback for a server that does not send it yet.

interface FapiCommissionDoc {
  entity: string
  ref: string
  ref_client: string | null
  date: string
  // the creation date and time (compta/resultat/fapi/commission_det_report.php since 30 Nov 2026)
  datetime?: string | null
  amount: number
  // round 20 (BUG-245, read on newecuenta 28 Dec 2026): the document type ("Sales invoice", "Supplier invoice"), the ref as live prints it
  // ("SI2612-0001 (544)") and the customer / supplier / user of the document (party)
  doc_type?: string
  ref_label?: string
  party?: string | null
}

interface FapiCommissionDetail {
  entities: Array<{ entity_id: number; label: string; expense_list: FapiCommissionDoc[]; expense_total: number; sales_list: FapiCommissionDoc[]; sales_total: number }>
  totals: { sales: number; expense: number; profit: number }
}

// The classic report box asks for the period as two ISO dates here.
const periodParams = (start: string, end: string) => ({ date_from: start, date_to: end })

// The two payment types of the classic select (sel_pay).
export const COMMISSION_PAYMENT_TYPES: ClassicOption[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'sales', label: 'Sales' },
]

// ---- 16 Dec 2026: the redesigned live pages (cards, entity rows that open their documents, one list of documents with Type / Sales / Expense) ----------------
// Both endpoints are read as they answer. Since round 20 each document carries its type and its customer / supplier / user, which the detail list
// prints as live ("Customer / supplier / user" after Invoice ref). Not in the JSON: a commission rate (commission: [] on newecuenta).

export interface CommissionDoc {
  entityId: number
  entity: string
  kind: 'sales' | 'expense'
  ref: string
  refClient: string
  // the ref as live prints it, "IN-V-26-0093" or "SI2612-0001 (544)"; '' when the server sends none
  refLabel: string
  docType: string
  party: string
  date: string
  amount: number
}

export interface CommissionEntityRow {
  entityId: number
  label: string
  documents: number
  sales: number
  expense: number
  profit: number
  docs: CommissionDoc[]
}

export interface CommissionOverview {
  entities: CommissionEntityRow[]
  docs: CommissionDoc[]
  totals: { sales: number; expense: number; profit: number }
  salesCount: number
  expenseCount: number
  commission: unknown[]
  currency: string
}

interface FapiCommissionDetailFull extends FapiCommissionDetail {
  commission?: unknown[]
  currency?: string
}

export async function loadCommissionOverview(start: string, end: string, entity = '', kind = ''): Promise<CommissionOverview> {
  const d = await fapiGet<FapiCommissionDetailFull>('/compta/resultat/fapi/commission_det_report.php', { ...periodParams(start, end), entity: entity || undefined, kind: kind || undefined })
  const toDoc = (e: { entity_id: number; label: string }, k: 'sales' | 'expense') => (r: FapiCommissionDoc): CommissionDoc => ({
    entityId: e.entity_id,
    entity: e.label,
    kind: k,
    ref: r.ref,
    refClient: r.ref_client ?? '',
    refLabel: r.ref_label ?? '',
    docType: r.doc_type ?? '',
    party: r.party ?? '',
    date: r.datetime || r.date,
    amount: Number(r.amount) || 0,
  })
  const entities = d.entities.map((e) => {
    const docs = [...e.sales_list.map(toDoc(e, 'sales')), ...e.expense_list.map(toDoc(e, 'expense'))].sort((a, b) => a.date.localeCompare(b.date))
    const sales = Number(e.sales_total) || 0
    const expense = Number(e.expense_total) || 0
    return { entityId: e.entity_id, label: e.label, documents: docs.length, sales, expense, profit: sales - expense, docs }
  })
  const docs = entities.flatMap((e) => e.docs).sort((a, b) => a.date.localeCompare(b.date))
  return {
    entities,
    docs,
    totals: { sales: Number(d.totals.sales) || 0, expense: Number(d.totals.expense) || 0, profit: Number(d.totals.profit) || 0 },
    salesCount: docs.filter((x) => x.kind === 'sales').length,
    expenseCount: docs.filter((x) => x.kind === 'expense').length,
    commission: d.commission ?? [],
    currency: d.currency ?? '',
  }
}

export function useCommissionOverview(start: string, end: string, entity = '', kind = '') {
  return useQuery({
    queryKey: ['reports', 'commission', 'overview', start, end, entity, kind],
    queryFn: () => loadCommissionOverview(start, end, entity, kind),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}
