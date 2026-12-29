import { useMemo, useState } from 'react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { useHotelWarehouses, useHotelInventory, useHotelStockMoves } from '../hotel.queries'

const F = (v: unknown) => (Number(v) || 0).toLocaleString() // live app.php F()

// Live invPagedTable(): "Filter rows…" over every field, "N of M shown", 25 rows a page, ← Prev / Page x of y / Next →.
function usePaged<T extends object>(all: T[] | undefined) {
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const rows = useMemo(() => all ?? [], [all])
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase()
    return q ? rows.filter((r) => Object.values(r).some((v) => v != null && String(v).toLowerCase().includes(q))) : rows
  }, [rows, filter])
  const tp = Math.max(1, Math.ceil(filtered.length / 25))
  const pg = Math.min(Math.max(1, page), tp)
  return { filter, setFilter: (v: string) => { setFilter(v); setPage(1) }, setPage, pg, tp, total: rows.length, filtered, slice: filtered.slice((pg - 1) * 25, pg * 25) }
}
function FilterRow({ p }: { p: ReturnType<typeof usePaged> }) {
  return (
    <div className="flex items-center gap-2.5 flex-wrap mb-2.5">
      <input value={p.filter} onChange={(e) => p.setFilter(e.target.value)} placeholder="Filter rows…" className="min-w-[200px] h-8 px-2.5 rounded-md border border-input-border bg-input-bg text-text text-sm" />
      <span className="text-xs text-text-faint">{p.filtered.length} of {p.total} shown</span>
    </div>
  )
}
function PagerRow({ p }: { p: ReturnType<typeof usePaged> }) {
  if (p.filtered.length <= 25) return null
  return (
    <div className="flex items-center justify-end gap-2.5 pt-2.5 text-xs text-text-faint">
      <button type="button" disabled={p.pg <= 1} onClick={() => p.setPage(p.pg - 1)} className="rounded-md border border-border px-2 py-1 text-text-muted disabled:opacity-40">← Prev</button>
      <span>Page {p.pg} of {p.tp}</span>
      <button type="button" disabled={p.pg >= p.tp} onClick={() => p.setPage(p.pg + 1)} className="rounded-md border border-border px-2 py-1 text-text-muted disabled:opacity-40">Next →</button>
    </div>
  )
}

// Real via custom/hotel/api.php?r=warehouses|inventory|stockmoves — the
// Hotel Suite app's own Inventory view, explicitly read-only there too
// ("managed in Ecuenta Stock").
export function HotelInventory() {
  const { data: warehouses, isLoading: whLoading } = useHotelWarehouses()
  const [search, setSearch] = useState('')
  const [low, setLow] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [appliedLow, setAppliedLow] = useState('')
  const { data: items, isLoading, isError, error, refetch } = useHotelInventory(appliedSearch, appliedLow)
  const { data: moves, isLoading: movesLoading } = useHotelStockMoves()

  const threshold = Number(appliedLow) || 0
  const stock = usePaged(items)
  const mv = usePaged(moves)

  return (
    <div className="space-y-4">

      {!whLoading && warehouses && (
        <div className="flex flex-wrap gap-3">
          {warehouses.map((w) => (
            <Card key={w.id} className="!h-auto !p-3 flex-1 min-w-[160px]">
              <p className="text-xs text-text-faint">
                {w.ref}
                {w.lieu ? ` · ${w.lieu}` : ''}
              </p>
              <p className="text-2xl font-bold text-text!">{Number(w.units).toLocaleString()}</p>
              <p className="text-xs text-text-faint">{w.items} items in stock</p>
            </Card>
          ))}
        </div>
      )}

      <Card className="!h-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-text!">Stock levels</h3>
          <span className="text-xs text-text-faint">Read-only · managed in Ecuenta Stock</span>
        </div>
        <div className="flex gap-2 mb-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setAppliedSearch(search)
                setAppliedLow(low)
              }
            }}
            placeholder="Search item / ref"
            className="flex-1 h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm"
          />
          <input
            type="number"
            min={0}
            value={low}
            onChange={(e) => setLow(e.target.value)}
            placeholder="Low ≤"
            title="Show items at or below this level"
            className="w-28 h-9 px-3 rounded-md border border-input-border bg-input-bg text-text text-sm"
          />
          <button
            type="button"
            onClick={() => {
              setAppliedSearch(search)
              setAppliedLow(low)
            }}
            className="h-9 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover"
          >
            Filter
          </button>
        </div>

        {isLoading && <LegacyLoadingCard label="Loading stock…" />}
        {isError && <LegacyErrorCard title="Couldn't load stock" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />}
        {items && <FilterRow p={stock} />}
        {items && stock.slice.length === 0 ? (
          <p className="text-sm text-text-faint italic py-4 text-center">No matching items.</p>
        ) : (
          items && (
            <div className="overflow-auto no-scrollbar">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                    <th className="font-medium px-2 py-2">Item</th>
                    <th className="font-medium px-2 py-2">Ref</th>
                    <th className="font-medium px-2 py-2 text-right">In stock</th>
                    <th className="font-medium px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stock.slice.map((r) => {
                    const qty = Number(r.stock) || 0
                    // live: (r.seuil && stock <= seuil) — seuil arrives as a string, so "0" still counts
                    const isLow = (r.seuil != null && String(r.seuil) !== '' && qty <= Number(r.seuil)) || (threshold > 0 && qty <= threshold) || qty <= 0
                    return (
                      <tr key={r.id} className="border-b border-border last:border-0">
                        <td className="px-2 py-2 text-text!">{r.label || '—'}</td>
                        <td className="px-2 py-2 text-text-faint text-xs">{r.ref || ''}</td>
                        <td className="px-2 py-2 text-right text-text-muted">{F(qty)}</td>
                        <td className="px-2 py-2">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full ${qty <= 0 ? 'bg-warning-bg text-warning-fg' : isLow ? 'bg-warning-bg text-warning-fg' : 'bg-success-bg text-success-fg'}`}
                          >
                            {qty <= 0 ? 'Out' : isLow ? 'Low' : 'OK'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
        {items && <PagerRow p={stock} />}
      </Card>

      <Card className="!h-auto">
        <h3 className="font-semibold text-text! mb-3">Recent stock movements</h3>
        {movesLoading && <LegacyLoadingCard label="Loading movements…" />}
        {moves && <FilterRow p={mv} />}
        {moves && mv.slice.length === 0 ? (
          <p className="text-sm text-text-faint italic py-4 text-center">No movements.</p>
        ) : (
          moves && (
            <div className="overflow-auto no-scrollbar">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-text-faint uppercase tracking-wide border-b border-border">
                    <th className="font-medium px-2 py-2">When</th>
                    <th className="font-medium px-2 py-2">Item</th>
                    <th className="font-medium px-2 py-2 text-right">Qty</th>
                    <th className="font-medium px-2 py-2">Warehouse</th>
                    <th className="font-medium px-2 py-2">By</th>
                  </tr>
                </thead>
                <tbody>
                  {mv.slice.map((m, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-2 py-2 text-text-faint whitespace-nowrap">{m.at}</td>
                      <td className="px-2 py-2 text-text!">{m.label || m.ref || '—'}</td>
                      <td className={`px-2 py-2 text-right font-medium ${Number(m.qty) < 0 ? 'text-danger' : 'text-success-fg'}`}>
                        {Number(m.qty) > 0 ? '+' : ''}
                        {F(m.qty)}
                      </td>
                      <td className="px-2 py-2 text-text-muted">{m.warehouse || '-'}</td>
                      <td className="px-2 py-2 text-text-muted">{m.by_name || 'System'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
        {moves && <PagerRow p={mv} />}
      </Card>
    </div>
  )
}
