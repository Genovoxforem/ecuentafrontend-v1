import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { ROUTES } from '../../../../routes'
import { fapiGet } from '../../../../api/fapiEnvelope'

// The tab bar of the live Accounting Workspace: binding pages, then journals. Payroll is not part of this app's work.
const GROUPS = [
  {
    name: 'Binding',
    tabs: [
      { label: 'Sales', to: ROUTES.ledgerCustomerBindingToDispatch, count: '/accountancy/fapi/binding_customer.php' },
      { label: 'Purchases', to: ROUTES.ledgerVendorBindingToDispatch, count: '/accountancy/fapi/binding_vendor.php' },
      { label: 'Expenses', to: ROUTES.ledgerExpenseReportBindingToDispatch, count: '' },
    ],
  },
  {
    name: 'Journals',
    tabs: [
      { label: 'Sales', to: ROUTES.ledgerSellJournal, count: '' },
      { label: 'Purchases', to: ROUTES.ledgerPurchaseJournal, count: '' },
      { label: 'Expenses', to: ROUTES.ledgerExpenseJournal, count: '' },
      { label: 'Bank', to: ROUTES.ledgerFinanceJournal, count: '' },
    ],
  },
]

function Count({ path }: { path: string }) {
  const { data } = useQuery({
    queryKey: ['generalLedger', 'toBindCount', path],
    queryFn: async () => (await fapiGet<{ pagination?: { total: number } }>(path, { action: 'to_dispatch', limit: 1 })).pagination?.total ?? 0,
    staleTime: 1000 * 60,
  })
  return data ? <span className="rounded-full bg-warning-bg px-1.5 text-xs font-semibold text-warning-fg">{data}</span> : null
}

export function WorkspaceTabs() {
  const { pathname } = useLocation()
  return (
    <nav aria-label="Accounting workspace" className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-border bg-surface px-3 py-2">
      {GROUPS.map((group) => (
        <div key={group.name} className="flex flex-wrap items-center gap-1">
          <span className="mr-2 text-xs font-bold uppercase tracking-wide text-text-faint">{group.name}</span>
          {group.tabs.map((tab) => {
            // a binding tab covers its index, to-dispatch and dispatched pages
            const base = tab.to.replace(/\/to-dispatch$/, '')
            const active = pathname === base || pathname.startsWith(`${base}/`)
            return (
              <Link
                key={tab.to}
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${active ? 'bg-brand text-white' : 'text-brand hover:bg-surface-hover'}`}
              >
                {tab.label}
                {tab.count && <Count path={tab.count} />}
              </Link>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
