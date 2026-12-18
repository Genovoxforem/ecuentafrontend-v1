import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { ROUTES } from '../../../routes'
import { useJobCards, type JobCardRow } from '../jobCardList.queries'
import { useJobCardFormOptions } from '../jobCard.queries'
import { filterJobCards, hoursText, JOB_STATUSES, NO_FILTERS, statusClasses, summarize, type JobCardFilters } from '../jobCardDesk.data'
import { JobCardTabs } from './JobCardTabs'

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

const MORE: Array<{ key: keyof JobCardFilters; label: string }> = [
  { key: 'ref', label: 'Ref' },
  { key: 'company', label: 'Company' },
  { key: 'description', label: 'Description' },
  { key: 'project', label: 'Project ref' },
  { key: 'contract', label: 'Contract ref' },
  { key: 'vehicle', label: 'Vehicle / machine' },
]

// The live #list tab: five cards, the status tabs, the filters and every job card. The live job card page (#card/id) and the inline status
// change (app_action.php) have no JSON API for the app, so refs are text and the status is a badge.
export function JobCardsList() {
  const [params] = useSearchParams()
  const { data: rows, isLoading, isError, error, refetch } = useJobCards()
  const { data: options } = useJobCardFormOptions()
  const [status, setStatus] = useState(() => params.get('status') ?? '')
  const [filters, setFilters] = useState<JobCardFilters>(NO_FILTERS)
  const [more, setMore] = useState(false)
  const [query, setQuery] = useState('')

  const projectRefs = useMemo(() => new Map((options?.projects ?? []).map((p) => [Number(p.id), p.ref])), [options])
  const projectRef = (id: number) => projectRefs.get(id) ?? ''
  const contractRefs = useMemo(() => new Map((options?.contracts ?? []).map((c) => [Number(c.id), c.ref])), [options])
  const contractRef = (id: number) => contractRefs.get(id) ?? ''

  const matches = (r: JobCardRow, q: string) => !q || [r.ref, r.company, r.vehicle, projectRef(r.projectId), r.description].some((v) => v.toLowerCase().includes(q))
  // the tab counts and cards follow every filter except the tab itself, as the live page does
  const filtered = filterJobCards(rows ?? [], filters, projectRef, contractRef)
  const searched = filtered.filter((r) => matches(r, query.trim().toLowerCase()))
  const counts = summarize(searched)
  const shown = status === '' ? filtered : filtered.filter((r) => String(r.statusBadge) === status)
  const view = summarize(status === '' ? searched : searched.filter((r) => String(r.statusBadge) === status))

  const set = (key: keyof JobCardFilters, value: string) => setFilters((f) => ({ ...f, [key]: value }))
  const dirty = status !== '' || Object.values(filters).some(Boolean)

  const columns: DataColumn<JobCardRow>[] = [
    {
      key: 'ref',
      header: 'Ref',
      sort: true,
      cell: (r) => (
        <>
          <b className="whitespace-nowrap">{r.ref}</b>
          {projectRef(r.projectId) && <div className="text-xs text-text-muted">{projectRef(r.projectId)}</div>}
        </>
      ),
    },
    {
      key: 'company',
      header: 'Company',
      sort: true,
      cell: (r) => (
        <>
          {r.companyId ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.companyId))} className="text-brand hover:underline">
              {r.company}
            </Link>
          ) : (
            r.company
          )}
          {contractRef(r.contractId) && <div className="text-xs text-text-muted">{contractRef(r.contractId)}</div>}
        </>
      ),
    },
    { key: 'description', header: 'Description', sort: true },
    {
      key: 'allottedTo',
      header: 'Job alloted to',
      sort: true,
      cell: (r) =>
        r.allottedTo && r.allottedToId ? (
          <Link to={ROUTES.userDetail.replace(':id', String(r.allottedToId))} className="text-brand hover:underline">
            {r.allottedTo}
          </Link>
        ) : (
          r.allottedTo || '—'
        ),
    },
    { key: 'vehicle', header: 'Vehicle', sort: true, cell: (r) => r.vehicle || '—' },
    { key: 'dateIn', header: 'In date/time', sort: true, value: (r) => `${r.inDay} ${r.dateIn}`, cell: (r) => r.dateIn || '—' },
    { key: 'dateOut', header: 'Out date/time', sort: true, value: (r) => `${r.outDay} ${r.dateOut}`, cell: (r) => r.dateOut || '—' },
    { key: 'seconds', header: 'Hours', sort: true, num: true, cell: (r) => hoursText(r.seconds) },
    {
      key: 'created',
      header: 'Created',
      sort: true,
      value: (r) => `${r.createdDay} ${r.createdOn}`,
      cell: (r) => (
        <>
          <div className="whitespace-nowrap">{r.createdOn}</div>
          <div className="text-xs text-text-muted">{r.createdBy}</div>
        </>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sort: true,
      cell: (r) => <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ${statusClasses(r.statusBadge)}`}>{r.status}</span>,
    },
  ]

  return (
    <div className="flex shrink-0 flex-col gap-4 md:min-h-0 md:flex-1 md:shrink">
      <JobCardTabs view="list" />
      <ListKpiRow count={5}>
        <ListKpiCard label="Job cards" value={String(view.total)} caption="in this view" />
        <ListKpiCard label="Open" value={String(counts.open)} caption={`${counts.byStatus[0].count} draft · ${counts.byStatus[1].count} validated`} tone={counts.open ? 'warn' : 'ok'} />
        <ListKpiCard label="Billed" value={String(counts.byStatus[2].count)} caption="" tone="ok" />
        <ListKpiCard label="Done" value={String(counts.byStatus[3].count)} caption="" tone="ok" />
        <ListKpiCard label="Hours logged" value={hoursText(view.seconds)} caption="in this view" />
      </ListKpiRow>

      {isError && <LegacyErrorCard title="Couldn't load job cards" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}

      {!isError && (
        <DataTable<JobCardRow>
          mode="client"
          columns={columns}
          rows={rows ? shown : undefined}
          loading={isLoading}
          loadingText="Loading job cards…"
          getRowId={(r) => String(r.id)}
          searchPlaceholder="Search ref, company, vehicle, project…"
          searchMatch={(r, q) => matches(r, q.trim().toLowerCase())}
          onSearch={setQuery}
          resetKey={JSON.stringify([status, filters])}
          canClear={dirty}
          onClear={() => {
            setStatus('')
            setFilters(NO_FILTERS)
          }}
          emptyTitle="No job card matches"
          emptyText=""
          leading={
            <div role="tablist" aria-label="Status" className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5">
              {[{ code: '', label: 'All', count: counts.total }, ...JOB_STATUSES.map((s) => ({ code: String(s.code), label: s.label, count: counts.byStatus[s.code].count }))].map((s) => (
                <button
                  key={s.code}
                  type="button"
                  role="tab"
                  aria-selected={status === s.code}
                  onClick={() => setStatus(s.code)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-sm font-medium ${status === s.code ? 'bg-brand !text-white' : 'text-text-muted hover:bg-surface-hover'}`}
                >
                  {s.label} <span className="ml-0.5 text-xs">{s.count}</span>
                </button>
              ))}
            </div>
          }
          filters={
            <>
              <select aria-label="Job alloted to" value={filters.userId} onChange={(e) => set('userId', e.target.value)} className={CONTROL}>
                <option value="">Any technician</option>
                {(options?.users ?? []).map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-text-muted">
                Created from
                <input type="date" aria-label="Created from" value={filters.from} max={filters.to || undefined} onChange={(e) => set('from', e.target.value)} className={CONTROL} />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-text-muted">
                to
                <input type="date" aria-label="Created to" value={filters.to} min={filters.from || undefined} onChange={(e) => set('to', e.target.value)} className={CONTROL} />
              </label>
              <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="rounded-md px-2 py-1.5 text-sm font-medium text-brand hover:bg-surface-hover">
                {more ? '− Fewer filters' : '+ More filters'}
              </button>
              {more && (
                <div className="flex w-full flex-wrap items-center gap-2">
                  {MORE.map((m) => (
                    <input key={m.key} aria-label={m.label} placeholder={m.label} value={filters[m.key]} onChange={(e) => set(m.key, e.target.value)} className={`${CONTROL} w-40`} />
                  ))}
                  <label className="flex items-center gap-1.5 text-xs text-text-muted">
                    Clock-in from
                    <input type="date" aria-label="Clock-in from" value={filters.inFrom} onChange={(e) => set('inFrom', e.target.value)} className={CONTROL} />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-text-muted">
                    to
                    <input type="date" aria-label="Clock-in to" value={filters.inTo} onChange={(e) => set('inTo', e.target.value)} className={CONTROL} />
                  </label>
                </div>
              )}
              <span className="text-xs text-text-muted">
                {view.total} job card(s) · {hoursText(view.seconds)} logged
              </span>
            </>
          }
          actions={
            <Link to={ROUTES.jobCardCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
              <Plus size={14} /> New job card
            </Link>
          }
          exportTitle="Job Cards"
          exportData={(list) => ({
            headers: ['Ref', 'Company', 'Description', 'Job alloted to', 'Vehicle', 'In date/time', 'Out date/time', 'Hours', 'Created', 'Created by', 'Status'],
            rows: list.map((r) => [r.ref, r.company, r.description, r.allottedTo, r.vehicle, r.dateIn, r.dateOut, hoursText(r.seconds), r.createdOn, r.createdBy, r.status]),
          })}
        />
      )}
    </div>
  )
}
