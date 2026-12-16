import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Play } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { usDateFromIso } from '../../../utils/dates'
import { formatMoney, formatNumber } from '../../../utils/format'
import { useInvoiceTemplates, type InvoiceTemplateRow } from '../invoiceTemplates.queries'
import { templateKpis } from '../templateKpis.data'

// compta/facture/invoicetemplate_list.php since the Dec 2026 server update, titled "Recurring invoices" (compta/sales/js/recurring-invoices-list.js, an
// AcwsList): its status tabs, the Recurring and Frequency unit choices, the four cards, the "N pending" count, columns and "Filtered totals" footer.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Active', codes: [1] },
  { key: '-1', label: 'Suspended', codes: [-1] },
]
const UNIT_LABEL: Record<string, string> = { d: 'day', m: 'month', y: 'year' }
const CONTROL = 'rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

// "1 × month", "3 × months", "—" when the template does not recur (the classic list's freqTxt)
function frequencyText(r: InvoiceTemplateRow): string {
  if (!(r.frequency > 0)) return '—'
  return `${r.frequency} × ${UNIT_LABEL[r.frequencyUnit] ?? r.frequencyUnit}${r.frequency > 1 ? 's' : ''}`
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function matchesSearch(r: InvoiceTemplateRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [r.ref, r.thirdParty ?? ''].some((field) => field.toLowerCase().includes(q))
}

export function TemplateInvoicesPage() {
  const { data, isLoading, error, refetch } = useInvoiceTemplates()
  const [status, setStatus] = useState('')
  const [recurring, setRecurring] = useState('')
  const [unit, setUnit] = useState('')
  const [search, setSearch] = useState('')

  const all = useMemo(() => data?.items ?? [], [data])
  const rows = useMemo(
    () =>
      data
        ? all.filter(
            (r) => matchesStatus(STATUS_TABS, status, r.statusCode) && (recurring === '' || (r.isRecurring ? '1' : '0') === recurring) && (unit === '' || r.frequencyUnit === unit),
          )
        : undefined,
    [data, all, status, recurring, unit],
  )
  // Like the classic cards, these count what the table holds.
  const kpis = templateKpis((rows ?? []).filter((r) => matchesSearch(r, search)))
  // The "N pending" count: active templates whose next generation date has come (on newecuenta, 10 Dec 2026, the server's own dueCount was 1 for the
  // one active template due 11/05/2026).
  const pending = all.filter((r) => r.statusCode === 1 && r.dateNextGen && r.dateNextGen <= today()).length

  const columns = useMemo<DataColumn<InvoiceTemplateRow>[]>(
    () => [
      { key: 'ref', header: 'Ref', sort: true, cell: (r) => <span className="font-bold">{r.ref}</span> },
      {
        key: 'thirdParty',
        header: 'Third-party',
        sort: true,
        value: (r) => r.thirdParty ?? '',
        cell: (r) =>
          r.socid ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="text-brand hover:underline">
              {r.thirdParty}
            </Link>
          ) : (
            r.thirdParty
          ),
      },
      { key: 'amountExclTax', header: 'Amount HT', sort: true, num: true, cell: (r) => formatMoney(r.amountExclTax) },
      { key: 'vat', header: 'VAT', num: true, cell: (r) => formatMoney(r.vat) },
      { key: 'amountInclTax', header: 'Amount TTC', sort: true, num: true, cell: (r) => formatMoney(r.amountInclTax) },
      { key: 'recurring', header: 'Recurring', fit: true, cell: (r) => (r.frequency > 0 ? 'Yes' : 'No') },
      { key: 'frequency', header: 'Frequency', sort: true, fit: true, value: (r) => r.frequency, cell: frequencyText },
      { key: 'nbGenDone', header: 'Gen. Done', sort: true, fit: true, cell: (r) => `${formatNumber(r.nbGenDone)}${r.nbGenMax > 0 ? ` / ${formatNumber(r.nbGenMax)}` : ''}` },
      { key: 'dateLastGen', header: 'Last Generation', sort: true, fit: true, value: (r) => r.dateLastGen ?? '', cell: (r) => (r.dateLastGen ? usDateFromIso(r.dateLastGen) : '—') },
      { key: 'dateNextGen', header: 'Next Execution', sort: true, fit: true, value: (r) => r.dateNextGen ?? '', cell: (r) => (r.dateNextGen ? usDateFromIso(r.dateNextGen) : '—') },
      {
        key: 'status',
        header: 'Status',
        sort: true,
        fit: true,
        value: (r) => r.statusLabel,
        cell: (r) => (
          <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${r.statusLabel === 'Active' ? 'bg-success-bg text-success-fg' : r.statusLabel === 'Suspended' ? 'bg-warning-bg text-warning-fg' : 'bg-surface-hover text-text-muted'}`}>
            {r.statusLabel}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Recurring invoice</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <ListKpiRow count={4}>
          <ListKpiCard label="Templates" value={formatNumber(kpis.templates)} caption="in this view" />
          <ListKpiCard label="Active" value={formatNumber(kpis.active)} caption="recurring & running" tone="ok" />
          <ListKpiCard label="Suspended" value={formatNumber(kpis.suspended)} caption="paused templates" tone="warn" />
          <ListKpiCard label="Total TTC" value={`${kpis.totalTtc} ZMW`} caption={`next run: ${kpis.nextRun}`} />
        </ListKpiRow>

        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          loading={isLoading}
          error={error}
          onRetry={() => void refetch()}
          getRowId={(r) => String(r.id)}
          initialQuery={{ sort: 'ref', dir: 'asc' }}
          searchPlaceholder="Search ref or third-party…"
          searchMatch={matchesSearch}
          onSearch={setSearch}
          resetKey={`${status}|${recurring}|${unit}`}
          emptyTitle="No recurring invoices"
          emptyText="Adjust the filters or create a new template."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={
            <>
              <select aria-label="Recurring" value={recurring} onChange={(e) => setRecurring(e.target.value)} className={CONTROL}>
                <option value="">Recurring</option>
                <option value="1">Yes</option>
                <option value="0">No</option>
              </select>
              <select aria-label="Frequency unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={CONTROL}>
                <option value="">Frequency unit</option>
                <option value="d">Day</option>
                <option value="m">Month</option>
                <option value="y">Year</option>
              </select>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${pending > 0 ? 'bg-warning-bg text-warning-fg' : 'bg-surface-hover text-text-muted'}`}>
                <Clock size={12} /> {formatNumber(pending)} pending
              </span>
              {/* the classic button posts action=run_due to the session-only list endpoint; this app has no JSON call for it */}
              <button type="button" disabled title="Running the due templates is not available in this app yet." className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text-muted disabled:opacity-60">
                <Play size={12} /> Run recurring
              </button>
            </>
          }
          canClear={Boolean(status || recurring || unit)}
          onClear={() => {
            setStatus('')
            setRecurring('')
            setUnit('')
          }}
          exportTitle="Recurring invoices"
          exportData={(list) => ({
            headers: ['Ref', 'Third-party', 'Amount HT', 'VAT', 'Amount TTC', 'Recurring', 'Frequency', 'Gen. Done', 'Last Generation', 'Next Execution', 'Status'],
            rows: list.map((r) => [
              r.ref,
              r.thirdParty ?? '',
              formatMoney(r.amountExclTax),
              formatMoney(r.vat),
              formatMoney(r.amountInclTax),
              r.frequency > 0 ? 'Yes' : 'No',
              frequencyText(r),
              `${r.nbGenDone}${r.nbGenMax > 0 ? ` / ${r.nbGenMax}` : ''}`,
              r.dateLastGen ? usDateFromIso(r.dateLastGen) : '—',
              r.dateNextGen ? usDateFromIso(r.dateNextGen) : '—',
              r.statusLabel,
            ]),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={2} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(list.length)} templates)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, r) => sum + r.amountExclTax, 0))}</th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, r) => sum + r.vat, 0))}</th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, r) => sum + r.amountInclTax, 0))}</th>
              <th colSpan={6} />
            </tr>
          )}
        />
      </div>
    </div>
  )
}
