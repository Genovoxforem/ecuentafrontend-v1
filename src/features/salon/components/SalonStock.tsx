import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Download, Search } from 'lucide-react'
import { salonPost } from '../salon.api'
import { useSalonBoot, useSalonQuery, type SalonInventoryItem } from '../salon.queries'
import { SalonStockMoves } from './SalonStockMoves'
import { Empty, Field, Panel, QueryGate, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, TD, TDR, TH, THR, downloadCsv, money, qtyFmt, useDebounced } from './SalonUi'

// Salon & Spa > Stock (classic #/stock): four counters, "Stock in / out" (stockReceive / stockOut), "Stock movements" and "Inventory & stock levels"
// (action=inventory, paged by the server: page, limit, q, show, scope) with "Set alert" (stockAlertSet).
type StockItem = SalonInventoryItem & { id: number; ref?: string | null; role?: string; price?: number }
interface Inventory {
  items: StockItem[]
  counts?: { all: number; low: number; out: number; noalert: number }
  low_count?: number
  total_count?: number
  pagination?: { page: number; limit: number; total: number; pages: number }
}
const BADGE = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium'
const stateOf = (i: StockItem) => (Number(i.stock) <= 0 ? 'out' : i.low ? 'low' : 'ok')
const TYPE_NAME = (r?: string) => (r === 'retail' ? 'Sold in the salon' : r === 'component' || r === 'consumable' ? 'Used in services' : r === 'both' ? 'Sold and used in services' : 'Stock product')
const FILTERS: Array<[string, string]> = [['all', 'All'], ['low', 'Low'], ['out', 'Out / below zero'], ['noalert', 'No alert set']]
const SEG = 'inline-flex overflow-hidden rounded-lg border border-border'
const segBtn = (on: boolean) => `px-3 py-2 text-sm font-medium ${on ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`

// Search-as-you-type product box (action=catalogSearch, products only).
interface Product {
  id: number
  label: string
  price?: number
}
function ProductPick({ value, onPick, placeholder }: { value: Product | null; onPick: (p: Product | null) => void; placeholder: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const term = useDebounced(text, 250).trim()
  const res = useSalonQuery<{ products: Product[] }>('catalogSearch', { q: term, limit: 40, type: 'product' }, open)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={placeholder} aria-haspopup="listbox" aria-expanded={open} className={`${SALON_INPUT} flex w-full items-center justify-between gap-2 text-left`} onClick={() => setOpen((o) => !o)}>
        <span className={value ? 'truncate' : 'truncate text-text-faint'}>{value ? value.label : placeholder}</span>
        <ChevronDown size={14} className="shrink-0 text-text-muted" />
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-64 rounded-lg border border-border bg-surface p-2 shadow-lg">
          <input autoFocus type="search" aria-label="Search products" placeholder="Search products…" className={`${SALON_INPUT} mb-2 w-full`} value={text} onChange={(e) => setText(e.target.value)} />
          <ul role="listbox" className="max-h-60 overflow-y-auto">
            {(res.data?.products ?? []).map((p) => (
              <li key={p.id} role="presentation">
                <button type="button" role="option" aria-selected={value?.id === p.id} className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-hover" onClick={() => { onPick(p); setOpen(false) }}>
                  <span>{p.label}</span>
                  <small className="text-text-muted">K{money(p.price ?? 0)}</small>
                </button>
              </li>
            ))}
            {res.data && !res.data.products.length && <li className="px-2 py-2 text-sm text-text-muted">Nothing found.</li>}
            {!res.data && <li className="px-2 py-2 text-sm text-text-muted">Loading…</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

function StockInOut({ onDone }: { onDone: () => void }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'in' | 'out'>('in')
  const [p, setP] = useState<Product | null>(null)
  const [qty, setQty] = useState('')
  const [cost, setCost] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches')
  const blist = branches.data?.branches ?? []
  const [branch, setBranch] = useState('')
  const go = async () => {
    if (!p || !(parseFloat(qty) > 0)) return setMsg({ ok: false, text: 'Pick a product and a quantity.' })
    setBusy(true)
    setMsg(null)
    try {
      const d = await salonPost<{ label: string; stock: number; low_alert_queued?: boolean }>(mode === 'in' ? 'stockReceive' : 'stockOut', { product_id: p.id, qty, unit_cost: cost, note, branch_id: branch || blist[0]?.id || '' })
      setMsg({ ok: true, text: `${mode === 'in' ? 'Stock in: ' : 'Used: '}${d.label} → ${d.stock} left${d.low_alert_queued ? ' · low-stock alert sent' : ''}` })
      setP(null)
      setQty('')
      setCost('')
      setNote('')
      void qc.invalidateQueries({ queryKey: ['salon', 'stockMoves'] })
      onDone()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel
      flat
      title="Stock in / out"
      action={
        <div className={SEG} role="group" aria-label="Stock in or out">
          <button type="button" aria-pressed={mode === 'in'} className={segBtn(mode === 'in')} onClick={() => setMode('in')}>
            Stock in (bought)
          </button>
          <button type="button" aria-pressed={mode === 'out'} className={segBtn(mode === 'out')} onClick={() => setMode('out')}>
            Used by staff
          </button>
        </div>
      }
    >
      <div className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-[2]">
            <Field label="Product">
              <ProductPick value={p} onPick={setP} placeholder="Search shampoo, hair food…" />
            </Field>
          </div>
          <div className="w-40">
            <Field label="Quantity">
              <input type="number" min="0" step="any" inputMode="decimal" className={`${SALON_INPUT} w-full text-right`} value={qty} onChange={(e) => setQty(e.target.value)} />
            </Field>
          </div>
          {mode === 'in' && (
            <div className="w-40">
              <Field label="Cost each (K)">
                <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="optional" className={`${SALON_INPUT} w-full text-right`} value={cost} onChange={(e) => setCost(e.target.value)} />
              </Field>
            </div>
          )}
          {blist.length > 1 && (
            <div className="w-44">
              <Field label="Branch">
                <select className={`${SALON_INPUT} w-full`} value={branch} onChange={(e) => setBranch(e.target.value)}>
                  {blist.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          <div className="min-w-56 flex-[2]">
            <Field label="Note">
              <input className={`${SALON_INPUT} w-full`} placeholder={mode === 'in' ? 'Supplier / invoice no.' : 'Who used it / why'} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </div>
          <button type="button" className={mode === 'in' ? SALON_BTN_PRIMARY : 'inline-flex items-center gap-1.5 rounded-lg bg-danger-fg px-3 py-2 text-sm font-medium text-white disabled:opacity-50'} disabled={busy} onClick={() => void go()}>
            {busy ? 'Saving…' : mode === 'in' ? 'Add to stock' : 'Take out of stock'}
          </button>
        </div>
        <p className="mt-2 text-xs text-text-muted">{mode === 'in' ? 'Use this when stock arrives from a supplier.' : 'Use this when staff use a product in the salon (not sold).'} Retail sales leave stock by themselves when the bill is paid.</p>
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={`mt-2 rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {msg.text}
          </p>
        )}
      </div>
    </Panel>
  )
}

function AlertModal({ item, onClose, onDone }: { item: StockItem; onClose: () => void; onDone: () => void }) {
  const [val, setVal] = useState(item.alert && item.alert > 0 ? String(item.alert) : '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      await salonPost('stockAlertSet', { product_id: item.id, alert: val })
      onDone()
      onClose()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }
  return (
    <SalonModal
      title={`Low-stock alert · ${item.label}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save alert'}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm">
        Warn me when stock of <b>{item.label}</b> drops to this level or below. Now in stock: <b>{qtyFmt(item.stock)}</b>.
      </p>
      <Field label="Alert when stock is at or below">
        <input type="number" min="0" step="any" inputMode="decimal" autoFocus className={`${SALON_INPUT} w-full`} value={val} onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
      </Field>
      {err && (
        <p role="alert" className="mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {err}
        </p>
      )}
    </SalonModal>
  )
}

export function SalonStock() {
  const boot = useSalonBoot().data
  const rights = (boot?.rights ?? {}) as Record<string, unknown>
  const admin = !!boot?.user?.admin || rights.menu_mode === 'super'
  const canMove = admin || !!rights['stock.move']
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [show, setShow] = useState('all')
  const [scope, setScope] = useState('all')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [alertFor, setAlertFor] = useState<StockItem | null>(null)
  const term = useDebounced(text, 300).trim()
  const q = useSalonQuery<Inventory>('inventory', { page, limit, q: term, show, scope })
  const d = q.data
  const items = d?.items ?? []
  const counts = d?.counts ?? { all: d?.total_count ?? items.length, low: d?.low_count ?? 0, out: items.filter((i) => stateOf(i) === 'out').length, noalert: items.filter((i) => i.type === 'product' && !((i.alert ?? 0) > 0)).length }
  const pg = d?.pagination ?? { page: 1, limit, total: items.length, pages: 1 }
  const kpis: Array<[string, number, string]> = [
    ['Products', counts.all, ''],
    ['Low stock', counts.low, counts.low ? 'text-warning-fg' : ''],
    ['Out / below zero', counts.out, counts.out ? 'text-danger-fg' : ''],
    ['No alert level', counts.noalert, counts.noalert ? 'text-warning-fg' : ''],
  ]
  const tag = (i: StockItem) => {
    const s = stateOf(i)
    return s === 'out' ? <span className={`${BADGE} bg-danger-bg text-danger-fg`}>● {Number(i.stock) < 0 ? 'Below zero' : 'Out of stock'}</span> : s === 'low' ? <span className={`${BADGE} bg-warning-bg text-warning-fg`}>● Low</span> : <span className={`${BADGE} bg-success-bg text-success-fg`}>● OK</span>
  }
  const reload = () => void qc.invalidateQueries({ queryKey: ['salon', 'inventory'] })
  const filtered = !!(term || show !== 'all' || scope !== 'all')
  return (
    <QueryGate q={q} label="Loading…">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-3" role="list">
          {kpis.map(([l, v, t]) => (
            <div key={l} role="listitem" className="min-w-36 flex-1 rounded-xl border border-border bg-surface px-4 py-3">
              <div className={`text-2xl font-bold ${t || 'text-text!'}`}>{v}</div>
              <div className="text-xs font-semibold text-text-muted">{l}</div>
            </div>
          ))}
        </div>
        {canMove && <StockInOut onDone={reload} />}
        <SalonStockMoves />
        <Panel
          title="Inventory & stock levels"
          action={
            <button
              type="button"
              className={SALON_BTN}
              disabled={!items.length}
              onClick={() => downloadCsv(`salon-inventory-page-${page}.csv`, ['Ref', 'Product', 'Type', 'Stock', 'Alert', 'Status', 'Price'], items.map((i) => [i.ref, i.label, i.role, qtyFmt(i.stock), i.alert, stateOf(i), i.price]))}
            >
              <Download size={14} /> CSV (this page)
            </button>
          }
        >
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
            <label className="relative w-72">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input type="search" placeholder="Search product, code or barcode…" aria-label="Search products" value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
            </label>
            <select aria-label="Which products" className={`${SALON_INPUT} w-44`} value={scope} onChange={(e) => { setScope(e.target.value); setPage(1) }}>
              <option value="all">All products</option>
              <option value="salon">Used by the salon</option>
            </select>
            <div className={`${SEG} ml-auto`} role="group" aria-label="Show">
              {FILTERS.map(([k, l]) => (
                <button key={k} type="button" aria-pressed={show === k} onClick={() => { setShow(k); setPage(1) }} className={segBtn(show === k)}>
                  {l}
                  {k !== 'all' && counts[k as 'low' | 'out' | 'noalert'] ? <span className="ml-1.5 text-xs opacity-75">{counts[k as 'low' | 'out' | 'noalert']}</span> : null}
                </button>
              ))}
            </div>
          </div>
          {items.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Product</th>
                  <th className={TH}>Type</th>
                  <th className={THR}>In stock</th>
                  <th className={THR}>Alert at</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <b>{i.label}</b>
                      {i.ref && <div className="text-xs text-text-muted">{i.ref}</div>}
                    </td>
                    <td className={`${TD} text-text-muted`}>{TYPE_NAME(i.role)}</td>
                    <td className={`${TDR} font-semibold ${stateOf(i) === 'out' ? 'text-danger-fg' : ''}`}>{qtyFmt(i.stock)}</td>
                    <td className={TDR}>{(i.alert ?? 0) > 0 ? qtyFmt(i.alert) : <span className="text-warning-fg">not set</span>}</td>
                    <td className={TD}>{tag(i)}</td>
                    <td className={`${TDR} whitespace-nowrap`}>
                      {i.type === 'product' && (
                        <button type="button" aria-label={`${(i.alert ?? 0) > 0 ? 'Change alert for' : 'Set alert for'} ${i.label}`} className="rounded-lg px-2 py-1.5 text-sm font-medium text-text hover:bg-surface-hover" onClick={() => setAlertFor(i)}>
                          {(i.alert ?? 0) > 0 ? 'Change alert' : 'Set alert'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty big={filtered ? 'Nothing matches.' : 'No stock products yet.'} />
          )}
          {d && <SalonPager page={pg.page} pages={pg.pages} limit={pg.limit} total={pg.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[25, 50, 100]} />}
          <p className="px-4 py-3 text-xs text-text-muted">
            Levels are the live stock of all warehouses. An item turns <b>Low</b> at its alert level, and the Dashboard warns you.
          </p>
        </Panel>
        {alertFor && <AlertModal item={alertFor} onClose={() => setAlertFor(null)} onDone={reload} />}
      </div>
    </QueryGate>
  )
}
