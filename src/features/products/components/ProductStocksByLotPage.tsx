import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Eraser, Loader2, Play } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useWarehousePickerOptions } from '../../warehouses/warehouseExtras.queries'
import { ROUTES } from '../../../routes'
import { lotStatus, useLotStocks, type LotFilters } from '../productStocks.data'
import { LegacyErrorCard } from './LegacyReportStates'

// The live product/reassortlot.php: filter card (Search, Batch, Warehouse, Expiry, Low stock, clear + Search), the
// note on Stock In / Stock Out, and the "N lot(s)" table with Page x / y. Data: productStocks.data.ts (useLotStocks).

const CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-2.5 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const EMPTY: LotFilters = { page: 1, limit: 50, search: '', batch: '', warehouse: '', expiry: '0', low: false }
const num = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 3 })
const TONE = { bad: 'bg-red-500/15 text-red-600', warn: 'bg-amber-500/20 text-amber-700', ok: 'bg-emerald-500/15 text-emerald-700' }
const ROW_TONE = { bad: 'bg-red-500/5', warn: 'bg-amber-500/5', ok: '' }

function Lbl({ label, children, className = '' }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1 text-xs text-text-muted ${className}`}>
      {label}
      {children}
    </label>
  )
}

export function ProductStocksByLotPage() {
  const [draft, setDraft] = useState<LotFilters>(EMPTY)
  const [applied, setApplied] = useState<LotFilters>(EMPTY)
  const { rows, total, data, isFetching, error, refetch } = useLotStocks(applied)
  const { data: warehouses } = useWarehousePickerOptions()
  const run = (patch: Partial<LotFilters> = {}) => {
    const next = { ...draft, ...patch, page: 1 }
    setDraft(next)
    setApplied(next)
  }
  const pages = Math.max(1, Math.ceil(total / applied.limit))
  const go = (page: number) => setApplied({ ...applied, page })

  return (
    <div className="space-y-3">
      <Card className="!h-auto">
        <form
          className="grid grid-cols-2 items-end gap-2 md:grid-cols-12"
          onSubmit={(e) => {
            e.preventDefault()
            run()
          }}
        >
          <Lbl label="Search" className="md:col-span-3">
            <input value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} placeholder="Ref, label or batch" className={CONTROL} />
          </Lbl>
          <Lbl label="Batch" className="md:col-span-2">
            <input value={draft.batch} onChange={(e) => setDraft({ ...draft, batch: e.target.value })} className={CONTROL} />
          </Lbl>
          <Lbl label="Warehouse" className="md:col-span-2">
            {/* The lot API matches the warehouse on its ref. */}
            <select value={draft.warehouse} onChange={(e) => run({ warehouse: e.target.value })} className={CONTROL}>
              <option value="">All</option>
              {(warehouses ?? []).map((w) => (
                <option key={w.id} value={w.ref}>
                  {w.label}
                </option>
              ))}
            </select>
          </Lbl>
          <Lbl label="Expiry" className="md:col-span-2">
            <select value={draft.expiry} onChange={(e) => run({ expiry: e.target.value as LotFilters['expiry'] })} className={CONTROL}>
              <option value="0">All</option>
              <option value="30">Expires within 30 days</option>
              <option value="-1">Already expired</option>
            </select>
          </Lbl>
          <label className="flex items-center gap-1.5 pb-2 text-xs text-text md:col-span-1">
            <input type="checkbox" checked={draft.low} onChange={(e) => run({ low: e.target.checked })} /> Low stock
          </label>
          <div className="flex justify-end gap-1 md:col-span-2">
            <button type="button" aria-label="Clear" onClick={() => (setDraft(EMPTY), setApplied(EMPTY))} className="rounded-md border border-border px-2 py-1.5 text-text hover:bg-surface-hover">
              <Eraser size={14} />
            </button>
            <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
              <Play size={12} /> Search
            </button>
          </div>
        </form>
      </Card>
      <p className="text-xs text-text-muted">
        Stock In and Stock Out show all recorded movements for each batch and warehouse, in base stock units. Current Stock is the stored balance and may include opening stock without movement history.
      </p>

      {error ? (
        <LegacyErrorCard title="Could not load lots." message={error instanceof Error ? error.message : 'Request failed.'} onRetry={() => void refetch()} />
      ) : (
        <Card className="!h-auto !p-0">
          <div className="flex items-center justify-between px-4 py-2">
            <span className="text-sm font-bold text-text!">{data ? `${total} lot(s)` : ''}</span>
            {isFetching && (
              <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                <Loader2 size={12} className="animate-spin" /> Loading…
              </span>
            )}
          </div>
          <table data-no-autopage className="w-full text-sm">
            <thead>
              <tr className="border-y border-border text-left text-xs text-text-muted">
                <th className="px-3 py-2">Ref</th>
                <th className="px-3 py-2">Label</th>
                <th className="px-3 py-2">Batch/Lot</th>
                <th className="px-3 py-2">Warehouse</th>
                <th className="px-3 py-2">Eat-by</th>
                <th className="px-3 py-2">Sell-by</th>
                <th className="px-3 py-2 text-right" title="Not in the JSON yet">
                  Stock In
                </th>
                <th className="px-3 py-2 text-right" title="Not in the JSON yet">
                  Stock Out
                </th>
                <th className="px-3 py-2 text-right">Current Stock</th>
                <th className="px-3 py-2 text-right">Min. stock</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {data && rows.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-6 text-center text-text-muted">
                    No lots match the filters.
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const s = lotStatus(r)
                  return (
                    <tr key={r.key} className={`border-b border-border last:border-0 ${ROW_TONE[s.tone]}`}>
                      <td className="px-3 py-2">
                        <Link to={ROUTES.productDetail.replace(':id', String(r.productId))} className="font-bold text-brand hover:underline">
                          {r.ref}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-text!">{r.label}</td>
                      <td className="px-3 py-2 font-bold">{r.batch}</td>
                      <td className="px-3 py-2">{r.warehouse}</td>
                      <td className="px-3 py-2">{r.eatby}</td>
                      <td className="px-3 py-2">{r.sellby}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{r.stockIn == null ? '—' : num(r.stockIn)}</td>
                      <td className="px-3 py-2 text-right text-text-muted">{r.stockOut == null ? '—' : num(r.stockOut)}</td>
                      <td className="px-3 py-2 text-right font-bold">{num(r.stock)}</td>
                      <td className="px-3 py-2 text-right">{num(r.alert)}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-xs ${TONE[s.tone]}`}>{s.label}</span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
          <div className="flex items-center justify-between px-4 py-2">
            <span className="text-xs text-text-muted">
              Page {applied.page} / {pages}
            </span>
            <span className="flex gap-1">
              <button type="button" aria-label="Previous page" disabled={applied.page <= 1} onClick={() => go(applied.page - 1)} className="rounded-md border border-border p-1 disabled:opacity-40">
                <ChevronLeft size={14} />
              </button>
              <button type="button" aria-label="Next page" disabled={applied.page >= pages} onClick={() => go(applied.page + 1)} className="rounded-md border border-border p-1 disabled:opacity-40">
                <ChevronRight size={14} />
              </button>
            </span>
          </div>
        </Card>
      )}
    </div>
  )
}
