import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ROUTES } from '../../../routes'
import { fmt, today } from '../reportFormat'
import {
  PURCHASE_PAY_STATUS_OPTIONS,
  PURCHASE_SOURCE_OPTIONS,
  PURCHASE_TYPE_OPTIONS,
  usePurchaseReport,
  type PurchaseSourceFilter,
  type PurchaseTypeFilter,
} from '../purchaseInvoices.data'
import { inputCls, KpiCard, RangeBar, ReportError, ReportLoading, SelectField } from './ReportWidgets'
import { RadioPills } from './RadioPills'
 
const th = 'whitespace-nowrap px-3 py-2 text-xs font-medium uppercase tracking-wide text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'

// "Purchase invoices" of the Reports Center as the redesigned live compta/resultat/purchase_report.php (screenshot 16 Dec 2026), from its fapi
// (purchaseInvoices.data.ts): period, Vendor / Payment type / Source / Author, the Type and payment-status pills, the summary cards and the live columns.
export function PurchaseReportView() {
  // live compta/resultat/purchase_report.php opens on today (For the period of 2026-12-18 To 2026-12-18)
  const [range, setRange] = useState({ start: today(), end: today() })
  const [type, setType] = useState<PurchaseTypeFilter>('-1')
  const [source, setSource] = useState<PurchaseSourceFilter>('')
  const [payStatus, setPayStatus] = useState('')
  const [vendor, setVendor] = useState('')
  const [mode, setMode] = useState('')
  const [author, setAuthor] = useState('')
  const [search, setSearch] = useState('')
  const q = usePurchaseReport(range.start, range.end, type, source, { vendorid: vendor, modeid: mode, userid: author, pay_status: payStatus })
  // the selects keep the options of the first answer while a filtered one loads
  const [options, setOptions] = useState(q.data?.options)
  if (q.data && !options) setOptions(q.data.options)
  const s = q.data?.summary
  const needle = search.trim().toLowerCase()
  const rows = useMemo(
    () => (q.data?.invoices ?? []).filter((r) => !needle || [r.ref, r.refSupplier, r.vendor, r.vendorCode, r.paymentMode, r.author, r.status].some((v) => v.toLowerCase().includes(needle))),
    [q.data, needle],
  )
  const sum = (f: (r: (typeof rows)[number]) => number) => fmt(rows.reduce((a, r) => a + f(r), 0))

  return (
    <div className="space-y-4">
      <BannerNote>Validated supplier invoices and returns for the period, with tax and totals.</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <ShoppingCart size={20} className="text-brand" /> Purchase invoices
      </h2>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period:" presets buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Vendor:" value={vendor} onChange={setVendor} options={options?.vendors ?? []} blank="" />
        <SelectField label="Payment type" value={mode} onChange={setMode} options={options?.modes ?? []} blank="All" />
        <SelectField label="Source" value={source} onChange={(v) => setSource(v as PurchaseSourceFilter)} options={PURCHASE_SOURCE_OPTIONS.filter((o) => o.value)} blank="All Sources" />
        <SelectField label="Author" value={author} onChange={setAuthor} options={options?.authors ?? []} blank="All" />
        <RadioPills label="Type" value={type} options={PURCHASE_TYPE_OPTIONS} onChange={setType} />
        <RadioPills label="Payment status" value={payStatus} options={[...PURCHASE_PAY_STATUS_OPTIONS]} onChange={setPayStatus} />
      </RangeBar>
      {q.isLoading && <ReportLoading label="Generating report…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && s && (
        <>
          <p className="text-right text-sm text-text-muted">For the period of {q.data.periodLabel}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7" aria-label="Summary">
            <KpiCard label="Invoices" value={s.invoiceCount} tone="blue" />
            <KpiCard label="Purchase total" value={fmt(s.totalPurchase)} tone="blue" />
            <KpiCard label="Paid" value={fmt(s.totalPaid)} tone="green" />
            <KpiCard label="Unpaid" value={fmt(s.totalUnpaid)} tone="amber" />
            <KpiCard label="Manual" value={s.manual} tone="blue" />
            <KpiCard label="Automatic" value={s.automatic} tone="amber" />
            <KpiCard label="Asycuda" value={s.asycuda} tone="rose" />
          </div>
          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." aria-label="Search" className={`${inputCls} w-72`} />
              <span className="text-sm text-text-faint">
                Showing {rows.length ? 1 : 0}–{rows.length} of {rows.length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    {['Ref', 'Type', 'Invoice date', 'Vendor', 'Payment mode', 'Source'].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                    {['Amount excl tax', 'VAT', 'Amount incl tax', 'Paid', 'Balance'].map((h) => (
                      <th key={h} className={`${th} text-right`}>
                        {h}
                      </th>
                    ))}
                    {['Currency', 'Author', 'Status'].map((h) => (
                      <th key={h} className={th}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={14} className="px-3 py-6 text-center text-text-faint">
                        No purchase invoice for these filters.
                      </td>
                    </tr>
                  )}
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-border hover:bg-surface-hover">
                      <td className="px-3 py-2">
                        <Link to={ROUTES.vendorInvoiceDetail.replace(':id', String(r.id))} className="text-brand hover:underline">
                          {r.ref}
                        </Link>
                        {r.refSupplier && <span className="block text-xs text-text-muted">{r.refSupplier}</span>}
                      </td>
                      <td className="px-3 py-2">{r.type}</td>
                      <td className="whitespace-nowrap px-3 py-2">{r.date}</td>
                      <td className="px-3 py-2">
                        {r.vendorId ? (
                          <Link to={ROUTES.customerDetail.replace(':id', String(r.vendorId))} className="text-brand hover:underline">
                            {r.vendor}
                          </Link>
                        ) : (
                          r.vendor
                        )}
                        {r.vendorCode && <span className="block text-xs text-text-muted">{r.vendorCode}</span>}
                      </td>
                      <td className="px-3 py-2">{r.paymentMode}</td>
                      <td className="px-3 py-2">
                        <span className="rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium">{r.source}</span>
                      </td>
                      <td className={num}>{fmt(r.totalHt)}</td>
                      <td className={num}>{fmt(r.totalVat)}</td>
                      <td className={num}>{fmt(r.amount)}</td>
                      <td className={num}>{fmt(r.paid)}</td>
                      <td className={num}>{fmt(r.amount - r.paid)}</td>
                      <td className="px-3 py-2">{r.currency}</td>
                      <td className="px-3 py-2">{r.author}</td>
                      <td className={`px-3 py-2 font-medium ${/^paid$/i.test(r.status) ? "text-success" : "text-warning"}`}>{r.status}</td>
                    </tr>
                  ))}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="font-semibold text-text!">
                      <td colSpan={6} className="px-3 py-2 text-xs uppercase">
                        Total
                      </td>
                      <td className={num}>{sum((r) => r.totalHt)}</td>
                      <td className={num}>{sum((r) => r.totalVat)}</td>
                      <td className={num}>{sum((r) => r.amount)}</td>
                      <td className={num}>{sum((r) => r.paid)}</td>
                      <td className={num}>{sum((r) => r.amount - r.paid)}</td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
