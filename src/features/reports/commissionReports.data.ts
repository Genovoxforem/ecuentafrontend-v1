import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { ClassicOption, CommissionBlock, TablePage } from './receivablesClassic.data'

// Combined Commission Report and Combined Commission Detailed Report, read from compta/resultat/fapi/commissionreport.php and commission_det_report.php (built by the backend
// 25 Nov 2026; the classic pages compta/resultat/commissionreport.php and commission_det_report.php are no longer read). Checked live on newecuenta, 25 Nov 2026, GET only,
// for 1-30 Nov 2026 against the classic pages: one entity with Sales 40,935.00 / Expense 0.00 / Profit 40,935.00, the same 9 sales rows (ref, customer ref, amount) and the same
// totals; sel_pay=expense / sales and sel_entity=1 / 9999 give the same lists and totals as kind=expense / sales and entity=1 / 9999. Differences the page keeps as the endpoint
// answers them: the entity's own label is "Master entity" where the classic
// page prints the entity cell of a row and of the summary as "Master Entity". Not verified: an expense row (the live data has none), the `commission` block (empty live) and an
// entity filter with more than one entity (newecuenta has one).
// 30 Nov 2026: each row also carries `datetime` (the creation date and time the report filters on, "2026-11-10 13:19:15" for IN-V-26-0072, the value the classic page prints; all 9
// November rows have it, checked live), so the Date column prints it; `date` (date only) stays as the fallback for a server that does not send it yet.

interface FapiCommissionSummary {
  items: Array<{ entity_id: number; label: string; sales_amount: number; expense_amount: number; profit_amount: number }>
}

interface FapiCommissionDoc {
  entity: string
  ref: string
  ref_client: string | null
  date: string
  // the creation date and time (compta/resultat/fapi/commission_det_report.php since 30 Nov 2026)
  datetime?: string | null
  amount: number
}

interface FapiCommissionDetail {
  entities: Array<{ entity_id: number; label: string; expense_list: FapiCommissionDoc[]; expense_total: number; sales_list: FapiCommissionDoc[]; sales_total: number }>
  totals: { sales: number; expense: number; profit: number }
}

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// The classic report box asks for the period as two ISO dates here.
const periodParams = (start: string, end: string) => ({ date_from: start, date_to: end })

export async function loadCommission(start: string, end: string): Promise<TablePage> {
  const d = await fapiGet<FapiCommissionSummary>('/compta/resultat/fapi/commissionreport.php', periodParams(start, end))
  return {
    table: {
      headers: ['Entity', 'Sales Amount', 'Expense Amount', 'Profit Amount'],
      rows: d.items.map((e) => [e.label, money(e.sales_amount), money(e.expense_amount), money(e.profit_amount)]),
      links: d.items.map(() => [null, null, null, null]),
      footers: [],
    },
    options: {},
  }
}

export interface CommissionDetailPage {
  blocks: CommissionBlock[]
  entities: ClassicOption[]
}

// payment: '' (both lists), 'expense' or 'sales': the classic page prints only the chosen list, and the endpoint answers both with the other one empty.
export async function loadCommissionDetail(start: string, end: string, entity: string, payment: string): Promise<CommissionDetailPage> {
  const d = await fapiGet<FapiCommissionDetail>('/compta/resultat/fapi/commission_det_report.php', { ...periodParams(start, end), entity: entity || undefined, kind: payment || undefined })
  const header: CommissionBlock = { kind: 'header', cells: ['Entity', 'Invoice Ref', 'Date', 'Amount'] }
  const docRow = (r: FapiCommissionDoc): CommissionBlock => ({ kind: 'row', cells: [r.entity, r.ref_client ? `${r.ref} (${r.ref_client})` : r.ref, r.datetime || r.date, money(r.amount)] })
  const blocks: CommissionBlock[] = [{ kind: 'title', text: 'Detailed COMBINED COMMISION REPORT' }]
  for (const e of d.entities) {
    blocks.push({ kind: 'title', text: e.label })
    if (payment !== 'sales') blocks.push({ kind: 'section', text: 'Expense List' }, header, ...e.expense_list.map(docRow), { kind: 'total', cells: ['Total Expense', e.label, '', money(e.expense_total)] })
    if (payment !== 'expense') blocks.push({ kind: 'section', text: 'Sales List' }, header, ...e.sales_list.map(docRow), { kind: 'total', cells: ['Total Sales', e.label, '', money(e.sales_total)] })
  }
  blocks.push({ kind: 'section', text: 'Combined Commision Report' }, { kind: 'grand', cells: ['Total', `Sales : ${money(d.totals.sales)}`, `Expense : ${money(d.totals.expense)}`, `Profit : ${money(d.totals.profit)}`] })
  return { blocks, entities: d.entities.map((e) => ({ value: String(e.entity_id), label: e.label })) }
}

export function useCommission(start: string, end: string) {
  return useQuery({
    queryKey: ['reports', 'commission', 'summary', start, end],
    queryFn: () => loadCommission(start, end),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

export function useCommissionDetail(start: string, end: string, entity: string, payment: string) {
  return useQuery({
    queryKey: ['reports', 'commission', 'detail', start, end, entity, payment],
    queryFn: () => loadCommissionDetail(start, end, entity, payment),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  })
}

// The two payment types of the classic select (sel_pay).
export const COMMISSION_PAYMENT_TYPES: ClassicOption[] = [
  { value: 'expense', label: 'Expense' },
  { value: 'sales', label: 'Sales' },
]
