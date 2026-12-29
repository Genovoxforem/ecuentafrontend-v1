import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, X } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { ROUTES } from '../../../routes'
import { reportPath } from '../reportsStructure'
import { stars, useProductSaleDocs, useProductSales, type ProductSale } from '../productSales.data'
import { Badge, inputCls, KpiCard, ReportError, ReportLoading } from './ReportWidgets'
import { RadioPills } from './RadioPills'

// The redesigned live "Best selling products" and "Profit per product" pages (16 Dec 2026), from productSales.data.ts.

const money = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const qtyText = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 0 })
const th = 'px-3 py-2 text-xs font-medium uppercase text-text-faint'
const num = 'px-3 py-2 text-right tabular-nums'

function ProductTabs({ active }: { active: 'best' | 'profit' }) {
  const tab = (key: 'best' | 'profit', label: string, slug: string) => (
    <Link to={reportPath('product-service', slug)} className={`rounded-md px-2.5 py-1 ${active === key ? 'bg-brand/10 font-medium text-brand' : 'text-brand/80 hover:bg-surface-hover'}`}>
      {label}
    </Link>
  )
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <span className="mr-2 text-xs font-semibold uppercase tracking-wide text-text-faint">Product reports</span>
      {tab('best', 'Best selling products', 'best-selling-products')}
      {tab('profit', 'Profit per product', 'profit-per-product')}
      <Link to="/reports" className="rounded-md px-2.5 py-1 text-brand/80 hover:bg-surface-hover">
        All reports
      </Link>
    </div>
  )
}

function Title({ children }: { children: string }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
      <BarChart3 size={20} className="text-brand" /> {children}
    </h2>
  )
}

const margin = (p: ProductSale) => (p.cost > 0 ? p.ht - p.cost : null)

// ---- Best selling products ---------------------------------------------------------------------------------------------------------------------------

type Rank = 'qty' | 'revenue' | 'margin'
const RANKS: Array<{ value: Rank; label: string }> = [
  { value: 'qty', label: 'Quantity' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'margin', label: 'Margin' },
]
const TOP = [
  { value: '', label: 'All products' },
  { value: '10', label: 'Top 10' },
  { value: '20', label: 'Top 20' },
  { value: '50', label: 'Top 50' },
  { value: '100', label: 'Top 100' },
]

export function BestSellingProductsView() {
  const q = useProductSales()
  const [rank, setRank] = useState<Rank>('qty')
  const [top, setTop] = useState('')
  const [needle, setNeedle] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const ranked = useMemo(() => {
    const key = (p: ProductSale) => (rank === 'qty' ? p.qty : rank === 'revenue' ? p.ht : (margin(p) ?? Number.NEGATIVE_INFINITY))
    return [...(q.data?.products ?? [])].sort((a, b) => key(b) - key(a))
  }, [q.data, rank])
  const rows = useMemo(() => {
    const s = needle.trim().toLowerCase()
    const list = ranked.map((p, i) => ({ p, i })).filter(({ p }) => !s || p.label.toLowerCase().includes(s) || p.ref.toLowerCase().includes(s))
    return top ? list.slice(0, Number(top)) : list
  }, [ranked, needle, top])
  const all = q.data?.products ?? []
  const cur = q.data?.currency ?? 'ZMW'
  const selected = all.find((p) => p.id === open) ?? null
  return (
    <div className="space-y-4">
      <BannerNote>Products ranked by quantity, revenue or margin on non-draft customer invoices — open one to see its sales and repeat customers.</BannerNote>
      <Title>Best selling products</Title>
      <ProductTabs active="best" />
      {q.isLoading && <ReportLoading label="Loading best selling products…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Products sold" value={all.length} tone="blue" />
            <KpiCard label="Units sold" value={qtyText(all.reduce((a, p) => a + p.qty, 0))} tone="green" />
            <KpiCard label="Revenue" value={`${money(all.reduce((a, p) => a + p.ht, 0))} ${cur}`} tone="amber" />
            <KpiCard label="Margin" value={`${money(all.reduce((a, p) => a + (margin(p) ?? 0), 0))} ${cur}`} tone="rose" />
          </div>
          <Card className="!h-auto">
            <div className="flex flex-wrap items-end gap-3">
              <RadioPills label="Rank by" value={rank} options={RANKS} onChange={setRank} />
              <label className="text-sm font-medium text-text">
                <span className="mb-1 block">Top N</span>
                <select value={top} onChange={(e) => setTop(e.target.value)} className={inputCls} aria-label="Top N">
                  {TOP.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <input value={needle} onChange={(e) => setNeedle(e.target.value)} placeholder="Search product.." aria-label="Search product" className={`${inputCls} w-56`} />
              <span className="text-sm text-text-faint">{rows.length} rows</span>
              <div className="ml-auto">
                <TableExportButtons
                  title="Best selling products"
                  getExportData={() => ({
                    headers: ['#', 'Product', 'Ref', 'Qty', 'Invoices', 'Revenue', 'Margin'],
                    rows: rows.map(({ p, i }) => [String(i + 1), p.label, p.ref, qtyText(p.qty), String(p.invoices), money(p.ht), margin(p) === null ? '—' : money(margin(p)!)]),
                  })}
                />
              </div>
            </div>
          </Card>
          <div className={`grid gap-4 ${selected ? 'xl:grid-cols-2' : ''}`}>
            <Card className="!h-auto !p-0 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className={th}>#</th>
                    <th className={th}>Product</th>
                    <th className={`${th} text-right`}>
                      Qty
                      <span className="block normal-case">Invoices</span>
                    </th>
                    <th className={`${th} text-right`}>
                      Revenue
                      <span className="block normal-case">Margin</span>
                    </th>
                    <th className={th} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, i }) => (
                    <tr key={p.id} className={`border-b border-border hover:bg-surface-hover ${open === p.id ? 'bg-brand/5' : ''}`}>
                      <td className="px-3 py-2 text-text-muted">{i + 1}</td>
                      <td className="px-3 py-2">
                        <span className="block font-medium text-text!">{p.label}</span>
                        <span className="block text-xs text-brand">
                          {p.ref} · Stock {p.stock ?? '—'}
                        </span>
                        <span className="text-xs text-warning-fg" aria-label={`${stars(i, ranked.length)} stars`}>
                          {'★'.repeat(stars(i, ranked.length))}
                          <span className="text-text-faint">{'★'.repeat(5 - stars(i, ranked.length))}</span>
                        </span>
                      </td>
                      <td className={num}>
                        <span className="block font-semibold">{qtyText(p.qty)}</span>
                        <span className="text-xs text-text-faint">{p.invoices} Inv.</span>
                      </td>
                      <td className={num}>
                        <span className="block">{money(p.ht)}</span>
                        <span className="text-xs text-text-faint">Margin {margin(p) === null ? '—' : money(margin(p)!)}</span>
                      </td>
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => setOpen(open === p.id ? null : p.id)} className="rounded-md bg-brand px-3 py-1 text-xs font-medium text-white hover:bg-brand-hover">
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            {selected ? (
              <ProductPanel product={selected} index={ranked.indexOf(selected)} count={ranked.length} onClose={() => setOpen(null)} />
            ) : (
              <Card className="!h-auto hidden xl:block text-center text-sm text-text-muted">
                <p className="font-semibold text-text!">Pick a product</p>
                <p>Click View on a product to see its invoices, repeat customers and monthly trend.</p>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function ProductPanel({ product: p, index, count, onClose }: { product: ProductSale; index: number; count: number; onClose: () => void }) {
  // the product's invoices, read when it is opened (profitper_product.php?id=)
  const docsQ = useProductSaleDocs(p.id)
  const allDocs = useMemo(() => docsQ.data ?? [], [docsQ.data])
  // last 12 months with sales, as YY/MM
  const months = useMemo(() => {
    const m = new Map<string, number>()
    for (const d of allDocs) {
      const k = `${d.date.slice(2, 4)}/${d.date.slice(5, 7)}`
      m.set(k, (m.get(k) ?? 0) + d.qty)
    }
    return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-12)
  }, [allDocs])
  const maxQty = Math.max(1, ...months.map(([, v]) => v))
  const docs = [...allDocs].sort((a, b) => (a.date < b.date ? 1 : -1))
  const customers = useMemo(() => {
    const m = new Map<number, { name: string; invoices: Set<number>; qty: number; amount: number; last: string }>()
    for (const d of allDocs) {
      const c = m.get(d.customerId) ?? { name: d.customer, invoices: new Set<number>(), qty: 0, amount: 0, last: '' }
      c.invoices.add(d.invoiceId)
      c.qty += d.qty
      c.amount += d.selling
      if (d.date > c.last) c.last = d.date
      m.set(d.customerId, c)
    }
    return [...m.entries()].filter(([, c]) => c.invoices.size > 1).sort(([, a], [, b]) => b.amount - a.amount)
  }, [allDocs])
  return (
    <Card className="!h-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-text!">{p.label}</p>
          <p className="text-xs text-text-muted">
            {p.ref} · rank #{index + 1} <span className="text-warning-fg">{'★'.repeat(stars(index, count))}</span>
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="text-text-muted hover:text-text">
          <X size={16} />
        </button>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-text!">Monthly quantity (last 12 months with sales)</p>
        <div className="flex h-28 items-end gap-2">
          {months.map(([k, v]) => (
            <div key={k} className="flex flex-1 flex-col items-center gap-1 text-xs text-text-muted">
              <span>{qtyText(v)}</span>
              <div className="w-full rounded-t bg-brand/60" style={{ height: `${(v / maxQty) * 70}px` }} />
              <span>{k}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-text!">Sales on invoices</p>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                <th className={th}>Invoice</th>
                <th className={th}>Date</th>
                <th className={th}>Customer</th>
                <th className={`${th} text-right`}>Qty</th>
                <th className={`${th} text-right`}>Total (incl. tax)</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.invoiceId} className="border-b border-border">
                  <td className="px-3 py-1.5">
                    <Link to={ROUTES.invoiceDetail.replace(':id', String(d.invoiceId))} className="text-brand hover:underline">
                      {d.invoiceRef}
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-3 py-1.5">{d.date}</td>
                  <td className="px-3 py-1.5">{d.customer}</td>
                  <td className={num}>{qtyText(d.qty)}</td>
                  <td className={num}>{money(d.selling)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-text!">Repeat customers</p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className={th}>Customer</th>
              <th className={`${th} text-right`}>Invoices</th>
              <th className={`${th} text-right`}>Qty</th>
              <th className={`${th} text-right`}>Amount (incl. tax)</th>
              <th className={th}>Last purchase</th>
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-3 text-center text-text-faint">
                  No repeat customer.
                </td>
              </tr>
            )}
            {customers.map(([id, c]) => (
              <tr key={id} className="border-b border-border">
                <td className="px-3 py-1.5">{c.name}</td>
                <td className={num}>{c.invoices.size}</td>
                <td className={num}>{qtyText(c.qty)}</td>
                <td className={num}>{money(c.amount)}</td>
                <td className="px-3 py-1.5">{c.last}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

// ---- Profit per product -------------------------------------------------------------------------------------------------------------------------------

const VAT_MODES = [
  { value: 'ttc' as const, label: 'Incl. VAT (classic)' },
  { value: 'ht' as const, label: 'Excl. VAT' },
]

export function ProfitPerProductListView() {
  const q = useProductSales()
  const [vat, setVat] = useState<'ttc' | 'ht'>('ttc')
  const [needle, setNeedle] = useState('')
  const [lines, setLines] = useState<number | null>(null)
  const cur = q.data?.currency ?? 'ZMW'
  const rows = useMemo(() => {
    const s = needle.trim().toLowerCase()
    return (q.data?.products ?? [])
      .filter((p) => !s || p.label.toLowerCase().includes(s) || p.ref.toLowerCase().includes(s))
      .map((p) => {
        const selling = vat === 'ttc' ? p.ttc : p.ht
        return { p, selling, profit: selling - p.cost }
      })
      .sort((a, b) => b.profit - a.profit)
  }, [q.data, needle, vat])
  const total = rows.reduce((a, r) => ({ qty: a.qty + r.p.qty, selling: a.selling + r.selling, cost: a.cost + r.p.cost, profit: a.profit + r.profit }), { qty: 0, selling: 0, cost: 0, profit: 0 })
  const pct = (profit: number, selling: number) => `${selling ? ((profit / selling) * 100).toFixed(1) : '0.0'}%`
  const opened = q.data?.products.find((p) => p.id === lines) ?? null
  return (
    <div className="space-y-4">
      <BannerNote>Selling price minus cost (quantity × buy price) per product, on non-draft customer invoices.</BannerNote>
      <Title>Profit per product</Title>
      <ProductTabs active="profit" />
      {q.isLoading && <ReportLoading label="Loading the profit per product…" />}
      {q.isError && <ReportError error={q.error} onRetry={() => q.refetch()} />}
      {q.data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Revenue" value={`${money(total.selling)} ${cur}`} tone="blue" />
            <KpiCard label="Cost" value={`${money(total.cost)} ${cur}`} tone="amber" />
            <KpiCard label="Profit" value={`${money(total.profit)} ${cur}`} tone="green" />
            <KpiCard label="Margin" value={pct(total.profit, total.selling)} tone="rose" />
          </div>
          <Card className="!h-auto !p-0 overflow-hidden">
            <div className="flex flex-wrap items-end gap-3 border-b border-border p-3">
              <RadioPills label="Selling price" value={vat} options={VAT_MODES} onChange={setVat} />
              <input value={needle} onChange={(e) => setNeedle(e.target.value)} placeholder="Search ref or name" aria-label="Search ref or name" className={`${inputCls} w-56`} />
              <span className="text-sm text-text-faint">{rows.length} rows</span>
              <div className="ml-auto">
                <TableExportButtons
                  title="Profit per product"
                  getExportData={() => ({
                    headers: ['Product', 'Ref', 'Invoices', 'Qty', 'Avg price', 'Selling', 'Cost', 'Profit', 'Margin'],
                    rows: rows.map(({ p, selling, profit }) => [p.label, p.ref, String(p.invoices), qtyText(p.qty), money(p.qty ? selling / p.qty : 0), money(selling), money(p.cost), money(profit), pct(profit, selling)]),
                  })}
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className={th}>Product</th>
                    {['Invoices', 'Qty', 'Avg price', 'Selling', 'Cost', 'Profit'].map((h) => (
                      <th key={h} className={`${th} text-right`}>
                        {h}
                      </th>
                    ))}
                    <th className={`${th} text-center`}>Margin</th>
                    <th className={th} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, selling, profit }) => (
                    <tr key={p.id} className="border-b border-border hover:bg-surface-hover">
                      <td className="px-3 py-2">
                        <span className="block font-medium text-text!">{p.label}</span>
                        <span className="text-xs text-brand">
                          {p.ref}
                          {p.cost === 0 && p.lines > 0 && ` · ${p.lines} Uncosted Line(S)`}
                        </span>
                      </td>
                      <td className={num}>{p.invoices}</td>
                      <td className={num}>{qtyText(p.qty)}</td>
                      <td className={num}>{money(p.qty ? selling / p.qty : 0)}</td>
                      <td className={num}>{money(selling)}</td>
                      <td className={num}>{money(p.cost)}</td>
                      <td className={`${num} font-semibold`}>{money(profit)}</td>
                      <td className="px-3 py-2 text-center">
                        <Badge tone={profit >= 0 ? 'success' : 'danger'}>{pct(profit, selling)}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => setLines(p.id)} className="rounded-md border border-border px-3 py-1 text-xs hover:bg-surface-hover">
                          Lines
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold text-text!">
                    <td className="px-3 py-2 text-xs uppercase">Total ({rows.length} products, all pages)</td>
                    <td className={num}>{q.data.invoiceCount}</td>
                    <td className={num}>{qtyText(total.qty)}</td>
                    <td />
                    <td className={num}>{money(total.selling)}</td>
                    <td className={num}>{money(total.cost)}</td>
                    <td className={num}>{money(total.profit)}</td>
                    <td className="px-3 py-2 text-center">
                      <Badge tone="success">{pct(total.profit, total.selling)}</Badge>
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
          {opened && <LinesDialog product={opened} onClose={() => setLines(null)} />}
        </>
      )}
    </div>
  )
}

// The live status badges of the Lines dialog (profitper_product.php's script, ST map, read 28 Dec 2026); any other status is printed as sent.
const LINE_STATUS: Record<string, string> = {
  draft: 'Draft',
  cancelled: 'Cancelled',
  pending: 'Pending',
  partial: 'Partially paid',
  paid: 'Paid',
  overdue: 'Overdue',
  'credit note': 'Credit note',
}

// One row per invoice line, as the live Lines dialog: Invoice, Date, Customer, Qty, Unit price, Unit cost, Selling, Cost, Profit, Status, and a
// "Total (N lines)" footer.
function LinesDialog({ product: p, onClose }: { product: ProductSale; onClose: () => void }) {
  const docsQ = useProductSaleDocs(p.id)
  const rows = useMemo(() => (docsQ.data ?? []).flatMap((d) => d.lines.map((l) => ({ d, l }))), [docsQ.data])
  const t = rows.reduce((a, { l }) => ({ qty: a.qty + l.qty, selling: a.selling + l.selling, cost: a.cost + l.cost, profit: a.profit + l.profit }), { qty: 0, selling: 0, cost: 0, profit: 0 })
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={`Invoice lines — ${p.ref} ${p.label}`}>
      <Card className="!h-auto max-h-[85vh] w-full max-w-5xl overflow-auto">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-lg font-semibold text-text!">
            Invoice lines — {p.ref} {p.label}
          </p>
          <button type="button" onClick={onClose} aria-label="Close" className="text-text-muted hover:text-text">
            <X size={18} />
          </button>
        </div>
        <p className="mb-3 text-sm text-text-muted">Profit = selling − qty × buy price.</p>
        <table className="w-full text-sm" aria-label="Invoice lines">
          <thead>
            <tr className="border-b border-border text-left">
              <th className={th}>Invoice</th>
              <th className={th}>Date</th>
              <th className={th}>Customer</th>
              {['Qty', 'Unit price', 'Unit cost', 'Selling', 'Cost', 'Profit'].map((h) => (
                <th key={h} className={`${th} text-right`}>
                  {h}
                </th>
              ))}
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {docsQ.isLoading && (
              <tr>
                <td colSpan={10} className="px-3 py-4 text-center text-text-faint">
                  Loading…
                </td>
              </tr>
            )}
            {!docsQ.isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-4 text-center text-text-faint">
                  No lines.
                </td>
              </tr>
            )}
            {rows.map(({ d, l }) => (
              <tr key={`${d.invoiceId}-${l.lineId}`} className={`border-b border-border ${l.profit < 0 ? 'bg-danger/5' : ''}`}>
                <td className="px-3 py-1.5">
                  <Link to={ROUTES.invoiceDetail.replace(':id', String(d.invoiceId))} className="text-brand hover:underline">
                    {d.invoiceRef}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-3 py-1.5">{d.date}</td>
                <td className="px-3 py-1.5">
                  {d.customerId ? (
                    <Link to={ROUTES.customerDetail.replace(':id', String(d.customerId))} className="text-brand hover:underline">
                      {d.customer}
                    </Link>
                  ) : (
                    d.customer
                  )}
                </td>
                <td className={num}>{qtyText(l.qty)}</td>
                <td className={num}>{money(l.unitPrice)}</td>
                <td className={num}>{money(l.unitCost)}</td>
                <td className={num}>{money(l.selling)}</td>
                <td className={num}>{money(l.cost)}</td>
                <td className={`${num} font-semibold`}>{money(l.profit)}</td>
                <td className="px-3 py-1.5">{LINE_STATUS[l.status] ?? l.status}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold text-text!">
              <td colSpan={3} className="px-3 py-2 text-xs uppercase">
                Total ({rows.length} lines)
              </td>
              <td className={num}>{qtyText(t.qty)}</td>
              <td />
              <td />
              <td className={num}>{money(t.selling)}</td>
              <td className={num}>{money(t.cost)}</td>
              <td className={num}>{money(t.profit)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </Card>
    </div>
  )
}
