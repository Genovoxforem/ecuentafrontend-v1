import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileDown, TriangleAlert, X as XIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ListDateRange, ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { isoInRange, usDateToIso } from '../../../utils/dates'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import { stripBackendPrefix } from '../../customers/customerDetailTabs.queries'
import type { QuotationRow, QuotationsSummary } from '../quotations.queries'

// comm/propal/list.php since the Dec 2026 server update (comm/propal/js/proposal-list.js, an AcwsList over quotation_ajax_list.php): its status tabs,
// search, proposal-date range, four cards, columns and "Filtered totals" footer. The tabs are the proposal's status codes.
// newecuenta had no proposals on 10 Dec 2026, so the cells and card counts could not be compared with real classic rows.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Open', codes: [1] },
  { key: '2', label: 'Signed', codes: [2] },
  { key: '3', label: 'Not signed', codes: [3] },
  { key: '4', label: 'Billed', codes: [4] },
]

function matchesSearch(quotation: QuotationRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [quotation.ref, quotation.refCustomer, quotation.thirdParty, String(quotation.amountExclTax), formatMoney(quotation.amountExclTax)].some((field) => field.toLowerCase().includes(q))
}

export function QuotationsList({ summary }: { summary: QuotationsSummary }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  // ?customerId= (a customer's Related Items "View all") narrows the list to that customer, as the classic list's socid.
  const customerIdParam = searchParams.get('customerId')
  const customerId = customerIdParam ? Number(customerIdParam) : null

  const rows = useMemo(
    () =>
      summary.quotations.filter(
        (q) => (customerId === null || q.socid === customerId) && matchesStatus(STATUS_TABS, status, q.statusCode) && isoInRange(usDateToIso(q.date), dateFrom, dateTo),
      ),
    [summary.quotations, customerId, status, dateFrom, dateTo],
  )
  const customerName = customerId ? summary.quotations.find((q) => q.socid === customerId)?.thirdParty : null

  // Like the classic cards, these count what the table holds: tab, dates and search.
  const shown = rows.filter((q) => matchesSearch(q, search))
  const cards = {
    customers: new Set(shown.map((q) => q.socid || q.thirdParty)).size,
    draft: shown.filter((q) => q.statusCode === 0).length,
    open: shown.filter((q) => q.statusCode === 1).length,
    ttc: shown.reduce((sum, q) => sum + q.amountInclTax, 0),
    signed: shown.filter((q) => q.statusCode === 2).length,
    billed: shown.filter((q) => q.statusCode === 4).length,
  }

  const columns = useMemo<DataColumn<QuotationRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        cell: (q) => (
          <span className="flex items-center gap-1.5 text-brand">
            {q.id ? (
              <Link to={ROUTES.quotationDetail.replace(':id', String(q.id))} className="hover:underline">
                {q.ref}
              </Link>
            ) : (
              q.ref
            )}
            {q.isLate && (
              <span title="Late — validity date has passed while this quotation is still open" className="shrink-0">
                <TriangleAlert size={13} className="text-warning" />
              </span>
            )}
            {q.documentUrl && (
              <a href={stripBackendPrefix(q.documentUrl)} target="_blank" rel="noreferrer" title="Download the generated PDF for this quotation" className="shrink-0 text-text-faint hover:text-brand">
                <FileDown size={13} />
              </a>
            )}
          </span>
        ),
      },
      { key: 'refCustomer', header: 'Ref. Customer' },
      { key: 'projectRef', header: 'Project' },
      {
        key: 'thirdParty',
        header: 'Third-party',
        sort: true,
        cell: (q) =>
          q.socid ? (
            <Link to={`${ROUTES.customerDetail.replace(':id', String(q.socid))}?tab=customer`} className="text-brand hover:underline">
              {q.thirdParty}
            </Link>
          ) : (
            q.thirdParty
          ),
      },
      { key: 'city', header: 'City' },
      { key: 'zipCode', header: 'Zip Code' },
      { key: 'date', header: 'Date', sort: true, fit: true, value: (q) => `${usDateToIso(q.date)} ${String(q.id).padStart(9, '0')}` },
      { key: 'endDate', header: 'End Validity', sort: true, fit: true, value: (q) => usDateToIso(q.endDate) },
      { key: 'amountExclTax', header: 'Amount (excl. tax)', sort: true, num: true, cell: (q) => formatMoney(q.amountExclTax) },
      { key: 'author', header: 'Author' },
      { key: 'salesRep', header: 'Sales Rep.' },
      { key: 'status', header: 'Status', sort: true },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as InvoicesList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Commercial proposals with validity dates and signature status.</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        {customerId && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm">
            <span className="text-text!">
              Showing only quotations for <span className="font-semibold">{customerName ?? `customer #${customerId}`}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete('customerId')
                setSearchParams(next)
              }}
              className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <XIcon size={12} /> Clear filter
            </button>
          </div>
        )}
        <ListKpiRow count={4}>
          <ListKpiCard label="Customers" value={formatNumber(cards.customers)} caption="third-parties in this view" />
          <ListKpiCard label="Proposals" value={formatNumber(shown.length)} caption={`Draft: ${cards.draft} · Open: ${cards.open}`} />
          <ListKpiCard label="Total TTC" value={fmtZMW(cards.ttc)} caption="filtered set" />
          <ListKpiCard label="Signed / Billed" value={`${formatNumber(cards.signed)} / ${formatNumber(cards.billed)}`} caption="won proposals" tone="ok" />
        </ListKpiRow>

        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          getRowId={(q) => String(q.id || q.ref)}
          initialQuery={{ sort: 'date', dir: 'desc' }}
          searchPlaceholder="Search ref, customer ref, third-party, amount…"
          searchMatch={(q, text) => matchesSearch(q, text)}
          onSearch={setSearch}
          resetKey={`${status}|${dateFrom}|${dateTo}|${customerId ?? ''}`}
          emptyTitle="No proposals"
          emptyText="Adjust the filters or create a new proposal."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={<ListDateRange fromLabel="Proposal date from" toLabel="Proposal date to" from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} />}
          canClear={Boolean(status || dateFrom || dateTo)}
          onClear={() => {
            setStatus('')
            setDateFrom('')
            setDateTo('')
          }}
          exportTitle="List of Quotations"
          exportData={(list) => ({
            headers: ['Ref', 'Ref. Customer', 'Project', 'Third-party', 'City', 'Zip Code', 'Date', 'End Validity', 'Amount (excl. tax)', 'Author', 'Sales Rep.', 'Status'],
            rows: list.map((q) => [q.ref, q.refCustomer, q.projectRef, q.thirdParty, q.city, q.zipCode, q.date, q.endDate, formatMoney(q.amountExclTax), q.author, q.salesRep, q.status]),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={8} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(list.length)} proposals)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((sum, q) => sum + q.amountExclTax, 0))}</th>
              <th colSpan={3} />
            </tr>
          )}
        />
      </div>
    </div>
  )
}
