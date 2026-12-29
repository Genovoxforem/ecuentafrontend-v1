import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../utils/format'
import { toIso, toUs } from '../../../utils/dates'
import { KpiCard } from '../../reports/components/ReportWidgets'
import { reportPath } from '../../reports/reportsStructure'
import type { TurnoverReport } from '../turnoverInvoiced.types'
import type { TurnoverFilters } from '../turnoverInvoiced.queries'
import { useTurnoverByParty } from '../turnoverByParty.data'
import { ROUTES } from '../../../routes'

const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const th = 'px-3 py-2 text-xs font-medium text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'

// The live "Amounts" choice of custom/reports/sales_turnover.php (16 Dec 2026): Invoiced = CREANCES-DETTES, Collected = RECETTES-DEPENSES.
const AMOUNTS = [
  { value: 'CREANCES-DETTES', label: 'Invoiced' },
  { value: 'RECETTES-DEPENSES', label: 'Collected (payments received)' },
]
// custom/reports/purchase_turnover.php (16 Dec 2026), filled from compta/stats/fapi/supplier_turnover.php
const PURCHASE_AMOUNTS = [
  { value: 'CREANCES-DETTES', label: 'Invoiced (bills received)' },
  { value: 'RECETTES-DEPENSES', label: 'Paid (payments made)' },
]

// The redesigned live Sales Turnover page (cards, Sales / Purchases / All reports, month rows), filled from compta/stats/fapi/turnover.php.
// Not in turnover.php, so not shown: the Invoices / Invoices paid and Customers counts (cards and columns), Average per invoice, the "vs last year"
// figure (the endpoint answers the years of the period only), By customer / Compare with last year, Customer / Category / Customer name filters, and the
// invoices or payments behind a month row.
export function SalesTurnoverLive({
  data,
  form,
  onChange,
  onApply,
  busy,
  purchases = false,
  initialView = 'month',
}: {
  data: TurnoverReport
  form: TurnoverFilters
  onChange: (p: Partial<TurnoverFilters>) => void
  onApply: (p?: Partial<TurnoverFilters>) => void
  busy: boolean
  purchases?: boolean
  initialView?: 'month' | 'party'
}) {
  // the live "Show" choice: By month / By customer (By vendor on the purchase page); Compare with last year is not built (no previous-year JSON)
  const [view, setView] = useState<'month' | 'party'>(initialView)
  const party = useTurnoverByParty(view === 'party', purchases, form.basis, toIso(data.start), toIso(data.end))
  const partyLabel = purchases ? 'Vendor' : 'Customer'
  const raw = data.raw
  const collected = form.basis === 'RECETTES-DEPENSES'
  const cur = 'ZMW'
  const months = raw?.months ?? []
  const total = raw?.total ?? { ht: null, ttc: 0 }
  const first = collected ? total.ttc : (total.ht ?? total.ttc)
  const period = `Period: ${data.start} to ${data.end}`
  return (
    <div className="space-y-4">
      <BannerNote>
        {purchases
          ? 'What vendors invoiced you, or what you paid them, month by month and by vendor. Open a row to see the invoices or payments behind it.'
          : 'What customers were invoiced, or paid, month by month and by customer. Open a row to see the invoices or payments behind it.'}
      </BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <ShoppingCart size={20} className="text-brand" /> {purchases ? 'Purchase Turnover' : 'Sales Turnover'}
      </h2>
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
        <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-text-faint">Turnover</span>
        {purchases ? (
          <Link to={reportPath('turnover-sale-purchase-invoices', 'turnover-invoices')} className="rounded-md px-2.5 py-1 text-brand/80 hover:bg-surface-hover">
            Sales
          </Link>
        ) : (
          <span className="rounded-md bg-brand/10 px-2.5 py-1 font-medium text-brand">Sales</span>
        )}
        {purchases ? (
          <span className="rounded-md bg-brand/10 px-2.5 py-1 font-medium text-brand">Purchases</span>
        ) : (
          <Link to={reportPath('payables', 'purchase-turnover')} className="rounded-md px-2.5 py-1 text-brand/80 hover:bg-surface-hover">
            Purchases
          </Link>
        )}
        <Link to="/reports" className="rounded-md px-2.5 py-1 text-brand/80 hover:bg-surface-hover">
          All reports
        </Link>
      </div>
      {collected && (
        <p className="rounded-md border border-brand/30 bg-brand/10 px-4 py-2 text-sm font-medium text-brand">
          {purchases ? 'Paid mode: amounts are vendor payments made in the period, split per invoice (tax included).' : 'Collected mode: amounts are customer payments received in the period, split per invoice (tax included).'}
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={collected ? (purchases ? 'Paid' : 'Collected') : 'Turnover excl. tax'} value={`${formatMoney(first)} ${cur}`} sub={period} tone="blue" />
        <KpiCard label={collected ? 'Amount (incl. tax)' : 'Turnover incl. tax'} value={`${formatMoney(total.ttc)} ${cur}`} sub={collected ? 'payments on invoices' : 'incl. tax'} tone="green" />
        <KpiCard label="vs last year" value="—" tone="amber" />
        <KpiCard label="Monthly average" value={`${formatMoney(raw?.monthCount ? first / raw.monthCount : 0)} ${cur}`} sub={`${raw?.monthCount ?? 0} months`} tone="rose" />
      </div>
      <Card className="!h-auto !p-0 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-border px-3 py-3">
          <span className="mr-auto self-center text-sm text-text-faint">{view === 'party' ? (party.data?.rows.length ?? 0) : months.length} rows</span>
          <label className="text-xs font-semibold uppercase text-text-faint">
            <span className="mb-1 block">Show</span>
            <select value={view} onChange={(e) => setView(e.target.value as 'month' | 'party')} className={inputCls}>
              <option value="month">By month</option>
              <option value="party">{purchases ? 'By vendor' : 'By customer'}</option>
            </select>
          </label>
          <label className="text-xs font-semibold uppercase text-text-faint">
            <span className="mb-1 block">Amounts</span>
            <select value={form.basis} onChange={(e) => onApply({ basis: e.target.value })} className={inputCls}>
              {(purchases ? PURCHASE_AMOUNTS : AMOUNTS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold uppercase text-text-faint">
            <span className="mb-1 block">From</span>
            <input type="date" value={toIso(form.start)} onChange={(e) => onChange({ start: toUs(e.target.value) })} className={`${inputCls} w-40`} />
          </label>
          <label className="text-xs font-semibold uppercase text-text-faint">
            <span className="mb-1 block">To</span>
            <input type="date" value={toIso(form.end)} onChange={(e) => onChange({ end: toUs(e.target.value) })} className={`${inputCls} w-40`} />
          </label>
          <button type="button" disabled={busy} onClick={() => onApply()} className="h-9 rounded-md bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            Apply
          </button>
        </div>
        {view === 'party' ? (
          <PartyTable q={party} label={partyLabel} collected={collected} purchases={purchases} />
        ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className={th}>Month</th>
              <th className={`${th} text-right`}>{collected ? 'Amount' : 'Total excl. tax'}</th>
              <th className={`${th} text-right`}>{collected ? 'Amount (incl. tax)' : 'Total incl. tax'}</th>
            </tr>
          </thead>
          <tbody>
            {months.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-6 text-center text-text-faint">
                  No data for this period.
                </td>
              </tr>
            )}
            {months.map((m) => (
              <tr key={m.label} className="border-b border-border hover:bg-surface-hover">
                <td className="px-3 py-2 text-text!">{m.label}</td>
                <td className={num}>{formatMoney(collected ? m.ttc : (m.ht ?? m.ttc))}</td>
                <td className={num}>{formatMoney(m.ttc)}</td>
              </tr>
            ))}
          </tbody>
          {months.length > 0 && (
            <tfoot>
              <tr className="font-semibold text-text!">
                <td className="px-3 py-2 text-xs uppercase">Total</td>
                <td className={num}>{formatMoney(first)}</td>
                <td className={num}>{formatMoney(total.ttc)}</td>
              </tr>
            </tfoot>
          )}
        </table>
        )}
      </Card>
    </div>
  )
}

function PartyTable({ q, label, collected, purchases }: { q: ReturnType<typeof useTurnoverByParty>; label: string; collected: boolean; purchases: boolean }) {
  if (collected && !purchases)
    return <p className="px-3 py-6 text-center text-sm text-text-faint">By customer is not available in Collected mode: the JSON (turnovertprepo.php) answers the invoiced amounts only.</p>
  if (q.isLoading) return <p className="px-3 py-6 text-center text-sm text-text-faint">Loading…</p>
  if (q.isError) return <p className="px-3 py-6 text-center text-sm text-danger">{q.error instanceof Error ? q.error.message : 'Could not load the report.'}</p>
  const rows = q.data?.rows ?? []
  const total = q.data?.total ?? { ht: null, ttc: 0, invoices: null }
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-border text-left">
          <th className={th}>{label}</th>
          <th className={th}>Code</th>
          <th className={th}>Town</th>
          <th className={`${th} text-right`}>{purchases ? 'Vendor invoices' : 'Invoices'}</th>
          <th className={`${th} text-right`}>{collected ? 'Amount' : 'Total excl. tax'}</th>
          <th className={`${th} text-right`}>{collected ? 'Amount (incl. tax)' : 'Total incl. tax'}</th>
          <th className={`${th} text-right`}>Share %</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={7} className="px-3 py-6 text-center text-text-faint">
              No data for this period.
            </td>
          </tr>
        )}
        {rows.map((r) => (
          <tr key={r.socid} className="border-b border-border hover:bg-surface-hover">
            <td className="px-3 py-2">
              <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="text-brand hover:underline">
                {r.name}
              </Link>
            </td>
            <td className="px-3 py-2">{r.code}</td>
            <td className="px-3 py-2">{r.town}</td>
            <td className={num}>{r.invoices ?? ''}</td>
            <td className={num}>{formatMoney(r.ht ?? r.ttc)}</td>
            <td className={num}>{formatMoney(r.ttc)}</td>
            <td className={num}>{r.percent.toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
      {rows.length > 0 && (
        <tfoot>
          <tr className="font-semibold text-text!">
            <td className="px-3 py-2 text-xs uppercase" colSpan={3}>
              Total
            </td>
            <td className={num}>{total.invoices ?? ''}</td>
            <td className={num}>{formatMoney(total.ht ?? total.ttc)}</td>
            <td className={num}>{formatMoney(total.ttc)}</td>
            <td className={num}>100.00</td>
          </tr>
        </tfoot>
      )}
    </table>
  )
}
