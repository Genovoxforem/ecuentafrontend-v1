import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'

// "Year End Summary" of the Reports Center: custom/reports/fapi/yearend_report.php?year= (fapi round 17, 19 Dec 2026; read on newecuenta 21 Dec 2026 and
// compared with the live custom/reports/yearend_report.php for 2026). Answer: {year, period{start,end}, currency, open_year, kpis{sales, sales_ttc,
// sales_count, purchases, purchases_ttc, purchases_count, expenses, expenses_count, gross_profit, gross_margin_pct, net_profit, net_margin_pct, collected,
// collected_pct}, monthly[{month, label, sales, purchases, expenses, net_profit, gl_income, gl_purchases, gl_expenses}], top_customers[{id, name, amount,
// share_pct}], top_vendors[...], profit_loss{income[], total_income, purchases[], total_purchases, gross_profit, expenses[], total_expenses, net_profit},
// balance_sheet{as_at, assets[], total_assets, liabilities[], total_liabilities, equity[], total_equity, retained_earnings, total_liabilities_equity,
// unbalanced}, gl_months_active[], warnings[], basis}. The answer carries no company name, so the title is "Year End Summary <year>".
export interface YearEndLine {
  account: string
  label: string
  amount: number
}
export interface YearEndParty {
  name: string
  amount: number
  share: number
}
export interface YearEndMonth {
  label: string
  sales: number
  purchases: number
  expenses: number
  netProfit: number
}
export interface YearEndSummary {
  year: number
  start: string
  end: string
  currency: string
  warnings: string[]
  kpis: { sales: number; purchases: number; expenses: number; grossProfit: number; netProfit: number; netMarginPct: number; collected: number }
  monthly: YearEndMonth[]
  topCustomers: YearEndParty[]
  topVendors: YearEndParty[]
  profitLoss: { income: YearEndLine[]; totalIncome: number; purchases: YearEndLine[]; totalPurchases: number; grossProfit: number; expenses: YearEndLine[]; totalExpenses: number; netProfit: number }
  balanceSheet: { asAt: string; assets: YearEndLine[]; totalAssets: number; liabilities: YearEndLine[]; totalLiabilities: number; equity: YearEndLine[]; retainedEarnings: number; totalLiabilitiesEquity: number; unbalanced: number }
  basis: string
}

const n = (v: unknown) => Number(v) || 0
const line = (l: any): YearEndLine => ({ account: String(l.account ?? ''), label: String(l.label ?? ''), amount: n(l.amount) })
const party = (p: any): YearEndParty => ({ name: String(p.name ?? ''), amount: n(p.amount), share: n(p.share_pct) })

export function mapYearEnd(d: any): YearEndSummary {
  const k = d.kpis ?? {}
  const pl = d.profit_loss ?? {}
  const bs = d.balance_sheet ?? {}
  return {
    year: n(d.year),
    start: String(d.period?.start ?? ''),
    end: String(d.period?.end ?? ''),
    currency: String(d.currency ?? ''),
    warnings: (d.warnings ?? []).map(String),
    kpis: { sales: n(k.sales), purchases: n(k.purchases), expenses: n(k.expenses), grossProfit: n(k.gross_profit), netProfit: n(k.net_profit), netMarginPct: n(k.net_margin_pct), collected: n(k.collected) },
    monthly: (d.monthly ?? []).map((m: any) => ({ label: String(m.label ?? ''), sales: n(m.sales), purchases: n(m.purchases), expenses: n(m.expenses), netProfit: n(m.net_profit) })),
    topCustomers: (d.top_customers ?? []).map(party),
    topVendors: (d.top_vendors ?? []).map(party),
    profitLoss: { income: (pl.income ?? []).map(line), totalIncome: n(pl.total_income), purchases: (pl.purchases ?? []).map(line), totalPurchases: n(pl.total_purchases), grossProfit: n(pl.gross_profit), expenses: (pl.expenses ?? []).map(line), totalExpenses: n(pl.total_expenses), netProfit: n(pl.net_profit) },
    balanceSheet: { asAt: String(bs.as_at ?? ''), assets: (bs.assets ?? []).map(line), totalAssets: n(bs.total_assets), liabilities: (bs.liabilities ?? []).map(line), totalLiabilities: n(bs.total_liabilities), equity: (bs.equity ?? []).map(line), retainedEarnings: n(bs.retained_earnings), totalLiabilitiesEquity: n(bs.total_liabilities_equity), unbalanced: n(bs.unbalanced) },
    basis: String(d.basis ?? ''),
  }
}

export const useYearEndSummary = (year: number) =>
  useQuery({
    queryKey: ['reports', 'yearEnd', year],
    queryFn: async () => mapYearEnd(await fapiGet<unknown>('/custom/reports/fapi/yearend_report.php', { year })),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60,
  })
