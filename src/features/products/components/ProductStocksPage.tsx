import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Eraser, Loader2, Play } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useWarehousePickerOptions } from '../../warehouses/warehouseExtras.queries'
import { ROUTES } from '../../../routes'
import { stockStatus, useProductStocks, type StockFilters } from '../productStocks.data'
import { LegacyErrorCard } from './LegacyReportStates'

// The live product/reassort.php: a filter card (Search, Barcode, Warehouse, ZRA, Sell, Buy, Low stock, clear +
// Search buttons) and one table card ("N product(s)", Ref / Label / Barcode / Stock on hand / Min. stock /
// Target stock / Unit price / Status / Flags, Page x / y with prev / next). Data: productStocks.data.ts.

const CONTROL = 'w-full rounded-md border border-input-border bg-input-bg px-2.5 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'
const EMPTY: StockFilters = { page: 1, limit: 50, search: '', barcode: '', warehouse: '', zra: '', tosell: '', tobuy: '', low: false }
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

export function ProductStocksPage() {
  const [draft, setDraft] = useState<StockFilters>(EMPTY)
  const [applied, setApplied] = useState<StockFilters>(EMPTY)
  const { data, isLoading, isFetching, error, refetch } = useProductStocks(applied)
  const { data: warehouses } = useWarehousePickerOptions()
  // Text boxes run on Search / Enter; the selects and the checkbox run at once, as on the live page.
  const run = (patch: Partial<StockFilters> = {}) => {
    const next = { ...draft, ...patch, page: 1 }
    setDraft(next)
    setApplied(next)
  }
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / applied.limit))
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
          <label className="flex items-center gap-1.5 pb-2 text-xs text-text md:col-span-1">
            <input type="checkbox" checked={draft.low} onChange={(e) => run({ low: e.target.checked })} /> Low stock
          </label>
          <div className="flex justify-end gap-1 md:col-span-1">
            <button type="button" aria-label="Clear" onClick={() => (setDraft(EMPTY), setApplied(EMPTY))} className="rounded-md border border-border px-2 py-1.5 text-text hover:bg-surface-hover">
              <Eraser size={14} />
            </button>
            <button type="submit" className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
              <Play size={12} /> Search
            </button>
          </div>
        </form>
      </Card>

      {error ? (
        <LegacyErrorCard title="Could not load stock." message={error instanceof Error ? error.message : 'Request failed.'} onRetry={() => void refetch()} />
      ) : (
        <Card className="!h-auto !p-0">
          <div className="flex items-center justify-between px-4 py-2">
            <span className="text-sm font-bold text-text!">{data ? `${data.total} product(s)` : ''}</span>
            {(isLoading || isFetching) && (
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
                <th className="px-3 py-2">Barcode</th>
                <th className="px-3 py-2 text-right">Stock on hand</th>
                <th className="px-3 py-2 text-right">Min. stock</th>
                <th className="px-3 py-2 text-right">Target stock</th>
                <th className="px-3 py-2 text-right">Unit price</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Flags</th>
              </tr>
            </thead>
            <tbody>
              {data && data.rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-text-muted">
                    No products match the filters.
                  </td>
                </tr>
              ) : (
                (data?.rows ?? []).map((r) => {
                  const s = stockStatus(r)
                  return (
                    <tr key={r.id} className={`border-b border-border last:border-0 ${ROW_TONE[s.tone]}`}>
                      <td className="px-3 py-2">
                        <Link to={ROUTES.productDetail.replace(':id', String(r.id))} className="font-bold text-brand hover:underline">
                          {r.ref}
                        </Link>
                      </td>
                      <td className="px-3 py-2 text-text!">{r.label}</td>
                      <td className="px-3 py-2">{r.barcode}</td>
                      <td className="px-3 py-2 text-right font-bold">
                        {num(r.stock)}
                        {r.unit && <span className="ml-1 font-normal text-text-muted">{r.unit}</span>}
                      </td>
                      <td className="px-3 py-2 text-right">{num(r.alert)}</td>
                      <td className="px-3 py-2 text-right">{num(r.desired)}</td>
                      <td className="px-3 py-2 text-right">{num(r.priceTtc)}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-xs ${TONE[s.tone]}`}>{s.label}</span>
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex gap-1">
                          {r.toSell && <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs text-emerald-700">Sell</span>}
                          {r.toBuy && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-xs text-sky-700">Buy</span>}
                          {r.batch && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-xs text-amber-700">Batch</span>}
                        </span>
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
