import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { CalendarClock, ChevronDown, ChevronRight, FileClock, Layers, ListChecks, Package, Plus, Tag, Users, X } from 'lucide-react'
import { Card, TodayStatCard } from '../../../shared/components/dashboard/DashboardKit'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import { formatNumber } from '../../../utils/format'
import {
  deleteSavedList,
  getPriceBatchDays,
  getPriceLog,
  getSavedLists,
  PRICES_KEY,
  priceDate,
  priceMoney,
  saveSavedList,
  usePriceMeta,
  type PriceBatchDay,
  type PriceLogRow,
  type PriceOption,
  type SavedList,
  type SavedListInput,
} from '../productPrices.data'
import { PriceListLines } from './PriceListLines'

type View = 'rows' | 'batches' | 'saved'
const VIEWS: [View, string][] = [
  ['rows', 'Price changes'],
  ['batches', 'By batch'],
  ['saved', 'Saved lists'],
]
const PER_PAGE = [25, 50, 100]
const fieldCls = 'h-8 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const primaryBtn = 'inline-flex h-8 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60'
const rowBtn = 'rounded-md border border-input-border px-2 py-1 text-xs font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
const NO_FILTERS = { categ: '', creator: '', group: '', from: '', to: '' }
const CSV_HEADERS = ['Ref', 'Label', 'Category', 'Date', 'Cost price', 'Price type', 'Min selling price', 'Selling price', 'Price list', 'By']

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v))
const firstQuery = (): DataTableQuery => ({ page: 1, per: 25, q: '', sort: 'date', dir: 'desc' })

function Select({ label, value, onChange, options, blank = '' }: { label: string; value: string; onChange: (v: string) => void; options: PriceOption[]; blank?: string }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={fieldCls + ' max-w-44'}>
        <option value="">{blank}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

// The "Price lists" tab of the classic Product Prices screen: the log of price changes, the same by day and user, and the saved lists.
export function PriceListsTab({ onBulkUpdate }: { onBulkUpdate: () => void }) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const meta = usePriceMeta().data
  const canWrite = !!meta?.rights.write
  const [view, setView] = useState<View>('rows')
  const [query, setQuery] = useState<DataTableQuery>(firstQuery)
  const [filters, setFilters] = useState(NO_FILTERS)
  const [day, setDay] = useState('')
  const [openList, setOpenList] = useState<number | null>(null)
  const [editing, setEditing] = useState<SavedListInput | null>(null)
  const [message, setMessage] = useState('')

  const badRange = !!filters.from && !!filters.to && filters.from > filters.to
  const logFilters = { ...filters, day, q: query.q.trim(), sort: query.sort, dir: query.dir, page: query.page, limit: query.per }
  const log = useQuery({ queryKey: [...PRICES_KEY, 'log', logFilters], queryFn: () => getPriceLog(logFilters), enabled: view === 'rows' && !badRange, placeholderData: keepPreviousData })
  const batches = useQuery({ queryKey: [...PRICES_KEY, 'batchDays', logFilters], queryFn: () => getPriceBatchDays(logFilters), enabled: view === 'batches' && !badRange, placeholderData: keepPreviousData })
  const saved = useQuery({ queryKey: [...PRICES_KEY, 'saved', query.q.trim(), query.page, query.per], queryFn: () => getSavedLists(query.q.trim(), query.page, query.per), enabled: view === 'saved', placeholderData: keepPreviousData })
  const reloadLists = () => {
    void queryClient.invalidateQueries({ queryKey: [...PRICES_KEY, 'saved'] })
    void queryClient.invalidateQueries({ queryKey: [...PRICES_KEY, 'meta'] })
  }

  const remove = useMutation({
    mutationFn: (l: SavedList) => deleteSavedList(l.id),
    onSuccess: reloadLists,
    onError: (e) => setMessage(e instanceof Error ? e.message : 'Could not delete the list.'),
  })

  function show(next: View, patch: Partial<typeof NO_FILTERS> = {}, nextDay = '') {
    setView(next)
    setQuery((q) => ({ ...firstQuery(), per: q.per }))
    setFilters((f) => ({ ...f, ...patch }))
    setDay(nextDay)
    setOpenList(null)
    setEditing(null)
  }
  const setFilter = (patch: Partial<typeof NO_FILTERS>) => {
    setFilters((f) => ({ ...f, ...patch }))
    setDay('')
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const clearFilters = () => {
    setFilters(NO_FILTERS)
    setDay('')
  }
  const filtering = !!(query.q || day || Object.values(filters).some(Boolean))

  async function askDelete(l: SavedList) {
    const ok = await confirm({ title: `Delete "${l.label}"?`, message: `This deletes the list and its ${formatNumber(l.line_count)} line(s) of history. Prices already applied to products are not reverted.`, confirmLabel: 'Delete' })
    if (ok) remove.mutate(l)
  }

  const logColumns: DataColumn<PriceLogRow>[] = [
    {
      key: 'ref',
      header: 'Product',
      sort: 'ref',
      cell: (r) => (
        <span>
          <b className="text-text!">{r.label}</b>
          <span className="block text-xs text-text-muted">Ref: {r.ref}</span>
        </span>
      ),
    },
    { key: 'categories', header: 'Category', cell: (r) => (r.categories ? <span className="inline-flex items-center gap-1"><Tag size={12} /> {r.categories}</span> : '—') },
    { key: 'date', header: 'Date', sort: 'date', cell: (r) => priceDate(r.date) },
    { key: 'cost', header: 'Cost price', num: true, sort: 'cost', cell: (r) => priceMoney(r.cost) },
    { key: 'base', header: 'Price type', fit: true, cell: (r) => <span className={`rounded px-2 py-0.5 text-xs font-medium ${r.base === 'TTC' ? 'bg-success/15 text-success' : 'bg-brand/15 text-brand'}`}>{r.base === 'TTC' ? 'Incl' : 'Excl'}</span> },
    { key: 'min', header: 'Min. selling price', num: true, sort: 'min', cell: (r) => priceMoney(r.min) },
    { key: 'max', header: 'Selling price', num: true, sort: 'max', cell: (r) => <b>{priceMoney(r.max)}</b> },
    { key: 'group', header: 'Price list', cell: (r) => (r.group_id ? r.group || `#${r.group_id}` : <span className="text-text-muted">Direct</span>) },
    { key: 'creator', header: 'By', sort: 'creator', cell: (r) => r.creator },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (r) => (
        <span className="flex justify-end gap-1 whitespace-nowrap">
          <Link to={ROUTES.productDetail.replace(':id', String(r.product_id))} className={rowBtn}>
            Product
          </Link>
          {canWrite && (
            <Link to={`${ROUTES.productPriceUpdate}?search=${encodeURIComponent(r.ref)}`} className={rowBtn}>
              Reprice
            </Link>
          )}
        </span>
      ),
    },
  ]

  const batchColumns: DataColumn<PriceBatchDay>[] = [
    { key: 'day', header: 'Day', cell: (r) => new Date(`${r.day.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) },
    { key: 'creator', header: 'Created by', cell: (r) => r.creator },
    { key: 'count', header: 'Products', num: true, cell: (r) => `${formatNumber(r.count)} products` },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (r) => (
        <button type="button" className={rowBtn} onClick={() => show('rows', { creator: String(r.creator_id) }, r.day)}>
          Open
        </button>
      ),
    },
  ]

  const savedColumns: DataColumn<SavedList>[] = [
    {
      key: 'label',
      header: 'Label',
      cell: (l) => (
        <button type="button" aria-expanded={openList === l.id} onClick={() => setOpenList(openList === l.id ? null : l.id)} className="inline-flex items-center gap-1 !p-0 !min-h-0 text-left font-semibold text-text!">
          {openList === l.id ? <ChevronDown size={13} /> : <ChevronRight size={13} />} {l.label}
        </button>
      ),
    },
    { key: 'description', header: 'Description', cell: (l) => l.description },
    { key: 'method', header: 'Method', cell: (l) => (Number(l.price_method) === 1 ? 'PMP − %' : 'PMP + %') },
    { key: 'min_price', header: 'Min %', num: true, cell: (l) => priceMoney(l.min_price) },
    { key: 'max_price', header: 'Max %', num: true, cell: (l) => priceMoney(l.max_price) },
    { key: 'line_count', header: 'Lines', num: true, cell: (l) => formatNumber(l.line_count) },
    { key: 'status', header: 'Status', fit: true, cell: (l) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${l.is_active ? 'bg-success/15 text-success' : 'bg-surface-hover text-text-muted'}`}>{l.is_active ? 'Active' : 'Inactive'}</span> },
    {
      key: 'date_created',
      header: 'Created',
      cell: (l) => (
        <span>
          {priceDate(l.date_created)}
          <span className="block text-xs text-text-muted">{l.author}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (l) => (
        <span className="flex justify-end gap-1 whitespace-nowrap">
          <button type="button" className={rowBtn} onClick={() => show('rows', { ...NO_FILTERS, group: String(l.id) })}>
            History
          </button>
          <button type="button" className={rowBtn} disabled={!canWrite} onClick={() => setEditing({ id: l.id, label: l.label, description: l.description ?? '', price_method: Number(l.price_method), min_price: text(l.min_price), max_price: text(l.max_price) })}>
            Edit
          </button>
          <button type="button" className={rowBtn} disabled title="The classic page opens its 4-step wizard here, which is not built yet. Open the row to apply the list's own lines.">
            Apply…
          </button>
          <button type="button" className={rowBtn + ' text-danger'} disabled={!(canWrite || meta?.rights.admin)} onClick={() => void askDelete(l)}>
            Delete
          </button>
        </span>
      ),
    },
  ]

  const dash = '—'
  const kpis =
    view === 'rows' ? (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TodayStatCard label="Price changes" value={log.data ? formatNumber(log.data.kpi.rows) : dash} caption="in this view" icon={FileClock} color="blue" />
        <TodayStatCard label="Products" value={log.data ? formatNumber(log.data.kpi.products) : dash} caption="distinct" icon={Package} color="violet" />
        <TodayStatCard label="Users" value={log.data ? formatNumber(log.data.kpi.users) : dash} caption="made changes" icon={Users} color="cyan" />
        <TodayStatCard label="Last change" value={log.data ? priceDate(log.data.kpi.last) : dash} caption=" " icon={CalendarClock} color="green" />
      </div>
    ) : view === 'batches' ? (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TodayStatCard label="Batches" value={batches.data ? formatNumber(batches.data.pagination.total) : dash} caption="day × user" icon={Layers} color="blue" />
      </div>
    ) : (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <TodayStatCard label="Saved lists" value={saved.data ? formatNumber(saved.data.pagination.total) : dash} caption=" " icon={ListChecks} color="blue" />
        <TodayStatCard label="Active" value={saved.data?.items.find((l) => l.is_active)?.label ?? dash} caption="only one at a time" icon={Tag} color="green" />
      </div>
    )

  const leading = (
    <div role="tablist" className="inline-flex overflow-hidden rounded-md border border-input-border">
      {VIEWS.map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => show(key)} className={`px-3 py-1.5 text-sm ${view === key ? 'bg-brand text-white' : 'bg-input-bg text-text hover:bg-surface-hover'}`}>
          {label}
        </button>
      ))}
    </div>
  )

  const csv = () =>
    getPriceLog({ ...logFilters, page: 1, limit: 500 }).then((d) => ({
      headers: CSV_HEADERS,
      rows: d.items.map((x) => [x.ref, x.label, text(x.categories), priceDate(x.date), text(x.cost), x.base === 'TTC' ? 'Incl' : 'Excl', text(x.min), text(x.max), text(x.group), x.creator]),
    }))

  const actions = (
    <>
      {view === 'rows' && <TableExportButtons title="product_price_list" formats={['csv']} getExportData={csv} />}
      {view === 'saved' && (
        <button type="button" className={primaryBtn} disabled={!canWrite} onClick={() => setEditing({ label: '', description: '', price_method: 2, min_price: '', max_price: '' })}>
          <Plus size={14} /> New list
        </button>
      )}
      <button type="button" className={primaryBtn} onClick={onBulkUpdate}>
        <Plus size={14} /> Bulk update
      </button>
    </>
  )

  const filterControls =
    view === 'saved' ? undefined : (
      <>
        <Select label="Category" value={filters.categ} onChange={(categ) => setFilter({ categ })} options={meta?.categories ?? []} />
        <Select label="Created by" value={filters.creator} onChange={(creator) => setFilter({ creator })} options={meta?.creators ?? []} />
        <Select label="Price list" blank="All" value={filters.group} onChange={(group) => setFilter({ group })} options={[{ id: '0', label: 'Direct updates (no list)' }, ...(meta?.groups ?? [])]} />
        <label className="flex items-center gap-1.5 text-xs text-text-muted">
          From <input type="date" value={filters.from} onChange={(e) => setFilter({ from: e.target.value })} className={fieldCls} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-text-muted">
          To <input type="date" value={filters.to} onChange={(e) => setFilter({ to: e.target.value })} className={fieldCls} />
        </label>
        {day && (
          <button type="button" onClick={() => setDay('')} className="inline-flex items-center gap-1 rounded bg-brand/15 px-2 py-1 text-xs text-brand">
            Day {day} <X size={11} />
          </button>
        )}
        {badRange && <span className="text-xs text-warning-fg">From cannot be later than To.</span>}
      </>
    )

  const common = { mode: 'server' as const, query, onQueryChange: setQuery, perPageOptions: PER_PAGE, leading, actions, filters: filterControls, canClear: Object.values(filters).some(Boolean) || !!day, onClear: clearFilters }
  const pageOf = (p?: { page: number; pages: number; total: number }) => (p ? { page: p.page, pages: p.pages, filtered: p.total } : undefined)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      {kpis}
      {message && (
        <p role="alert" className="rounded-md border border-warning/40 bg-warning-bg px-3 py-2 text-sm text-warning-fg">
          {message}
        </p>
      )}
      {editing && (
        <SavedListForm
          key={editing.id ?? 'new'}
          initial={editing}
          onDone={() => {
            setEditing(null)
            reloadLists()
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      <div className="flex min-h-96 flex-1 flex-col">
        {view === 'rows' && (
          <DataTable
            {...common}
            columns={logColumns}
            rows={log.isLoading ? undefined : (log.data?.items ?? [])}
            loading={log.isLoading}
            fetching={log.isFetching}
            error={log.error}
            onRetry={() => void log.refetch()}
            pageInfo={pageOf(log.data?.pagination)}
            searchPlaceholder="Ref, label or barcode…"
            emptyTitle={filtering ? 'No price updates match these filters' : 'No price updates yet'}
            emptyText="Use Bulk update to add prices to your products."
          />
        )}
        {view === 'batches' && (
          <DataTable
            {...common}
            columns={batchColumns}
            rows={batches.isLoading ? undefined : (batches.data?.items ?? [])}
            loading={batches.isLoading}
            fetching={batches.isFetching}
            error={batches.error}
            onRetry={() => void batches.refetch()}
            pageInfo={pageOf(batches.data?.pagination)}
            searchPlaceholder="Ref, label or barcode…"
            emptyTitle="No batches"
          />
        )}
        {view === 'saved' && (
          <DataTable
            {...common}
            columns={savedColumns}
            rows={saved.isLoading ? undefined : (saved.data?.items ?? [])}
            loading={saved.isLoading}
            fetching={saved.isFetching}
            error={saved.error}
            onRetry={() => void saved.refetch()}
            pageInfo={pageOf(saved.data?.pagination)}
            searchPlaceholder="Label or description…"
            emptyTitle="No saved price lists"
            emptyText="A saved list stores a mark-up (or discount) on PMP that can be applied to every product."
            getRowId={(l) => String(l.id)}
            isExpanded={(l) => openList === l.id}
            renderExpanded={(l) => (
              <Card className="!h-auto">
                <PriceListLines id={l.id} onChanged={reloadLists} onMessage={setMessage} />
              </Card>
            )}
          />
        )}
      </div>
    </div>
  )
}

// The classic "New price list" / "Edit price list" box: a mark-up or discount on PMP.
function SavedListForm({ initial, onDone, onCancel }: { initial: SavedListInput; onDone: () => void; onCancel: () => void }) {
  const [form, setForm] = useState(initial)
  const set = (patch: Partial<SavedListInput>) => setForm((f) => ({ ...f, ...patch }))
  const save = useMutation({ mutationFn: () => saveSavedList({ ...form, label: form.label.trim() }), onSuccess: onDone })
  const labelCls = 'flex flex-col gap-1 text-xs font-medium text-text-muted'
  return (
    <Card className="!h-auto">
      <h3 className="mb-3 font-semibold text-text!">{initial.id ? 'Edit price list' : 'New price list'}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <label className={labelCls}>
          Label
          <input value={form.label} maxLength={200} onChange={(e) => set({ label: e.target.value })} className={fieldCls} />
        </label>
        <label className={labelCls}>
          Description
          <input value={form.description} onChange={(e) => set({ description: e.target.value })} className={fieldCls} />
        </label>
        <label className={labelCls}>
          Method
          <select value={form.price_method === 1 ? 1 : 2} onChange={(e) => set({ price_method: Number(e.target.value) })} className={fieldCls}>
            <option value={2}>PMP + % (mark-up)</option>
            <option value={1}>PMP − % (discount)</option>
          </select>
        </label>
        <label className={labelCls}>
          Min. selling price %
          <input type="number" min={0} step="1" value={form.min_price} onChange={(e) => set({ min_price: e.target.value })} className={fieldCls} />
        </label>
        <label className={labelCls}>
          Selling price %
          <input type="number" min={0} step="1" value={form.max_price} onChange={(e) => set({ max_price: e.target.value })} className={fieldCls} />
        </label>
      </div>
      {save.isError && <p role="alert" className="mt-2 text-sm text-danger">{save.error instanceof Error ? save.error.message : 'Could not save the list.'}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={!form.label.trim() || save.isPending} onClick={() => save.mutate()} className={primaryBtn}>
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onCancel} className={rowBtn}>
          Cancel
        </button>
      </div>
    </Card>
  )
}
