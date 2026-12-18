import { Fragment, useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3 } from 'lucide-react'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { TableExportButtons } from '../../../../shared/components/TableExportButtons'
import { BannerNote } from '../../../../shared/components/layout/bannerSlot'
import { resolveLegacyRoute } from '../../../../shared/legacyRoute'
import { LegacyLoadingCard, LegacyErrorCard } from '../../../products/components/LegacyReportStates'
import { KpiCard } from '../../../reports/components/ReportWidgets'
import { formatMoney } from '../../../../utils/format'
import { useVatByCustomer } from '../../vatByCustomer.queries'
import type { VatCustomerGroup, VatCustomerLink } from '../../vatByCustomer.types'
import { lastQuarter, VatPeriodBar, VatTabs, type VatPeriodMode, type VatRange } from './VatPeriodBar'

const inputCls = 'h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const th = 'px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
const num = 'px-3 py-2 text-right tabular-nums whitespace-nowrap'
const amount = (text: string | undefined) => Number((text ?? '').replace(/[^\d.-]/g, '')) || 0

function RouteLink({ item }: { item: VatCustomerLink }) {
  const to = resolveLegacyRoute(item.href)
  return to ? (
    <Link to={to} className="text-brand hover:underline">
      {item.text}
    </Link>
  ) : (
    <>{item.text}</>
  )
}

// one party row: invoices = distinct invoice refs, lines = invoice lines, taxable = total_net, VAT = total_vat of report_by_customer.php
const invoicesOf = (g: VatCustomerGroup) => new Set(g.lines.map((l) => l.ref.text)).size

function Lines({ group }: { group: VatCustomerGroup }) {
  return (
    <table data-no-sort className="w-full text-xs" data-no-autopage>
      <thead>
        <tr className="border-b border-border text-left">
          {['Invoice', 'Date', 'Payment date', 'Rate', 'Description', 'Amount', 'Payment', 'Net', 'Tax'].map((h, i) => (
            <th key={h} className={`${th} ${i >= 5 ? 'text-right' : ''}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {group.lines.map((l, i) => (
          <tr key={`${l.ref.text}-${i}`} className="border-b border-border last:border-0">
            <td className="px-3 py-1.5">
              <RouteLink item={l.ref} />
            </td>
            <td className="px-3 py-1.5 text-text-muted">{l.date}</td>
            <td className="px-3 py-1.5 text-text-muted">{l.datePayment}</td>
            <td className="px-3 py-1.5">{l.rateOrParty.text}</td>
            <td className="px-3 py-1.5">{[l.productRef, l.description].filter(Boolean).join(' - ')}</td>
            <td className={num}>{l.amount}</td>
            <td className={num}>{l.payment}</td>
            <td className={num}>{l.net}</td>
            <td className={num}>{l.tax}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// compta/tva/clients.php, the live "VAT by third party" (16 Dec 2026), from compta/tva/fapi/report_by_customer.php: the cards, the Customers / Suppliers
// tabs, one row per third party (Invoices / Lines / Taxable / VAT) with its invoice lines under "Invoices", the Total row and the total to pay.
// Q3 2026 on newecuenta: Walking 9 invoices / 14 lines / 17.20 / 2.75 and the cards 2.75 / 0.00 / 2.75 / 17.20 / 0.00 = live.
export function VatReportByCustomerPage() {
  const [mode, setMode] = useState<VatPeriodMode>('quarter')
  const [range, setRange] = useState<VatRange>(() => lastQuarter())
  const [min, setMin] = useState('')
  const [party, setParty] = useState('')
  const [side, setSide] = useState<'received' | 'paid'>('received')
  const [open, setOpen] = useState<string | null>(null)
  const { data, isLoading, isFetching, isError, error, refetch } = useVatByCustomer({ dateStart: range.start, dateEnd: range.end, min: useDeferredValue(min) })

  const [received, paid] = [data?.sections[0]?.groups ?? [], data?.sections[1]?.groups ?? []]
  const groups = useMemo(() => {
    const q = party.trim().toLowerCase()
    return (side === 'received' ? received : paid).filter((g) => !q || g.party.text.toLowerCase().includes(q))
  }, [received, paid, side, party])
  const sum = (gs: VatCustomerGroup[], k: 'totalNet' | 'totalTax') => gs.reduce((n, g) => n + amount(g[k]), 0)
  const who = side === 'received' ? 'Customer' : 'Supplier'
  const verb = side === 'received' ? 'received' : 'paid'

  return (
    <div className="space-y-4">
      <BannerNote>VAT received from each customer and paid to each supplier, with the invoice lines behind it.</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <BarChart3 size={20} className="text-brand" /> VAT by third party
      </h2>
      <VatTabs active="By customer / supplier" />
      <VatPeriodBar
        mode={mode}
        range={range}
        onChange={(m, r) => {
          setMode(m)
          setRange(r)
        }}
      >
        <label className="flex items-center gap-2 text-sm text-text-muted">
          Min. turnover
          <input value={min} onChange={(e) => setMin(e.target.value)} inputMode="decimal" className={`${inputCls} w-32`} aria-label="Min. turnover" />
        </label>
        <input type="search" value={party} onChange={(e) => setParty(e.target.value)} placeholder="Search third party..." aria-label="Search third party" className={`${inputCls} w-52`} />
        <button
          type="button"
          className="text-sm font-medium text-text hover:underline"
          onClick={() => {
            setMode('quarter')
            setRange(lastQuarter())
            setMin('')
            setParty('')
          }}
        >
          Clear filters
        </button>
      </VatPeriodBar>

      {isLoading && <LegacyLoadingCard label="Loading the VAT by third party…" />}
      {isError && <LegacyErrorCard title="Couldn't load the VAT by third party" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
      {data && (
        <div className={`space-y-4 transition-opacity ${isFetching ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            <KpiCard label="Output VAT (received)" value={`${formatMoney(sum(received, 'totalTax'))} ZMW`} tone="blue" />
            <KpiCard label="Input VAT (paid)" value={`${formatMoney(sum(paid, 'totalTax'))} ZMW`} tone="green" />
            <KpiCard label="Total to pay" value={`${data.totalToPay} ZMW`} tone="amber" />
            <KpiCard label="Taxable sales" value={`${formatMoney(sum(received, 'totalNet'))} ZMW`} tone="rose" />
            <KpiCard label="Taxable purchases" value={`${formatMoney(sum(paid, 'totalNet'))} ZMW`} tone="blue" />
          </div>

          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
              <div className="flex gap-1 rounded-lg bg-surface p-1 text-sm" role="tablist">
                {(
                  [
                    ['received', `Customers · ${received.length}`],
                    ['paid', `Suppliers · ${paid.length}`],
                  ] as const
                ).map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)} className={`rounded-md px-3 py-1 ${side === k ? 'bg-surface-hover font-semibold text-text!' : 'text-text-muted'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <TableExportButtons
                title="VAT by third party"
                getExportData={() => ({
                  headers: [who, 'Invoices', 'Lines', `Taxable (${verb})`, `VAT ${verb}`],
                  rows: [...groups.map((g) => [g.party.text, String(invoicesOf(g)), String(g.lines.length), g.totalNet, g.totalTax]), ['Total', '', '', formatMoney(sum(groups, 'totalNet')), formatMoney(sum(groups, 'totalTax'))]],
                })}
              />
            </div>
            <div className="overflow-x-auto">
              <table data-no-sort className="w-full text-sm" data-no-autopage>
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className={th}>{who}</th>
                    <th className={`${th} text-right`}>Invoices</th>
                    <th className={`${th} text-right`}>Lines</th>
                    <th className={`${th} text-right`}>Taxable ({verb})</th>
                    <th className={`${th} text-right`}>VAT {verb}</th>
                    <th className="w-24" />
                  </tr>
                </thead>
                <tbody>
                  {groups.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center italic text-text-faint">
                        Nothing in this period.
                      </td>
                    </tr>
                  )}
                  {groups.map((g) => {
                    const key = `${side}-${g.party.text}`
                    return (
                      <Fragment key={key}>
                        <tr className="border-b border-border">
                          <td className="px-3 py-2">
                            <RouteLink item={g.party} />
                          </td>
                          <td className={num}>{invoicesOf(g)}</td>
                          <td className={num}>{g.lines.length}</td>
                          <td className={num}>{g.totalNet}</td>
                          <td className={num}>{g.totalTax}</td>
                          <td className="px-3 py-2 text-right">
                            <button type="button" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key} className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-hover">
                              Invoices
                            </button>
                          </td>
                        </tr>
                        {open === key && (
                          <tr className="border-b border-border bg-surface/60">
                            <td colSpan={6} className="px-3 py-2">
                              <Lines group={g} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                  {groups.length > 0 && (
                    <tr className="font-semibold text-text!">
                      <td className="px-3 py-2">Total</td>
                      <td />
                      <td />
                      <td className={num}>{formatMoney(sum(groups, 'totalNet'))}</td>
                      <td className={num}>{formatMoney(sum(groups, 'totalTax'))}</td>
                      <td />
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="!h-auto flex items-center justify-between">
            <span className="text-sm font-semibold text-text!">Total to pay (VAT received − VAT paid)</span>
            <span className="text-lg font-bold tabular-nums text-text!">
              {data.totalToPay} <span className="text-xs font-normal text-text-muted">ZMW</span>
            </span>
          </Card>
        </div>
      )}
    </div>
  )
}
