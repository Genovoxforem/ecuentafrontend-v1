import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type TableOptions,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, X } from 'lucide-react'

// Per-column display hints read from `columnDef.meta`: `num` right-aligns a number column, `mono` prints a code in a monospaced font.
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    num?: boolean
    mono?: boolean
  }
}

/** One column of a DataTable. */
export interface DataColumn<T> {
  /** unique id; also the row field read when `value` is not given */
  key: string
  /** text, or a control such as a select-all checkbox */
  header: ReactNode
  /** the plain value used for search and browser sorting (default: row[key]) */
  value?: (row: T) => string | number | null | undefined
  /** custom cell content (default: the value as text) */
  cell?: (row: T) => ReactNode
  /** sortable: server mode = the server's sort parameter (string); browser mode = true */
  sort?: string | boolean
  num?: boolean
  mono?: boolean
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
  /** extra filter controls, next to the search box */
  filters?: ReactNode
  /** buttons next to the rows-per-page select (export, new, ...) */
  actions?: ReactNode
  perPageOptions?: number[]
  loadingText?: string
  emptyTitle?: string
  emptyText?: string
  getRowId?: (row: T, index: number) => string
  onRowClick?: (row: T) => void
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
}

export type DataTableProps<T> = ServerDataTableProps<T> | ClientDataTableProps<T>

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const SEARCH_DELAY_MS = 400

const sortParam = <T,>(c: DataColumn<T>) => (typeof c.sort === 'string' ? c.sort : c.key)

// The one list table of the app (TanStack Table): rows per page and actions, a live search with Clear and the page's filters, sortable headers, the rows,
// and a pager in a footer bar. Server mode never sorts or slices rows itself (the query goes to the server); browser mode does it all locally.
// Sorting is single-column and toggles ascending <-> descending. Render it inside a flex column so the footer pager sits at the bottom of the page.
export function DataTable<T>(props: DataTableProps<T>) {
  const { columns, rows, loading, fetching, error, onRetry, renderError, searchPlaceholder, filters, actions, getRowId, onRowClick } = props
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
  const clear = () => {
    setSearch('')
    change({ q: '' })
  }

  const defs = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.key,
        accessorFn: (r: T) => (c.value ? c.value(r) : (r as Record<string, unknown>)[c.key]) ?? '',
        header: typeof c.header === 'string' ? c.header : () => c.header,
        cell: c.cell ? (ctx) => c.cell!(ctx.row.original) : (ctx) => String(ctx.getValue() ?? ''),
        enableSorting: Boolean(c.sort),
        sortingFn: c.num ? (a, b, id) => Number(a.getValue(id)) - Number(b.getValue(id)) : 'alphanumeric',
        meta: { num: c.num, mono: c.mono },
      })),
    [columns],
  )
  const sorting = useMemo<SortingState>(() => {
    const col = columns.find((c) => c.sort && sortParam(c) === query.sort)
    return col ? [{ id: col.key, desc: query.dir === 'desc' }] : []
  }, [columns, query.sort, query.dir])

  const data = useMemo(() => rows ?? [], [rows])
  const options: TableOptions<T> = {
    data,
    columns: defs,
    state: server ? { sorting } : { sorting, globalFilter: query.q, pagination: { pageIndex: query.page - 1, pageSize: query.per } },
    onSortingChange: (u) => {
      const next = typeof u === 'function' ? u(sorting) : u
      const col = columns.find((c) => c.key === next[0]?.id)
      if (col?.sort) change({ sort: sortParam(col), dir: next[0].desc ? 'desc' : 'asc' })
    },
    getCoreRowModel: getCoreRowModel(),
    getRowId,
    manualSorting: server,
    manualFiltering: server,
    manualPagination: server,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
    globalFilterFn: 'includesString',
  }
  if (!server) {
    options.getSortedRowModel = getSortedRowModel()
    options.getFilteredRowModel = getFilteredRowModel()
    options.getPaginationRowModel = getPaginationRowModel()
  }
  const table = useReactTable(options)

  // page, page count and matching rows, from the server answer or from the browser's own filtering
  const filtered = props.mode === 'server' ? (props.pageInfo?.filtered ?? data.length) : table.getFilteredRowModel().rows.length
  const pages = Math.max(1, props.mode === 'server' ? (props.pageInfo?.pages ?? 1) : Math.ceil(filtered / query.per))
  const page = Math.min(props.mode === 'server' ? (props.pageInfo?.page ?? query.page) : query.page, pages)
  const shown = table.getRowModel().rows
  const first = filtered > 0 ? (page - 1) * query.per + 1 : 0
  const last = Math.min(filtered, (page - 1) * query.per + shown.length)
  // the page's own error view; null/undefined falls back to the default message + Retry
  const customError = error && renderError ? renderError(error) : null

  return (
    <>
      <section className="rounded-xl border border-border bg-surface-alt">
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-border px-4 py-3">
          <select aria-label="Rows per page" value={query.per} onChange={(e) => change({ per: Number(e.target.value) })} className={CONTROL}>
            {perOptions.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
          {actions}
        </div>
        {(searchPlaceholder !== undefined || filters) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
            {searchPlaceholder !== undefined && (
              <>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={searchPlaceholder} aria-label="Search" className={`${CONTROL} min-w-0 flex-1`} />
                <button type="button" onClick={clear} title="Clear" className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
                  <X size={13} /> Clear
                </button>
              </>
            )}
            {filters}
          </div>
        )}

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
        {rows && shown.length === 0 && !error && (
          <div className="px-4 py-10 text-center">
            <p className="font-semibold text-text">{props.emptyTitle ?? 'No rows'}</p>
            {props.emptyText && <p className="mt-1 text-sm text-text-muted">{props.emptyText}</p>}
          </div>
        )}
        {rows && shown.length > 0 && (
          <div className={`overflow-x-auto transition-opacity ${fetching ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} className="border-b border-border text-xs font-bold uppercase tracking-wide text-text-muted">
                    {group.headers.map((h) => {
                      const sorted = h.column.getIsSorted()
                      return (
                        <th
                          key={h.id}
                          className={`px-3 py-3 ${h.column.columnDef.meta?.num ? 'text-right' : 'text-left'}`}
                          aria-sort={h.column.getCanSort() && sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}
                        >
                          {h.column.getCanSort() ? (
                            <button type="button" onClick={h.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-text">
                              {flexRender(h.column.columnDef.header, h.getContext())}
                              {sorted === 'asc' && <ArrowUp size={12} />}
                              {sorted === 'desc' && <ArrowDown size={12} />}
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
                {shown.map((row) => (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={`border-b border-border last:border-b-0 ${onRowClick ? 'cursor-pointer hover:bg-surface-hover' : ''}`}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta
                      return (
                        <td key={cell.id} className={`px-3 py-2.5 text-text ${meta?.num ? 'text-right tabular-nums' : ''} ${meta?.mono ? 'font-mono text-xs' : ''}`}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {rows && (
        <div className="blue-density-pagination sticky -bottom-6 z-10 mt-auto -mx-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-white px-6 py-2 text-sm text-text-muted dark:bg-gray-950">
          <span>{filtered === 0 ? '0 of 0' : `${first}–${last} of ${filtered.toLocaleString('en-US')}`}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => change({ page: page - 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              ‹ Prev
            </button>
            <span>
              Page {page} / {pages}
            </span>
            <button type="button" disabled={page >= pages} onClick={() => change({ page: page + 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              Next ›
            </button>
          </div>
        </div>
      )}
    </>
  )
}
