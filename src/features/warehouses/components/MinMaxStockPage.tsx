import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {

  Search,
  RotateCcw,
  LoaderCircle,
  AlertTriangle,
  Wand2,
  Upload,
  Save,
  ArrowLeft,
  X,
} from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { TableExportButtons, type ExportTableData } from '../../../shared/components/TableExportButtons'
import { formatMoney } from '../../../utils/format'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { ROUTES } from '../../../routes'
import { Th, TheadRow, useSortableRows } from '../../../shared/components/table/SortableTh'
import {
  useMinMaxStockPage,
  useBulkUpdateMinMaxStock,
  useApplySuggestedLevels,
  useProductEoq,
  useImportMinMaxCsv,
  type MinMaxStockRow,
  type MinMaxStatusKey,
  type MinMaxStockFilters,
} from '../minmaxStock.queries'
import { useWarehousePickerOptions } from '../warehouseExtras.queries'
import { KpiStrip } from './workspace/KpiStrip'

const inputCls = 'h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm outline-none focus:ring-2 focus:ring-brand/30'
const selectCls = inputCls + ' appearance-none'
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

// The economic order quantity is worked out on demand, one product at a time, since the server computes it from a year
// of movements; a figure of 0 comes with the reason (usually no manual movements to estimate demand from).
function EoqCell({ productId }: { productId: number }) {
  const [asked, setAsked] = useState(false)
  const { data, isFetching, isError, error } = useProductEoq(productId, asked)
  if (!asked) {
    return (
      <button type="button" onClick={() => setAsked(true)} className="text-brand hover:underline">
        Calculate
      </button>
    )
  }
  if (isFetching) return <LoaderCircle size={13} className="ml-auto animate-spin text-text-faint" />
  if (isError) return <span className="text-danger" title={error instanceof Error ? error.message : undefined}>Failed</span>
  return (
    <span className="tabular-nums text-text-muted" title={data?.note || undefined}>
      {data && data.eoq > 0 ? data.eoq.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '0'}
      {data && data.eoq <= 0 && data.note ? <span className="block max-w-40 whitespace-normal text-sm text-text-faint">{data.note}</span> : null}
    </span>
  )
}

const STATUS_BADGE: Record<MinMaxStatusKey, string> = {
  ok: 'bg-success-bg text-success-fg',
  out_of_stock: 'bg-danger-bg text-danger-fg',
  below_min: 'bg-warning-bg text-warning-fg',
  above_max: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
}

type SortKey = 'ref' | 'currentStock' | 'minStock' | 'maxStock' | 'suggestedMin' | 'suggestedMax' | 'avgDailyUsage' | 'leadTimeDays' | 'toOrder' | 'stockValue' | 'statusLabel' | 'sellingPrice' | 'eoq'

const COLUMNS: { key: SortKey; label: string; align?: 'right' | 'center' }[] = [
  { key: 'ref', label: 'Product' },
  { key: 'currentStock', label: 'Stock', align: 'right' },
  { key: 'minStock', label: 'Min', align: 'right' },
  { key: 'maxStock', label: 'Max', align: 'right' },
  { key: 'suggestedMin', label: 'Suggested Min', align: 'right' },
  { key: 'suggestedMax', label: 'Suggested Max', align: 'right' },
  { key: 'avgDailyUsage', label: 'Daily Usage', align: 'right' },
  { key: 'leadTimeDays', label: 'Lead (d)', align: 'right' },
  { key: 'toOrder', label: 'To order', align: 'right' },
  { key: 'stockValue', label: 'Value', align: 'right' },
  { key: 'statusLabel', label: 'Status', align: 'center' },
  { key: 'sellingPrice', label: 'Selling Price', align: 'right' },
  { key: 'eoq', label: 'EOQ', align: 'right' }, // fetched per row, not sortable
]

const sortValue = (row: object, key: SortKey): string | number => {
  const value = (row as Record<string, unknown>)[key]
  return typeof value === 'number' ? value : String(value ?? '')
}

interface PendingEdit {
  minStock: number
  maxStock: number
}

// Reference page: product/stock/uom/minmax_stock.php ("Min/Max Stock Level
// Management"). See minmaxStock.queries.ts's header comment: classic
// Dolibarr (no JSON, no companion SPA). The entire product table is one
// <form id="bulkForm">; there is no per-row save button in the reference
// app, only the one "Save All Changes" bar, reproduced here the same way.
// Selling Price is shown read-only because the bulkupdate/update handlers
// never persist edits to it — see the queries file for the exact reasoning.
export function MinMaxStockPage() {
  const [searchDraft, setSearchDraft] = useState('')
  const [statusDraft, setStatusDraft] = useState<NonNullable<MinMaxStockFilters['filterStatus']>>('')
  const [warehouse, setWarehouse] = useState('')
  const [applied, setApplied] = useState<MinMaxStockFilters>({})
  const { data: warehouses = [] } = useWarehousePickerOptions()
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(25)
  const [pendingEdits, setPendingEdits] = useState<Map<number, PendingEdit>>(new Map())
  const [showImportModal, setShowImportModal] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { data, isLoading, isError, error } = useMinMaxStockPage(applied)
  const bulkSave = useBulkUpdateMinMaxStock()
  const applySuggested = useApplySuggestedLevels()
  const importCsv = useImportMinMaxCsv()
  const confirm = useConfirm()

  const rows = data?.rows ?? []
  const stats = data?.stats

  function editedValues(row: MinMaxStockRow): PendingEdit {
    const edit = pendingEdits.get(row.id)
    return edit ?? { minStock: row.minStock, maxStock: row.maxStock }
  }

  function setEdit(id: number, patch: Partial<PendingEdit>, row: MinMaxStockRow) {
    setPendingEdits((prev) => {
      const next = new Map(prev)
      const current = next.get(id) ?? { minStock: row.minStock, maxStock: row.maxStock }
      next.set(id, { ...current, ...patch })
      return next
    })
  }

  // Sorted before paging, so a header click orders every product, not only the 25 on screen.
  const { sorted, sort, toggleSort } = useSortableRows(data?.rows ?? [], sortValue)
  const pageRows = useMemo(() => sorted.slice((page - 1) * perPage, page * perPage), [sorted, page, perPage])

  // The selects apply at once, the search box on Enter or Search.
  function run(patch: MinMaxStockFilters = {}) {
    setApplied({ search: searchDraft || undefined, filterStatus: statusDraft || undefined, warehouse: warehouse || undefined, ...patch })
    setPage(1)
  }
  function handleClear() {
    setSearchDraft('')
    setStatusDraft('')
    setWarehouse('')
    setApplied({})
    setPage(1)
  }

  function handleSaveAll() {
    const entries = Array.from(pendingEdits.entries()).map(([productId, v]) => ({ productId, minStock: v.minStock, maxStock: v.maxStock }))
    if (entries.length === 0) return
    bulkSave.mutate(entries, { onSuccess: () => setPendingEdits(new Map()) })
  }

  async function handleApplySuggested() {
    const ok = await confirm({
      title: 'Apply Suggested Levels?',
      message: 'Apply suggested min/max levels to all products without levels set?',
      variant: 'default',
      confirmLabel: 'Apply',
    })
    if (!ok) return
    applySuggested.mutate()
  }

  function handleImportSubmit() {
    if (!importFile) return
    importCsv.mutate(importFile, {
      onSuccess: () => {
        setShowImportModal(false)
        setImportFile(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
      },
    })
  }

  function getExportData(): ExportTableData {
    return {
      headers: ['Product Ref', 'Product Label', 'Barcode', 'Status', 'Current Stock', 'Min Stock', 'Max Stock', 'Suggested Min', 'Suggested Max', 'Daily Usage', 'Lead Time (days)', 'Selling Price', 'Stock Value'],
      rows: rows.map((r) => [
        r.ref,
        r.label,
        r.barcode ?? '',
        r.statusLabel,
        String(r.currentStock),
        String(r.minStock),
        String(r.maxStock),
        String(r.suggestedMin),
        String(r.suggestedMax),
        String(r.avgDailyUsage),
        String(r.leadTimeDays),
        String(r.sellingPrice),
        String(r.stockValue),
      ]),
    }
  }

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        {isError && (
          <Card className="!bg-danger-bg border-danger/40 flex items-start gap-3">
            <AlertTriangle size={18} className="text-danger-fg shrink-0 mt-0.5" />
            <p className="text-sm text-danger-fg">{error instanceof Error ? error.message : 'Failed to load min/max stock levels.'}</p>
          </Card>
        )}
        {(bulkSave.isError || applySuggested.isError || importCsv.isError) && (
          <Card className="!bg-danger-bg border-danger/40 flex items-start gap-3">
            <AlertTriangle size={18} className="text-danger-fg shrink-0 mt-0.5" />
            <p className="text-sm text-danger-fg">
              {(bulkSave.error ?? applySuggested.error ?? importCsv.error) instanceof Error
                ? ((bulkSave.error ?? applySuggested.error ?? importCsv.error) as Error).message
                : 'The legacy backend rejected this action.'}
            </p>
          </Card>
        )}

        {stats && (
          <KpiStrip
            tiles={[
              { label: 'Products in scope', value: stats.totalProducts, note: 'tobuy products' },
              { label: 'With min', value: stats.withMin },
              { label: 'With max', value: stats.withMax },
              { label: 'No levels', value: stats.withNone, warn: stats.withNone > 0 },
              { label: 'Coverage', value: `${stats.coveragePct}%`, note: 'have a minimum' },
              { label: 'OK', value: stats.statusCounts.ok },
              { label: 'Out of stock', value: stats.statusCounts.out_of_stock },
              { label: 'Below min', value: stats.statusCounts.below_min },
              { label: 'Above max', value: stats.statusCounts.above_max },
            ]}
          />
        )}

        <Card className="!h-auto">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              aria-label="Search"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && run()}
              placeholder="Ref, label, barcode…"
              className={inputCls + ' w-56'}
            />
            <select aria-label="Warehouse" title="Levels are per product; this narrows the list" value={warehouse} onChange={(e) => { setWarehouse(e.target.value); run({ warehouse: e.target.value }) }} className={selectCls + ' w-48'}>
              <option value="">— All warehouses —</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
            <select aria-label="Show" value={statusDraft} onChange={(e) => { const v = e.target.value as typeof statusDraft; setStatusDraft(v); run({ filterStatus: v }) }} className={selectCls + ' w-48'}>
              <option value="">All products</option>
              <option value="below_min">At or below min</option>
              <option value="has_min">Has a minimum</option>
              <option value="no_min">No minimum</option>
              <option value="no_levels">No levels at all</option>
            </select>
            <button type="button" onClick={() => run()} className="inline-flex h-[32px] items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-medium text-white hover:bg-brand-hover">
              <Search size={14} /> Search
            </button>
            <button type="button" onClick={handleClear} className="inline-flex h-[32px] items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium text-text-muted hover:bg-surface-hover">
              <RotateCcw size={14} /> Reset
            </button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <select
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value))
                  setPage(1)
                }}
                aria-label="Entries per page"
                className="h-[32px] rounded-md border border-input-border bg-input-bg px-2 text-sm text-text"
              >
                {PAGE_SIZE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleApplySuggested}
                disabled={applySuggested.isPending}
                className="inline-flex h-[32px] items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50"
              >
                {applySuggested.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Wand2 size={14} />} Apply suggested
              </button>
              <button type="button" onClick={() => setShowImportModal(true)} className="inline-flex h-[32px] items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover">
                <Upload size={14} /> Import CSV
              </button>
              <TableExportButtons title="Min-Max Stock Levels" getExportData={getExportData} />
            </div>
          </div>
        </Card>

        {pendingEdits.size > 0 && (
          <div className="flex items-center gap-3 rounded-lg border border-info/40 bg-info-bg px-4 py-2.5">
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={bulkSave.isPending}
              className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {bulkSave.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save All Changes
            </button>
            <span className="text-sm text-info-fg">
              {pendingEdits.size} row{pendingEdits.size === 1 ? '' : 's'} edited — click Save to apply
            </span>
            <button type="button" onClick={() => setPendingEdits(new Map())} className="ml-auto text-xs text-info-fg hover:underline">
              Discard changes
            </button>
          </div>
        )}

        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-surface-alt">
                <TheadRow>
                  {COLUMNS.map((c) => (
                    <Th
                      key={c.key}
                      sortKey={c.key === 'eoq' ? undefined : c.key}
                      sort={sort}
                      align={c.align}
                      onSort={(key) => {
                        toggleSort(key)
                        setPage(1)
                      }}
                    >
                      {c.label}
                    </Th>
                  ))}
                </TheadRow>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={COLUMNS.length} className="px-4 py-6 text-center text-text-faint">
                      <LoaderCircle size={16} className="inline animate-spin mr-2" /> Loading products…
                    </td>
                  </tr>
                ) : pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={COLUMNS.length} className="px-4 py-4 text-text-faint italic">
                      No Data Available In Table
                    </td>
                  </tr>
                ) : (
                  pageRows.map((r) => {
                    const edit = editedValues(r)
                    const rowTint =
                      r.status === 'out_of_stock' ? 'bg-danger-bg/40' : r.status === 'below_min' ? 'bg-warning-bg/40' : r.status === 'above_max' ? 'bg-surface-hover' : ''
                    return (
                      <tr key={r.id} className={`border-b border-border hover:bg-surface-hover ${rowTint}`}>
                        <td className="px-4 py-2.5">
                          <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="font-semibold text-brand hover:underline">
                            {r.ref}
                          </Link>
                          <p className="text-xs text-text-muted">{r.label}</p>
                          {r.barcode && <p className="text-xs text-text-faint">Barcode: {r.barcode}</p>}
                        </td>
                        <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${r.currentStock <= 0 ? 'text-danger' : r.currentStock <= r.minStock ? 'text-warning' : 'text-text!'}`}>
                          {r.currentStock.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={edit.minStock || ''}
                            onChange={(e) => setEdit(r.id, { minStock: Number(e.target.value) || 0 }, r)}
                            placeholder="0"
                            className="w-20 h-8 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm text-right outline-none focus:ring-2 focus:ring-brand/30"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={edit.maxStock || ''}
                            onChange={(e) => setEdit(r.id, { maxStock: Number(e.target.value) || 0 }, r)}
                            placeholder="0"
                            className="w-20 h-8 px-2 rounded-md border border-input-border bg-input-bg text-text text-sm text-right outline-none focus:ring-2 focus:ring-brand/30"
                          />
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-success">
                          {r.suggestedMin > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              {r.suggestedMin}
                              {edit.minStock === 0 && (
                                <button type="button" title="Apply suggested" onClick={() => setEdit(r.id, { minStock: r.suggestedMin }, r)} className="text-success hover:opacity-70">
                                  <ArrowLeft size={12} />
                                </button>
                              )}
                            </span>
                          ) : (
                            <span className="text-text-faint">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-purple-600 dark:text-purple-400">
                          {r.suggestedMax > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              {r.suggestedMax}
                              {edit.maxStock === 0 && (
                                <button
                                  type="button"
                                  title="Apply suggested"
                                  onClick={() => setEdit(r.id, { maxStock: r.suggestedMax }, r)}
                                  className="text-purple-600 dark:text-purple-400 hover:opacity-70"
                                >
                                  <ArrowLeft size={12} />
                                </button>
                              )}
                            </span>
                          ) : (
                            <span className="text-text-faint">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-text-muted whitespace-nowrap">{r.avgDailyUsage > 0 ? `${r.avgDailyUsage.toFixed(2)}/d` : '—'}</td>
                        <td className="px-4 py-2.5 text-right text-xs text-text-muted whitespace-nowrap">{r.leadTimeDays}d</td>
                        <td className="px-4 py-2.5 text-right text-xs tabular-nums">{r.toOrder > 0 ? <b>{r.toOrder}</b> : '0'}</td>
                        <td className="px-4 py-2.5 text-right text-xs text-text-muted whitespace-nowrap">{formatMoney(r.stockValue)}</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[r.status]}`}>{r.statusLabel}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs text-text-muted whitespace-nowrap" title="Read-only — the reference app's own bulk save never persists edits to this field.">
                          {r.sellingPrice > 0 ? formatMoney(r.sellingPrice) : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right text-xs">
                          <EoqCell productId={r.id} />
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <ListPagination page={page} perPage={perPage} total={rows.length} onPageChange={setPage} edgeToEdge />

      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-xl bg-surface-alt border border-border shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border">
              <h3 className="flex items-center gap-2 font-semibold text-text!">
                <Upload size={16} className="text-brand" /> Import Min/Max Levels from CSV
              </h3>
              <button type="button" onClick={() => setShowImportModal(false)} className="text-text-faint hover:text-text">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3">
              <div className="rounded-lg bg-info-bg text-info-fg text-xs p-3">
                <p className="font-semibold mb-1">Required CSV format:</p>
                <code className="block text-xs">product_ref, min_stock, max_stock, selling_price</code>
                <p className="mt-2">Only product_ref is required. Leave a value blank to keep the existing setting.</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                className="w-full text-sm text-text file:mr-3 file:rounded-md file:border-0 file:bg-brand/10 file:text-brand file:px-3 file:py-1.5"
              />
              <div className="rounded-lg bg-warning-bg text-warning-fg text-xs p-3">
                This overwrites existing min/max values for matched products. Products not in the CSV are unchanged.
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border">
              <button type="button" onClick={() => setShowImportModal(false)} className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-text-muted hover:bg-surface-hover">
                Cancel
              </button>
              <button
                type="button"
                disabled={!importFile || importCsv.isPending}
                onClick={handleImportSubmit}
                className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50"
              >
                {importCsv.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Upload size={14} />} Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
