import { useQuery } from '@tanstack/react-query'
import { fapiGet } from '../../api/fapiEnvelope'
import type { BankAccountRow } from '../banking/banking.queries'
import {
  type DashAttention,
  type DashBank,
  type DashInvoiceRow,
  type DashKpi,
  type DashKpiKey,
  type DashQuickAction,
  type DashSide,
} from './mainDashboardParser'

export interface HomeBank {
  id: number | null
  name: string
  amount: number
  currency: string
  // Share of the summed balances, as the classic Bank Details card draws it.
  percent: number
}

// What the dashboard shows — the classic home page's own widgets (see
// mainDashboardParser.ts), whichever source filled them in.
export interface HomeDashboard {
  cashSession: 'open' | 'closed' | null
  kpis: Partial<Record<Exclude<DashKpiKey, 'other'>, DashKpi>>
  sales: DashSide
  purchase: DashSide
  banks: HomeBank[]
  attention: DashAttention[]
  quickActions: DashQuickAction[]
}

// The classic dashboard's six shortcuts, for the computed fallback (the
// classic page prints the same list for every user).
export const QUICK_ACTIONS: DashQuickAction[] = [
  { label: 'New Sale', href: '/takeposnew/index.php' },
  { label: 'Create Invoice', href: '/compta/facture/card.php?action=create' },
  { label: 'Add Product', href: '/product/card.php?action=create' },
  { label: 'New Purchase', href: '/fourn/facture/card.php?action=create' },
  { label: 'Add Customer', href: '/societe/card.php?action=create' },
  { label: 'ZRA Sync', href: '/custom/zra/zraindex.php' },
]

// Bank Details rows. The account list (bank-sidebar-list-ajax.php) carries each
// account's name, currency and exact balance — the classic card prints the same
// sums rounded to an even number, and on some installs without the account names
// (its Account::fetch comes back empty) — so its rows are used when they load,
// and the card's own rows only when they don't. The share is the classic card's:
// balance over the summed balances, never below 0.
export function homeBanks(accounts: BankAccountRow[] | undefined, legacyRows: DashBank[] | undefined, fallbackCurrency: string): HomeBank[] {
  if (accounts) {
    const total = accounts.reduce((sum, a) => sum + a.balance, 0)
    return accounts.map((a) => ({
      id: a.id,
      name: a.label,
      amount: a.balance,
      currency: a.currencyCode || fallbackCurrency,
      percent: total > 0 ? Math.max(0, Math.round((a.balance / total) * 100)) : 0,
    }))
  }
  return (legacyRows ?? []).map((b, i) => ({
    id: b.id,
    name: b.name || `Bank account ${i + 1}`,
    amount: b.amount ?? 0,
    currency: fallbackCurrency,
    percent: b.percent,
  }))
}

// core/fapi/home_dashboard.php returns dashboard aggregates plus recent invoices.
// Some aggregate KPIs currently include non-standard invoice types, so use the
// invoice-list FAPI rows for calculations and only use this response to fill
// missing recent rows.
export interface FapiHomeDashboard {
  currency: string
  kpis: DashKpi[]
  sales: { last7: DashInvoiceRow[] }
  purchase: { last7: DashInvoiceRow[] }
  attention: DashAttention[]
}

export function useFapiHomeDashboard(enabled = true) {
  return useQuery({
    queryKey: ['dashboard', 'fapi-home'],
    queryFn: () => fapiGet<FapiHomeDashboard>('/core/fapi/home_dashboard.php'),
    staleTime: 1000 * 60,
    retry: false,
    enabled,
  })
}

// Fill recent rows only. Dashboard KPIs and attention are calculated from the
// invoice and banking FAPI data, not from home_dashboard.php's broader aggregates.
export function withFapiHome(base: HomeDashboard, f: FapiHomeDashboard | undefined): HomeDashboard {
  if (!f) return base
  const fill = (side: HomeDashboard['sales'], rows: DashInvoiceRow[] | undefined) => (side.last7.length === 0 && rows?.length ? { ...side, last7: rows } : side)
  return { ...base, sales: fill(base.sales, f.sales?.last7), purchase: fill(base.purchase, f.purchase?.last7) }
}
