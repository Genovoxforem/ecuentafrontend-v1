import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import { StatusTabs, matchesStatus, type StatusTab } from '../../../shared/components/StatusTabs'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ListDateRange, ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { isoInRange, usDateToIso } from '../../../utils/dates'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatNumber } from '../../../utils/format'
import type { ContractRow, ContractsSummary } from '../contracts.queries'

// contrat/list.php since the Dec 2026 server update (contrat/js/contract-list.js, an AcwsList over list_ajax.php): its status tabs, search,
// contract-date range, four cards and columns. The tabs are the contract's status (0 draft, 1 validated, 2 closed).
// newecuenta had no contracts on 10 Dec 2026, so the cells and card counts could not be compared with real classic rows.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft', codes: [0] },
  { key: '1', label: 'Validated', codes: [1] },
  { key: '2', label: 'Closed', codes: [2] },
]

const dash = (n: number) => (n === 0 ? '-' : String(n))

function matchesSearch(contract: ContractRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [contract.ref, contract.refCustomer, contract.refVendor, contract.thirdParty].some((field) => field.toLowerCase().includes(q))
}

export function ContractsList({ summary }: { summary: ContractsSummary }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const rows = useMemo(
    () => summary.contracts.filter((c) => matchesStatus(STATUS_TABS, status, c.statusCode) && isoInRange(usDateToIso(c.contractDate), dateFrom, dateTo)),
    [summary.contracts, status, dateFrom, dateTo],
  )
  // Like the classic cards, these count what the table holds: tab, dates and search.
  const shown = rows.filter((c) => matchesSearch(c, search))
  const cards = {
    thirdParties: new Set(shown.map((c) => c.thirdPartyId ?? c.thirdParty)).size,
    running: shown.reduce((sum, c) => sum + c.inProgress, 0),
    expired: shown.reduce((sum, c) => sum + c.expired, 0),
  }

  const columns = useMemo<DataColumn<ContractRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        cell: (c) =>
          c.id ? (
            <Link to={ROUTES.contractDetail.replace(':id', String(c.id))} className="text-brand hover:underline">
              {c.ref}
            </Link>
          ) : (
            c.ref
          ),
      },
      { key: 'refCustomer', header: 'Ref. Customer' },
      { key: 'refVendor', header: 'Ref. Supplier' },
      {
        key: 'thirdParty',
        header: 'Third-party',
        sort: true,
        cell: (c) =>
          c.thirdPartyId ? (
            <Link to={ROUTES.customerDetail.replace(':id', c.thirdPartyId)} className="text-brand hover:underline">
              {c.thirdParty}
            </Link>
          ) : (
            c.thirdParty
          ),
      },
      { key: 'salesRep', header: 'Sales Reps.' },
      { key: 'contractDate', header: 'Contract Date', sort: true, fit: true, value: (c) => usDateToIso(c.contractDate) },
      { key: 'endDateOfServices', header: 'End of Active Services', sort: true, fit: true, value: (c) => usDateToIso(c.endDateOfServices) },
      { key: 'notRunning', header: 'Not Running', fit: true, cell: (c) => dash(c.notRunning) },
      { key: 'inProgress', header: 'In Progress', fit: true, cell: (c) => dash(c.inProgress) },
      { key: 'expired', header: 'Expired', fit: true, cell: (c) => dash(c.expired) },
      { key: 'closed', header: 'Closed', fit: true, cell: (c) => dash(c.closed) },
    ],
    [],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as InvoicesList.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Contracts with their service line status — not running, in progress, expired and closed.</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <ListKpiRow count={4}>
          <ListKpiCard label="Contracts" value={formatNumber(shown.length)} caption="filtered set" />
          <ListKpiCard label="Third parties" value={formatNumber(cards.thirdParties)} caption="in this view" />
          <ListKpiCard label="Running services" value={formatNumber(cards.running)} caption="across listed contracts" tone="ok" />
          <ListKpiCard label="Expired services" value={formatNumber(cards.expired)} caption="need attention" tone="warn" />
        </ListKpiRow>

        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          getRowId={(c) => String(c.id ?? c.ref)}
          initialQuery={{ sort: 'contractDate', dir: 'desc' }}
          searchPlaceholder="Search ref, customer ref, third-party…"
          searchMatch={(c, q) => matchesSearch(c, q)}
          onSearch={setSearch}
          resetKey={`${status}|${dateFrom}|${dateTo}`}
          emptyTitle="No contracts"
          emptyText="Adjust the filters or create a new contract."
          leading={<StatusTabs tabs={STATUS_TABS} value={status} onChange={setStatus} />}
          filters={<ListDateRange fromLabel="Contract date from" toLabel="Contract date to" from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} />}
          canClear={Boolean(status || dateFrom || dateTo)}
          onClear={() => {
            setStatus('')
            setDateFrom('')
            setDateTo('')
          }}
          exportTitle="List of contracts"
          exportData={(list) => ({
            headers: ['Ref', 'Ref. Customer', 'Ref. Supplier', 'Third-party', 'Sales Reps.', 'Contract Date', 'End of Active Services', 'Not Running', 'In Progress', 'Expired', 'Closed'],
            rows: list.map((c) => [c.ref, c.refCustomer, c.refVendor, c.thirdParty, c.salesRep, c.contractDate, c.endDateOfServices, dash(c.notRunning), dash(c.inProgress), dash(c.expired), dash(c.closed)]),
          })}
        />
      </div>
    </div>
  )
}
