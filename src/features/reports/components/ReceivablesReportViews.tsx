import { useMemo, useState, type ReactNode } from 'react'
import { CalendarClock, ClipboardList, FileMinus, FileText, Hourglass, Users } from 'lucide-react'
import { LegacyReportTable } from '../../../shared/components/table/LegacyReportTable'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { monthEnd, monthStart, today, usDate } from '../reportFormat'
import {
  choices,
  useCreditNoteAging,
  useProposalList,
  useSalesOrderListClassic,
  type ClassicTable,
  type ListingFilters,
} from '../receivablesClassic.data'
import { useReportUsers } from '../classicInvoices.data'
import { useCustomerPartyReport } from '../partyReports.data'
import { useAgingCustomers, useAgingDetails, useAgingSummary } from '../agingReports.data'
import { DUE_STATUS_OPTIONS, useDueCustomers } from '../dueCustomers.data'
import { useCustomerLookups } from '../../customers/thirdPartyOptions.queries'
import { inputCls, RangeBar, ReportError, ReportLoading, SelectField } from './ReportWidgets'

// The Receivables reports of the Reports Center, laid out as the classic pages are (filters, heading, table, total) and filled from the classic page
// (receivablesClassic.data.ts). Nothing here is computed: the rows, the totals and the status words are the classic page's.

export function Title({ icon: Icon, children }: { icon: typeof Users; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
      <Icon size={20} className="text-brand" /> {children}
    </h2>
  )
}

// The total rows of a classic table: each figure printed under the name of its column.
function Totals({ table }: { table: ClassicTable }) {
  if (table.footers.length === 0 || table.rows.length === 0) return null
  return (
    <div className="space-y-1">
      {table.footers.map((f, i) => (
        <div key={i} className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 rounded-md border border-border bg-surface px-4 py-2 text-sm font-semibold text-text">
          {f.map((c, ci) => (c ? <span key={ci}>{ci === 0 || !table.headers[ci] ? c : `${table.headers[ci]}: ${c}`}</span> : null))}
        </div>
      ))}
    </div>
  )
}

export function TableWithTotals({ title, table, hiddenColumns }: { title: string; table: ClassicTable; hiddenColumns?: string[] }) {
  const t = useMemo(() => ({ headers: table.headers, rows: table.rows, links: table.links }), [table])
  return (
    <>
      <LegacyReportTable title={title} table={t} hiddenColumns={hiddenColumns} />
      <Totals table={table} />
    </>
  )
}

type Query<T> = { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown; data: T | undefined }

export function Status<T>({ q, label }: { q: Query<T>; label: string }) {
  return (
    <>
      {q.isLoading && <ReportLoading label={label} />}
      {q.isError && <ReportError error={q.error} onRetry={() => void q.refetch()} />}
    </>
  )
}

// ---- Credit Note Aging Report (compta/resultat/creditnote_agingreport.php) --------------------------------------------------------------------------

export function CreditNoteAgingView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const q = useCreditNoteAging(range.start, range.end)
  return (
    <div className="space-y-4">
      <Title icon={FileMinus}>Credit Note Aging Report</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })} />
      <div className="text-center">
        <p className="text-base font-bold text-text!">Customer Credit Note Aging</p>
        <p className="text-sm text-text-muted">
          {range.start} → {range.end}
        </p>
      </div>
      <Status q={q} label="Loading the credit note aging…" />
      {q.data && <TableWithTotals title="Credit Note Aging Report" table={q.data.table} />}
    </div>
  )
}

// ---- Due Customers (compta/facture/customerduelist.php) -------------------------------------------------------------------------------------------------

export function DueCustomersView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const [customer, setCustomer] = useState('')
  const [type, setType] = useState('')
  const [user, setUser] = useState('')
  const [status, setStatus] = useState('')
  const q = useDueCustomers({ ...range, customer, type, user, status })
  const customers = useAgingCustomers().data ?? []
  const types = (useCustomerLookups().data?.typent ?? []).filter((t) => t.label).map((t) => ({ value: String(t.id), label: t.label }))
  const users = useReportUsers().data ?? []
  return (
    <div className="space-y-4">
      <Title icon={CalendarClock}>Due Customers Invoices</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report Period" buttonLabel="Refresh" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Third-party" value={customer} onChange={setCustomer} options={customers} blank="" />
        <SelectField label="Third-party type" value={type} onChange={setType} options={types} blank="" />
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Tag/category customer</span>
          {/* offered disabled: no customer tag exists on newecuenta (the classic select is empty too) and the endpoint's parameter for it is unknown */}
          <select multiple disabled value={[]} onChange={() => {}} className={`${inputCls} h-9 min-w-44`} aria-label="Tag/category customer" />
        </label>
        <SelectField label="Created by" value={user} onChange={setUser} options={users.map((u) => ({ value: u.id, label: u.name }))} blank="Select a users" />
        <SelectField label="Status" value={status} onChange={setStatus} options={DUE_STATUS_OPTIONS} blank="" />
      </RangeBar>
      <div className="text-center">
        <p className="text-base font-bold uppercase text-text!">Due Customers Invoices</p>
        <p className="text-sm text-text-muted">
          For the period of {range.start} To {range.end}
        </p>
      </div>
      <Status q={q} label="Loading the due customers…" />
      {q.data && <TableWithTotals title="Due Customers Invoices" table={q.data.table} />}
    </div>
  )
}

// ---- Customer Report (compta/resultat/customer_report.php?type=c) -------------------------------------------------------------------------------------

export function CustomerReportClassicView() {
  // the classic page shows the month in its picker but lists every customer until a period is searched
  const [applied, setApplied] = useState<{ start: string; end: string } | null>(null)
  const range = applied ?? { start: monthStart(), end: monthEnd() }
  const [creator, setCreator] = useState('')
  const q = useCustomerPartyReport(applied, creator)
  const users = useReportUsers().data ?? []
  return (
    <div className="space-y-4">
      <BannerNote>Customers with their codes, contact details and accounting account.</BannerNote>
      <Title icon={Users}>Customer report</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Date" buttonLabel="Search" onApply={(start, end) => setApplied({ start, end })}>
        <SelectField label="Creator" value={creator} onChange={setCreator} options={users.map((u) => ({ value: u.id, label: u.name }))} blank="" />
      </RangeBar>
      <div className="text-center">
        <p className="text-base font-bold uppercase text-text!">Customer Report</p>
        <p className="text-sm text-text-muted">
          {applied ? `For the period of ${usDate(range.start)}-${usDate(range.end)}` : 'All customers'}
        </p>
      </div>
      <Status q={q} label="Loading the customers…" />
      {q.data && <TableWithTotals title="Customer Report" table={q.data.table} />}
    </div>
  )
}

// ---- Customer aging (compta/resultat/fapi/aging_summary.php and aging_details.php) --------------------------------------------------------------------

export function AgingSummaryClassicView({ title }: { title: string }) {
  // the classic page opens on 01/01/2020 - today
  const [range, setRange] = useState({ start: '2020-01-01', end: today() })
  const [customer, setCustomer] = useState('')
  const q = useAgingSummary(range.start, range.end, customer)
  const customers = useAgingCustomers().data ?? []
  return (
    <div className="space-y-4">
      <Title icon={Hourglass}>{title}</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period" buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Customer" value={customer} onChange={setCustomer} options={customers} />
      </RangeBar>
      <div>
        <p className="text-base font-bold text-text!">Customer Aging Summary</p>
        <p className="text-sm text-text-muted">
          {range.start} → {range.end}
        </p>
      </div>
      <Status q={q} label="Loading the customer aging…" />
      {q.data && <TableWithTotals title="Customer Aging Summary" table={q.data.table} />}
    </div>
  )
}

export function AgingDetailsClassicView({ title }: { title: string }) {
  const [range, setRange] = useState({ start: `${new Date().getFullYear()}-01-01`, end: today() })
  const [customer, setCustomer] = useState('')
  const [convert, setConvert] = useState(false)
  const q = useAgingDetails(range.start, range.end, customer, convert)
  const customers = useAgingCustomers().data ?? []
  return (
    <div className="space-y-4">
      <Title icon={Hourglass}>{title}</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period" buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Customer" value={customer} onChange={setCustomer} options={customers} blank="" />
        <label className="flex h-9 items-center gap-2 self-end text-sm font-medium text-text">
          <input type="checkbox" checked={convert} onChange={(e) => setConvert(e.target.checked)} /> Convert to Base
        </label>
      </RangeBar>
      <div>
        <p className="text-base font-bold text-text!">Customer Aging Detail</p>
        <p className="text-sm text-text-muted">
          {range.start} → {range.end}
        </p>
      </div>
      <Status q={q} label="Loading the customer aging…" />
      {q.data && <TableWithTotals title="Customer Aging Detail" table={q.data.table} />}
    </div>
  )
}

// ---- Proposal List (comm/propal/proposalreport.php) and Sales Order List (commande/listreport.php?type=salesorder) ------------------------------------

export function ProposalListView() {
  const [range, setRange] = useState({ start: today(), end: today() })
  const [salesRep, setSalesRep] = useState('')
  const [user, setUser] = useState('')
  const [productCategory, setProductCategory] = useState('')
  const [customerCategory, setCustomerCategory] = useState('')
  const filters: ListingFilters = { ...range, salesRep, user, productCategory, customerCategory }
  const q = useProposalList(filters)
  const o = q.data?.options
  return (
    <div className="space-y-4">
      <Title icon={FileText}>Proposal List</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period" buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Sales representative" value={salesRep} onChange={setSalesRep} options={choices(o?.salesReps, ['', '0'])} blank="" />
        <SelectField label="User" value={user} onChange={setUser} options={choices(o?.users, ['', '-1'])} blank="Select a users" />
        <SelectField label="Product category" value={productCategory} onChange={setProductCategory} options={choices(o?.productCategories, ['', '0'])} blank="" />
        <SelectField label="Customer category" value={customerCategory} onChange={setCustomerCategory} options={choices(o?.customerCategories, ['', '0'])} blank="Select Tag/Category" />
      </RangeBar>
      <div className="text-center">
        <p className="text-base font-bold uppercase text-text!">Proposal List</p>
        <p className="text-sm text-text-muted">
          For the period of {range.start} To {range.end}
        </p>
      </div>
      <Status q={q} label="Loading the proposals…" />
      {q.data && <TableWithTotals title="Proposal List" table={q.data.table} />}
    </div>
  )
}

// The classic report opens on the whole current year (For the period of 2026-01-01 To 2026-12-31).
// The status buttons of the live Sales Order List (16 Dec 2026); Billed / Not Billed go to billed=, the others to status=.
const ORDER_STATUS_PILLS = [
  { value: '', label: 'All' },
  { value: '1', label: 'Validated' },
  { value: '2', label: 'In Process' },
  { value: '-3', label: 'To Bill' },
  { value: 'b1', label: 'Billed' },
  { value: 'b0', label: 'Not Billed' },
]

export function SalesOrderListClassicView() {
  const year = new Date().getFullYear()
  const [range, setRange] = useState({ start: `${year}-01-01`, end: `${year}-12-31` })
  const [customer, setCustomer] = useState('')
  const [author, setAuthor] = useState('')
  const [pill, setPill] = useState('')
  const billed = pill.startsWith('b') ? pill.slice(1) : ''
  const status = pill.startsWith('b') ? '' : pill
  const q = useSalesOrderListClassic({ ...range, salesRep: '', user: '', productCategory: '', customerCategory: '', customer, author, status, billed })
  // the options come with the answer; kept from the last one so the selects do not empty while a new answer loads
  const [opts, setOpts] = useState<{ customers: { value: string; label: string }[]; authors: { value: string; label: string }[] }>({ customers: [], authors: [] })
  if (q.data && (q.data.options.customers !== opts.customers || q.data.options.authors !== opts.authors) && q.data.options.customers?.length) setOpts({ customers: q.data.options.customers, authors: q.data.options.authors ?? [] })
  return (
    <div className="space-y-4">
      <BannerNote>Sales orders in the period with amounts, billing and shipment status.</BannerNote>
      <Title icon={ClipboardList}>Sales Order List</Title>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period:" buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })}>
        <SelectField label="Customer:" value={customer} onChange={setCustomer} blank="" options={opts.customers} />
        <SelectField label="Author" value={author} onChange={setAuthor} options={opts.authors} minWidth="min-w-36" />
      </RangeBar>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Status">
        {ORDER_STATUS_PILLS.map((o) => (
          <button key={o.value || 'all'} type="button" role="radio" aria-checked={pill === o.value} onClick={() => setPill(o.value)} className={`h-9 rounded-md border px-3 text-sm ${pill === o.value ? 'border-brand bg-brand font-semibold text-white' : 'border-border text-text hover:bg-surface-hover'}`}>
            {o.label}
          </button>
        ))}
      </div>
      <div className="text-center">
        <p className="text-base font-bold uppercase text-text!">Sales order List</p>
        <p className="text-sm text-text-muted">
          For the period of {range.start} To {range.end}
        </p>
      </div>
      <Status q={q} label="Loading the sales orders…" />
      {q.data && <TableWithTotals title="Sales Order List" table={q.data.table} />}
    </div>
  )
}
