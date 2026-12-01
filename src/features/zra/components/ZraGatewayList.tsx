import { useEffect, useMemo, useState } from 'react'
import type { ColumnDef, OnChangeFn, SortingState } from '@tanstack/react-table'
import { Download, Loader2, X } from 'lucide-react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ServerDataTable } from '../../../shared/components/table/ServerDataTable'
import { downloadZraItems, useZraItems, ZRA_ITEMS_PER_PAGE, type ZraItemsKind, type ZraItemsQuery, type ZraItemsRow } from '../zraItems.data'

const CONTROL = 'rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

export interface GatewayColumn {
  label: string
  key: string
  sort?: string
  num?: boolean
  mono?: boolean
}

// A list read live from the ZRA gateway through its classic page's own data call (zraItems.data.ts): the description, one count card, rows per page, PDF and CSV, a search
// box with Clear, sortable columns and a pager in a footer bar. Used by ZRA Item Details and ZRA RRP Item Details.
export function ZraGatewayList({
  kind,
  note,
  countLabel,
  countNote,
  searchPlaceholder,
  columns,
  defaultSort,
}: {
  kind: ZraItemsKind
  note: string
  countLabel: string
  countNote: string
  searchPlaceholder: string
  columns: GatewayColumn[]
  defaultSort: string
}) {
  const [query, setQuery] = useState<ZraItemsQuery>({ page: 1, per: 15, q: '', sort: defaultSort, dir: 'asc' })
  const [search, setSearch] = useState('')
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null)
  const [exportError, setExportError] = useState('')
  const { data, isLoading, isError, error, refetch, isFetching } = useZraItems(kind, query)

  useEffect(() => {
    const t = setTimeout(() => setQuery((c) => (c.q === search ? c : { ...c, q: search, page: 1 })), 400)
    return () => clearTimeout(t)
  }, [search])

  const change = (patch: Partial<ZraItemsQuery>) => setQuery((c) => ({ ...c, ...patch, page: patch.page ?? 1 }))
  // TanStack Table in manual mode: the column ids are the row keys, the server's sort parameter is the column's `sort`
  const tableColumns = useMemo<ColumnDef<ZraItemsRow>[]>(
    () => columns.map((c) => ({ id: c.key, accessorFn: (r) => r[c.key], header: c.label, enableSorting: Boolean(c.sort), meta: { num: c.num, mono: c.mono } })),
    [columns],
  )
  const sorting = useMemo<SortingState>(() => {
    const col = columns.find((c) => c.sort && c.sort === query.sort)
    return col ? [{ id: col.key, desc: query.dir === 'desc' }] : []
  }, [columns, query.sort, query.dir])
  const onSortingChange: OnChangeFn<SortingState> = (updater) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater
    const col = columns.find((c) => c.key === next[0]?.id)
    if (col?.sort) change({ sort: col.sort, dir: next[0].desc ? 'desc' : 'asc' })
  }
  const clear = () => {
    setSearch('')
    setQuery((c) => ({ ...c, q: '', page: 1 }))
  }
  const exportFile = async (format: 'pdf' | 'csv') => {
    setExporting(format)
    setExportError('')
    try {
      await downloadZraItems(kind, format, query)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setExporting(null)
    }
  }

  const rows = data?.rows ?? []
  const first = data && data.filtered > 0 ? (data.page - 1) * query.per + 1 : 0
  const last = data ? Math.min(data.filtered, (data.page - 1) * query.per + rows.length) : 0

  return (
    <div data-no-stat-shrink className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>{note}</BannerNote>
      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <p className="rounded-xl border border-border bg-surface-alt px-5 py-3">
          <span className="block text-xs font-bold uppercase tracking-wide text-text-muted">{countLabel}</span>
          <span className="mt-1 block text-2xl font-bold text-text">{data ? data.count.toLocaleString('en-US') : '–'}</span>
          <span className="mt-0.5 block text-xs text-text-muted">{countNote}</span>
        </p>
      </div>
      {data?.gateway && (
        <div className="rounded-lg border border-warning/40 bg-warning-bg/50 px-4 py-3 text-sm text-text">
          The ZRA server answered {data.gateway.code}
          {data.gateway.message ? `: ${data.gateway.message}` : ''}
        </div>
      )}

      <section className="rounded-xl border border-border bg-surface-alt">
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-border px-4 py-3">
          <select aria-label="Rows per page" value={query.per} onChange={(e) => change({ per: Number(e.target.value) })} className={CONTROL}>
            {ZRA_ITEMS_PER_PAGE.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
          {(['pdf', 'csv'] as const).map((f) => (
            <button key={f} type="button" onClick={() => void exportFile(f)} disabled={exporting !== null} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60">
              {exporting === f ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {f.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={searchPlaceholder} aria-label="Search" className={`${CONTROL} min-w-0 flex-1`} />
          <button type="button" onClick={clear} title="Clear" className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover">
            <X size={13} /> Clear
          </button>
        </div>
        {exportError && <p className="px-4 pt-3 text-sm text-danger">{exportError}</p>}

        {isLoading && <p className="px-4 py-6 text-sm text-text-muted">Loading from the ZRA server…</p>}
        {isError && (
          <div className="px-4 py-6 text-sm text-danger">
            {error instanceof Error ? error.message : 'Could not load the list.'}{' '}
            <button type="button" onClick={() => void refetch()} className="font-medium underline">
              Retry
            </button>
          </div>
        )}
        {data && rows.length === 0 && (
          <div className="px-4 py-10 text-center">
            <p className="font-semibold text-text">No items returned</p>
            <p className="mt-1 text-sm text-text-muted">Try a different search, or fetch again after ZRA updates.</p>
          </div>
        )}
        {data && rows.length > 0 && (
          <ServerDataTable data={rows} columns={tableColumns} sorting={sorting} onSortingChange={onSortingChange} fetching={isFetching} getRowId={(r, i) => `${r.code}-${i}`} />
        )}
      </section>
      {data && (
        <div className="blue-density-pagination sticky -bottom-6 z-10 mt-auto -mx-6 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-white px-6 py-2 text-sm text-text-muted dark:bg-gray-950">
          <span>{data.filtered === 0 ? '0 of 0' : `${first}–${last} of ${data.filtered.toLocaleString('en-US')}`}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={data.page <= 1} onClick={() => change({ page: data.page - 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              ‹ Prev
            </button>
            <span>
              Page {data.page} / {data.pages}
            </span>
            <button type="button" disabled={data.page >= data.pages} onClick={() => change({ page: data.page + 1 })} className="rounded-md border border-border px-3 py-1 hover:bg-surface-hover disabled:opacity-50">
              Next ›
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
