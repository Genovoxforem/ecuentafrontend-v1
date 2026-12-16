import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { fapi } from '../../../api/axios'
import { ROUTES } from '../../../routes'
import { StatusTabs, type StatusTab } from '../../../shared/components/StatusTabs'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'

// contrat/services_list.php since the Dec 2026 server update, titled "List of services" (contrat/js/services-list.js, an AcwsList): it reads
// contrat/fapi/services.php?format=rows, which also answers with the app key (checked on newecuenta 10 Dec 2026). The page asks the same call, so the
// tabs (search_status = the line's status_code), the search, the sort, the paging and the "Service lines" card totals are the server's own.
// newecuenta had no contract on 10 Dec 2026, so no row has been seen.
const STATUS_TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: 'inactive', label: 'Not running' },
  { key: 'running', label: 'Running' },
  { key: 'active', label: 'Active' },
  { key: 'expired', label: 'Expired' },
  { key: 'closed', label: 'Closed' },
  { key: 'draft', label: 'Draft' },
]
const STATUS_TEXT: Record<string, string> = { inactive: 'Not running', running: 'Running', active: 'Active', expired: 'Expired', closed: 'Closed', draft: 'Draft' }
const STATUS_STYLE: Record<string, string> = {
  running: 'bg-info-bg text-info-fg',
  active: 'bg-info-bg text-info-fg',
  expired: 'bg-danger-bg text-danger-fg',
  closed: 'bg-success-bg text-success-fg',
}

interface ServiceLine {
  id?: number
  line_id?: number
  contract_id: number
  contract_ref: string
  ref_customer?: string | null
  product_id?: number | null
  product_ref?: string | null
  product_label?: string | null
  service?: string | null
  socid?: number | null
  third_party_name?: string | null
  qty?: number | string | null
  total_ht?: number | string | null
  date_planned_start?: string | null
  date_planned_end?: string | null
  date_real_start?: string | null
  date_real_end?: string | null
  status_code?: string | null
  status_label?: string | null
}

interface RowsAnswer {
  rows: ServiceLine[]
  page: number
  pages: number
  filtered: number
  totals: { count?: number; running?: number; closed?: number }
}

const period = (from?: string | null, to?: string | null) => (
  <span className="whitespace-nowrap text-xs">
    {from || <span className="text-text-faint">—</span>} <span className="text-text-faint">→</span> {to || <span className="text-text-faint">—</span>}
  </span>
)

export function ServicesDetailsPage() {
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 15, q: '', sort: '', dir: 'asc' })

  const list = useQuery({
    queryKey: ['contracts', 'services', 'rows', status, query],
    queryFn: async ({ signal }) => {
      const params = { format: 'rows', page: query.page, per: query.per, q: query.q, search_status: status, ...(query.sort ? { sort: query.sort, dir: query.dir } : {}) }
      return (await fapi.get<RowsAnswer>('/contrat/fapi/services.php', { params, signal })).data
    },
    placeholderData: (prev) => prev,
  })
  const totals = list.data?.totals ?? {}

  const columns = useMemo<DataColumn<ServiceLine>[]>(
    () => [
      {
        key: 'contract',
        header: 'Contract',
        sort: true,
        cell: (s) => (
          <>
            <Link to={ROUTES.contractDetail.replace(':id', String(s.contract_id))} className="font-semibold text-brand hover:underline">
              {s.contract_ref}
            </Link>
            {s.ref_customer && <div className="text-xs text-text-faint">{s.ref_customer}</div>}
          </>
        ),
      },
      {
        key: 'service',
        header: 'Service',
        sort: true,
        cell: (s) =>
          s.product_id ? (
            <>
              <Link to={ROUTES.productDetail.replace(':id', String(s.product_id))} className="font-semibold text-brand hover:underline">
                {s.product_ref}
              </Link>{' '}
              <span className="text-text-faint">— {s.product_label}</span>
            </>
          ) : (
            s.service || '—'
          ),
      },
      {
        key: 'third_party',
        header: 'Third Party',
        sort: true,
        cell: (s) =>
          s.socid ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(s.socid))} className="text-brand hover:underline">
              {s.third_party_name}
            </Link>
          ) : (
            s.third_party_name
          ),
      },
      { key: 'qty', header: 'Qty', num: true, cell: (s) => String(s.qty ?? '') },
      { key: 'amount', header: 'Amount', num: true, cell: (s) => `ZMW ${formatMoney(Number(s.total_ht) || 0)}` },
      { key: 'date_start', header: 'Planned period', sort: true, cell: (s) => period(s.date_planned_start, s.date_planned_end) },
      { key: 'actual', header: 'Actual period', cell: (s) => period(s.date_real_start, s.date_real_end) },
      {
        key: 'status',
        header: 'Status',
        sort: true,
        fit: true,
        cell: (s) => (
          <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[s.status_code ?? ''] ?? 'bg-surface-hover text-text-muted'}`}>
            {STATUS_TEXT[s.status_code ?? ''] ?? s.status_label ?? ''}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Service lines across contracts — planned vs actual periods and run status.</BannerNote>
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        <ListKpiRow count={1}>
          <ListKpiCard
            label="Service lines"
            value={formatNumber(totals.count ?? 0)}
            caption={`${formatNumber(totals.running ?? 0)} running · ${formatNumber(totals.closed ?? 0)} closed`}
          />
        </ListKpiRow>
        <DataTable
          mode="server"
          columns={columns}
          rows={list.data?.rows}
          loading={list.isLoading}
          fetching={list.isFetching}
          error={list.error}
          onRetry={() => void list.refetch()}
          query={query}
          onQueryChange={setQuery}
          pageInfo={list.data ? { page: list.data.page, pages: list.data.pages, filtered: list.data.filtered } : undefined}
          searchPlaceholder="Search contract, third party, service…"
          getRowId={(s, i) => String(s.line_id ?? s.id ?? i)}
          emptyTitle="No service lines"
          emptyText="Adjust the filters or create a contract."
          leading={
            <StatusTabs
              tabs={STATUS_TABS}
              value={status}
              onChange={(key) => {
                setStatus(key)
                setQuery((prev) => ({ ...prev, page: 1 }))
              }}
            />
          }
          canClear={Boolean(status)}
          onClear={() => setStatus('')}
          exportTitle="List of services"
          exportData={(rows) => ({
            headers: ['Contract', 'Service', 'Third Party', 'Qty', 'Amount', 'Planned period', 'Actual period', 'Status'],
            rows: rows.map((s) => [
              s.contract_ref,
              s.product_id ? `${s.product_ref} — ${s.product_label}` : (s.service ?? ''),
              s.third_party_name ?? '',
              String(s.qty ?? ''),
              `ZMW ${formatMoney(Number(s.total_ht) || 0)}`,
              `${s.date_planned_start || '—'} → ${s.date_planned_end || '—'}`,
              `${s.date_real_start || '—'} → ${s.date_real_end || '—'}`,
              STATUS_TEXT[s.status_code ?? ''] ?? s.status_label ?? '',
            ]),
          })}
        />
      </div>
    </div>
  )
}
