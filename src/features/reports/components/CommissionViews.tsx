import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, ListOrdered, Percent } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../utils/format'
import { monthEnd, monthStart } from '../reportFormat'
import { reportPath } from '../reportsStructure'
import { COMMISSION_PAYMENT_TYPES, useCommissionOverview, type CommissionDoc, type CommissionOverview } from '../commissionReports.data'
import { inputCls, KpiCard, RangeBar, ReportError, ReportLoading, SelectField } from './ReportWidgets'

// Combined commission report + Commission details, laid out as the redesigned live pages (compta/resultat/commissionreport.php and commission_det_report.php,
// screenshots 16 Dec 2026), filled from compta/resultat/fapi/commission_det_report.php. See commissionReports.data.ts for what the JSON does not carry.

const th = 'px-3 py-2 text-xs font-medium text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'
const COMMISSION_PATH = reportPath('receivables', 'combine-commission-report')
const DETAIL_PATH = reportPath('receivables', 'combine-commission-detailed-report')

// the report links of the live tab bar; the live "Expense reports" tab is the List of expense reports here
const REPORT_TABS = [
  { label: 'Cash flow', to: reportPath('business-overview', 'cash-flow-statement') },
  { label: 'Expense by category', to: reportPath('expenses', 'expenses-by-category') },
  { label: 'Expense reports', to: reportPath('expenses', 'list-of-expense-reports') },
  { label: 'Commission', to: COMMISSION_PATH },
  { label: 'Commission details', to: DETAIL_PATH },
]

export function ReportTabs({ active }: { active: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-text-faint">Reports</span>
      {REPORT_TABS.map((t) => (
        <Link key={t.label} to={t.to} className={`rounded-md px-2.5 py-1 ${t.label === active ? 'bg-brand/10 font-medium text-brand' : 'text-brand/80 hover:bg-surface-hover'}`}>
          {t.label}
        </Link>
      ))}
    </div>
  )
}

function CommissionCards({ data, detailed }: { data: CommissionOverview; detailed: boolean }) {
  const cur = data.currency
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label="Sales" value={`${formatMoney(data.totals.sales)} ${cur}`.trim()} sub={detailed ? `${data.salesCount} paid sales invoices` : 'paid sales invoices'} tone="blue" />
      <KpiCard label="Expenses" value={`${formatMoney(data.totals.expense)} ${cur}`.trim()} sub={detailed ? `${data.expenseCount} supplier invoices + expense reports` : 'paid supplier invoices + expense reports'} tone="amber" />
      <KpiCard label="Profit" value={<span className={data.totals.profit < 0 ? 'text-danger' : ''}>{`${formatMoney(data.totals.profit)} ${cur}`.trim()}</span>} sub="sales − expenses" tone="green" />
      <KpiCard label="Commission" value="—" sub={data.commission.length ? undefined : 'no commission rate set'} tone="rose" />
    </div>
  )
}

const Note = () => <p className="rounded-md border border-brand/30 bg-brand/10 px-4 py-2 text-sm font-medium text-brand">Paid documents only, by creation date. Expenses = supplier invoices + expense reports.</p>

const docRef = (d: CommissionDoc) => d.refLabel || (d.refClient ? `${d.ref} (${d.refClient})` : d.ref)
// live prints the server's doc_type in title case ("Supplier invoice" -> "Supplier Invoice")
const docType = (d: CommissionDoc) => (d.docType ? d.docType.replace(/\b\w/g, (c) => c.toUpperCase()) : d.kind === 'sales' ? 'Sales Invoice' : 'Expense')

function useEntityOptions(data: CommissionOverview | undefined) {
  // a filtered answer lists only the chosen entity, so the select keeps every entity seen so far
  const [seen, setSeen] = useState<Array<{ value: string; label: string }>>([])
  const fresh = (data?.entities ?? []).filter((e) => !seen.some((s) => s.value === String(e.entityId)))
  if (fresh.length) setSeen([...seen, ...fresh.map((e) => ({ value: String(e.entityId), label: e.label }))])
  return seen
}

export function CommissionView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const [entity, setEntity] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const q = useCommissionOverview(range.start, range.end, entity)
  const entities = useEntityOptions(q.data)
  const data = q.data
  return (
    <div className="space-y-4">
      <BannerNote>Paid sales, expenses and profit per entity, and the commission earned on the profit. Open an entity to see its documents.</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <Percent size={20} className="text-brand" /> Combined commission report
      </h2>
      <ReportTabs active="Commission" />
      <Note />
      {data && <CommissionCards data={data} detailed={false} />}
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Period" presets buttonLabel="Apply" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Entity" value={entity} onChange={setEntity} options={entities} blank="All entities" />
      </RangeBar>
      {q.isLoading && <ReportLoading label="Loading the commission report…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => void q.refetch()} />}
      {data && (
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-3 py-2 text-sm">
            <span className="text-text-faint">{data.entities.length} row{data.entities.length === 1 ? '' : 's'}</span>
            <Link to={DETAIL_PATH} className="text-brand hover:underline">
              Detailed report
            </Link>
          </div>
          <table data-no-sort className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className="w-8" />
                <th className={th}>Entity</th>
                <th className={`${th} text-right`}>Documents</th>
                <th className={`${th} text-right`}>Sales amount</th>
                <th className={`${th} text-right`}>Expense amount</th>
                <th className={`${th} text-right`}>Profit amount</th>
              </tr>
            </thead>
            <tbody>
              {data.entities.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-text-faint">
                    No paid document in this period.
                  </td>
                </tr>
              )}
              {data.entities.map((e) => (
                <Fragment key={e.entityId}>
                  <tr className="border-b border-border hover:bg-surface-hover">
                    <td className="px-2 py-2">
                      <button type="button" aria-label={`${open === e.entityId ? 'Hide' : 'Show'} the documents of ${e.label}`} onClick={() => setOpen(open === e.entityId ? null : e.entityId)} className="text-text-muted">
                        {open === e.entityId ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-text!">{e.label}</td>
                    <td className={num}>{e.documents}</td>
                    <td className={num}>{formatMoney(e.sales)}</td>
                    <td className={num}>{formatMoney(e.expense)}</td>
                    <td className={`${num} ${e.profit < 0 ? 'text-danger' : ''}`}>{formatMoney(e.profit)}</td>
                  </tr>
                  {open === e.entityId && (
                    <tr className="border-b border-border bg-surface-hover">
                      <td colSpan={6} className="px-6 py-2">
                        <DocsTable docs={e.docs} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
            {data.entities.length > 0 && (
              <tfoot>
                <tr className="font-semibold text-text!">
                  <td />
                  <td className="px-3 py-2 text-xs uppercase">Total</td>
                  <td className={num}>{data.entities.reduce((n, e) => n + e.documents, 0)}</td>
                  <td className={num}>{formatMoney(data.totals.sales)}</td>
                  <td className={num}>{formatMoney(data.totals.expense)}</td>
                  <td className={`${num} ${data.totals.profit < 0 ? 'text-danger' : ''}`}>{formatMoney(data.totals.profit)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </Card>
      )}
    </div>
  )
}

function DocsTable({ docs }: { docs: CommissionDoc[] }) {
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-text-faint">
          <th className="px-2 py-1 font-medium">Type</th>
          <th className="px-2 py-1 font-medium">Invoice ref</th>
          <th className="px-2 py-1 font-medium">Customer / supplier / user</th>
          <th className="px-2 py-1 font-medium">Date</th>
          <th className="px-2 py-1 text-right font-medium">Sales</th>
          <th className="px-2 py-1 text-right font-medium">Expense</th>
        </tr>
      </thead>
      <tbody>
        {docs.map((d, i) => (
          <tr key={`${d.ref}-${i}`} className="border-t border-border">
            <td className="px-2 py-1">{docType(d)}</td>
            <td className="px-2 py-1 text-brand">{docRef(d)}</td>
            <td className="px-2 py-1 capitalize">{d.party}</td>
            <td className="px-2 py-1">{d.date}</td>
            <td className="px-2 py-1 text-right tabular-nums">{d.kind === 'sales' ? formatMoney(d.amount) : ''}</td>
            <td className="px-2 py-1 text-right tabular-nums">{d.kind === 'expense' ? formatMoney(d.amount) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function CommissionDetailView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const [entity, setEntity] = useState('')
  const [paymentType, setPaymentType] = useState('')
  const [search, setSearch] = useState('')
  const q = useCommissionOverview(range.start, range.end, entity, paymentType)
  const entities = useEntityOptions(q.data)
  const data = q.data
  const needle = search.trim().toLowerCase()
  const docs = useMemo(() => (data?.docs ?? []).filter((d) => !needle || [d.ref, d.refClient, d.entity, d.party].some((v) => v.toLowerCase().includes(needle))), [data, needle])
  const sales = docs.reduce((n, d) => n + (d.kind === 'sales' ? d.amount : 0), 0)
  const expense = docs.reduce((n, d) => n + (d.kind === 'expense' ? d.amount : 0), 0)
  return (
    <div className="space-y-4">
      <BannerNote>Every paid sales invoice, supplier invoice and expense report behind the commission. Open a row to see its lines.</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <ListOrdered size={20} className="text-brand" /> Commission details
      </h2>
      <ReportTabs active="Commission details" />
      <Note />
      {data && <CommissionCards data={data} detailed />}
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Period" presets buttonLabel="Apply" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Entity" value={entity} onChange={setEntity} options={entities} blank="All entities" />
        <SelectField label="Payment type" value={paymentType} onChange={setPaymentType} options={COMMISSION_PAYMENT_TYPES} blank="Sales and expenses" />
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Search</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ref, customer, supplier…" className={`${inputCls} w-56`} />
        </label>
      </RangeBar>
      {q.isLoading && <ReportLoading label="Loading the commission details…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => void q.refetch()} />}
      {data && (
        <>
          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-3 py-2 text-sm">
              <span className="text-text-faint">{docs.length} rows</span>
              <Link to={COMMISSION_PATH} className="text-brand hover:underline">
                Summary by entity
              </Link>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className={th}>Entity</th>
                  <th className={th}>Type</th>
                  <th className={th}>Invoice ref</th>
                  <th className={th}>Customer / supplier / user</th>
                  <th className={th}>Date</th>
                  <th className={`${th} text-right`}>Sales</th>
                  <th className={`${th} text-right`}>Expense</th>
                </tr>
              </thead>
              <tbody>
                {docs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-text-faint">
                      No paid document in this period.
                    </td>
                  </tr>
                )}
                {docs.map((d, i) => (
                  <tr key={`${d.ref}-${i}`} className="border-b border-border hover:bg-surface-hover">
                    <td className="px-3 py-2 text-text!">{d.entity}</td>
                    <td className="px-3 py-2">{docType(d)}</td>
                    <td className="px-3 py-2 text-brand">{docRef(d)}</td>
                    <td className="px-3 py-2 capitalize">{d.party}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{d.date}</td>
                    <td className={num}>{d.kind === 'sales' ? formatMoney(d.amount) : ''}</td>
                    <td className={num}>{d.kind === 'expense' ? formatMoney(d.amount) : ''}</td>
                  </tr>
                ))}
              </tbody>
              {docs.length > 0 && (
                <tfoot>
                  <tr className="font-semibold text-text!">
                    <td colSpan={5} className="px-3 py-2 text-xs uppercase">
                      Total
                    </td>
                    <td className={num}>{formatMoney(sales)}</td>
                    <td className={num}>{formatMoney(expense)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </Card>
          {data.entities.length > 0 && (
            <Card className="!h-auto">
              <p className="mb-2 text-base font-semibold text-text!">Totals by entity</p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className={`${th} uppercase`}>Entity</th>
                    <th className={`${th} text-right uppercase`}>Total sales</th>
                    <th className={`${th} text-right uppercase`}>Total expense</th>
                    <th className={`${th} text-right uppercase`}>Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {data.entities.map((e) => (
                    <tr key={e.entityId}>
                      <td className="px-3 py-2 text-text!">{e.label}</td>
                      <td className={num}>{formatMoney(e.sales)}</td>
                      <td className={num}>{formatMoney(e.expense)}</td>
                      <td className={`${num} ${e.profit < 0 ? 'text-danger' : ''}`}>{formatMoney(e.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
