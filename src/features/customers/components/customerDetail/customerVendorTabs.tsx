import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, List, Plus } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../../routes'
import { formatMoney } from '../../../../utils/format'
import { usDateToIso } from '../../../../utils/dates'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { useCustomerAccountsReceivable, useCustomerTab, useVendorTab, type CustomerTabDocRow, type CustomerTabButton } from '../../customerDetailTabs.queries'
import { InfoRow, StickyTabHead, TabTitle } from './CustomerDetailShared'
import { AddAdvanceDialog, AdvanceListDialog } from './advanceDialogs'

// Keys of societe/api/customer.php's own buttons[] array (backend-driven:
// create_proposal/create_order/create_contract/create_job_card/
// bill_orders(_refused)/create_invoice/advance_list). Only keys with an
// in-app page get routed internally; everything else is rendered disabled
// instead of linking out to the legacy PHP page.
function customerActionRoute(key: string, socid: string): string | null {
  switch (key) {
    case 'create_proposal':
      return ROUTES.customerQuotationCreate.replace(':id', socid)
    case 'create_order':
      return ROUTES.customerOrderCreate.replace(':id', socid)
    case 'create_contract':
      return ROUTES.customerContractCreate.replace(':id', socid)
    case 'bill_orders':
      return `${ROUTES.orderList}?customerId=${socid}&billed=0`
    case 'create_invoice':
      return ROUTES.customerInvoiceCreate.replace(':id', socid)
    case 'create_job_card':
      return ROUTES.customerJobCardCreate.replace(':id', socid)
    case 'advance_list':
      return ROUTES.customerAdvanceList.replace(':id', socid)
    default:
      return null
  }
}

// The feed labels the contract button "AddContract"; the live page prints "Create contract".
const BUTTON_LABEL: Record<string, string> = { create_contract: 'Create contract' }

// Live draws the actions as filled buttons and an unavailable one (e.g. "Bill orders" with nothing to bill) as a dimmed outline button.
const actionDisabled = 'inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium text-brand opacity-60 cursor-not-allowed'

export function CustomerActionButton({ button: raw, socid }: { button: CustomerTabButton; socid: string }) {
  const button = { ...raw, label: BUTTON_LABEL[raw.key] ?? raw.label }
  if (button.refused) {
    return (
      <span title={button.title} className={actionDisabled}>
        {button.label}
      </span>
    )
  }
  const route = customerActionRoute(button.key, socid)
  if (route) {
    return (
      <Link key={button.key} to={route} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
        {button.label}
      </Link>
    )
  }
  return (
    <span title="No in-app page exists yet for this action." className={actionDisabled}>
      {button.label}
    </span>
  )
}

// The "Customer" tab as the live Third-party card (societe/card.php#customer) draws it: six figure tiles, the Proposals / Orders / Invoices
// cards, and the action bar. The identification, accounting and payment fields are on the Third-party tab, as on live.
function FigureTile({ label, value, to, sub, children }: { label: string; value: string; to?: string; sub?: string; children?: ReactNode }) {
  const body = (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${to ? 'text-brand' : 'text-text!'}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-text-faint">{sub}</p>}
    </>
  )
  return (
    <div className="rounded-lg border border-border bg-surface-alt px-4 py-3">
      {to ? (
        <Link to={to} className="block hover:opacity-80">
          {body}
        </Link>
      ) : (
        body
      )}
      {children && <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>}
    </div>
  )
}

// The small buttons inside the tiles (live: 11px text, 8px corners, 1px 7px padding). Not the bare bg-brand token: the theme turns every
// button or link carrying it into a 2.25rem page button, which made these as tall as the action bar's.
// A disabled one also needs an aria-label: the theme gives every page button without one a 28px minimum height.
const tileBase = 'inline-flex items-center gap-1 rounded-lg bg-brand/100 px-[7px] py-[2px] text-xs text-white'
const tileButton = `${tileBase} hover:bg-brand-hover`

export function CustomerTab({ socid }: { socid: string | undefined }) {
  const { data, isLoading, isError, error, refetch } = useCustomerTab(socid)
  const [advanceDialog, setAdvanceDialog] = useState<'list' | 'add' | null>(null)
  // "Late" and "Current" of the outstanding tile: the open amount split on the due date, from the open-invoice summary (accounting_ar.php)
  const ar = useCustomerAccountsReceivable(socid).data?.summary
  if (isLoading) return <LegacyLoadingCard label="Loading customer info…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load customer info" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const id = socid ?? ''
  const capital = data.capital ?? 0
  const capitalPaid = data.capital_paid ?? 0
  const advanceUsed = data.advance_used ?? 0
  const late = ar?.total_overdue
  const current = ar ? Math.max(0, ar.total_open - (ar.total_overdue ?? 0)) : undefined
  const outstandingSub = late !== undefined && current !== undefined ? `Late: ${formatMoney(late)} | Current: ${formatMoney(current)}` : undefined

  return (
    <div className="flex min-h-full flex-col gap-4">
      <StickyTabHead>
        <TabTitle>Customer</TabTitle>
      </StickyTabHead>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <FigureTile label="Proposals" value={formatMoney(data.proposals_kpi.total_ht)} to={`${ROUTES.quotationList}?customerId=${id}`} />
        <FigureTile label="Orders" value={formatMoney(data.orders_kpi.total_ht)} to={`${ROUTES.orderList}?customerId=${id}`} />
        <FigureTile label="Invoices" value={formatMoney(data.outstanding.total_ht)} to={`${ROUTES.invoiceList}?customerId=${id}`} />
        <FigureTile label="Current outstanding bill" value={formatMoney(data.outstanding.opened)} sub={outstandingSub} />
        <FigureTile label="Capital" value={formatMoney(capital)} sub={`Paid: ${formatMoney(capitalPaid)} | Pending: ${formatMoney(Math.max(0, capital - capitalPaid))}`}>
          <Link to={ROUTES.ledgerCreate} className={tileButton}>
            <Plus size={11} /> Add payment
          </Link>
        </FigureTile>
        {/* Live: "Used: <advance_used> | Pending: <advance>"; "Add advance" opens the payment dialog and "List" the Advance Payments dialog
            (payment-modal.js). Both now run on key APIs (societe/fapi/payment.php #677 and customer.php?action=advances, round 20). */}
        <FigureTile label="Advance payment" value={formatMoney(data.advance)} sub={`Used: ${formatMoney(advanceUsed)} | Pending: ${formatMoney(data.advance)}`}>
          <button type="button" aria-label="Add advance" onClick={() => setAdvanceDialog('add')} className={tileButton}>
            <Plus size={11} /> Add advance
          </button>
          <button type="button" aria-label="List" onClick={() => setAdvanceDialog('list')} className={tileButton}>
            <List size={11} /> List
          </button>
        </FigureTile>
      </div>

      {/* data-no-stat-shrink: an empty card is short enough for the theme to treat it as a figure tile, which shrank its padding and drew
          the inbox icon as a 2.1rem tile over "View all" */}
      <div data-no-stat-shrink className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <DocCard
          title="Proposals"
          dot="#F6AD55"
          doc={data.proposals}
          total={data.proposals_kpi.total_ht}
          detailRoute={ROUTES.quotationDetail}
          viewAllRoute={`${ROUTES.quotationList}?customerId=${id}`}
          createRoute={ROUTES.customerQuotationCreate.replace(':id', id)}
        />
        <DocCard
          title="Orders"
          dot="#7C95FF"
          doc={data.orders}
          total={data.orders_kpi.total_ht}
          detailRoute={ROUTES.orderDetail}
          viewAllRoute={`${ROUTES.orderList}?customerId=${id}`}
          createRoute={ROUTES.customerOrderCreate.replace(':id', id)}
        />
        <DocCard
          title="Invoices"
          dot="#4FD1A1"
          doc={data.invoices}
          total={data.outstanding.total_ht}
          detailRoute={ROUTES.invoiceDetail}
          showPaid
          viewAllRoute={`${ROUTES.invoiceList}?customerId=${id}`}
          createRoute={ROUTES.customerInvoiceCreate.replace(':id', id)}
        />
      </div>

      {/* Sticky to the tab's own scroll container (CustomerDetail's overflow-y-auto
          div, which has py-4) — -mb-4 cancels that bottom padding the same way
          the page header above cancels -m-6's p-6, so bottom-0 clamps flush
          against the true bottom of the scroll viewport instead of leaving a gap. */}
      <div className="sticky bottom-0 z-10 -mx-6 -mb-4 mt-auto border-t border-border bg-surface px-6 py-2">
        <div className="flex flex-wrap justify-end gap-2">
          {data.buttons
            .filter((b) => b.visible)
            .map((b) => (
              <CustomerActionButton key={b.key} button={b} socid={socid ?? ''} />
            ))}
        </div>
      </div>
      {advanceDialog === 'list' && id && <AdvanceListDialog socid={id} onClose={() => setAdvanceDialog(null)} onAdd={() => setAdvanceDialog('add')} />}
      {advanceDialog === 'add' && id && <AddAdvanceDialog socid={id} onClose={() => setAdvanceDialog(null)} />}
    </div>
  )
}

const docDate = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}` : (d ?? ''))

// The live cards list the newest first and, for the same day, the lower id first.
const sortedRows = (rows: CustomerTabDocRow[]) =>
  [...rows].sort((a, b) => usDateToIso(b.date ?? '').localeCompare(usDateToIso(a.date ?? '')) || (a.id ?? 0) - (b.id ?? 0))

// A "Proposals" / "Orders" / "Invoices" card of the live Customer tab: the title with the count and the total, then each row (ref, status, amount,
// and for invoices the share paid, date), "No records yet" when there are none, and the View all / New links.
function DocCard({
  title,
  dot,
  doc,
  total,
  detailRoute,
  showPaid = false,
  viewAllRoute,
  createRoute,
}: {
  title: string
  dot: string
  doc: { count: number; rows: CustomerTabDocRow[] }
  total: number
  detailRoute: string
  showPaid?: boolean
  viewAllRoute: string
  createRoute: string
}) {
  return (
    <Card className="!h-auto !p-0 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: dot }} />
          <h3 className="font-semibold text-text!">{title}</h3>
          <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-surface-hover px-1 text-xs font-semibold text-text-muted">{doc.count}</span>
        </div>
        <span className="text-sm font-semibold text-text!">{formatMoney(total)}</span>
      </div>
      <div className="px-4 pb-3">
        {doc.rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-sm text-text">
            <Inbox size={20} aria-hidden />
            <span className="text-center">No records yet</span>
          </div>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {sortedRows(doc.rows).map((r, i) => {
                const paidPct = showPaid && (r.status ?? 0) > 0 && r.total_ttc ? Math.round(((r.already_paid ?? 0) / r.total_ttc) * 100) : null
                return (
                  <tr key={r.id ?? r.ref ?? i} className="border-t border-border first:border-t-0">
                    <td className="py-1.5 pr-2 font-medium">
                      {r.id ? (
                        <Link to={detailRoute.replace(':id', String(r.id))} className="text-brand hover:underline">
                          {r.ref}
                        </Link>
                      ) : (
                        r.ref
                      )}
                    </td>
                    <td className="py-1.5 pr-2 text-text-muted">{(r.status_label ?? '').replace(/\s*\(.*\)\s*$/, '')}</td>
                    <td className="py-1.5 pr-2 text-right text-text-muted whitespace-nowrap">{r.total_ht !== undefined ? formatMoney(r.total_ht) : ''}</td>
                    {showPaid && <td className="py-1.5 pr-2 text-right text-text-muted">{paidPct !== null ? `${paidPct}%` : ''}</td>}
                    <td className="py-1.5 text-right text-text-muted whitespace-nowrap">{docDate(r.date)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-border px-4 py-2">
        <Link to={viewAllRoute} className="text-xs text-brand hover:underline">
          View all
        </Link>
        <Link to={createRoute} className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
          <Plus size={12} /> New
        </Link>
      </div>
    </Card>
  )
}

// Native rebuild of fourn/card.php's own "VENDOR" tab, backed by the
// societe/api/supplier.php endpoint (see customerDetailTabs.queries.ts's
// VendorTabResponse comment for which fields it carries and which page
// sub-lines it doesn't expose).
export function VendorTab({ socid }: { socid: string | undefined }) {
  const { data, isLoading, isError, error, refetch } = useVendorTab(socid)
  if (isLoading) return <LegacyLoadingCard label="Loading vendor info…" />
  if (isError || !data) return <LegacyErrorCard title="Couldn't load vendor info" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="!h-auto">
          <p className="text-xs text-text-faint uppercase tracking-wide">Price Requests</p>
          <p className="text-lg font-bold text-text! mt-0.5">{formatMoney(data.proposals_kpi.total_ht)}</p>
          <p className="text-xs text-text-faint">Outstanding: {formatMoney(data.proposals_kpi.opened)}</p>
        </Card>
        <Card className="!h-auto">
          <p className="text-xs text-text-faint uppercase tracking-wide">Orders</p>
          <p className="text-lg font-bold text-text! mt-0.5">{formatMoney(data.orders_kpi.total_ht)}</p>
          <p className="text-xs text-text-faint">Outstanding: {formatMoney(data.orders_kpi.opened)}</p>
        </Card>
        <Card className="!h-auto">
          <p className="text-xs text-text-faint uppercase tracking-wide">Invoices</p>
          <p className="text-lg font-bold text-text! mt-0.5">{formatMoney(data.supplier_outstanding.total_ht)}</p>
          <p className="text-xs text-text-faint">Current Outstanding Bill: {formatMoney(data.supplier_outstanding.opened)}</p>
        </Card>
        <Card className="!h-auto">
          <p className="text-xs text-text-faint uppercase tracking-wide">Capital / Advance</p>
          <p className="text-lg font-bold text-text! mt-0.5">{formatMoney(Number(data.fields.capital) || 0)}</p>
          <p className="text-xs text-text-faint">Advance: {formatMoney(data.fields.advance)}</p>
        </Card>
      </div>

      <Card className="!h-auto">
        <InfoRow label="Vendor Code" value={data.code_fournisseur} />
        <InfoRow label="Vendor Accounting Code" value={data.code_compta_fournisseur} />
        <InfoRow label="VAT ID" value={data.fields.tva_intra} />
        <InfoRow label="Payment Terms" value={data.cond_reglement_label} />
        <InfoRow label="Payment Type" value={data.mode_reglement_label} />
        <InfoRow label="Relative Discount" value={data.fields.remise_percent ? `${data.fields.remise_percent}%` : ''} />
        <InfoRow label="Absolute Discount" value={data.fields.remise_absolue ? formatMoney(data.fields.remise_absolue) : ''} />
        <InfoRow label="Vendors Tags/Categories" value={data.fields.categories.join(', ')} />
      </Card>

      <div className="flex flex-wrap gap-2">
        <Link
          to={ROUTES.customerSupplierProposalCreate.replace(':id', socid ?? '')}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover"
        >
          Create A Price Request
        </Link>
        <Link
          to={ROUTES.customerPurchaseOrderCreate.replace(':id', socid ?? '')}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover"
        >
          Create Order
        </Link>
        <Link
          to={ROUTES.customerVendorInvoiceCreate.replace(':id', socid ?? '')}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover"
        >
          Create Invoice Or Credit Note
        </Link>
      </div>
    </div>
  )
}
