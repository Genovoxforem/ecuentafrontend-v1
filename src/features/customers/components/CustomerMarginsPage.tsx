import { Link, useParams } from 'react-router-dom'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useCustomerDetail } from '../customerDetail.queries'
import { useCustomerTab } from '../customerDetailTabs.queries'
import { useCustomerMargins } from '../customerMoney.data'
import { IdentityCard, StatusPill, TabRow } from './CustomerInformationPage'

// "Margin details" — the live margin/tabs/thirdpartyMargins.php?socid=N (the Margins entry of the card's More... menu), read on newecuenta
// 28 Dec 2026 for customer 39: the left card and tab row of comm/card.php, then Customer Code and Total Margin, then one row per invoice
// (Invoice, Invoice Date, Sold Amount, Purchased Amount, Margin, Status) and a "Total Margin" footer. The headers do not sort on live.
// Data: societe/fapi/margins.php?socid= (API #678, round 20); customer 39 gives the same 4 invoices and 83.3003 total as the live page.
// The margin rate and mark rate columns appear only when the server says they are switched on (show_margin_rates / show_mark_rates);
// a null rate prints "n/a", as on the classic page.

// Amounts as the live page prints them: up to 4 decimals, never fewer than 2 ("34.3348", "0.00").
const amount = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
const rate = (n: number | null) => (n == null ? 'n/a' : `${amount(n)} %`)
const usDate = (d: string) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}` : d)

export function CustomerMarginsPage() {
  const { id } = useParams<{ id: string }>()
  const socid = id ?? ''
  const profileQuery = useCustomerDetail(id)
  const tabQuery = useCustomerTab(id)
  const margins = useCustomerMargins(id, 'date', 'desc')
  if (profileQuery.isLoading) return <LegacyLoadingCard label="Loading margin details…" />
  const profile = profileQuery.data
  if (!profile) {
    return <LegacyErrorCard title="Couldn't load the customer" message={profileQuery.error instanceof Error ? profileQuery.error.message : 'Unknown error.'} onRetry={() => void profileQuery.refetch()} />
  }
  const data = margins.data
  const th = 'px-3 py-2 text-xs font-semibold text-text-muted'
  const td = 'px-3 py-2 text-sm text-text'
  const showMargin = !!data?.show_margin_rates
  const showMark = !!data?.show_mark_rates
  const cols = 6 + (showMargin ? 1 : 0) + (showMark ? 1 : 0)

  return (
    <div className="grid flex-1 grid-cols-1 items-stretch gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <IdentityCard socid={socid} profile={profile} invoices={tabQuery.data?.invoices.count ?? 0} />
      <div className="flex min-w-0 flex-col gap-3">
        <TabRow socid={socid} current="margins" />
        <Card className="!h-auto flex-1">
          <table className="mb-4 w-full max-w-xl text-sm">
            <tbody>
              <tr className="border-b border-border">
                <td className="w-48 py-2 text-text-muted">Customer Code</td>
                <td className="py-2 font-medium text-text">{data?.code_client || profile.codeClient}</td>
              </tr>
              <tr>
                <td className="py-2 text-text-muted">Total Margin</td>
                <td className="py-2 font-semibold text-text">{data ? amount(data.totals.margin) : '—'}</td>
              </tr>
            </tbody>
          </table>

          {margins.isError ? (
            <LegacyErrorCard title="Couldn't load the margins" message={margins.error instanceof Error ? margins.error.message : 'Unknown error.'} onRetry={() => void margins.refetch()} />
          ) : (
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full">
                <thead className="bg-surface-alt">
                  <tr>
                    <th scope="col" className={`${th} text-left`}>Invoice</th>
                    <th scope="col" className={`${th} text-center`}>Invoice Date</th>
                    <th scope="col" className={`${th} text-right`}>Sold Amount</th>
                    <th scope="col" className={`${th} text-right`}>Purchased Amount</th>
                    <th scope="col" className={`${th} text-right`}>Margin</th>
                    {showMargin && <th scope="col" className={`${th} text-right`}>Margin rate</th>}
                    {showMark && <th scope="col" className={`${th} text-right`}>Mark rate</th>}
                    <th scope="col" className={`${th} text-right`}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {margins.isLoading && (
                    <tr>
                      <td colSpan={cols} className="px-3 py-6 text-center text-sm text-text-faint">
                        Loading…
                      </td>
                    </tr>
                  )}
                  {data && data.rows.length === 0 && (
                    <tr>
                      <td colSpan={cols} className="px-3 py-6 text-center text-sm text-text-faint">
                        No invoices.
                      </td>
                    </tr>
                  )}
                  {data?.rows.map((r) => (
                    <tr key={r.id} className="border-t border-border">
                      <td className={td}>
                        <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} className="font-medium text-brand hover:underline">
                          {r.ref}
                        </Link>
                        {r.ref_client && ` (${r.ref_client})`}
                      </td>
                      <td className={`${td} text-center`}>{usDate(r.date)}</td>
                      <td className={`${td} text-right`}>{amount(r.sold_amount)}</td>
                      <td className={`${td} text-right`}>{amount(r.purchased_amount)}</td>
                      <td className={`${td} text-right`}>{amount(r.margin)}</td>
                      {showMargin && <td className={`${td} text-right`}>{rate(r.margin_rate)}</td>}
                      {showMark && <td className={`${td} text-right`}>{rate(r.mark_rate)}</td>}
                      <td className={`${td} text-right`}>
                        <StatusPill label={r.status_label} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                {data && data.rows.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-border bg-surface-alt font-semibold">
                      <td className={td} colSpan={2}>
                        Total Margin
                      </td>
                      <td className={`${td} text-right`}>{amount(data.totals.sold_amount)}</td>
                      <td className={`${td} text-right`}>{amount(data.totals.purchased_amount)}</td>
                      <td className={`${td} text-right`}>{amount(data.totals.margin)}</td>
                      {showMargin && <td className={`${td} text-right`}>{rate(data.totals.margin_rate)}</td>}
                      {showMark && <td className={`${td} text-right`}>{rate(data.totals.mark_rate)}</td>}
                      <td className={td} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
