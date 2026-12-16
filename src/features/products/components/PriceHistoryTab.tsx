import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Layers, Undo2, X, CircleCheck } from 'lucide-react'
import { Card, TodayStatCard } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { ROUTES } from '../../../routes'
import { formatNumber } from '../../../utils/format'
import { getPriceAudit, getPriceAuditBatch, PRICES_KEY, priceDate, priceMoney, type PriceAuditLine, type PriceAuditRow } from '../productPrices.data'

const rowBtn = 'rounded-md border border-input-border px-2 py-1 text-xs font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const LINE_HEADERS = ['Ref', 'Label', 'Level', 'Status', 'Base', 'Old HT', 'Old TTC', 'New HT', 'New TTC', 'New min', 'Message']
const text = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const lineCells = (x: PriceAuditLine) => [x.ref, x.label, text(x.level), x.status, x.base, text(x.old_ht), text(x.old_ttc), text(x.new_ht), text(x.new_ttc), text(x.new_min), x.message || x.undo || '']

// The server refuses an undo sent with the app key (see productPrices.data.ts).
const NO_UNDO = 'Undo is not available yet: the server refuses it from this app.'

// The "Update history" tab: every bulk-update batch and what it changed.
export function PriceHistoryTab() {
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: 25, q: '', sort: '', dir: 'desc' })
  const [open, setOpen] = useState('')
  const audit = useQuery({ queryKey: [...PRICES_KEY, 'audit', query.q.trim(), query.page, query.per], queryFn: () => getPriceAudit(query.q.trim(), query.page, query.per), placeholderData: keepPreviousData })

  const columns: DataColumn<PriceAuditRow>[] = [
    { key: 'id', header: 'Batch', cell: (x) => <b className="text-text!">{x.id}</b> },
    { key: 'date', header: 'Date', cell: (x) => priceDate(x.date) },
    { key: 'user', header: 'By', cell: (x) => x.user },
    { key: 'summary', header: 'Rule', cell: (x) => <span title={x.summary}>{x.summary.length > 48 ? `${x.summary.slice(0, 46)}…` : x.summary}</span> },
    { key: 'changed', header: 'Changed', num: true, cell: (x) => formatNumber(x.counts.changed) },
    { key: 'skipped', header: 'Skipped', num: true, cell: (x) => formatNumber(x.counts.skipped) },
    { key: 'failed', header: 'Failed', num: true, cell: (x) => formatNumber(x.counts.failed) },
    {
      key: 'status',
      header: 'Status',
      fit: true,
      cell: (x) => (
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${x.undone ? 'bg-surface-hover text-text-muted' : x.final ? 'bg-success/15 text-success' : 'bg-warning-bg text-warning-fg'}`}>{x.undone ? 'Undone' : x.final ? 'Applied' : 'Interrupted'}</span>
      ),
    },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (x) => (
        <span className="flex justify-end gap-1 whitespace-nowrap">
          <button type="button" className={rowBtn} onClick={() => setOpen(x.id)}>
            Details
          </button>
          <button type="button" className={rowBtn + ' text-danger'} disabled title={NO_UNDO}>
            Undo
          </button>
        </span>
      ),
    },
  ]
  const kpi = audit.data?.kpi
  const p = audit.data?.pagination

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TodayStatCard label="Batches" value={kpi ? formatNumber(kpi.batches) : '—'} caption="bulk updates" icon={Layers} color="blue" />
        <TodayStatCard label="Prices changed" value={kpi ? formatNumber(kpi.changed) : '—'} caption="all batches" icon={CircleCheck} color="green" />
        <TodayStatCard label="Undone" value={kpi ? formatNumber(kpi.undone) : '—'} caption="batches" icon={Undo2} color="violet" />
      </div>
      <p className="text-xs text-text-faint">{NO_UNDO}</p>
      <div className="flex min-h-80 flex-1 flex-col">
        <DataTable
          mode="server"
          columns={columns}
          rows={audit.isLoading ? undefined : (audit.data?.items ?? [])}
          loading={audit.isLoading}
          fetching={audit.isFetching}
          error={audit.error}
          onRetry={() => void audit.refetch()}
          query={query}
          onQueryChange={setQuery}
          pageInfo={p ? { page: p.page, pages: p.pages, filtered: p.total } : undefined}
          perPageOptions={[25, 50, 100]}
          searchPlaceholder="Batch, user or rule…"
          emptyTitle="No bulk update yet"
          emptyText="Batches applied from Bulk update are listed here, with undo."
          getRowId={(x) => x.id}
        />
      </div>
      {open && <BatchDetails id={open} onClose={() => setOpen('')} />}
    </div>
  )
}

function BatchDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const batch = useQuery({ queryKey: [...PRICES_KEY, 'auditBatch', id], queryFn: () => getPriceAuditBatch(id) })
  const rows = batch.data?.rows ?? []
  return (
    <Card className="!h-auto space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-text!">{id}</b>
        <span className="text-sm text-text-muted">{batch.data?.summary}</span>
        <div className="ml-auto flex items-center gap-2">
          <TableExportButtons title={id} formats={['csv']} getExportData={() => ({ headers: LINE_HEADERS, rows: rows.map(lineCells) })} />
          <button type="button" className={rowBtn + ' inline-flex items-center gap-1'} onClick={onClose}>
            <X size={12} /> Close
          </button>
        </div>
      </div>
      {batch.isLoading ? (
        <p className="text-sm text-text-faint">Loading…</p>
      ) : batch.isError ? (
        <p className="text-sm text-danger">{batch.error instanceof Error ? batch.error.message : 'Could not load this batch.'}</p>
      ) : (
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-surface">
              <tr className="border-b border-border text-left text-xs text-text-faint">
                {['Product', 'Level', 'Status', 'Base', 'Old HT', 'Old TTC', 'New HT', 'New TTC', 'New min', 'Message / undo'].map((h) => (
                  <th key={h} className="px-2 py-1.5 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={`${x.id}-${i}`} className="border-b border-border">
                  <td className="px-2 py-1.5">
                    <Link to={ROUTES.productDetail.replace(':id', String(x.id))} className="font-semibold text-brand hover:underline">
                      {x.ref || `#${x.id}`}
                    </Link>
                    <span className="block text-xs text-text-muted">{x.label}</span>
                  </td>
                  <td className="px-2 py-1.5">{x.level}</td>
                  <td className="px-2 py-1.5">{x.status}</td>
                  <td className="px-2 py-1.5">{x.base}</td>
                  {[x.old_ht, x.old_ttc, x.new_ht, x.new_ttc, x.new_min].map((n, j) => (
                    <td key={j} className="px-2 py-1.5 tabular-nums">
                      {priceMoney(n)}
                    </td>
                  ))}
                  <td className="px-2 py-1.5 text-text-muted">{x.message || x.undo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
