import { useMemo, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { downloadZraItems, useZraItems, ZRA_ITEMS_PER_PAGE, type ZraItemsKind, type ZraItemsQuery, type ZraItemsRow } from '../zraItems.data'

export interface GatewayColumn {
  label: string
  key: string
  sort?: string
  num?: boolean
  mono?: boolean
}

// A list read live from the ZRA gateway through its classic page's own data call (zraItems.data.ts): the description, one count card, then the shared DataTable in
// server mode (rows per page, PDF and CSV, live search with Clear, sortable columns, pager in a footer bar). Used by ZRA Item Details and ZRA RRP Item Details.
export function ZraGatewayList({
  kind,
  note,
  countLabel,
  countNote,
  searchPlaceholder,
  columns,
  defaultSort,
  emptyText = 'Try a different search, or fetch again after ZRA updates.',
}: {
  kind: ZraItemsKind
  note: string
  countLabel: string
  countNote: string
  searchPlaceholder: string
  columns: GatewayColumn[]
  defaultSort: string
  emptyText?: string
}) {
  const [query, setQuery] = useState<ZraItemsQuery>({ page: 1, per: 15, q: '', sort: defaultSort, dir: 'asc' })
  const [exporting, setExporting] = useState<'pdf' | 'csv' | null>(null)
  const [exportError, setExportError] = useState('')
  const { data, isLoading, error, refetch, isFetching } = useZraItems(kind, query)

  const tableColumns = useMemo<DataColumn<ZraItemsRow>[]>(() => columns.map((c) => ({ key: c.key, header: c.label, sort: c.sort, num: c.num, mono: c.mono })), [columns])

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
      {exportError && <p className="text-sm text-danger">{exportError}</p>}

      <DataTable
        mode="server"
        columns={tableColumns}
        rows={data?.rows}
        query={query}
        onQueryChange={setQuery}
        pageInfo={data ? { page: data.page, pages: data.pages, filtered: data.filtered } : undefined}
        loading={isLoading}
        fetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        searchPlaceholder={searchPlaceholder}
        perPageOptions={ZRA_ITEMS_PER_PAGE}
        loadingText="Loading from the ZRA server…"
        emptyTitle="No items returned"
        emptyText={emptyText}
        getRowId={(r, i) => `${r.code}-${i}`}
        actions={(['pdf', 'csv'] as const).map((f) => (
          <button key={f} type="button" onClick={() => void exportFile(f)} disabled={exporting !== null} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60">
            {exporting === f ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} {f.toUpperCase()}
          </button>
        ))}
      />
    </div>
  )
}
