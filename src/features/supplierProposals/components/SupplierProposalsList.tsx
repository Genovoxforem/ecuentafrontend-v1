import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { ListDateRange, ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import type { SupplierProposalRange, SupplierProposalRow, SupplierProposalsSummary } from '../supplierProposals.queries'

// The live list "Vendor Quotation" (supplier_proposal/list.php + supplier_proposal/js/supplier-proposal-list.js, AcwsList config read
// 18 Dec 2026): status tabs, search "ref, supplier, note, amount", "Creation date from / to" (sent to the server), four cards that count
// what the table holds, the columns below and a "Filtered totals (N proposals)" footer.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Validated', codes: [1] },
  { key: '2', label: 'Signed', codes: [2] },
  { key: '3', label: 'Not signed', codes: [3] },
  { key: '4', label: 'Closed', codes: [4] },
]
const HEADERS = ['Ref', 'Supplier', 'City', 'Zip Code', 'Validation Date', 'Delivery Date', 'Amount (excl. tax)', 'Amount (incl. tax)', 'Author', 'Status']

function matchesSearch(p: SupplierProposalRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [p.ref, p.vendor, p.note, String(p.amountExclTax), String(p.amountInclTax), formatMoney(p.amountInclTax)].some((field) => field.toLowerCase().includes(q))
}

export function SupplierProposalsList({ summary, range, onRangeChange }: { summary: SupplierProposalsSummary; range: SupplierProposalRange; onRangeChange: (range: SupplierProposalRange) => void }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const rows = useMemo(() => summary.proposals.filter((p) => matchesStatus(STATUS_TABS, status, p.statusCode)), [summary.proposals, status])
  const shown = rows.filter((p) => matchesSearch(p, search))
  const cards = {
    suppliers: new Set(shown.map((p) => p.vendorId || p.vendor)).size,
    draft: shown.filter((p) => p.statusCode === 0).length,
    validated: shown.filter((p) => p.statusCode === 1).length,
    ttc: shown.reduce((s, p) => s + p.amountInclTax, 0),
    signed: shown.filter((p) => p.statusCode === 2).length,
    closed: shown.filter((p) => p.statusCode === 4).length,
  }

  const columns = useMemo<DataColumn<SupplierProposalRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        fit: true,
        cell: (p) => (
          <Link to={ROUTES.supplierProposalDetail.replace(':id', String(p.id))} className="text-brand hover:underline">
            {p.ref}
          </Link>
        ),
      },
      {
        key: 'vendor',
        header: 'Supplier',
        sort: true,
        cell: (p) =>
          p.vendorId ? (
            <Link to={`${ROUTES.customerDetail.replace(':id', String(p.vendorId))}?tab=vendor`} className="text-brand hover:underline">
              {p.vendor}
            </Link>
          ) : (
            p.vendor
          ),
      },
      { key: 'city', header: 'City', sort: true },
      { key: 'zip', header: 'Zip Code', cell: () => '' },
      { key: 'validationDate', header: 'Validation Date', sort: true, fit: true, value: (p) => p.validationIso },
      { key: 'plannedDelivery', header: 'Delivery Date', sort: true, fit: true, value: (p) => p.plannedDeliveryIso },
      { key: 'amountExclTax', header: 'Amount (excl. tax)', sort: true, num: true, cell: (p) => formatMoney(p.amountExclTax) },
      { key: 'amountInclTax', header: 'Amount (incl. tax)', num: true, cell: (p) => formatMoney(p.amountInclTax) },
      { key: 'author', header: 'Author' },
      { key: 'status', header: 'Status', sort: true, fit: true },
    ],
    [],
  )

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Manage and track supplier proposals</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <ListKpiRow count={4}>
          <ListKpiCard label="Suppliers" value={formatNumber(cards.suppliers)} caption="third-parties in this view" />
          <ListKpiCard label="Proposals" value={formatNumber(shown.length)} caption={`Draft: ${cards.draft} · Validated: ${cards.validated}`} />
          <ListKpiCard label="Total TTC" value={fmtZMW(cards.ttc)} caption="filtered set" />
          <ListKpiCard label="Signed / Closed" value={`${formatNumber(cards.signed)} / ${formatNumber(cards.closed)}`} caption="won proposals" tone="ok" />
        </ListKpiRow>
        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          getRowId={(p) => String(p.id)}
          initialQuery={{ sort: 'validationDate', dir: 'desc' }}
          searchPlaceholder="Search ref, supplier, note, amount…"
          searchMatch={(p, text) => matchesSearch(p, text)}
          onSearch={setSearch}
          resetKey={`${status}|${range.from}|${range.to}`}
          emptyTitle="No supplier proposals"
          emptyText="Adjust the filters or create a new supplier proposal."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={<ListDateRange fromLabel="Creation date from" toLabel="Creation date to" from={range.from} to={range.to} onFrom={(from) => onRangeChange({ ...range, from })} onTo={(to) => onRangeChange({ ...range, to })} />}
          canClear={Boolean(status || range.from || range.to)}
          onClear={() => {
            setStatus('')
            onRangeChange({ from: '', to: '' })
          }}
          exportTitle="Vendor Quotation"
          exportData={(list) => ({
            headers: HEADERS,
            rows: list.map((p) => [p.ref, p.vendor, p.city, '', p.validationDate, p.plannedDelivery, formatMoney(p.amountExclTax), formatMoney(p.amountInclTax), p.author, p.status]),
          })}
          footerRow={(list) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={6} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(list.length)} proposals)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((s, p) => s + p.amountExclTax, 0))}</th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(list.reduce((s, p) => s + p.amountInclTax, 0))}</th>
              <th colSpan={2} />
            </tr>
          )}
        />
      </div>
    </div>
  )
}
