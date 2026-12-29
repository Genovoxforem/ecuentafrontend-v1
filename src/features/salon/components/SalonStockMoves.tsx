import { useState } from 'react'
import { Download, Search } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { Empty, Panel, SALON_BTN, SALON_INPUT, SalonPager, TD, TDR, TH, THR, downloadCsv, fmtDT, qtyFmt, money, useDebounced } from './SalonUi'

// Stock page > "Stock movements" (classic StockMoves, action=stockMoves): every stock change the salon makes, newest first. Read-only; stock in / staff use are writes.
interface Move {
  id: number
  date: string
  ref?: string | null
  product: string
  kind: string
  qty: number
  cost?: number | null
  note?: string | null
  label?: string
  warehouse?: string | null
  by?: string | null
  stock_now: number
}
const KIND: Record<string, [string, string]> = {
  in: ['Stock in', 'bg-success-bg text-success-fg'],
  used: ['Used by staff', 'bg-warning-bg text-warning-fg'],
  sale: ['Retail sale', 'bg-brand/10 text-brand'],
  service: ['Service use', 'bg-surface-hover text-text-muted'],
  return: ['Returned (credit note)', 'bg-success-bg text-success-fg'],
  other: ['Other', 'bg-surface-hover text-text-muted'],
}

export function SalonStockMoves() {
  const [kind, setKind] = useState('')
  const [text, setText] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const term = useDebounced(text, 300).trim()
  const res = useSalonQuery<{ items: Move[]; counts?: Record<string, number>; pagination?: { page: number; limit: number; total: number; pages: number } }>('stockMoves', { kind, q: term, date_from: from, date_to: to, page, limit })
  const d = res.data
  const c = d?.counts ?? {}
  const filtered = !!(kind || term || from || to)
  const kinds: Array<[string, string]> = [['', 'All'], ['in', 'Stock in'], ['used', 'Used by staff'], ['sale', 'Retail sales'], ['service', 'Service use']]
  return (
    <Panel
      title="Stock movements"
      action={
        <button
          type="button"
          className={`${SALON_BTN} disabled:opacity-50`}
          disabled={!d?.items.length}
          onClick={() => d && downloadCsv(`salon-stock-movements-page-${page}.csv`, ['Date', 'Product code', 'Product', 'Type', 'Quantity', 'Cost each', 'Note', 'Warehouse', 'By', 'Stock now'], d.items.map((m) => [m.date, m.ref, m.product, (KIND[m.kind] ?? KIND.other)[0], m.qty, m.cost || '', m.note || m.label, m.warehouse, m.by, m.stock_now]))}
        >
          <Download size={14} /> CSV (this page)
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
        <label className="relative w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input type="search" placeholder="Product, code or note…" aria-label="Search stock movements" className={`${SALON_INPUT} w-full pl-9`} value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} />
        </label>
        <input type="date" aria-label="Movements from" className={`${SALON_INPUT} w-48`} max={to || undefined} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value && to && to < e.target.value) setTo(e.target.value); setPage(1) }} />
        <input type="date" aria-label="Movements to" className={`${SALON_INPUT} w-48`} min={from || undefined} value={to} onChange={(e) => { setTo(e.target.value); if (e.target.value && from && from > e.target.value) setFrom(e.target.value); setPage(1) }} />
        {filtered && (
          <button type="button" className="text-sm text-brand hover:underline" onClick={() => { setText(''); setKind(''); setFrom(''); setTo(''); setPage(1) }}>
            Clear filters
          </button>
        )}
        <div role="group" aria-label="Type" className="inline-flex overflow-hidden rounded-lg border border-border">
          {kinds
            .filter(([k]) => !k || c[k] || kind === k)
            .map(([k, l]) => (
              <button key={k || 'all'} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setPage(1) }} className={`px-3 py-2 text-sm font-medium ${kind === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
                {l}
                {k && c[k] ? <span className="ml-1.5 text-xs opacity-75">{c[k]}</span> : null}
              </button>
            ))}
        </div>
      </div>
      {res.isError ? (
        <Empty big="Couldn't load the stock movements" text={res.error instanceof Error ? res.error.message : 'Unknown error.'} />
      ) : !d ? (
        <Empty big="Loading…" />
      ) : !d.items.length ? (
        <Empty big={filtered ? 'No stock movements match.' : 'No stock movements yet. Stock in, staff use, retail sales and service use show here.'} />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              <th className={TH}>Date</th>
              <th className={TH}>Product</th>
              <th className={TH}>Type</th>
              <th className={THR}>Quantity</th>
              <th className={TH}>Note</th>
              <th className={TH}>By</th>
              <th className={THR}>Stock now</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((m) => {
              const k = KIND[m.kind] ?? KIND.other
              return (
                <tr key={m.id} className="border-b border-border last:border-0">
                  <td className={`${TD} whitespace-nowrap`}>{fmtDT(m.date)}</td>
                  <td className={TD}>
                    <b>{m.product}</b>
                    {m.ref && <div className="text-xs text-text-muted">{m.ref}</div>}
                  </td>
                  <td className={TD}>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${k[1]}`}>{k[0]}</span>
                  </td>
                  <td className={`${TDR} whitespace-nowrap ${m.qty < 0 ? 'text-danger-fg' : 'text-success-fg'}`}>
                    <b>{m.qty > 0 ? '+' : '−'}{qtyFmt(Math.abs(m.qty))}</b>
                    {m.kind === 'in' && m.cost ? <div className="text-xs font-normal text-text-muted">K{money(m.cost)} each</div> : null}
                  </td>
                  <td className={TD}>
                    {m.note || (m.kind !== 'in' && m.kind !== 'used' ? (m.label ?? '').replace(/^Salon /, '') : '') || <span className="text-text-muted">—</span>}
                    {m.warehouse && <div className="text-xs text-text-muted">{m.warehouse}</div>}
                  </td>
                  <td className={TD}>{m.by || '—'}</td>
                  <td className={TDR}>{qtyFmt(m.stock_now)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {d?.pagination?.total ? <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[25, 50, 100]} /> : null}
      <p className="px-4 py-3 text-xs text-text-muted">Every stock change the salon makes: stock in, staff use, retail sales and products used by services. &quot;Stock now&quot; is the live stock of all warehouses. The full history of one product is in Products &gt; History.</p>
    </Panel>
  )
}
