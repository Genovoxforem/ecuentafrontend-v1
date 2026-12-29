import { Link } from 'react-router-dom'
import { Route as RouteIcon } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { useStockFlow, type FlowDoc, type FlowState, type StockFlow } from '../shipmentCard.data'

// The live "Stock tracking" panel (product/stock/js/stock-flow.js, read 29 Dec 2026) on product/stock/fapi/flow_track.php
// (API #682). Words, columns and notes are the script's own.

const num = (v: number | null | undefined) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 5 })
const when = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function words(sale: boolean) {
  return sale
    ? { invoice: 'Invoice', delivery: 'Shipment', delivered: 'Shipped', moved: 'Released', done: 'Stock released', part: 'Partly released', none: 'Not released yet', undo: 'Put back in stock', act: 'Released from stock', here: 'This shipment' }
    : { invoice: 'Vendor invoice', delivery: 'Reception', delivered: 'Received', moved: 'Added to stock', done: 'Added to stock', part: 'Partly added', none: 'Not added yet', undo: 'Taken back out of stock', act: 'Added to stock', here: 'This reception' }
}
type Words = ReturnType<typeof words>
const roleName = (role: string, w: Words) => ({ order: 'Order', invoice: w.invoice, delivery: w.delivery } as Record<string, string>)[role] || ''

// The app page of a document the panel links to (live links the classic card).
function docPath(doc: FlowDoc): string | null {
  switch (doc.type) {
    case 'commande': return ROUTES.orderDetail.replace(':id', String(doc.id))
    case 'facture': return ROUTES.invoiceDetail.replace(':id', String(doc.id))
    case 'shipping': return ROUTES.shipmentCard.replace(':id', String(doc.id))
    case 'order_supplier': return ROUTES.purchaseOrderDetail.replace(':id', String(doc.id))
    case 'invoice_supplier': return ROUTES.vendorInvoiceDetail.replace(':id', String(doc.id))
    default: return null
  }
}
function DocLink({ doc }: { doc: FlowDoc | null }) {
  if (!doc) return <>—</>
  const to = docPath(doc)
  return to ? <Link to={to} className="text-brand hover:underline">{doc.ref}</Link> : <>{doc.ref}</>
}

const TONE: Record<string, string> = {
  success: 'bg-success-bg text-success-fg',
  warning: 'bg-warning-bg text-warning-fg',
  secondary: 'bg-neutral-bg text-neutral-fg',
}
function Badge({ state, w }: { state: FlowState; w: Words }) {
  const [tone, text] = ({ released: ['success', w.done], partial: ['warning', w.part], pending: ['secondary', w.none], none: ['secondary', 'No stock products'] } as Record<FlowState, [string, string]>)[state] || ['secondary', state]
  return <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{text}</span>
}

function movedBy(l: StockFlow['lines'][number], d: StockFlow, w: Words) {
  const out: string[] = []
  if (l.moved_by_this > 0) out.push(`${num(l.moved_by_this)} by this document`)
  const otherSame = d.document.role === 'invoice' ? l.moved_by_invoice - l.moved_by_this : l.moved_by_invoice
  const otherDel = d.document.role === 'delivery' ? l.moved_by_delivery - l.moved_by_this : l.moved_by_delivery
  if (otherSame > 0) out.push(`${num(otherSame)} by ${w.invoice.toLowerCase()}`)
  if (otherDel > 0) out.push(`${num(otherDel)} by ${d.document.role === 'delivery' ? 'another ' : ''}${w.delivery.toLowerCase()}`)
  if (l.moved_by_order > 0) out.push(`${num(l.moved_by_order)} by order`)
  return out.join(', ')
}

const th = 'px-3 py-2 text-xs font-semibold text-text-muted'
const td = 'px-3 py-2 align-middle'

export function StockTrackingPanel({ type, id }: { type: string; id: number }) {
  const { data: d, isLoading, error, refetch } = useStockFlow(type, id)
  if (isLoading) return <section className="rounded-xl border border-border bg-surface-alt p-4 text-sm text-text-muted" aria-busy="true">Loading stock tracking…</section>
  if (error || !d)
    return (
      <div className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">
        Stock tracking: {(error as Error)?.message || 'Could not load the stock tracking'}{' '}
        <button type="button" onClick={() => refetch()} className="ml-2 rounded-md border border-border bg-surface px-2 py-0.5 text-xs text-text">Retry</button>
      </div>
    )
  const sale = d.side === 'sale'
  const w = words(sale)
  const isDoc = d.document.role !== 'order'
  const covered = isDoc && d.document.status > 0 && d.lines.some((l) => l.moved_by_this < l.this_document && l.moved_total > l.moved_by_this)
  const other = d.document.role === 'delivery' ? w.invoice.toLowerCase() : w.delivery.toLowerCase()
  return (
    <section className="rounded-xl border border-border bg-surface-alt" aria-label="Stock tracking">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h5 className="flex items-center gap-2 text-sm font-semibold text-text"><RouteIcon size={16} aria-hidden="true" />Stock tracking</h5>
        <span role="status"><Badge state={d.state} w={w} /></span>
      </div>
      <div className="p-4">
        {d.over_moved ? (
          <div className="mb-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">More stock was moved than the documents of this order explain. Check the movements below.</div>
        ) : covered ? (
          <div className="mb-3 rounded-md border border-brand/30 bg-brand/10 px-3 py-2 text-sm text-text" role="status">Another document ({other}) of this order already moved some of these goods, so this document did not move them again.</div>
        ) : null}
        <p className="mb-3 text-xs text-text-muted">{d.rule.text}</p>
        <div className="mb-3 overflow-x-auto">
          <table className="w-full text-sm" aria-label="Stock per product">
            <thead className="bg-surface-hover/60"><tr>
              <th className={`${th} text-left`}>Product</th><th className={`${th} text-right`}>Ordered</th><th className={`${th} text-right`}>Invoiced</th><th className={`${th} text-right`}>{w.delivered}</th>
              {isDoc && <th className={`${th} text-right`}>{d.document.role === 'delivery' ? w.here : 'This invoice'}</th>}
              <th className={`${th} text-right`}>{w.moved}</th><th className={`${th} text-left`}>Status</th>
            </tr></thead>
            <tbody>
              {d.lines.length ? d.lines.map((l) => {
                const by = movedBy(l, d, w)
                return (
                  <tr key={l.product_id} className="border-t border-border">
                    <td className={td}><Link to={ROUTES.productDetail.replace(':id', String(l.product_id))} className="text-brand hover:underline">{l.product_ref}</Link><div className="text-xs text-text-muted">{l.product_label}</div></td>
                    <td className={`${td} text-right tabular-nums`}>{num(l.ordered)}</td>
                    <td className={`${td} text-right tabular-nums`}>{num(l.invoiced)}</td>
                    <td className={`${td} text-right tabular-nums`}>{num(l.delivered)}</td>
                    {isDoc && <td className={`${td} text-right tabular-nums`}>{num(l.this_document)}</td>}
                    <td className={`${td} text-right font-bold tabular-nums`}>{num(l.moved_total)}{by && <div className="text-xs font-normal text-text-muted">{by}</div>}</td>
                    <td className={td}><Badge state={l.state} w={w} />
                      {l.pending > 0 && <div className="text-xs text-text-muted">{num(l.pending)} to move</div>}
                      {l.over_moved > 0 && <div className="text-xs text-danger">{num(l.over_moved)} moved too many</div>}
                    </td>
                  </tr>
                )
              }) : <tr><td colSpan={7} className="py-3 text-center text-text-muted">No stock products on this document.</td></tr>}
            </tbody>
          </table>
        </div>
        <h6 className="mb-2 text-sm font-semibold text-text">Stock movements</h6>
        <div className="mb-3 overflow-x-auto">
          <table className="w-full text-sm" aria-label="Stock movements">
            <thead className="bg-surface-hover/60"><tr>
              <th className={`${th} text-left`}>Date</th><th className={`${th} text-left`}>Product</th><th className={`${th} text-left`}>Warehouse</th><th className={`${th} text-left`}>Document</th>
              <th className={`${th} text-right`}>Quantity</th><th className={`${th} text-right`}>Stock before → after</th><th className={`${th} text-left`}>User</th>
            </tr></thead>
            <tbody>
              {d.movements.length ? d.movements.map((m) => (
                <tr key={m.id} className="border-t border-border">
                  <td className={`${td} whitespace-nowrap`}>{when(m.date)}</td>
                  <td className={td}>{m.product_ref}{m.batch && <div className="text-xs text-text-muted">Lot {m.batch}</div>}</td>
                  <td className={td}>{m.warehouse || '—'}</td>
                  <td className={td}><DocLink doc={m.document} /><div className="text-xs text-text-muted">{m.document ? roleName(m.document.role, w) : ''}{m.reversal ? ', reversal' : ''}</div></td>
                  <td className={`${td} text-right font-bold tabular-nums ${m.qty < 0 ? 'text-danger' : 'text-success'}`}>{m.qty > 0 ? '+' : ''}{num(m.qty)}</td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{num(m.stock_before)} → {num(m.stock_after)}</td>
                  <td className={td}>{m.user}</td>
                </tr>
              )) : <tr><td colSpan={7} className="py-3 text-center text-text-muted">No stock movement yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-semibold text-text">History of the order</summary>
          <ul className="mt-2 space-y-1 text-xs">
            {d.timeline.map((t, i) => {
              const name = t.document ? `${roleName(t.document.role, w)} ` : ''
              const text = t.event === 'created' ? 'created' : t.event === 'validated' ? 'validated'
                : `${t.event === 'stock_moved' ? w.act : w.undo}: ${num(t.qty)} (${t.products}${t.products === 1 ? ' line)' : ' lines)'}`
              return (
                <li key={i} className="flex gap-2"><span className="whitespace-nowrap text-text-muted">{when(t.date)}</span><span>{name}<DocLink doc={t.document} /> {text}</span></li>
              )
            })}
          </ul>
        </details>
      </div>
    </section>
  )
}
