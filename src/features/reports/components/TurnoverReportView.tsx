import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronRight, ShoppingCart, Truck } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { fmt, fmtInt, isoDate } from '../reportFormat'
import { reportPath } from '../reportsStructure'
import {
  loadAllTurnoverRows,
  searchTurnoverParties,
  useCompanyCurrency,
  useTurnoverDetail,
  useTurnoverList,
  useTurnoverMeta,
  type TurnoverColumn,
  type TurnoverParams,
  type TurnoverRow,
  type TurnoverSource,
  type TurnoverView,
} from '../turnoverReports.data'
import { inputCls, KpiCard, ReportError, type ReportTone } from './ReportWidgets'
import { Title } from './ReceivablesReportViews'

// Sales Turnover / Purchase Turnover, laid out as the live custom/reports/sales_turnover.php and purchase_turnover.php and drawn from what
// custom/reports/fapi/*_turnover.php describe themselves (turnoverReports.data.ts): the filters, the columns, the figure tiles and the note come from ?action=meta,
// the rows and the totals from ?action=list, and a row opens the invoices or payments behind it from ?action=detail.
// Not from the server, copied from the live page: the two subtitles, the Period presets and their date ranges.

const TEXT: Record<TurnoverSource, { title: string; about: string; tab: 'Sales' | 'Purchases'; category: string; slug: string }> = {
  sales: { title: 'Sales Turnover', about: 'What customers were invoiced, or paid, month by month and by customer. Open a row to see the invoices or payments behind it.', tab: 'Sales', category: 'receivables', slug: 'sales-turnover' },
  purchases: { title: 'Purchase Turnover', about: 'What vendors invoiced you, or what you paid them, month by month and by vendor. Open a row to see the invoices or payments behind it.', tab: 'Purchases', category: 'payables', slug: 'purchase-turnover' },
}

const TONES: ReportTone[] = ['blue', 'indigo', 'purple', 'green', 'teal']
const PAGE_SIZES = [10, 25, 50, 100, 250]

// The live Period list and the dates each one sets in From / To ("All dates" empties both).
const PRESETS: Array<{ key: string; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 days' },
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'last30', label: 'Last 30 days' },
  { key: 'last90', label: 'Last 90 days' },
  { key: 'this_quarter', label: 'This quarter' },
  { key: 'this_year', label: 'This year' },
  { key: 'last_year', label: 'Last year' },
  { key: 'all', label: 'All dates' },
]

function presetRange(key: string, now = new Date()): { from: string; to: string } {
  const y = now.getFullYear()
  const m = now.getMonth()
  const day = (d: Date) => isoDate(d)
  const back = (n: number) => day(new Date(y, m, now.getDate() - n))
  switch (key) {
    case 'today':
      return { from: day(now), to: day(now) }
    case 'yesterday':
      return { from: back(1), to: back(1) }
    case 'last7':
      return { from: back(6), to: day(now) }
    case 'this_month':
      return { from: day(new Date(y, m, 1)), to: day(new Date(y, m + 1, 0)) }
    case 'last_month':
      return { from: day(new Date(y, m - 1, 1)), to: day(new Date(y, m, 0)) }
    case 'last30':
      return { from: back(29), to: day(now) }
    case 'last90':
      return { from: back(89), to: day(now) }
    case 'this_quarter': {
      const q = Math.floor(m / 3) * 3
      return { from: day(new Date(y, q, 1)), to: day(new Date(y, q + 3, 0)) }
    }
    case 'this_year':
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    case 'last_year':
      return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
    default:
      return { from: '', to: '' }
  }
}

interface Chosen {
  view?: TurnoverView
  mode?: string
  from?: string
  to?: string
  preset?: string
  socid?: string
  socName?: string
  categ?: string
  search?: string
}

function useDebounced<T>(value: T, ms = 400): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// The classic links of a row (`_l`) mapped to the pages this app has; a link to a page the app has no route for stays plain text.
function appLink(url: string | undefined): string | null {
  if (!url) return null
  const id = (re: RegExp) => re.exec(url)?.[1]
  const salesInvoice = id(/compta\/facture\/card\.php\?facid=(\d+)/)
  if (salesInvoice) return ROUTES.invoiceDetail.replace(':id', salesInvoice)
  const purchaseInvoice = id(/fourn\/facture\/card\.php\?facid=(\d+)/)
  if (purchaseInvoice) return ROUTES.vendorInvoiceDetail.replace(':id', purchaseInvoice)
  const customer = id(/societe\/card\.php\?socid=(\d+)/)
  if (customer) return ROUTES.customerDetail.replace(':id', customer)
  return null
}

function cellText(col: TurnoverColumn, v: unknown): string {
  if (v === null || v === undefined || v === '') return ''
  if (col.type === 'money') return fmt(v as number)
  if (col.type === 'int') return fmtInt(v as number)
  return String(v)
}

function CustomerLookup({ source, label, value, name, onPick }: { source: TurnoverSource; label: string; value: string; name: string; onPick: (id: string, name: string) => void }) {
  const [text, setText] = useState(name)
  const [open, setOpen] = useState(false)
  const [found, setFound] = useState<Array<{ id: number; name: string }>>([])
  const q = useDebounced(text, 300)
  useEffect(() => setText(name), [name])
  useEffect(() => {
    if (!open || q.trim().length < 1) return
    let live = true
    void searchTurnoverParties(source, q.trim()).then((r) => live && setFound(r))
    return () => {
      live = false
    }
  }, [q, open, source])
  return (
    <div className="relative text-sm font-medium text-text">
      <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{label}</span>
      <input
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          if (!e.target.value && value) onPick('', '')
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={`${label}…`}
        className={`${inputCls} w-56`}
        aria-label={label}
      />
      {open && found.length > 0 && text.trim() && (
        <ul className="absolute z-20 mt-1 max-h-60 w-72 overflow-auto rounded-md border border-border bg-surface-alt py-1 shadow-lg">
          {found.map((r) => (
            <li key={r.id}>
              <button type="button" className="block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-hover" onMouseDown={() => { onPick(String(r.id), r.name); setText(r.name); setOpen(false) }}>
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Detail({ source, row, params }: { source: TurnoverSource; row: TurnoverRow; params: TurnoverParams }) {
  const q = useTurnoverDetail(source, row, params)
  if (q.isLoading) return <p className="px-4 py-3 text-sm text-text-muted">Loading…</p>
  if (q.isError) return <ReportError error={q.error} onRetry={() => void q.refetch()} />
  const d = q.data
  if (!d) return null
  return (
    <div className="px-4 py-3">
      <p className="mb-2 text-sm font-semibold text-text">{d.title}</p>
      <table className="w-full text-sm" data-no-autopage>
        <thead>
          <tr>
            {d.columns.map((c) => (
              <th key={c.k} className={`px-2 py-1 text-xs font-semibold uppercase text-text-muted ${c.type === 'money' || c.type === 'int' ? 'text-right' : 'text-left'}`}>
                {c.t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.rows.map((r, i) => (
            <tr key={i} className="border-t border-border">
              {d.columns.map((c) => {
                const to = appLink(r._l?.[c.k])
                const text = cellText(c, r[c.k])
                return (
                  <td key={c.k} className={`px-2 py-1 ${c.type === 'money' || c.type === 'int' ? 'text-right tabular-nums' : ''}`}>
                    {to ? (
                      <Link to={to} className="text-brand hover:underline">
                        {text}
                      </Link>
                    ) : (
                      text
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// `initial` = the live Turnover menu entries that open this same page on a view / basis (sales_turnover.php?view=thirdparty&modecompta=CREANCES-DETTES ...).
export function TurnoverReportView({ source, initial }: { source: TurnoverSource; initial?: { view?: TurnoverView; mode?: string } }) {
  const text = TEXT[source]
  const start: Chosen = { view: initial?.view, mode: initial?.mode }
  const [chosen, setChosen] = useState<Chosen>(start)
  const [per, setPer] = useState(25)
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState<{ sort: string; dir: 'asc' | 'desc' } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const set = (patch: Chosen) => {
    setChosen((c) => ({ ...c, ...patch }))
    setPage(1)
    setOpen(null)
  }

  const first = useTurnoverMeta(source)
  const field = (k: string) => first.data?.filters.find((f) => f.k === k)
  const view = (chosen.view ?? (field('view')?.def as TurnoverView | undefined) ?? 'month') as TurnoverView
  const mode = chosen.mode ?? field('modecompta')?.def ?? ''
  const meta = useTurnoverMeta(source, view, mode || undefined)
  const search = useDebounced(chosen.search ?? '')
  const params: TurnoverParams = {
    view,
    mode,
    from: chosen.from ?? field('from')?.def ?? '',
    to: chosen.to ?? field('to')?.def ?? '',
    socid: chosen.socid ?? '',
    categ: chosen.categ ?? '',
    search,
    page,
    limit: per,
    sort: sortBy?.sort ?? meta.data?.sort ?? '',
    dir: sortBy?.dir ?? meta.data?.dir ?? 'asc',
  }
  const list = useTurnoverList(source, params, !!meta.data && !!mode)
  const currency = useCompanyCurrency().data ?? ''
  const columns = meta.data?.columns ?? []
  const totals = list.data?.totals ?? {}
  const opened = list.data?.rows.find((r) => r._id === open) ?? null

  const cols = useMemo<DataColumn<TurnoverRow>[]>(
    () => [
      {
        key: 'open',
        header: 'Details',
        fit: true,
        cell: (r) => (open === r._id ? <ChevronDown size={14} /> : <ChevronRight size={14} />),
      },
      ...columns.map((c, i): DataColumn<TurnoverRow> => ({
        key: c.k,
        header: c.t,
        sort: c.sort ? c.k : false,
        num: c.type === 'money' || c.type === 'int',
        value: (r) => cellText(c, r[c.k]),
        cell: (r) => {
          const to = appLink(r._l?.[c.k])
          const t = cellText(c, r[c.k])
          return to ? (
            <Link to={to} className="text-brand hover:underline" onClick={(e) => e.stopPropagation()}>
              {t}
            </Link>
          ) : (
            <span className={i === 0 ? 'font-medium' : ''}>{t}</span>
          )
        },
      })),
    ],
    [columns, open],
  )

  const kpis = meta.data?.kpis ?? []
  const kpiValue = (k: { k: string; type: string }): string => {
    const v = totals[k.k]
    if (v === undefined || v === null || v === '') return '—'
    if (k.type === 'money') return `${fmt(v as number)}${currency ? ` ${currency}` : ''}`
    if (k.type === 'int') return fmtInt(v as number)
    return String(v)
  }
  const dirty = !!((chosen.view && chosen.view !== initial?.view) || (chosen.mode && chosen.mode !== initial?.mode) || chosen.from !== undefined || chosen.to !== undefined || chosen.socid || chosen.categ || chosen.search)
  const categories = field('categ')?.opts ?? []
  const query: DataTableQuery = { page, per, q: '', sort: params.sort, dir: params.dir }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Title icon={source === 'sales' ? ShoppingCart : Truck}>{text.title}</Title>
      <p className="-mt-2 text-sm text-text-muted">{text.about}</p>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
        <span className="text-xs font-semibold uppercase text-text-muted">Turnover</span>
        {(['sales', 'purchases'] as const).map((s) => (
          <Link key={s} to={reportPath(TEXT[s].category, TEXT[s].slug)} className={`rounded-md px-3 py-1 font-medium ${s === source ? 'bg-brand text-white' : 'text-text-muted hover:text-text'}`}>
            {TEXT[s].tab}
          </Link>
        ))}
        <Link to={ROUTES.reports} className="rounded-md px-3 py-1 font-medium text-text-muted hover:text-text">
          All reports
        </Link>
      </div>
      {meta.data?.notice && <p className="rounded-md border border-info/30 bg-info-bg px-3 py-2 text-sm text-info-fg">{meta.data.notice}</p>}
      {kpis.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {kpis.map((k, i) => (
            <KpiCard key={k.k} label={k.t} value={kpiValue(k)} tone={TONES[i % TONES.length]} />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface-alt p-3">
        {(['view', 'modecompta'] as const).map((k) => {
          const f = field(k)
          if (!f) return null
          const value = k === 'view' ? view : mode
          return (
            <label key={k} className="text-sm font-medium text-text">
              <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{f.t}</span>
              <select value={value} onChange={(e) => set(k === 'view' ? { view: e.target.value as TurnoverView } : { mode: e.target.value })} className={`${inputCls} min-w-44`} aria-label={f.t}>
                {(f.opts ?? []).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          )
        })}
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{field('preset')?.t ?? 'Period'}</span>
          <select
            value={chosen.preset ?? ''}
            onChange={(e) => {
              const r = presetRange(e.target.value)
              set(e.target.value ? { preset: e.target.value, ...r } : { preset: '' })
            }}
            className={`${inputCls} min-w-40`}
            aria-label="Period"
          >
            <option value="">Pick a period…</option>
            {PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {(['from', 'to'] as const).map((k) => (
          <label key={k} className="text-sm font-medium text-text">
            <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{field(k)?.t ?? k}</span>
            <input type="date" value={params[k]} onChange={(e) => set({ [k]: e.target.value, preset: '' })} className={inputCls} aria-label={field(k)?.t ?? k} />
          </label>
        ))}
        <CustomerLookup source={source} label={field('socid')?.label ?? (source === 'sales' ? 'Customer' : 'Vendor')} value={chosen.socid ?? ''} name={chosen.socName ?? ''} onPick={(id, n) => set({ socid: id, socName: n })} />
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{field('categ')?.t ?? 'Category'}</span>
          <select value={chosen.categ ?? ''} onChange={(e) => set({ categ: e.target.value })} className={`${inputCls} min-w-44`} aria-label="Category">
            <option value="">{field('categ')?.blank ?? 'All categories'}</option>
            {categories.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-text">
          <span className="mb-1 block text-xs font-semibold uppercase text-text-muted">{field('search')?.label ?? 'Name'}</span>
          <input value={chosen.search ?? ''} onChange={(e) => set({ search: e.target.value })} placeholder={field('search')?.t ?? 'Name contains…'} className={`${inputCls} w-52`} aria-label={field('search')?.label ?? 'Name'} />
        </label>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <DataTable<TurnoverRow>
          mode="server"
          columns={cols}
          rows={list.data?.rows}
          loading={list.isLoading || meta.isLoading}
          fetching={list.isFetching}
          error={list.isError ? list.error : undefined}
          onRetry={() => void list.refetch()}
          query={query}
          onQueryChange={(n) => {
            if (n.per !== per) {
              setPer(n.per)
              setPage(1)
            } else setPage(n.page)
            if (n.sort !== query.sort || n.dir !== query.dir) setSortBy({ sort: n.sort, dir: n.dir })
          }}
          pageInfo={{ page: list.data?.page ?? 1, pages: list.data?.pages ?? 1, filtered: list.data?.total ?? 0 }}
          perPageOptions={PAGE_SIZES}
          getRowId={(r) => r._id}
          onRowClick={(r) => setOpen((o) => (o === r._id ? null : r._id))}
          isExpanded={(r) => r._id === open}
          renderExpanded={(r) => (opened && r._id === opened._id ? <Detail source={source} row={opened} params={params} /> : null)}
          footerRow={() =>
            list.data && list.data.rows.length > 0 ? (
              <tr className="border-t-2 border-border bg-surface font-bold">
                <td />
                {columns.map((c, i) => (
                  <td key={c.k} className={`px-3 py-2 ${c.type === 'money' || c.type === 'int' ? 'text-right tabular-nums' : ''}`}>
                    {i === 0 ? String(totals[c.k] ?? 'Total') : cellText(c, totals[c.k])}
                  </td>
                ))}
              </tr>
            ) : null
          }
          leading={<span className="text-sm text-text-muted">{list.data?.total ?? 0} {list.data?.total === 1 ? 'row' : 'rows'}</span>}
          actions={
            <button
              type="button"
              disabled={!dirty}
              onClick={() => {
                setChosen(start)
                setSortBy(null)
                setPage(1)
                setOpen(null)
              }}
              className="rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50"
            >
              Clear filters
            </button>
          }
          exportTitle={text.title}
          exportFormats={['excel', 'pdf', 'csv']}
          exportData={async () => {
            const all = await loadAllTurnoverRows(source, params)
            return { headers: columns.map((c) => c.t), rows: all.map((r) => columns.map((c) => cellText(c, r[c.k]))) }
          }}
          emptyTitle="No rows"
          emptyText="Try a wider period."
          loadingText="Loading the turnover…"
        />
      </div>
    </div>
  )
}
