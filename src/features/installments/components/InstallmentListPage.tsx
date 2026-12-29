import { useState, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp, Download, Plus } from 'lucide-react'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ScrollCard, STICKY_THEAD, StickyListLayout } from '../../../shared/components/layout/StickyListLayout'
import { ListPagination } from '../../../shared/components/ListPagination'
import { inputClasses } from '../../../shared/components/forms/FormField'
import { ROUTES } from '../../../routes'
import { AssetKpi, Cur, EmptyState, KpiRow, NoticeStrip, Segmented } from '../../fixedAsset/components/AssetUi'
import { GHOST_BTN, PRIMARY_BTN, TD, TDR, TH, THR, useDebounced, useNotice } from '../../fixedAsset/assetUiHelpers'
import { fmtDate, int, money } from '../../fixedAsset/assetModels'
import { useInstallmentTemplates, useLaybyZraEnabled, usePlanList, type PlanQuery } from '../installments.data'
import { downloadInstallmentFile } from '../installmentService'
import { apiFailure, payPath, planPath, invoicePath } from '../installmentHelpers'
import { FILTER_INPUT, FilterField, InstallmentHeading, InstallmentSubNav, Meter, QueryStates, StatusBadge, ZraBadge } from './InstallmentUi'

const PAGE_SIZE = 25
const STATUSES: Array<[string, string]> = [
  ['', 'All'],
  ['active', 'Active'],
  ['overdue', 'Overdue'],
  ['draft', 'Draft'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
]

function SortTh({ label, sortKey, sort, dir, onSort, right }: { label: string; sortKey: string; sort: string; dir: 'asc' | 'desc'; onSort: (k: string) => void; right?: boolean }) {
  const on = sort === sortKey
  return (
    <th className={right ? THR : TH} aria-sort={on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey)} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text">
        {label}
        {on && (dir === 'asc' ? <ChevronUp size={12} /> : <ChevronDown size={12} />)}
      </button>
    </th>
  )
}

// Installment plans (classic installment/list.php): totals tiles, status tabs, the filters, the sortable list, CSV and Create. Search,
// filters, sort and paging are done by installment/api/plans.php?action=list.
export function InstallmentListPage({ icon }: { icon: ComponentType<{ size?: number; className?: string }> }) {
  const params = new URLSearchParams(window.location.search)
  const [search, setSearch] = useState(params.get('q') ?? '')
  const q = useDebounced(search)
  const [status, setStatus] = useState(params.get('status') ?? '')
  const [f, setF] = useState({ due_from: '', due_to: '', from: '', to: '', template: '', currency: '' })
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState('created')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')
  const { notice, show } = useNotice()

  // The plan list is asked first; the ZRA switch and the template filter list follow, so the table is not queued behind them.
  const query: PlanQuery = { q, status, ...f, page, limit: PAGE_SIZE, sort, dir }
  const list = usePlanList(query)
  const zra = useLaybyZraEnabled().data === true
  const templates = useInstallmentTemplates(!!list.data)
  const data = list.data
  const filtered = !!(q || status || Object.values(f).some(Boolean))
  const setFilter = (k: keyof typeof f, v: string) => {
    setF((cur) => ({ ...cur, [k]: v }))
    setPage(1)
  }
  const onSort = (key: string) => {
    setDir(sort === key && dir === 'asc' ? 'desc' : 'asc')
    setSort(key)
  }

  async function exportCsv() {
    try {
      await downloadInstallmentFile('reports.php', { action: 'summary', format: 'csv', status: status === 'overdue' ? 'active' : status }, 'installment-summary.csv')
    } catch (e) {
      show(apiFailure(e, 'Could not export the plans.'), 'bad')
    }
  }

  const t = data?.totals
  return (
    <StickyListLayout
      header={
        <>
          <InBanner>
            {data?.rights.create && (
              <Link to={ROUTES.installmentNew} className={PRIMARY_BTN}>
                <Plus size={14} /> Create Layby
              </Link>
            )}
          </InBanner>
          <InstallmentHeading icon={icon} title="Layby plans">
            Every layby plan with its progress, next due date and status.
          </InstallmentHeading>
          <InstallmentSubNav active="list" />
          <NoticeStrip notice={notice} />
        </>
      }
    >
      <QueryStates loading={list.isLoading} error={list.error} onRetry={() => list.refetch()} what="the layby plans" />

      {data && t && (
        <>
          <KpiRow>
            <AssetKpi label="Plans" value={int(data.pagination.total)} note="in this view" />
            <AssetKpi label="Layby amount" value={<Cur value={t.amount} currency="ZMW" />} note="active + completed" />
            <AssetKpi label="Collected" value={<Cur value={t.paid} currency="ZMW" />} note={t.amount ? `${Math.round((t.paid / t.amount) * 100)}% of scheduled` : ''} tone="ok" />
            <AssetKpi
              label="Outstanding"
              value={<Cur value={t.outstanding} currency="ZMW" />}
              note={(t.overdue_amount ?? 0) > 0 ? `Overdue: ${money(t.overdue_amount ?? 0)} ZMW (${int(t.overdue_plans ?? 0)} plan${t.overdue_plans === 1 ? '' : 's'})` : 'No overdue'}
              tone={t.outstanding ? 'warn' : 'ok'}
            />
          </KpiRow>

          <Card className="!h-auto !p-0 shrink-0">
            <div className="flex flex-wrap items-center gap-2 p-3">
              <Segmented
                label="Status"
                options={STATUSES}
                value={status}
                onChange={(v) => {
                  setStatus(v)
                  setPage(1)
                }}
              />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Search plan, invoice, customer…"
                aria-label="Search plans"
                className={`${inputClasses} !w-52`}
              />
              <FilterField label="Next due from">
                <input type="date" aria-label="Next due from" value={f.due_from} onChange={(e) => setFilter('due_from', e.target.value)} className={FILTER_INPUT} />
              </FilterField>
              <FilterField label="Next due to">
                <input type="date" aria-label="Next due to" value={f.due_to} onChange={(e) => setFilter('due_to', e.target.value)} className={FILTER_INPUT} />
              </FilterField>
              <FilterField label="Created from">
                <input type="date" aria-label="Created from" value={f.from} onChange={(e) => setFilter('from', e.target.value)} className={FILTER_INPUT} />
              </FilterField>
              <FilterField label="Created to">
                <input type="date" aria-label="Created to" value={f.to} onChange={(e) => setFilter('to', e.target.value)} className={FILTER_INPUT} />
              </FilterField>
              <select aria-label="Plan" value={f.template} onChange={(e) => setFilter('template', e.target.value)} className={FILTER_INPUT}>
                <option value="">All plans</option>
                {(templates.data?.items ?? []).map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.label}
                  </option>
                ))}
              </select>
              <input aria-label="Currency" placeholder="Currency" value={f.currency} onChange={(e) => setFilter('currency', e.target.value.toUpperCase())} className={`${FILTER_INPUT} !w-28`} />
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setF({ due_from: '', due_to: '', from: '', to: '', template: '', currency: '' })
                  setPage(1)
                }}
                className={GHOST_BTN}
              >
                Clear filters
              </button>
              {data.rights.export && (
                <button type="button" onClick={exportCsv} className={`${GHOST_BTN} ml-auto`}>
                  <Download size={14} /> CSV
                </button>
              )}
            </div>
          </Card>

          <ScrollCard>
            {data.items.length === 0 ? (
              <EmptyState title={`No layby plan${filtered ? ' matches' : ' yet'}`}>
                {data.rights.create && (
                  <>
                    Start with{' '}
                    <Link to={ROUTES.installmentNew} className="text-brand hover:underline">
                      Create installment
                    </Link>
                    .
                  </>
                )}
              </EmptyState>
            ) : (
              <div className={list.isPlaceholderData ? 'opacity-60' : ''}>
                <table className="w-full text-sm">
                  <thead className={STICKY_THEAD}>
                    <tr className="border-b border-border bg-surface">
                      <SortTh label="Plan" sortKey="ref" sort={sort} dir={dir} onSort={onSort} />
                      <th className={TH}>
                        Invoice
                        {zra && <span className="block text-[11px] font-normal normal-case tracking-normal">Invoice No</span>}
                      </th>
                      {zra && <th className={TH}>ZRA Status</th>}
                      <SortTh label="Customer" sortKey="customer" sort={sort} dir={dir} onSort={onSort} />
                      <th className={THR}>
                        Invoice amount
                        <span className="block text-[11px] font-normal normal-case tracking-normal">Inst.</span>
                      </th>
                      <th className={THR}>Paid</th>
                      <SortTh label="Outstanding" sortKey="outstanding" sort={sort} dir={dir} onSort={onSort} right />
                      <th className={THR}>Stock held</th>
                      <SortTh label="Next due" sortKey="next_due" sort={sort} dir={dir} onSort={onSort} />
                      <th className={TH}>Progress</th>
                      <th className={TH}>Status</th>
                      <SortTh label="Created" sortKey="created" sort={sort} dir={dir} onSort={onSort} />
                      <th className={TH} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((p) => (
                      <tr key={p.id} className="border-b border-border last:border-0">
                        <td className={TD}>
                          <Link to={p.invoice_draft ? `${ROUTES.installmentNew}?invoice=${p.invoice_id}` : planPath(p.id)} className="font-semibold text-brand hover:underline">
                            {p.ref}
                          </Link>
                          {p.invoice_draft ? <div className="text-xs text-text-muted">Draft invoice — no plan yet</div> : p.template && <div className="text-xs text-text-muted">{p.template}</div>}
                        </td>
                        <td className={TD}>
                          <Link to={invoicePath(p.invoice_id)} className="text-brand hover:underline">
                            {p.invoice_ref}
                          </Link>
                          {zra && <div className="text-xs text-text-muted">{p.zra_no || '—'}</div>}
                        </td>
                        {zra && (
                          <td className={TD}>
                            <ZraBadge state={p.zra_state} label={p.zra_label} qr={p.zra_qr} />
                          </td>
                        )}
                        <td className={TD}>{p.customer}</td>
                        <td className={TDR}>
                          <Cur value={p.invoice_total} currency={p.currency} />
                          <div className="text-xs text-text-muted">{p.count} inst.</div>
                        </td>
                        <td className={TDR}>{money(p.paid)}</td>
                        <td className={`${TDR} font-bold`}>{money(p.outstanding)}</td>
                        <td className={TDR}>
                          {(p.reserved ?? 0) > 0 ? (
                            <Link to={planPath(p.id)} title="Stock reserved for this plan" className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                              {money(p.reserved ?? 0)} held
                            </Link>
                          ) : p.delivered ? (
                            <span className="text-text-muted">—</span>
                          ) : (
                            <span className="text-text-muted">0</span>
                          )}
                        </td>
                        <td className={`${TD} whitespace-nowrap`}>{fmtDate(p.next_due)}</td>
                        <td className={TD}>
                          <Meter pct={p.progress} />
                        </td>
                        <td className={`${TD} whitespace-nowrap`}>
                          <StatusBadge status={p.status} />
                          {p.overdue && (
                            <>
                              {' '}
                              <StatusBadge status="overdue" extra={`(${p.overdue_count})`} />
                            </>
                          )}
                        </td>
                        <td className={`${TD} whitespace-nowrap`}>{fmtDate(p.created)}</td>
                        <td className={`${TD} whitespace-nowrap text-right`}>
                          {p.invoice_draft ? (
                            <Link to={`${ROUTES.installmentNew}?invoice=${p.invoice_id}`} className={PRIMARY_BTN}>
                              Resume
                            </Link>
                          ) : (
                            <Link to={planPath(p.id)} className={GHOST_BTN}>
                              View
                            </Link>
                          )}
                          {!p.invoice_draft && p.status === 'active' && data.rights.pay && (
                            <Link to={payPath(p.id)} className={`${PRIMARY_BTN} ml-1 !px-3 !py-1.5`}>
                              Pay
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ScrollCard>
          <ListPagination page={data.pagination.page} perPage={data.pagination.limit} total={data.pagination.total} onPageChange={setPage} />
        </>
      )}
    </StickyListLayout>
  )
}
