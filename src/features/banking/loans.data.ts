import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import { formatMoney } from '../../utils/format'

// Loans (Dolibarr's loan module, not Payroll's employee loan), from loan/fapi/loans.php (GET, key header): `items, total, page, limit, pages, totals, status_labels,
// filters {search, paid, date_from, date_to, sort, direction}`. A loan item is documented with id, ref, label, capital and status_label. The live list's other
// columns (Third Party, Receipt, Project, Start date, Valid Date) are NOT verified: newecuenta has no loan, so each reads the name its column suggests and shows
// blank when the item has no such field (never a made-up value). Verify with the first real loan.
type RawLoan = Record<string, unknown>
interface FapiLoanPage {
  items: RawLoan[]
  total: number
  page: number
  pages: number
}

export interface LoanListRow {
  ref: string
  label: string
  thirdParty: string
  receipt: string
  project: string
  principal: string
  start: string
  valid: string
  status: string
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const pick = (o: RawLoan, names: string[]) => text(names.map((n) => o[n]).find((v) => v !== undefined && v !== null && v !== ''))

export const mapLoanRow = (o: RawLoan): LoanListRow => ({
  ref: pick(o, ['ref']),
  label: pick(o, ['label']),
  thirdParty: pick(o, ['third_party', 'thirdparty', 'third_party_name']),
  receipt: pick(o, ['receipt', 'paid_capital']),
  project: pick(o, ['project', 'project_ref']),
  principal: typeof o.capital === 'number' ? formatMoney(o.capital) : pick(o, ['capital']),
  start: pick(o, ['date_start', 'datestart', 'start_date']),
  valid: pick(o, ['date_end', 'dateend', 'end_date', 'valid_date']),
  status: pick(o, ['status_label', 'status']),
})

export function useLoanRows(f: { page: number; limit: number; search: string }) {
  return useQuery({
    queryKey: ['banking', 'loans', f],
    queryFn: async () => {
      const d = await fapiGet<FapiLoanPage>('/loan/fapi/loans.php', { page: f.page, limit: f.limit, ...(f.search ? { search: f.search } : {}) })
      return { rows: d.items.map(mapLoanRow), total: Number(d.total) || 0, page: Number(d.page) || 1, pages: Number(d.pages) || 1 }
    },
    placeholderData: keepPreviousData,
    staleTime: 1000 * 30,
    retry: false,
  })
}
