import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Coins, Eraser, FileSpreadsheet, Loader2, Package, Play, ShoppingCart, XCircle } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useWarehousePickerOptions } from '../../warehouses/warehouseExtras.queries'
import { ROUTES } from '../../../routes'
import { stockStatus, useProductStocks, type StockFilters, type StockRow } from '../productStocks.data'
import { LegacyErrorCard } from './LegacyReportStates'

// The live product/reassort.php (checked 28 Dec 2026): five figure cards, a filter card (Search, Barcode, Warehouse,
// ZRA, Sell, Buy, Low stock only, To reorder only, Clear / CSV / Search) and one table card ("N product(s)", Ref / Label /
// Barcode / Stock On Hand / Min. Stock / Target Stock / To Order / Stock Value / Supplier / Unit Price / Status / Flags,
// sortable Ref / Label / Stock On Hand / To Order, Page x / y). The filter card and the table header stay in view while
// the rows scroll. Data: productStocks.data.ts.

const CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-2.5 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const EMPTY: StockFilters = { search: '', barcode: '', warehouse: '', zra: '', tosell: '', tobuy: '', low: false, reorder: false }
const LIMIT = 50
const CURRENCY = 'ZMW'
const num = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 3 })
const money = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// Solid badges so they read on both the dark and the light theme.
const TONE = { bad: 'bg-red-600 text-white', warn: 'bg-amber-400 text-black', ok: 'bg-emerald-600 text-white' }
const ROW_TONE = { bad: 'bg-red-500/[0.07]', warn: 'bg-amber-500/[0.08]', ok: '' }

type SortKey = 'ref' | 'label' | 'stock' | 'to_order'
const SORTERS: Record<SortKey, (a: StockRow, b: StockRow) => number> = {
  ref: (a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0), // live sorts as text: 1001 before 103
  label: (a, b) => a.label.localeCompare(b.label),
  stock: (a, b) => a.stock - b.stock,
  to_order: (a, b) => a.toOrder - b.toOrder,
}

function SortHead({ k, label, right, sort, onSort }: { k: SortKey; label: string; right: boolean; sort: { key: SortKey; asc: boolean }; onSort: (k: SortKey) => void }) {
  return (
    <th className={`px-3 py-2.5 ${right ? 'text-right' : ''}`}>
      <button type="button" aria-label={`Sort by ${label}`} onClick={() => onSort(k)} className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wide hover:text-text ${right ? 'flex-row-reverse' : ''}`}>
        {label}
        {sort.key !== k ? <ArrowUpDown size={12} className="opacity-50" /> : sort.asc ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
      </button>
    </th>
  )
}

function Lbl({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-xs font-medium text-text-muted ${className}`}>
      {label}
      {children}
    </label>
  )
}

function Figure({ icon: Icon, label, value, title, onClick }: { icon: typeof Package; label: string; value: string; title?: string; onClick?: () => void }) {
  const body = (
    <>
      <span className="flex items-center gap-1.5 text-sm font-medium text-text-muted">
        <Icon size={14} /> {label}
      </span>
      <span className="text-lg font-bold text-text!">{value}</span>
    </>
  )
  const cls = 'flex flex-1 min-w-[150px] flex-col gap-1 rounded-lg border border-border bg-surface px-4 py-3 text-left'
  return onClick ? (
    <button type="button" title={title} onClick={onClick} className={`${cls} hover:bg-surface-hover`}>
      {body}
    </button>
  ) : (
    <div title={title} className={cls}>
      {body}
    </div>
  )
}

function exportCsv(rows: StockRow[]) {
  // live rsExport(): same 16 columns, every matching row, BOM, CRLF, reassort_products_<date>.csv
  const cols = ['Ref', 'Label', 'Barcode', 'Stock', 'Unit', 'Min stock', 'Target', 'To order', 'Cost', 'Stock value', 'Supplier', 'Unit price', 'ZRA', 'Sell', 'Buy', 'Batch']
  const cell = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [cols.join(',')]
  for (const r of rows) {
    lines.push(
      [r.ref, r.label, r.barcode, r.stock, r.unit, r.alert, r.desired, r.toOrder, r.cost, r.stockValue, r.supplier ?? '', r.priceTtc, r.zra, r.toSell ? 1 : 0, r.toBuy ? 1 : 0, r.batch ? 1 : 0]
        .map(cell)
        .join(','),
    )
  }
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `reassort_products_${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export function ProductStocksPage() {
  const [draft, setDraft] = useState<StockFilters>(EMPTY)
  const [applied, setApplied] = useState<StockFilters>(EMPTY)
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'ref', asc: true })
  const [page, setPage] = useState(1)
  const { data, isLoading, isFetching, error, refetch } = useProductStocks(applied)
  const { data: warehouses } = useWarehousePickerOptions()
  // Text boxes run on Search / Enter; the selects and the check boxes run at once, as on the live page.
  const run = (patch: Partial<StockFilters> = {}) => {
    const next = { ...draft, ...patch }
    setDraft(next)
    setApplied(next)
    setPage(1)
  }

  const all = useMemo(() => data?.rows ?? [], [data])
  const rows = useMemo(() => {
    const list = all.slice()
    const cmp = SORTERS[sort.key]
    list.sort((a, b) => (sort.asc ? cmp(a, b) : cmp(b, a)) || SORTERS.ref(a, b))
    return list
  }, [all, sort])
  // the server's summary for these filters (BUG-277, round 21); "—" until it is there
  const sum = data?.summary ?? null
  const fig = (v: number | undefined) => (sum ? (v ?? 0).toLocaleString() : '—')
  const pages = Math.max(1, Math.ceil(rows.length / LIMIT))
  const pg = Math.min(page, pages)
  const slice = rows.slice((pg - 1) * LIMIT, pg * LIMIT)

  const sortBy = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, asc: !s.asc } : { key, asc: true }))
    setPage(1)
  }
  const head = (k: SortKey, label: string, right = false) => <SortHead k={k} label={label} right={right} sort={sort} onSort={sortBy} />

  return (
    <div className="flex flex-col gap-3">
      <div data-no-stat-shrink className="flex flex-wrap gap-3">
        <Figure icon={Package} label="Products" value={fig(sum?.total)} />
        <Figure icon={XCircle} label="Out of stock" value={fig(sum?.outOfStock)} />
        <Figure icon={AlertTriangle} label="Low stock" value={fig(sum?.low)} title="Show low-stock items" onClick={() => run({ low: true, reorder: false })} />
        <Figure icon={ShoppingCart} label="To reorder" value={fig(sum?.reorder)} title="Show items to reorder" onClick={() => run({ low: false, reorder: true })} />
        <Figure icon={Coins} label="Stock value (at cost)" value={sum ? `${money(sum.stockValue)} ${CURRENCY}` : '—'} />
      </div>

      <Card className="!h-auto sticky top-0 z-20">
        <form
          className="grid grid-cols-2 items-end gap-2 md:grid-cols-12"
          onSubmit={(e) => {
            e.preventDefault()
            run()
          }}
        >
          <Lbl label="Search" className="md:col-span-3">
            <input value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} placeholder="Ref, label or barcode" className={CONTROL} />
          </Lbl>
          <Lbl label="Barcode" className="md:col-span-2">
            <input value={draft.barcode} onChange={(e) => setDraft({ ...draft, barcode: e.target.value })} className={CONTROL} />
          </Lbl>
          <Lbl label="Warehouse" className="md:col-span-2">
            <select value={draft.warehouse} onChange={(e) => run({ warehouse: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {(warehouses ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </Lbl>
          <Lbl label="ZRA" className="md:col-span-1">
            <select value={draft.zra} onChange={(e) => run({ zra: e.target.value as StockFilters['zra'] })} className={CONTROL}>
              <option value="">All</option>
              <option value="synced">Synced</option>
              <option value="notsynced">Not synced</option>
            </select>
          </Lbl>
          <Lbl label="Sell" className="md:col-span-1">
            <select value={draft.tosell} onChange={(e) => run({ tosell: e.target.value as StockFilters['tosell'] })} className={CONTROL}>
              <option value="">All</option>
              <option value="1">Yes</option>
              <option value="0">No</option>
            </select>
          </Lbl>
          <Lbl label="Buy" className="md:col-span-1">
            <select value={draft.tobuy} onChange={(e) => run({ tobuy: e.target.value as StockFilters['tobuy'] })} className={CONTROL}>
              <option value="">All</option>
              <option value="1">Yes</option>
              <option value="0">No</option>
            </select>
          </Lbl>
          <div className="flex flex-col gap-1 pb-1 text-xs text-text md:col-span-2">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={draft.low} onChange={(e) => run({ low: e.target.checked })} /> Low stock only
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={draft.reorder} onChange={(e) => run({ reorder: e.target.checked })} /> To reorder only
            </label>
          </div>
          <div className="col-span-2 flex justify-end gap-1.5 md:col-span-12">
            <button
              type="button"
              onClick={() => {
                setDraft(EMPTY)
                setApplied(EMPTY)
                setPage(1)
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover"
            >
              <Eraser size={14} /> Clear
            </button>
            <button
              type="button"
              disabled={!rows.length}
              onClick={() => exportCsv(rows)}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-hover disabled:opacity-40"
            >
              <FileSpreadsheet size={14} /> CSV
            </button>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
              <Play size={12} /> Search
            </button>
          </div>
        </form>
      </Card>

      {error ? (
        <LegacyErrorCard title="Could not load stock." message={error instanceof Error ? error.message : 'Request failed.'} onRetry={() => void refetch()} />
      ) : (
        <Card className="!h-auto !p-0 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5">
            <span className="text-sm font-bold text-text!">{data ? `${rows.length} product(s)` : ''}</span>
            {(isLoading || isFetching) && (
              <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                <Loader2 size={12} className="animate-spin" /> Loading…
              </span>
            )}
          </div>
          <div className="max-h-[calc(100vh-20rem)] min-h-[16rem] overflow-auto">
            <table data-no-autopage className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-surface-alt shadow-[0_1px_0_var(--color-border)]">
                <tr className="text-left text-xs uppercase tracking-wide text-text">
                  {head('ref', 'Ref')}
                  {head('label', 'Label')}
                  <th className="px-3 py-2.5 font-semibold">Barcode</th>
                  {head('stock', 'Stock On Hand', true)}
                  <th className="px-3 py-2.5 text-right font-semibold">Min. Stock</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Target Stock</th>
                  {head('to_order', 'To Order', true)}
                  <th className="px-3 py-2.5 text-right font-semibold">Stock Value</th>
                  <th className="px-3 py-2.5 font-semibold">Supplier</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Unit Price</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                  <th className="px-3 py-2.5 font-semibold">Flags</th>
                </tr>
              </thead>
              <tbody>
                {data && slice.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-6 text-center text-text-muted">
                      No products match the filters.
                    </td>
                  </tr>
                ) : (
                  slice.map((r) => {
                    const s = stockStatus(r)
                    return (
                      <tr key={r.id} className={`border-b border-border last:border-0 hover:bg-surface-hover ${ROW_TONE[s.tone]}`}>
                        <td className="px-3 py-2">
                          <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="font-bold text-brand hover:underline">
                            {r.ref}
                          </Link>
                        </td>
                        <td className="px-3 py-2 font-medium text-text!">{r.label}</td>
                        <td className="px-3 py-2 text-text">{r.barcode}</td>
                        <td className="px-3 py-2 text-right font-bold text-text!">
                          {num(r.stock)}
                          {r.unit && <span className="ml-1 font-normal text-text-muted">{r.unit}</span>}
                        </td>
                        <td className="px-3 py-2 text-right text-text">{num(r.alert)}</td>
                        <td className="px-3 py-2 text-right text-text">{num(r.desired)}</td>
                        <td className="px-3 py-2 text-right">
                          {r.toOrder > 0 ? <span className="rounded bg-brand px-1.5 py-0.5 text-xs font-bold text-white">{num(r.toOrder)}</span> : <span className="text-text-muted">—</span>}
                        </td>
                        <td className="px-3 py-2 text-right text-text">{num(r.stockValue)}</td>
                        <td className="px-3 py-2 text-text">{r.supplier ?? <span className="text-text-muted">—</span>}</td>
                        <td className="px-3 py-2 text-right text-text">{num(r.priceTtc)}</td>
                        <td className="px-3 py-2">
                          <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${TONE[s.tone]}`}>{s.label}</span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="flex gap-1">
                            {r.toSell && <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-xs font-semibold text-white">Sell</span>}
                            {r.toBuy && <span className="rounded bg-sky-600 px-1.5 py-0.5 text-xs font-semibold text-white">Buy</span>}
                            {r.batch && <span className="rounded bg-amber-400 px-1.5 py-0.5 text-xs font-semibold text-black">Batch</span>}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-2">
            <span className="text-xs text-text-muted">
              Page {pg} / {pages}
            </span>
            <span className="flex gap-1">
              <button type="button" aria-label="Previous page" disabled={pg <= 1} onClick={() => setPage(pg - 1)} className="rounded-md border border-border p-1 text-text disabled:opacity-40">
                <ChevronLeft size={14} />
              </button>
              <button type="button" aria-label="Next page" disabled={pg >= pages} onClick={() => setPage(pg + 1)} className="rounded-md border border-border p-1 text-text disabled:opacity-40">
                <ChevronRight size={14} />
              </button>
            </span>
          </div>
        </Card>
      )}
    </div>
  )
}
