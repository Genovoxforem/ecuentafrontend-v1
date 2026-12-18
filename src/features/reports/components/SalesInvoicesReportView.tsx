import { useMemo, useState } from 'react'
import { BarChart3, Calculator, CalendarDays, Coins, FileText, Receipt, RotateCcw, Search, ShieldCheck, User, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { DateRangePicker } from '../../../shared/components/DateRangePicker'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { LegacyReportTable } from '../../../shared/components/table/LegacyReportTable'
import { useCustomerOptions } from '../../customers/customerOptions'
import { useInvoiceCurrencies } from '../../invoices/invoiceFormOptions.queries'
import { fmt, monthEnd, monthStart } from '../reportFormat'
import {
  INVOICE_STATUS_OPTIONS,
  INVOICE_TYPE_OPTIONS,
  ZRA_STATUS_OPTIONS,
  invoicesTable,
  useClassicInvoices,
  useReportUsers,
  type InvoiceStatusFilter,
  type InvoiceTypeFilter,
  type InvoiceSummary,
  type PaymentSummaryItem,
} from '../classicInvoices.data'
import { KpiCard, ReportError, ReportLoading, inputCls, primaryBtn } from './ReportWidgets'

// The five cards of the live page (15 Dec 2026): Total Invoices, Total Amount, Amount (incl. tax), Received and Pending, in the currency of the filter.
function SummaryCards({ s }: { s: InvoiceSummary }) {
  const money = (n: number) => `${fmt(n)} ${s.currency}`
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <KpiCard label="Total Invoices" value={s.invoiceCount} sub={`Sales: ${s.salesCount} · Credit notes: ${s.creditNoteCount}`} tone="blue" icon={FileText} />
      <KpiCard label="Total Amount" value={money(s.ttc)} sub={`Sales: ${fmt(s.salesAmount)} · Credit notes: ${fmt(s.creditNoteAmount)}`} tone="green" icon={Wallet} />
      <KpiCard label="Amount (incl. tax)" value={money(s.ttc)} sub={`VAT: ${fmt(s.vat)} · Excl. tax: ${fmt(s.ht)}`} tone="amber" icon={Calculator} />
      <KpiCard label="Received" value={money(s.received)} tone="teal" icon={BarChart3} />
      <KpiCard label="Pending" value={money(s.pending)} tone="rose" icon={BarChart3} />
    </div>
  )
}

// "Payment Summary" of the classic page: one tile per payment mode (amount, number of invoices, share); a tile filters the table to that mode, "Total (All)" clears it.
export function PaymentSummary({ items, selected, onSelect }: { items: PaymentSummaryItem[]; selected: string; onSelect: (mode: string) => void }) {
  if (items.length === 0) return null
  const total = items.reduce((s, i) => s + i.amount, 0)
  const count = items.reduce((s, i) => s + i.invoiceCount, 0)
  const tile = (active: boolean) => `flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm ${active ? 'border-brand bg-brand/10' : 'border-border bg-surface hover:bg-surface-hover'}`
  return (
    <section aria-label="Payment summary" className="space-y-2">
      <h3 className="text-sm font-semibold text-text!">Payment summary</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((i) => (
          <button key={i.mode} type="button" onClick={() => onSelect(i.mode)} className={tile(selected === i.mode)} aria-pressed={selected === i.mode}>
            <span className="font-medium text-text">{i.mode}</span>
            <span className="text-right text-text-muted">
              ZMW {fmt(i.amount)} · {i.invoiceCount} invoices · {total > 0 ? Math.round((i.amount / total) * 1000) / 10 : 0}%
            </span>
          </button>
        ))}
        <button type="button" onClick={() => onSelect('')} className={tile(selected === '')} aria-pressed={selected === ''}>
          <span className="font-semibold text-text">Total</span>
          <span className="text-right text-text-muted">
            ZMW {fmt(total)} · {count} invoices
          </span>
        </button>
      </div>
    </section>
  )
}

// A select of the filter card with its icon before the label.
function FilterSelect({ icon: Icon, label, value, onChange, options, blank = 'All' }: { icon: LucideIcon; label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; blank?: string }) {
  return (
    <label className="min-w-0 text-sm font-medium text-text">
      <span className="mb-1 flex items-center gap-1.5">
        <Icon size={14} className="text-text-muted" aria-hidden="true" /> {label}
      </span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} w-full`} aria-label={label}>
        <option value="">{blank}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

// One-choice buttons with the chosen one filled (Type: All / Sales / Returns, Status: All / Due / Partially Paid / Paid / Canceled).
function FilledPills<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return (
    <div className="text-sm font-medium text-text">
      <span className="mb-1 block">{label}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value || 'all'}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`h-9 min-w-16 rounded-md border px-4 text-sm ${value === o.value ? 'border-brand bg-brand font-semibold text-white' : 'border-border text-text hover:bg-surface-hover'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// "Sales Invoices" of the Reports Center. Rows are loaded from compta/facture/fapi/list.php, including the payment-mode/terms labels and actual paid/balance values:
// Ref. (with the customer reference), Receipt No, Invoice date, Third-party, Payment type, Amount (inc. tax), Pending, Received,
// Author and Status, filtered by period, Customer, Author, ZRA Status, Currency, Sales / Returns and All / Due / Partially Paid / Paid / Canceled.
// The classic Select column + "Merge Selected PDFs" post to compta/facture/merge_invoice_pdfs.php and are not built; the table's own export buttons
// export the filtered rows.
export function SalesInvoicesReportView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const [type, setType] = useState<InvoiceTypeFilter>('')
  const [status, setStatus] = useState<InvoiceStatusFilter>('')
  const [customer, setCustomer] = useState('')
  const [author, setAuthor] = useState('')
  const [zra, setZra] = useState('')
  const [currency, setCurrency] = useState('')
  const [draft, setDraft] = useState(range)
  const customers = useCustomerOptions()
  const users = useReportUsers()
  // the instance currencies (llx_multicurrency, wizard_options), not only the ones of the loaded rows: an empty period used to leave the select empty
  const instanceCurrencies = useInvoiceCurrencies()
  const q = useClassicInvoices({ from: range.start, to: range.end, type, status, userId: author, customerId: customer, zraStatus: zra, currency })
  const rows = useMemo(() => q.data?.invoices ?? [], [q.data])
  const table = useMemo(() => invoicesTable(rows, 'sales'), [rows])
  const currencyCodes = useMemo(() => [...new Set([...(instanceCurrencies.data ?? []).map((c) => c.id), ...(q.data?.currencies ?? []), ...(currency ? [currency] : [])])].filter(Boolean), [instanceCurrencies.data, q.data, currency])

  const clearFilters = () => {
    const period = { start: monthStart(), end: monthEnd() }
    setRange(period)
    setDraft(period)
    setType('')
    setStatus('')
    setCustomer('')
    setAuthor('')
    setZra('')
    setCurrency('')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Receipt size={20} className="text-brand" /> Sales Invoices
        </h2>
        {/* the live subtitle, drawn inside the page banner after the title */}
        <BannerNote>Customer invoices in the period with payments, amounts due and status.</BannerNote>
      </div>
      <section aria-label="Filters" className="space-y-4 rounded-xl border border-border bg-surface-alt p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[auto_repeat(4,minmax(0,1fr))]">
          <div className="text-sm font-medium text-text">
            <span className="mb-1 block">Report Period</span>
            <DateRangePicker label="Report Period" start={draft.start} end={draft.end} onChange={(start, end) => setDraft({ start, end })} />
          </div>
          <FilterSelect icon={User} label="Customer" value={customer} onChange={setCustomer} blank="All Customers" options={(customers.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
          <FilterSelect icon={ShieldCheck} label="ZRA Status" value={zra} onChange={setZra} options={ZRA_STATUS_OPTIONS.filter((o) => o.value)} />
          <FilterSelect icon={Coins} label="Currency" value={currency} onChange={setCurrency} blank="All Currencies" options={currencyCodes.map((c) => ({ value: c, label: c }))} />
          <FilterSelect icon={UserRound} label="Author" value={author} onChange={setAuthor} options={(users.data ?? []).map((u) => ({ value: u.id, label: u.name }))} />
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <FilledPills label="Type" value={type} options={INVOICE_TYPE_OPTIONS} onChange={setType} />
          <span className="hidden h-9 w-px bg-border lg:block" aria-hidden="true" />
          <FilledPills label="Status" value={status} options={INVOICE_STATUS_OPTIONS} onChange={setStatus} />
          <span className="hidden h-9 w-px bg-border lg:block" aria-hidden="true" />
          <button type="button" disabled={!draft.start || !draft.end} onClick={() => setRange(draft)} className={primaryBtn}>
            <Search size={14} /> View Report
          </button>
          <button type="button" onClick={clearFilters} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium text-text hover:bg-surface-hover">
            <RotateCcw size={14} /> Clear Filters
          </button>
          <p className="ml-auto inline-flex items-center gap-2 text-sm text-text-muted">
            <CalendarDays size={15} aria-hidden="true" /> For the period of {range.start} To {range.end}
          </p>
        </div>
      </section>

      {q.isLoading && <ReportLoading label="Loading sales invoices…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <>
          <SummaryCards s={q.data.summary} />
          <LegacyReportTable title="Sales Invoices" table={table} />
        </>
      )}
    </div>
  )
}
