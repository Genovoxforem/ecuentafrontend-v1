import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// The redesigned live "Income and expenses" page (compta/resultat/index.php + js/resultat-index.js, newecuenta 29 Dec 2026). Live reads
// reportsapi/resultat_index.php, which needs the classic session (the API key gets the login page, checked 29 Dec 2026). The app reads the key
// API compta/resultat/fapi/reporting_area.php?year=&modecompta=, which answers four fiscal years ending `year`, month by month
// ({years, fiscal_month_start, months [{month, month_label, values [{year, expense, income}]}], totals, results}), and keeps the months of the
// chosen period here. Not available on that API: the Customer / supplier filter (live socid) and the server-side Excel / PDF.

export type IeBasis = 'CREANCES-DETTES' | 'RECETTES-DEPENSES' | 'BOOKKEEPING'
// live modes and their labels
export const IE_BASES: Array<{ value: IeBasis; label: string }> = [
  { value: 'CREANCES-DETTES', label: 'Invoices' },
  { value: 'RECETTES-DEPENSES', label: 'Payments' },
  { value: 'BOOKKEEPING', label: 'Ledger' },
]
// live C.notes / C.warn_unreliable
export const IE_NOTES: Record<IeBasis, string> = {
  'CREANCES-DETTES':
    '- Amounts shown are with all taxes included - It includes outstanding invoices, expenses, VAT, donations whether they are paid or not. Is also includes paid salaries. - It is based on the billing date of invoices and on the due date for expenses or tax payments. For salaries defined with Salary module, the value date of payment is used. - Down payment invoices are included',
  'RECETTES-DEPENSES':
    '- Amounts shown are with all taxes included - It includes the real payments made on invoices, expenses, VAT and salaries.  - It is based on the payment dates of the invoices, expenses, VAT and salaries. The donation date for donation.',
  BOOKKEEPING: 'It includes record in your Ledger with accounting accounts that has the group "EXPENSE" or "INCOME"',
}
export const IE_WARN_UNRELIABLE =
  'Warning, this report is not based on the Ledger, so does not contains transaction modified manually in the Ledger. If your journalization is up to date, the bookkeeping view is more accurate.'

interface Raw {
  years: number[]
  fiscal_month_start?: number
  months: Array<{ month: number; month_label: string; values: Array<{ year: number; expense: number; income: number }> }>
}

export interface IeCell {
  fy: number // fiscal year (its start year)
  month: number // 1-12
  year: number // calendar year of the month
  expense: number
  income: number
}
export interface IeData {
  fiscalMonthStart: number
  cells: IeCell[]
}

export function mapIncomeExpenses(d: Raw): IeData {
  const fm = d.fiscal_month_start || 1
  const cells: IeCell[] = []
  for (const m of d.months ?? [])
    for (const v of m.values ?? []) cells.push({ fy: v.year, month: m.month, year: m.month >= fm ? v.year : v.year + 1, expense: Number(v.expense) || 0, income: Number(v.income) || 0 })
  return { fiscalMonthStart: fm, cells }
}

// The four fiscal years ending with the fiscal year of `to` (the API's `year`).
export function useIncomeExpenses(lastFy: number, basis: IeBasis) {
  return useQuery({
    queryKey: ['generalLedger', 'incomeExpenses', lastFy, basis],
    queryFn: async ({ signal }) => mapIncomeExpenses(await fapiGet<Raw>('/compta/resultat/fapi/reporting_area.php', { year: lastFy, modecompta: basis }, signal)),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60,
  })
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// live presetRange()
export type IePreset = 'fy4' | 'fy' | 'lastfy' | 'ytd' | '12m' | 'q' | 'lastq' | 'custom'
export const IE_PRESETS: Array<{ value: IePreset; label: string }> = [
  { value: 'fy4', label: 'Last 4 fiscal years' },
  { value: 'fy', label: 'This fiscal year' },
  { value: 'lastfy', label: 'Last fiscal year' },
  { value: 'ytd', label: 'This year to date' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'q', label: 'This quarter' },
  { value: 'lastq', label: 'Last quarter' },
  { value: 'custom', label: 'Custom dates' },
]
export function presetRange(p: IePreset, fiscalMonthStart: number, now = new Date()): [string, string] | null {
  const fm = fiscalMonthStart - 1
  const y = now.getFullYear()
  const m = now.getMonth()
  const fyStart = m >= fm ? y : y - 1
  let s: Date
  let e: Date
  switch (p) {
    case 'fy':
      s = new Date(fyStart, fm, 1)
      e = new Date(fyStart + 1, fm, 0)
      break
    case 'lastfy':
      s = new Date(fyStart - 1, fm, 1)
      e = new Date(fyStart, fm, 0)
      break
    case 'ytd':
      s = new Date(y, 0, 1)
      e = now
      break
    case '12m':
      s = new Date(y, m - 11, 1)
      e = new Date(y, m + 1, 0)
      break
    case 'q': {
      const q = Math.floor(m / 3)
      s = new Date(y, q * 3, 1)
      e = new Date(y, q * 3 + 3, 0)
      break
    }
    case 'lastq': {
      const lq = Math.floor(m / 3) - 1
      s = new Date(y, lq * 3, 1)
      e = new Date(y, lq * 3 + 3, 0)
      break
    }
    case 'fy4':
      s = new Date(fyStart - 3, fm, 1)
      e = new Date(fyStart + 1, fm, 0)
      break
    default:
      return null
  }
  return [iso(s), iso(e)]
}

// The fiscal year (start year) a date falls in.
export function fiscalYearOf(isoDate: string, fiscalMonthStart: number): number {
  const [y, m] = isoDate.split('-').map(Number)
  return m >= fiscalMonthStart ? y : y - 1
}
