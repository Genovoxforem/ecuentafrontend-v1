import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Bot, FileText, Hourglass, Receipt, WalletCards, type LucideIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { useVendorOptions } from '../../customers/customerOptions'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { usePaymentTerms } from '../../invoices/invoiceFormOptions.queries'
import { useAgingCustomers } from '../agingReports.data'
import { useReportPaymentModes, useReportUsers } from '../classicInvoices.data'
import { monthEnd, monthStart, usDate, yearEnd, yearStart } from '../reportFormat'
import {
  useAgingReport,
  usePaymentsReport,
  usePurchaseList,
  type AgingBucketRow,
  type AgingRow,
  type AgingSide,
  type AgingView,
  type PaymentRow,
  type PurchaseListKind,
} from '../serverReports.data'
import { Title } from './ReceivablesReportViews'
import { Badge, inputCls, KpiCard, RangeBar, SelectField, type ReportTone } from './ReportWidgets'

// Reports Center screens read from the FAPI round 15 endpoints (custom/reports/fapi/*, see serverReports.data.ts), laid out as the live pages are:
// the period box, the filters, the figure tiles and one table with Print / CSV / Excel / PDF.

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const invoiceLink = (id: number, ref: string): ReactNode => (id ? <Link to={ROUTES.invoiceDetail.replace(':id', String(id))} className="text-brand hover:underline">{ref}</Link> : ref)

function Tiles({ tiles }: { tiles: Array<{ label: string; value: ReactNode; tone: ReportTone }> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
      {tiles.map((t) => (
        <KpiCard key={t.label} label={t.label} value={t.value} tone={t.tone} />
      ))}
    </div>
  )
}

// ---- Aging Reports (custom/reports/aging.php) ----------------------------------------------------------------------------------------------------------

const SIDES: Array<{ key: AgingSide; label: string }> = [
  { key: 'sales', label: 'Sales' },
  { key: 'purchases', label: 'Purchases' },
]
const VIEWS: Array<{ key: AgingView; label: string }> = [
  { key: 'summary', label: 'Invoice list' },
  { key: 'buckets', label: 'Aging buckets' },
  { key: 'creditnotes', label: 'Credit notes' },
]

export function AgingReportsView({ side: firstSide, initialView = 'summary' }: { side: AgingSide; initialView?: AgingView }) {
  const [side, setSide] = useState<AgingSide>(firstSide)
  const [view, setView] = useState<AgingView>(initialView)
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const [socid, setSocid] = useState('')
  const [cond, setCond] = useState('')
  const [minAge, setMinAge] = useState('')
  const [applied, setApplied] = useState({ socid: '', cond: '', minAge: '' })
  const q = useAgingReport({ side, view, start: range.start, end: range.end, ...applied })
  const customers = useAgingCustomers()
  const terms = usePaymentTerms()
  const party = side === 'sales' ? 'Customer' : 'Supplier'
  const partyOptions = useMemo(() => {
    if (side === 'sales') return customers.data ?? []
    const seen = new Map<string, string>()
    for (const r of q.data?.rows ?? []) if (r.socid) seen.set(String(r.socid), r.party)
    for (const r of q.data?.buckets ?? []) if (r.socid) seen.set(String(r.socid), r.party)
    return [...seen.entries()].map(([value, label]) => ({ value, label }))
  }, [side, customers.data, q.data])
  const k = q.data?.kpis
  const cur = q.data?.rows[0]?.currency || q.data?.buckets[0]?.currency || ''
  const cash = (n: number) => `${money(n)}${cur ? ` ${cur}` : ''}`

  const rowCols: DataColumn<AgingRow>[] = [
    { key: 'party', header: party, sort: true, cell: (r) => r.party, value: (r) => r.party },
    { key: 'ref', header: 'Ref.', sort: true, cell: (r) => (view === 'creditnotes' ? r.ref : invoiceLink(r.id, r.ref)), value: (r) => r.ref },
    { key: 'date', header: 'Date', sort: true, cell: (r) => r.date, value: (r) => r.date },
    { key: 'due', header: 'Due date', sort: true, cell: (r) => r.dueDate, value: (r) => r.dueDate },
    { key: 'terms', header: 'Terms', sort: true, cell: (r) => r.terms || '—', value: (r) => r.terms || '—' },
    { key: 'age', header: 'Age', sort: true, cell: (r) => <Badge tone={r.days > 90 ? 'danger' : r.days > 30 ? 'warning' : 'neutral'}>{r.days} D</Badge>, value: (r) => `${r.days} D` },
    { key: 'amount', header: 'Amount', sort: true, num: true, cell: (r) => money(r.amount), value: (r) => money(r.amount) },
    ...(view === 'creditnotes' ? [{ key: 'paid', header: 'Used', sort: true, num: true, cell: (r: AgingRow) => money(r.paid), value: (r: AgingRow) => money(r.paid) }] : []),
    { key: 'balance', header: view === 'creditnotes' ? 'Remaining' : 'Balance due', sort: true, num: true, cell: (r) => <b>{money(r.balance)}</b>, value: (r) => money(r.balance) },
    ...(view === 'creditnotes' ? [{ key: 'status', header: 'Status', sort: true, cell: (r: AgingRow) => <Badge tone={r.status === 'consumed' ? 'neutral' : 'success'}>{sentence(r.status)}</Badge>, value: (r: AgingRow) => sentence(r.status) }] : []),
    { key: 'currency', header: 'Currency', sort: true, cell: (r) => r.currency, value: (r) => r.currency },
  ]
  const bucketCols: DataColumn<AgingBucketRow>[] = [
    { key: 'party', header: party, sort: true, cell: (r) => `${r.party}${r.currency ? ` (${r.currency})` : ''}`, value: (r) => r.party },
    { key: 'terms', header: 'Terms', sort: true, cell: (r) => r.terms || '—', value: (r) => r.terms || '—' },
    ...(['b120', 'b90', 'b60', 'b30', 'current', 'total'] as const).map((key) => ({
      key,
      header: { b120: '120+ days', b90: '90 days', b60: '60 days', b30: '30 days', current: 'Current', total: 'Total due' }[key],
      sort: true,
      num: true,
      cell: (r: AgingBucketRow) => (key === 'total' ? <b>{money(r[key])}</b> : money(r[key])),
      value: (r: AgingBucketRow) => money(r[key]),
    })),
  ]
  const common = {
    mode: 'client' as const,
    loading: q.isLoading,
    error: q.isError ? q.error : undefined,
    onRetry: () => void q.refetch(),
    perPageOptions: [15, 50, 100, -1],
    searchPlaceholder: 'Search',
    exportTitle: 'Aging Reports',
    loadingText: 'Loading the aging report…',
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>{side === 'sales' ? 'Receivables — customer outstanding' : 'Payables — supplier outstanding'}</BannerNote>
      <Title icon={Hourglass}>Aging Reports</Title>
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-surface px-3 py-2">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase text-text-muted">
          Side <StatusTabs tabs={SIDES} value={side} onChange={(v) => { setSide(v as AgingSide); setSocid(''); setApplied((a) => ({ ...a, socid: '' })) }} label="Side" />
        </span>
        <span className="flex items-center gap-2 text-xs font-semibold uppercase text-text-muted">
          View <StatusTabs tabs={VIEWS} value={view} onChange={(v) => setView(v as AgingView)} label="View" />
        </span>
      </div>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} presets label="Report period" buttonLabel="Apply" onApply={(start, end) => { setRange({ start, end }); setApplied({ socid, cond, minAge }) }}>
        <SelectField label={party} value={socid} onChange={setSocid} options={partyOptions} blank="" />
        <SelectField label="Payment terms" value={cond} onChange={setCond} options={(terms.data ?? []).map((t) => ({ value: t.id, label: t.text }))} blank="All terms" />
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Min age (days)</span>
          <input type="number" min={0} value={minAge} onChange={(e) => setMinAge(e.target.value)} placeholder="e.g. 30" className={`${inputCls} w-28`} />
        </label>
      </RangeBar>
      {k && (
        <Tiles
          tiles={[
            { label: 'Rows', value: k.count, tone: 'blue' },
            { label: view === 'creditnotes' ? 'Remaining credit' : 'Total due', value: cash(k.total), tone: 'indigo' },
            { label: 'Overdue > 90 days', value: cash(k.overdue90), tone: 'red' },
            { label: 'Current / ≤ 90 days', value: cash(k.current), tone: 'green' },
          ]}
        />
      )}
      <div className="flex min-h-0 flex-1 flex-col">
        {view === 'buckets' ? (
          <DataTable<AgingBucketRow> {...common} columns={bucketCols} exportData={(list) => ({ headers: bucketCols.map((c) => String(c.header)), rows: list.map((r) => bucketCols.map((c) => String(c.value?.(r) ?? ''))) })} rows={q.data?.buckets} getRowId={(r) => `${r.socid}-${r.currency}`} emptyText="No data" />
        ) : (
          <DataTable<AgingRow> {...common} columns={rowCols} exportData={(list) => ({ headers: rowCols.map((c) => String(c.header)), rows: list.map((r) => rowCols.map((c) => String(c.value?.(r) ?? ''))) })} rows={q.data?.rows} getRowId={(r) => `${r.id}-${r.ref}`} emptyText="No data" />
        )}
      </div>
    </div>
  )
}

// ---- Sales Payments Report (compta/facture/paymentreport.php) ------------------------------------------------------------------------------------------

type GroupBy = 'customer' | 'salesrep' | 'mode'
const GROUPS: Array<{ value: GroupBy; label: string }> = [
  { value: 'customer', label: 'Customer / Invoices' },
  { value: 'salesrep', label: 'Sales Person' },
  { value: 'mode', label: 'Payment Mode' },
]
const FLOWS = [
  { key: '', label: 'All' },
  { key: 'received', label: 'Received' },
  { key: 'returned', label: 'Returned' },
]

export function SalesPaymentsReportView() {
  // live opens on the whole year
  const [range, setRange] = useState({ start: yearStart(), end: yearEnd() })
  const [customerId, setCustomerId] = useState('')
  const [saleUserId, setSaleUserId] = useState('')
  const [modeId, setModeId] = useState('')
  const [userId, setUserId] = useState('')
  const [flow, setFlow] = useState('')
  const [groupBy, setGroupBy] = useState<GroupBy>('customer')
  const [applied, setApplied] = useState({ customerId: '', saleUserId: '', modeId: '', userId: '' })
  const q = usePaymentsReport({ start: range.start, end: range.end, flow, ...applied })
  const customers = useAgingCustomers()
  const modes = useReportPaymentModes()
  const users = useReportUsers()
  const rows = useMemo(() => q.data?.rows ?? [], [q.data])
  const groupName = (r: PaymentRow) => (groupBy === 'customer' ? r.customer : groupBy === 'salesrep' ? r.salesRep || '-' : r.mode || '-')
  const groups = useMemo(() => {
    const m = new Map<string, PaymentRow[]>()
    for (const r of rows) m.set(groupName(r), [...(m.get(groupName(r)) ?? []), r])
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, groupBy])
  const sum = (list: PaymentRow[], f: (r: PaymentRow) => number) => list.reduce((a, r) => a + f(r), 0)
  const k = q.data?.kpis
  const n = q.data?.invoices
  const groupLabel = GROUPS.find((g) => g.value === groupBy)?.label.split(' / ')[0] ?? ''
  const th = 'px-3 py-2 text-left text-xs font-semibold uppercase text-text-muted'
  const exportRows = rows.map((r) => [usDate(r.date), r.payRef, r.invoiceRef, r.customer, r.salesRep || '-', r.mode, r.returned ? 'Returned' : 'Received', money(r.excl), money(r.vat), money(r.incl)])
  return (
    <div className="space-y-4">
      <Title icon={WalletCards}>Sales Payments Report</Title>
      <p className="-mt-2 text-sm text-text-muted">Payments received against customer invoices, grouped by customer, sales person or payment mode.</p>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} presets label="Report period" buttonLabel="View Report" onApply={(start, end) => { setRange({ start, end }); setApplied({ customerId, saleUserId, modeId, userId }) }}>
        <SelectField label="Customer" value={customerId} onChange={setCustomerId} options={customers.data ?? []} blank="" minWidth="min-w-56" />
        <SelectField label="Sales representative" value={saleUserId} onChange={setSaleUserId} options={[]} />
        <SelectField label="Payment type" value={modeId} onChange={setModeId} options={modes.data ?? []} />
        <SelectField label="Author" value={userId} onChange={setUserId} options={(users.data ?? []).map((u) => ({ value: u.id, label: u.name }))} />
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Group by</span>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className={`${inputCls} min-w-44`}>
            {GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
      </RangeBar>
      <ExportBar headers={['Date', 'Payment', 'Invoice', 'Customer', 'Sales person', 'Mode', 'Flow', 'Excl. tax', 'VAT', 'Incl. tax']} rows={exportRows} title="Sales Payments Report" />
      <StatusTabs tabs={FLOWS} value={flow} onChange={setFlow} label="Flow" />
      <p className="text-sm text-text-muted">For the period of {range.start} To {range.end}</p>
      {k && n && (
        <Tiles
          tiles={[
            { label: 'Received (excl. tax)', value: money(k.recvExcl), tone: 'blue' },
            { label: 'VAT received', value: money(k.recvVat), tone: 'purple' },
            { label: 'Received (incl. tax)', value: money(k.recvIncl), tone: 'green' },
            { label: 'Returned / refunded', value: money(k.returned), tone: 'red' },
            { label: 'Invoices in period', value: n.total, tone: 'indigo' },
            { label: 'Paid', value: n.paid, tone: 'teal' },
            { label: 'Not paid', value: n.unpaid, tone: 'orange' },
            { label: 'Refunds pending', value: n.refundPending, tone: 'amber' },
          ]}
        />
      )}
      {q.isLoading && <p className="text-sm text-text-muted">Loading the payments…</p>}
      {q.isError && (
        <p className="text-sm text-danger-fg">
          The payments could not be loaded. <button type="button" className="underline" onClick={() => void q.refetch()}>Retry</button>
        </p>
      )}
      {!q.isLoading && !q.isError && (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface-alt">
          <table data-no-autopage className="w-full min-w-[900px] text-sm">
            <thead className="bg-surface">
              <tr>
                {['Date', 'Payment', 'Invoice', 'Customer', 'Sales person', 'Mode', 'Flow'].map((h) => (
                  <th key={h} className={th}>{h}</th>
                ))}
                {['Excl. tax', 'VAT', 'Incl. tax'].map((h) => (
                  <th key={h} className={`${th} text-right`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-3 py-8 text-center text-text-muted">No payments for these filters</td>
                </tr>
              )}
              {groups.map(([name, list]) => (
                <GroupRows key={name} name={`${groupLabel}: ${name}`} list={list} sum={sum} />
              ))}
              {rows.length > 0 && (
                <tr className="border-t-2 border-border bg-surface font-bold">
                  <td colSpan={7} className="px-3 py-2 text-right">Total ({rows.length} lines)</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(sum(rows, (r) => r.excl))}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(sum(rows, (r) => r.vat))}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(sum(rows, (r) => r.incl))}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function GroupRows({ name, list, sum }: { name: string; list: PaymentRow[]; sum: (l: PaymentRow[], f: (r: PaymentRow) => number) => number }) {
  const td = 'px-3 py-2'
  const amt = `${td} text-right tabular-nums`
  return (
    <>
      <tr className="bg-surface font-semibold">
        <td colSpan={10} className={td}>{name}</td>
      </tr>
      {list.map((r) => (
        <tr key={r.payId} className="border-t border-border">
          <td className={td}>{usDate(r.date)}</td>
          <td className={td}>{r.payRef}</td>
          <td className={td}>{invoiceLink(r.invoiceId, r.invoiceRef)}</td>
          <td className={td}>{r.customer}</td>
          <td className={td}>{r.salesRep || '-'}</td>
          <td className={td}>{r.mode}</td>
          <td className={td}><Badge tone={r.returned ? 'danger' : 'success'}>{r.returned ? 'Returned' : 'Received'}</Badge></td>
          <td className={amt}>{money(r.excl)}</td>
          <td className={amt}>{money(r.vat)}</td>
          <td className={amt}>{money(r.incl)}</td>
        </tr>
      ))}
      <tr className="border-t border-border font-semibold">
        <td colSpan={7} className={`${td} text-right`}>Subtotal - {name} ({list.length} {list.length === 1 ? 'Line' : 'Lines'})</td>
        <td className={amt}>{money(sum(list, (r) => r.excl))}</td>
        <td className={amt}>{money(sum(list, (r) => r.vat))}</td>
        <td className={amt}>{money(sum(list, (r) => r.incl))}</td>
      </tr>
    </>
  )
}

// ---- Purchase Expenses / ZRA Automatic Purchases / ASYCUDA Purchases ---------------------------------------------------------------------------------------

interface PurchaseScreen {
  icon: LucideIcon
  title: string
  about: string
  tabs: Array<{ key: string; label: string }>
  tiles: Array<{ label: string; key: string; money?: boolean; tone: ReportTone }>
  tableTitle: string
  headers: string[]
}

const PURCHASE_SCREENS: Record<PurchaseListKind, PurchaseScreen> = {
  expenses: {
    icon: Receipt,
    title: 'Purchase Expenses',
    about: 'Supplier invoices marked as internal expense, with their tax and payment status.',
    tabs: [{ key: '', label: 'All' }, { key: '0', label: 'Unpaid' }, { key: '1', label: 'Paid' }],
    tiles: [
      { label: 'Expense invoices', key: 'total', tone: 'blue' },
      { label: 'Amount (excl. tax)', key: 'ht', money: true, tone: 'indigo' },
      { label: 'VAT', key: 'vat', money: true, tone: 'purple' },
      { label: 'Amount (incl. tax)', key: 'ttc', money: true, tone: 'green' },
      { label: 'Paid', key: 'paid', tone: 'teal' },
      { label: 'Not paid', key: 'unpaid', tone: 'orange' },
    ],
    tableTitle: 'Expense invoices',
    headers: ['#', 'Invoice ref', 'Supplier ref', 'Vendor', 'Invoice date', 'Due date', 'Author', 'Amount (excl.)', 'VAT', 'Amount (incl.)', 'Expense', 'Paid'],
  },
  zra: {
    icon: Bot,
    title: 'ZRA Automatic Purchases',
    about: 'ZRA Smart Invoice purchase records imported for this entity and whether each became a supplier invoice.',
    tabs: [{ key: '', label: 'All' }, { key: '0', label: 'Pending' }, { key: '1', label: 'Converted' }, { key: 'fail', label: 'Not Succeeded' }],
    tiles: [
      { label: 'Total purchases', key: 'total', tone: 'blue' },
      { label: 'Converted to invoice', key: 'converted', tone: 'indigo' },
      { label: 'Succeeded', key: 'succeeded', tone: 'green' },
      { label: 'Not succeeded', key: 'not_succeeded', tone: 'red' },
    ],
    tableTitle: 'ZRA purchase records',
    headers: ['#', 'ZRA invoice no', 'Supplier', 'Sale date', 'Items', 'Rcpt / Pmt', 'Taxable', 'Tax', 'Total', 'Purchase invoice', 'Status', 'Result'],
  },
  asycuda: {
    icon: FileText,
    title: 'ASYCUDA Purchases',
    about: 'Customs declarations imported from ASYCUDA, their ZRA approval outcome and the supplier invoices they became.',
    tabs: [{ key: '', label: 'All' }, { key: '2', label: 'Pending' }, { key: '3', label: 'Approved' }, { key: '4', label: 'Canceled' }],
    tiles: [
      { label: 'Total declarations', key: 'total', tone: 'blue' },
      { label: 'Converted to invoice', key: 'conv', tone: 'indigo' },
      { label: 'Succeeded (approved)', key: 'ok', tone: 'green' },
      { label: 'Not succeeded', key: 'notok', tone: 'red' },
    ],
    tableTitle: 'Declarations',
    headers: ['#', 'Declaration ref', 'Task code', 'Supplier / agent', 'Product', 'HS code', 'Qty / pkg', 'Inv. amount', 'Status', 'ZRA result', 'Approved date', 'Purchase invoice'],
  },
}

// ZRA / ASYCUDA rows are mapped to the live columns from the fields the endpoints answer (304 and 399 real rows read on 18 Dec 2026; cells copied from the live DOM:
// a main line and a small grey line under it). Purchase Expenses answered 0 rows, so its row fields are still unseen: its columns are the server's own field names once a row exists.
interface PurchaseCell { main: string; sub?: string; right?: boolean; badge?: 'success' | 'warning' | 'danger' | 'neutral' }
type Row = Record<string, unknown>
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const num2 = (v: unknown) => Number(v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// "2026-10-25" / "2026-10-09 13:37:07" -> "25/10/2026" (the live pages print dd/mm/yyyy)
const dmy = (v: unknown) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(v))
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}
const sentence = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '')

function zraCells(r: Row): PurchaseCell[] {
  const sup = (r.supplier ?? {}) as { name?: string; tpin?: string }
  const status = str(r.status)
  const result = str(r.result)
  const tone = (t: string): PurchaseCell['badge'] => (/pending|awaiting/i.test(t) ? 'warning' : /not|fail/i.test(t) ? 'danger' : /success|convert/i.test(t) ? 'success' : 'neutral')
  return [
    { main: str(r.invoice_no), sub: r.confirmation_date ? `Cfm: ${str(r.confirmation_date)}` : undefined },
    { main: str(sup.name), sub: sup.tpin ? `TPIN: ${sup.tpin}` : undefined },
    { main: dmy(r.sale_date) },
    { main: str(r.items), right: true },
    { main: `${str(r.receipt_type)} / ${str(r.payment_type)}` },
    { main: num2(r.taxable), right: true },
    { main: num2(r.tax), right: true },
    { main: num2(r.total), right: true },
    { main: r.invoice ? str((r.invoice as { ref?: string }).ref ?? r.invoice) : '-' },
    { main: status, badge: tone(status) },
    { main: result, badge: tone(result) },
  ]
}

function asycudaCells(r: Row): PurchaseCell[] {
  const d = (r.res ?? {}) as { dclNo?: string; orgnNatCd?: string; qty?: unknown; pkg?: unknown; invcFcurCd?: string }
  const st = str(r.st)
  return [
    { main: str(r.dclRefNum), sub: d.dclNo ? `Decl No: ${d.dclNo}` : undefined },
    { main: str(r.taskcode) },
    { main: str(r.supplier) || '-', sub: str(r.agent) || undefined },
    { main: str(r.product) },
    { main: str(r.hscode), sub: d.orgnNatCd ? `Origin: ${d.orgnNatCd}` : undefined },
    { main: `${str(d.qty ?? 0)} / ${str(d.pkg ?? 0)}` },
    { main: num2(r.amt), sub: d.invcFcurCd, right: true },
    { main: sentence(st), badge: st === 'approved' ? 'success' : st === 'pending' ? 'warning' : st ? 'danger' : 'neutral' },
    { main: sentence(str(r.zramsg)) },
    { main: dmy(r.approveddate) },
    { main: '-' },
  ]
}

const PURCHASE_CELLS: Partial<Record<PurchaseListKind, (r: Row) => PurchaseCell[]>> = { zra: zraCells, asycuda: asycudaCells }

export function PurchaseListReportView({ kind }: { kind: PurchaseListKind }) {
  const s = PURCHASE_SCREENS[kind]
  // live opens on the whole year (fourn/facture/*report.php)
  const [range, setRange] = useState({ start: yearStart(), end: yearEnd() })
  const [status, setStatus] = useState('')
  const [vendor, setVendor] = useState('')
  const [vendorApplied, setVendorApplied] = useState('')
  const [declRef, setDeclRef] = useState('')
  const [declApplied, setDeclApplied] = useState('')
  const vendors = useVendorOptions(kind !== 'asycuda')
  const q = usePurchaseList(kind, range.start, range.end, status, vendorApplied, declApplied)
  const rows = useMemo(() => q.data?.rows ?? [], [q.data])
  const mapper = PURCHASE_CELLS[kind]
  // the unmapped list (expenses) shows the server's own field names until a real row shows what they are
  const fields = useMemo(() => [...new Set(rows.flatMap((r) => Object.keys(r)))], [rows])
  const generic = !mapper && rows.length > 0
  const headers = generic ? fields : s.headers
  const cells: PurchaseCell[][] = rows.map((r, i) => (mapper ? [{ main: String(i + 1) }, ...mapper(r)] : fields.map((f) => ({ main: str(typeof r[f] === 'object' && r[f] !== null ? JSON.stringify(r[f]) : r[f]) }))))
  const data = cells.map((r) => r.map((c) => (c.sub ? `${c.main} ${c.sub}` : c.main)))
  return (
    <div className="space-y-4">
      <Title icon={s.icon}>{s.title}</Title>
      <p className="-mt-2 text-sm text-text-muted">{s.about}</p>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} presets label="Report period" buttonLabel="View Report" onApply={(start, end) => { setRange({ start, end }); setVendorApplied(vendor); setDeclApplied(declRef) }}>
        {kind !== 'asycuda' && <SelectField label="Vendor" value={vendor} onChange={setVendor} options={(vendors.data ?? []).map((v) => ({ value: v.id, label: v.name }))} blank="" minWidth="min-w-56" />}
        {kind === 'asycuda' && (
          <label className="flex flex-col gap-1 text-xs font-semibold uppercase text-text-muted">
            Declaration ref
            <input value={declRef} onChange={(e) => setDeclRef(e.target.value)} className={`${inputCls} min-w-48 normal-case`} aria-label="Declaration ref" />
          </label>
        )}
      </RangeBar>
      <ExportBar headers={headers} rows={data} title={s.title} />
      <StatusTabs tabs={s.tabs} value={status} onChange={setStatus} label="Status" />
      <p className="text-sm text-text-muted">For the period of {range.start} To {range.end}</p>
      {q.data && <Tiles tiles={s.tiles.map((t) => ({ label: t.label, value: t.money ? money(q.data.kpis[t.key] ?? 0) : (q.data.kpis[t.key] ?? 0), tone: t.tone }))} />}
      {q.isLoading && <p className="text-sm text-text-muted">Loading…</p>}
      {q.isError && (
        <p className="text-sm text-danger-fg">
          The report could not be loaded. <button type="button" className="underline" onClick={() => void q.refetch()}>Retry</button>
        </p>
      )}
      {!q.isLoading && !q.isError && (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface-alt">
          <p className="px-4 py-3 font-semibold text-text">{s.tableTitle}{kind === 'asycuda' && <span className="ml-2 text-xs font-normal text-text-muted">{rows.length} rows</span>}</p>
          <table className="w-full text-sm">
            <thead className="bg-surface">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-3 py-2 text-left text-xs font-semibold uppercase text-text-muted">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cells.length === 0 && (
                <tr>
                  <td colSpan={headers.length} className="px-3 py-8 text-center text-text-muted">
                    No records for these filters<br />Try a wider period.
                  </td>
                </tr>
              )}
              {cells.map((r, i) => (
                <tr key={i} className="border-t border-border">
                  {r.map((c, ci) => (
                    <td key={ci} className={`px-3 py-2 ${c.right ? 'text-right tabular-nums' : ''}`}>
                      {c.badge ? <Badge tone={c.badge}>{c.main}</Badge> : c.main}
                      {c.sub && <small className="block whitespace-pre-line text-xs text-text-muted">{c.sub}</small>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {generic && <p className="text-xs text-text-faint">The columns are the server's own field names: this list has not shown the live columns' fields yet.</p>}
    </div>
  )
}

function ExportBar({ headers, rows, title }: { headers: string[]; rows: string[][]; title: string }) {
  return (
    <div className="flex">
      <TableExportButtons title={title} getExportData={() => ({ headers, rows })} />
    </div>
  )
}
