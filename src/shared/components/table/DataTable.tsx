import { Fragment, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  flexRender,
  globalFilteringFeature,
  metaHelper,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
  type TableOptions,
} from '@tanstack/react-table'
import { ChevronDown, ChevronUp, ChevronsUpDown, X } from 'lucide-react'
import { ListPagination } from '../ListPagination'
import { TableExportButtons, type ExportTableData } from '../TableExportButtons'

// Per-column display hints read from `columnDef.meta`: `num` right-aligns a number column, `mono` prints a code in a monospaced font.
interface DataColumnMeta {
  num?: boolean
  mono?: boolean
  fit?: boolean
  className?: string
}

// TanStack Table v9: the features this table uses (sorting, the search box = global filter, browser paging) and their row models, registered once.
// Server mode sets the manual* options, so these row models pass the server's page through unchanged.
const features = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric },
  columnMeta: metaHelper<DataColumnMeta>(),
})

/** One column of a DataTable. */
export interface DataColumn<T> {
  /** unique id; also the row field read when `value` is not given */
  key: string
  /** text, or a control such as a select-all checkbox */
  header: ReactNode
  /** the plain value used for search and browser sorting (default: row[key]) */
  value?: (row: T) => string | number | null | undefined
  /** custom cell content (default: the value as text); the second argument is the row's position on the page shown, from 0 (for an S.No column) */
  cell?: (row: T, indexOnPage: number) => ReactNode
  /** sortable: server mode = the server's sort parameter (string); browser mode = true */
  sort?: string | boolean
  num?: boolean
  mono?: boolean
  /** shrink the column to its content (S.No, status, action columns) so it never leaves blank space; the other columns share the rest of the width */
  fit?: boolean
  /** extra classes for the header and cells of this column (a width, a minimum width ...) */
  className?: string
}

/** What the list shows: page from 1, rows per page, search text, sort parameter and direction. */
export interface DataTableQuery {
  page: number
  per: number
  q: string
  sort: string
  dir: 'asc' | 'desc'
}

const DATA_TABLE_PER_PAGE = [15, 25, 50, 100]

interface CommonProps<T> {
  columns: DataColumn<T>[]
  /** undefined while the first answer is loading */
  rows: T[] | undefined
  loading?: boolean
  /** a newer answer is loading: the rows on screen are dimmed until it arrives */
  fetching?: boolean
  error?: unknown
  onRetry?: () => void
  /** replaces the default error line (message + Retry), e.g. a "not available on this backend" card; return null/undefined to keep the default */
  renderError?: (error: unknown) => ReactNode
  /** shows the search box (live: server mode waits 0.4 s after typing stops, browser mode filters at once) */
  searchPlaceholder?: string
  /** told the search text in force, for figures outside the table that follow it (summary cards ...) */
  onSearch?: (query: string) => void
  /** extra filter controls, next to the search box */
  filters?: ReactNode
  /** buttons next to the rows-per-page select (export, new, ...); a function gets every row that matches the search, in the shown order (all pages), for an export */
  actions?: ReactNode | ((ctx: { rows: T[] }) => ReactNode)
  perPageOptions?: number[]
  loadingText?: string
  emptyTitle?: string
  emptyText?: string
  getRowId?: (row: T, index: number) => string
  onRowClick?: (row: T) => void
  /** left side of the top row (status tabs ...); the rows-per-page select and `actions` stay on the right */
  leading?: ReactNode
  /** shown instead of the table (and the pager) when no row is left, e.g. a page's own "No third parties" card */
  emptyView?: ReactNode
  /** extra classes for a row, e.g. to dim a cancelled record */
  rowClassName?: (row: T) => string
  /** the standard export icons (Print, CSV, Excel, PDF) are drawn at a fixed place in the toolbar when both are given: the title, and the rows to export (every row that matches, in the shown order) */
  exportTitle?: string
  exportData?: (rows: T[]) => ExportTableData | Promise<ExportTableData>
  /** which export icons, in this order; a page that copies a server list shows only the server's ones */
  exportFormats?: ComponentProps<typeof TableExportButtons>['formats']
  /** a filter outside the table is set (a tab, a card): Clear stays enabled for it, and `onClear` resets it */
  canClear?: boolean
  onClear?: () => void
  /** a row that opens a detail line under itself (assigned third parties ...): which rows are open, and what the line shows */
  /** a totals row under the body (a <tfoot>), built from every row that matches the search and filters, all pages */
  footerRow?: (rows: T[]) => ReactNode
  isExpanded?: (row: T) => boolean
  renderExpanded?: (row: T) => ReactNode
  /** a filter kept outside the table (tabs, a date range) changed: browser mode goes back to page 1 when this value changes */
  resetKey?: string
}

/** The server pages, sorts and searches; the page keeps the query and passes the answer's page count back. */
export interface ServerDataTableProps<T> extends CommonProps<T> {
  mode: 'server'
  query: DataTableQuery
  onQueryChange: (next: DataTableQuery) => void
  pageInfo?: { page: number; pages: number; filtered: number }
}

/** Every row is loaded; the table pages, sorts and searches in the browser. */
export interface ClientDataTableProps<T> extends CommonProps<T> {
  mode: 'client'
  initialQuery?: Partial<DataTableQuery>
  /** the page's own search rule (several fields, phone digits ...); without it the search matches the columns' values */
  searchMatch?: (row: T, query: string) => boolean
}

export type DataTableProps<T> = ServerDataTableProps<T> | ClientDataTableProps<T>

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const SEARCH_DELAY_MS = 400

const sortParam = <T,>(c: DataColumn<T>) => (typeof c.sort === 'string' ? c.sort : c.key)

// The one list table of the app (TanStack Table): rows per page and actions, a live search with Clear and the page's filters, sortable headers, the rows,
// and a pager in a footer bar. Server mode never sorts or slices rows itself (the query goes to the server); browser mode does it all locally.
// Sorting is single-column and toggles ascending <-> descending. Render it inside a flex column so the footer pager sits at the bottom of the page.
export function DataTable<T extends RowData>(props: DataTableProps<T>) {
  const { columns, rows, loading, fetching, error, onRetry, renderError, searchPlaceholder, filters, actions, getRowId, onRowClick, leading, emptyView, rowClassName, exportTitle, exportData, exportFormats, canClear, onClear, isExpanded, renderExpanded, footerRow } = props
  const perOptions = props.perPageOptions ?? DATA_TABLE_PER_PAGE
  const server = props.mode === 'server'

  const [own, setOwn] = useState<DataTableQuery>(() => ({
    page: 1,
    per: perOptions[0],
    q: '',
    sort: '',
    dir: 'asc',
    ...(props.mode === 'client' ? props.initialQuery : undefined),
  }))
  const query = props.mode === 'server' ? props.query : own
  const queryRef = useRef(query)
  queryRef.current = query
  const setQuery = (next: DataTableQuery) => (props.mode === 'server' ? props.onQueryChange(next) : setOwn(next))
  // any change except a page move goes back to page 1
  const change = (patch: Partial<DataTableQuery>) => setQuery({ ...queryRef.current, ...patch, page: patch.page ?? 1 })

  const [search, setSearch] = useState(query.q)
  const { onSearch } = props
  useEffect(() => {
    onSearch?.(query.q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.q])
  useEffect(() => {
    if (search === queryRef.current.q) return
    if (!server) {
      change({ q: search })
      return
    }
    const t = setTimeout(() => change({ q: search }), SEARCH_DELAY_MS)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, server])
  const resetKey = props.resetKey
  const firstReset = useRef(true)
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false
      return
    }
    if (!server && queryRef.current.page !== 1) change({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])
  const clear = () => {
    setSearch('')
    change({ q: '' })
    onClear?.()
  }
  const searchMatch = props.mode === 'client' ? props.searchMatch : undefined

  const defs = useMemo<ColumnDef<typeof features, T, unknown>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        accessorFn: (r: T) => (c.value ? c.value(r) : (r as Record<string, unknown>)[c.key]) ?? '',
        header: typeof c.header === 'string' ? c.header : () => c.header,
        cell: c.cell ? (ctx) => c.cell!(ctx.row.original, ctx.table.getRowModel().rows.indexOf(ctx.row)) : (ctx) => String(ctx.getValue() ?? ''),
        enableSorting: Boolean(c.sort),
        sortFn: c.num ? (a, b, id) => Number(a.getValue(id)) - Number(b.getValue(id)) : 'alphanumeric',
        meta: { num: c.num, mono: c.mono, fit: c.fit, className: c.className },
      })),
    [columns],
  )
  const sorting = useMemo<SortingState>(() => {
    const col = columns.find((c) => c.sort && sortParam(c) === query.sort)
    return col ? [{ id: col.key, desc: query.dir === 'desc' }] : []
  }, [columns, query.sort, query.dir])

  const data = useMemo(() => rows ?? [], [rows])
  const options: TableOptions<typeof features, T> = {
    features,
    data,
    columns: defs,
    state: server ? { sorting } : { sorting, globalFilter: query.q, pagination: { pageIndex: query.page - 1, pageSize: query.per } },
    onSortingChange: (u) => {
      const next = typeof u === 'function' ? u(sorting) : u
      const col = columns.find((c) => c.key === next[0]?.id)
      if (col?.sort) change({ sort: sortParam(col), dir: next[0].desc ? 'desc' : 'asc' })
    },
    getRowId,
    manualSorting: server,
    manualFiltering: server,
    manualPagination: server,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
    globalFilterFn: searchMatch ? (row, _id, value) => searchMatch(row.original, String(value ?? '')) : 'includesString',
  }
  const table = useTable(options)

  // page, page count and matching rows, from the server answer or from the browser's own filtering
  const filtered = props.mode === 'server' ? (props.pageInfo?.filtered ?? data.length) : table.getFilteredRowModel().rows.length
  const pages = Math.max(1, props.mode === 'server' ? (props.pageInfo?.pages ?? 1) : Math.ceil(filtered / query.per))
  const page = Math.min(props.mode === 'server' ? (props.pageInfo?.page ?? query.page) : query.page, pages)
  const shown = table.getRowModel().rows
  // every row that matches the search, sorted, across all pages (the server mode only knows the page on screen)
  const allMatching = (server ? shown : table.getPrePaginatedRowModel().rows).map((r) => r.original)
  // the page's own error view; null/undefined falls back to the default message + Retry
  const customError = error && renderError ? renderError(error) : null
  const showPager = Boolean(rows) && !(emptyView && shown.length === 0)
  // The one footer of every table (ListPagination: "Showing x to y of z entries", first / previous / numbered / next / last), under the card.
  const pager =
    filtered === 0 ? (
      <div className="blue-density-pagination sticky -bottom-6 border-t border-border bg-white pt-[3px] text-sm text-text-muted dark:bg-gray-950">Showing 0 to 0 of 0 entries</div>
    ) : (
      <ListPagination page={page} perPage={query.per < 0 ? filtered : query.per} total={filtered} onPageChange={(p) => change({ page: p })} />
    )

  return (
    <>
      <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-border bg-surface-alt">
        {/* ONE toolbar row for every table: tabs / page filters at the left; at the right edge the search box (fixed size) with Clear and the page's own buttons, then the rows-per-page select
            with the four export icons right beside it as the last item (the two never part). It wraps on a narrow screen instead of using a second bar. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2">
          {leading}
          {filters}
          <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-2">
            {searchPlaceholder !== undefined && (
              <>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={searchPlaceholder} aria-label="Search" className={`${CONTROL} w-64`} />
                <button type="button" onClick={clear} title="Clear" disabled={!search && !query.q && !canClear} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50">
                  <X size={13} /> Clear
                </button>
              </>
            )}
            {typeof actions === 'function' ? actions({ rows: allMatching }) : actions}
            <div className="flex shrink-0 items-center gap-3">
              <select aria-label="Rows per page" value={query.per} onChange={(e) => change({ per: Number(e.target.value) })} className={`${CONTROL} w-32`}>
                {perOptions.map((n) => (
                  <option key={n} value={n}>
                    {n < 0 ? 'All' : `${n} / page`}
                  </option>
                ))}
              </select>
              {exportTitle && exportData && <TableExportButtons title={exportTitle} getExportData={() => exportData(allMatching)} formats={exportFormats} />}
            </div>
          </div>
        </div>

        {loading && <p className="px-4 py-6 text-sm text-text-muted">{props.loadingText ?? 'Loading…'}</p>}
        {customError}
        {Boolean(error) && customError == null && (
          <div className="px-4 py-6 text-sm text-danger">
            {error instanceof Error ? error.message : 'Could not load the list.'}{' '}
            {onRetry && (
              <button type="button" onClick={onRetry} className="font-medium underline">
                Retry
              </button>
            )}
          </div>
        )}
        {rows && shown.length === 0 && !error && emptyView}
        {(loading && !rows) || (rows && (shown.length > 0 || (!error && !emptyView))) ? (
          <div className={`min-h-0 flex-1 overflow-auto transition-opacity ${fetching ? 'opacity-60' : ''}`}>
            {/* data-no-sort: the columns carry their own sorting. */}
            <table data-no-sort className="w-full min-w-full text-sm">
              {/* stays in view while the rows scroll under it */}
              <thead className="sticky top-0 z-10">
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} className="text-left text-xs uppercase tracking-wide">
                    {group.headers.map((h) => {
                      const sorted = h.column.getIsSorted()
                      return (
                        <th
                          key={h.id}
                          className={`whitespace-nowrap px-4 py-2.5 font-bold ${h.column.columnDef.meta?.num ? 'text-right' : 'text-left'} ${h.column.columnDef.meta?.fit ? 'w-px' : ''} ${h.column.columnDef.meta?.className ?? ''}`}
                          aria-sort={h.column.getCanSort() && sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}
                        >
                          {h.column.getCanSort() ? (
                            <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide !p-0 !min-h-0 !text-inherit">
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {sorted === 'asc' ? <ChevronUp size={13} /> : sorted === 'desc' ? <ChevronDown size={13} /> : <ChevronsUpDown size={13} className="opacity-60" />}
                            </button>
                          ) : (
                            flexRender(h.column.columnDef.header, h.getContext())
                          )}
                        </th>
                      )
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {loading && !rows && Array.from({ length: 5 }, (_, i) => (
                  <tr key={`sk${i}`} aria-hidden="true" className="border-b border-border">
                    {columns.map((c, ci) => (
                      <td key={c.key} className="px-4 py-3">
                        <span className={`block h-4 animate-pulse rounded bg-surface-hover ${ci === 0 ? 'w-3/4' : 'w-1/2'}`} />
                      </td>
                    ))}
                  </tr>
                ))}
                {rows && shown.length === 0 && !error && !emptyView && (
                  // the live tables keep their column headers and say "None" / "Nothing here yet" in the first row
                  <tr>
                    <td colSpan={columns.length} className="px-4 py-6 text-center">
                      {/* a page can pass its own title and text */}
                      <p className="font-semibold text-text">{props.emptyTitle ?? 'Nothing here yet'}</p>
                      <p className="mt-1 text-sm text-text-muted">{props.emptyText ?? (props.emptyTitle ? '' : 'Records will appear here once they are added.')}</p>
                    </td>
                  </tr>
                )}
                {shown.map((row) => (
                  <Fragment key={row.id}>
                  <tr
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={`border-b border-border last:border-b-0 ${onRowClick ? 'cursor-pointer hover:bg-surface-hover' : ''} ${rowClassName?.(row.original) ?? ''}`}
                  >
                    {row.getAllCells().map((cell) => {
                      const meta = cell.column.columnDef.meta
                      return (
                        <td key={cell.id} className={`px-4 py-3 text-text ${meta?.num ? 'text-right tabular-nums' : ''} ${meta?.mono ? 'font-mono text-xs' : ''} ${meta?.fit ? 'w-px whitespace-nowrap' : ''} ${meta?.className ?? ''}`}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      )
                    })}
                  </tr>
                  {isExpanded?.(row.original) && renderExpanded && (
                    <tr className="border-b border-border">
                      <td colSpan={columns.length} className="px-4 py-3">
                        {renderExpanded(row.original)}
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
              {footerRow && rows && shown.length > 0 && <tfoot>{footerRow(allMatching)}</tfoot>}
            </table>
          </div>
        ) : null}
      </section>
      {showPager && pager}
    </>
  )
}
