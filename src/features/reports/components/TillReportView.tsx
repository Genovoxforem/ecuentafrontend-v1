import { useMemo, useState } from 'react'
import { Receipt } from 'lucide-react'
import { LegacyReportTable } from '../../../shared/components/table/LegacyReportTable'
import { monthEnd, monthStart } from '../reportFormat'
import { INVOICE_STATUS_OPTIONS, INVOICE_TYPE_OPTIONS, useReportUsers, type InvoiceStatusFilter, type InvoiceTypeFilter } from '../classicInvoices.data'
import { tillReportTable, useTillReport, type TillReportItem } from '../tillReport.data'
import { inputCls, RangeBar, ReportError, ReportLoading } from './ReportWidgets'
import { RadioPills } from './RadioPills'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { PaymentSummary } from './SalesInvoicesReportView'

const STATUS_FILTER: Record<Exclude<InvoiceStatusFilter, ''>, string[]> = {
  '1': ['unpaid', 'due'],
  '4': ['partially paid', 'partially_paid'],
  '2': ['paid'],
  '3': ['cancelled', 'canceled'],
}

const EMPTY_ITEMS: TillReportItem[] = []
const tillOf = (item: TillReportItem) => String(item.terminal ?? item.pos_source ?? '')

export function TillReportView() {
  const [range, setRange] = useState({ start: monthStart(), end: monthEnd() })
  const [till, setTill] = useState('')
  const [employee, setEmployee] = useState('')
  const [type, setType] = useState<InvoiceTypeFilter>('')
  const [status, setStatus] = useState<InvoiceStatusFilter>('')
  const [mode, setMode] = useState('')
  const q = useTillReport(range.start, range.end)
  // the live Employee select lists every user, not only the ones with invoices in the period
  const users = useReportUsers()

  const items = q.data?.items ?? EMPTY_ITEMS
  const tills = useMemo(() => [...new Set(items.map(tillOf).filter(Boolean))].sort((a, b) => Number(a) - Number(b)), [items])
  const employees = useMemo(() => [...new Set([...(users.data ?? []).map((u) => u.name), ...items.map((item) => item.author)].filter(Boolean))], [items, users.data])
  const paymentSummary = useMemo(() => {
    const totals = new Map<string, { invoiceCount: number; amount: number }>()
    for (const item of items) {
      const statusLabel = item.status_label.trim().toLowerCase()
      if (
        (employee && item.author !== employee) ||
        (type && String(item.type ?? '') !== type) ||
        (status && !STATUS_FILTER[status].includes(statusLabel))
      ) {
        continue
      }
      const label = item.payment_type?.label || 'Not Specified'
      const entry = totals.get(label) ?? { invoiceCount: 0, amount: 0 }
      entry.invoiceCount += 1
      entry.amount += Number(item.total_ttc) || 0
      totals.set(label, entry)
    }
    return [...totals].map(([mode, value]) => ({ mode, ...value }))
  }, [items, employee, type, status])
  const rows = useMemo(
    () =>
      items.filter((item) => {
        const statusLabel = item.status_label.trim().toLowerCase()
        return (
          (!till || tillOf(item) === till) &&
          (!employee || item.author === employee) &&
          (!type || String(item.type ?? '') === type) &&
          (!status || STATUS_FILTER[status].includes(statusLabel)) &&
          (!mode || item.payment_type?.label === mode)
        )
      }),
    [items, till, employee, type, status, mode],
  )
  const table = useMemo(() => tillReportTable(rows), [rows])

  return (
    <div className="space-y-4">
      <BannerNote>Till (POS) sales invoices in the period with the payment-mode summary.</BannerNote>
      <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
        <Receipt size={20} className="text-brand" /> Till Sales Report
      </h2>
      <RangeBar key={`${range.start}|${range.end}`} start={range.start} end={range.end} label="Report period:" buttonLabel="View Report" onApply={(start, end) => setRange({ start, end })}>
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Till:</span>
          <select value={till} onChange={(e) => setTill(e.target.value)} className={`${inputCls} min-w-36`} aria-label="Till">
            <option value="">All Tills</option>
            {tills.map((t) => (
              <option key={t} value={t}>
                Terminal{t}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block">Employee:</span>
          <select value={employee} onChange={(e) => setEmployee(e.target.value)} className={`${inputCls} min-w-36`} aria-label="Employee">
            <option value="">All Employee</option>
            {employees.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <RadioPills label="Type" value={type} options={INVOICE_TYPE_OPTIONS} onChange={setType} />
        <RadioPills label="Status" value={status} options={INVOICE_STATUS_OPTIONS} onChange={setStatus} />
      </RangeBar>
      <p className="text-center text-base font-bold text-text!">Sales Invoices</p>
      <p className="text-center text-sm text-text-muted">
        For the period of {range.start} To {range.end}
      </p>

      {q.isLoading && <ReportLoading label="Loading the till report…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <>
          {!till && <PaymentSummary items={paymentSummary} selected={mode} onSelect={setMode} />}
          <LegacyReportTable title="Till Report" table={table} />
        </>
      )}
    </div>
  )
}
