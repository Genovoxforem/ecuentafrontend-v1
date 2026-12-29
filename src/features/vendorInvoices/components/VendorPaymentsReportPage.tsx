import { useMemo, useState } from 'react'
import { FileBarChart2, Search } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { Th, TheadRow, useSortableRows } from '../../../shared/components/table/SortableTh'
import { formatMoney, formatDateTimeAmPm } from '../../../utils/format'
import { BackendFileLink } from '../../../shared/components/BackendFileLink'
import { useBuiltPaymentReports, usePurchasePaymentsReport, type PurchasePaymentRow } from '../vendorPayments.queries'

const selectCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none appearance-none'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]
const NO_PDF = 'Not available yet: the call that builds the monthly payments report is not documented, so the app does not send one.'

type SortKey = 'ref' | 'paymentDate' | 'thirdPartyName' | 'paymentTypeLabel' | 'amount'

const COLUMNS: { label: string; key: SortKey }[] = [
  { label: 'Ref.Payment', key: 'ref' },
  { label: 'Date', key: 'paymentDate' },
  { label: 'Third-Party', key: 'thirdPartyName' },
  { label: 'Type', key: 'paymentTypeLabel' },
  { label: 'Amount', key: 'amount' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)

function matchesSearch(r: PurchasePaymentRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [r.ref, r.thirdPartyName ?? '', r.paymentTypeLabel ?? ''].some((field) => field.toLowerCase().includes(q))
}

function sortValue(r: PurchasePaymentRow, key: SortKey): string | number {
  switch (key) {
    case 'ref':
      return r.ref
    case 'paymentDate':
      return r.paymentDate
    case 'thirdPartyName':
      return r.thirdPartyName ?? ''
    case 'paymentTypeLabel':
      return r.paymentTypeLabel ?? ''
    case 'amount':
      return r.amount
  }
}

// fourn/facture/fapi/payments_report.php: the rows of the chosen month and the totals by payment mode, built
// by the server (one row per payment, not per allocation). There is no monthly PDF in the backend, so the
// period exports to CSV with exactly the figures on screen.
export function VendorPaymentsReportPage() {
  const now = new Date()
  // the live page builds a monthly PDF with "Create"; no key API does that, so the month and year here choose the period of the payments shown below
  const [applied, setApplied] = useState({ month: now.getMonth(), year: now.getFullYear() })
  const { data: report, isLoading } = usePurchasePaymentsReport(applied.year, applied.month)
  const built = useBuiltPaymentReports(applied.year)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')

  const rows = useMemo(() => report?.rows ?? [], [report])
  const years = Array.from({ length: 3 }, (_, i) => now.getFullYear() - i)

  const periodFiltered = rows
  const filtered = useMemo(() => periodFiltered.filter((r) => matchesSearch(r, search)), [periodFiltered, search])
  const { sorted, sort, toggleSort } = useSortableRows<PurchasePaymentRow, SortKey>(filtered, sortValue)
  const pageRows = sorted.slice((page - 1) * perPage, page * perPage)
  const total = report?.grandTotal ?? sorted.reduce((sum, r) => sum + r.amount, 0)

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }

  function handlePerPageChange(value: number) {
    setPerPage(value)
    setPage(1)
  }

  function getExportData() {
    const exportRows = sorted.map((r) => [r.ref, formatDateTimeAmPm(r.paymentDate), r.thirdPartyName || '-', r.paymentTypeLabel || '-', formatMoney(r.amount)])
    return { headers: COLUMN_LABELS, rows: exportRows }
  }

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="sticky -top-6 z-10 -mx-6 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-6 py-3 dark:bg-gray-950">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
            <FileBarChart2 size={20} className="text-brand" /> Payments reports for {applied.year}
          </h2>
          <p className="text-sm text-text-muted">Build the monthly supplier payments PDF and download the reports already built for the year.</p>
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        <Card className="!h-auto">
          <div className="flex flex-wrap items-end gap-3">
            <label className="block text-xs font-semibold uppercase tracking-wide text-text-faint">
              Month
              <select value={applied.month} onChange={(e) => setApplied({ ...applied, month: Number(e.target.value) })} className={`${selectCls} mt-1 block`}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold uppercase tracking-wide text-text-faint">
              Year
              <select value={applied.year} onChange={(e) => setApplied({ ...applied, year: Number(e.target.value) })} className={`${selectCls} mt-1 block`}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <label title={NO_PDF} className="ml-auto flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-text-faint opacity-50">
              <input type="checkbox" disabled /> Combine product report
            </label>
            <button type="button" disabled title={NO_PDF} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white opacity-50">
              Create
            </button>
          </div>
        </Card>

        <Card className="!h-auto !p-0">
          <h3 className="border-b border-border px-4 py-3 text-sm font-semibold text-text!">Built reports for {applied.year}</h3>
          <table data-no-autopage data-no-sort className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint">Reporting</th>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint">Size</th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-wide text-text-faint">Date</th>
              </tr>
            </thead>
            <tbody>
              {(built.data?.files ?? []).map((f, i) => (
                <tr key={`${f.name}-${i}`} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 text-text">
                    {f.url ? (
                      <BackendFileLink href={f.url} className="text-brand hover:underline">
                        {f.name}
                      </BackendFileLink>
                    ) : (
                      f.name
                    )}
                  </td>
                  <td className="px-4 py-2 text-text-muted">{f.size}</td>
                  <td className="px-4 py-2 text-right text-text-muted">{f.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {built.isError ? (
            <p className="px-4 py-5 text-center text-sm text-danger">Could not load the built reports.</p>
          ) : built.data && built.data.files.length === 0 ? (
            <div className="px-4 py-5 text-center text-sm text-text-muted">
              <p className="font-semibold text-text">No payment report built for {applied.year}</p>
              <p>Pick a month and year above, then press Create.</p>
            </div>
          ) : null}
        </Card>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-alt px-4 py-3">
          <span className="text-sm text-text-muted">
            Total paid in {MONTHS[applied.month]} {applied.year}
          </span>
          <span className="text-lg font-bold text-text!">{formatMoney(total)} ZMW</span>
        </div>
        {report && report.byMode.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs text-text-muted">
            {report.byMode.map((m) => (
              <span key={m.label} className="rounded-md border border-border bg-surface-alt px-2.5 py-1">
                {m.label}: <span className="font-semibold text-text!">{formatMoney(m.total)}</span>
              </span>
            ))}
          </div>
        )}
        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-border">
            <select
              value={perPage}
              onChange={(e) => handlePerPageChange(Number(e.target.value))}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="relative w-48">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search"
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text pl-8 pr-3 py-1.5"
              />
            </div>
            <TableExportButtons title={`Vendor Payments Report ${MONTHS[applied.month]} ${applied.year}`} getExportData={getExportData} />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <TheadRow>
                  {COLUMNS.map((col) => (
                    <Th key={col.key} sortKey={col.key} sort={sort} onSort={toggleSort} align={col.key === 'amount' ? 'right' : 'left'}>
                      {col.label}
                    </Th>
                  ))}
                </TheadRow>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={COLUMN_LABELS.length} className="px-4 py-4 text-text-faint italic">
                      Loading…
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMN_LABELS.length} className="px-4 py-4 text-text-faint italic">
                      {periodFiltered.length === 0 ? 'No vendor payments for this period' : `No vendor payments match "${search}".`}
                    </td>
                  </tr>
                ) : (
                  pageRows.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface-hover">
                      <td className="px-4 py-3 text-brand font-medium">{r.ref}</td>
                      <td className="px-4 py-3 text-text-muted whitespace-nowrap">{formatDateTimeAmPm(r.paymentDate)}</td>
                      <td className="px-4 py-3 text-text!">{r.thirdPartyName || '-'}</td>
                      <td className="px-4 py-3 text-text-muted">{r.paymentTypeLabel || '-'}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-text!">{formatMoney(r.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <ListPagination page={page} perPage={perPage} total={filtered.length} onPageChange={setPage} edgeToEdge />
    </div>
  )
}
