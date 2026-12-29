import { useState, type ReactNode } from 'react'
import { Empty, Field, Panel, SALON_INPUT, SalonPager, TD, TDR, TH, THR, Tag, fmtD, money, useDebounced } from './SalonUi'
import { useSalonQuery } from '../salon.queries'

// Salon & Spa > ZRA (classic #/zra): the salon's view of what has and has not been accepted by ZRA, read from the salon api:
// zraOverview (cards + connection), zraImports (customs imports), invoiceList&zra=pending (pending sales), zraParties, zraItems, zraMoves, zraPurchases,
// zraPendingPurchases and zraCalls (every call to ZRA). Read-only here: Fetch from ZRA, Approve / Cancel an import, Record a purchase, "Send chosen to ZRA",
// Register chosen with ZRA, the ASYCUDA invoice form and the sections that call ZRA live (invoice details, customer info, item details, stock list, RRP item
// list, RVAT agents, notices, branches) are not wired yet.

interface Counts {
  ok: number
  queued: number
  failed: number
  none: number
}
interface Overview {
  sales: { invoice: Counts; credit: Counts }
  parties: { customer: Counts; vendor: Counts }
  items: { product: Counts; service: Counts }
  stock: Counts
  purchases: Counts
  zra_purchases_waiting: number
  imports: { total: number; waiting: number }
  last: Record<string, { last_ok?: string; last?: string }>
  device: { on: boolean; tpin?: string; branch?: string; serial?: string; sync?: string; vat?: string; url_set: boolean }
}
interface Paged<T> {
  items: T[]
  pagination: { page: number; limit: number; total: number; pages: number }
}

const TABS: Array<[string, string]> = [
  ['overview', 'Overview'],
  ['asycuda', 'ASYCUDA'],
  ['sales', 'Sales'],
  ['customer', 'Customer'],
  ['purchase', 'Purchase'],
  ['iteminfo', 'Item info'],
  ['unprod', 'Un-uploaded products'],
  ['more', 'More'],
]
const SUBS: Record<string, Array<[string, string]>> = {
  sales: [['pending', 'Pending sales invoices']],
  customer: [['unuploaded', 'Un-uploaded customers / vendors']],
  purchase: [
    ['auto', 'Automatic purchase'],
    ['pending', 'Pending purchase invoices'],
  ],
  iteminfo: [['unuploaded', 'Un-uploaded stock list']],
  more: [['log', 'Call log']],
}
// Where a card of the overview leads (OLD of the classic app).
const GO: Record<string, [string, string]> = { sales: ['sales', 'pending'], parties: ['customer', 'unuploaded'], items: ['unprod', ''], stock: ['iteminfo', 'unuploaded'], purchases: ['purchase', 'auto'], imports: ['asycuda', 'import'] }

const zraWhen = (w?: string | null) => (w ? String(w).slice(0, 16) : '—')
const ymd = (v?: string | null) => (v ? v.replace(/^(\d{4})(\d{2})(\d{2}).*/, '$1-$2-$3') : '—')

// zraState of the classic app: Accepted / Queued / Refused / Not sent from the status or the ZRA message.
function ZraState({ s, msg }: { s?: string; msg?: string | null }) {
  const m = String(msg ?? '')
  const k = s || (m === 'It is succeeded' || m === '000' ? 'ok' : /^Queued/.test(m) ? 'queued' : m ? 'failed' : 'none')
  if (k === 'ok') return <Tag tone="ok">Accepted</Tag>
  if (k === 'queued') return <Tag tone="warn" title={m}>Queued</Tag>
  if (k === 'failed') return <Tag tone="bad" title={m}>Refused</Tag>
  return <Tag>Not sent</Tag>
}

function Seg({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: Array<[string, string]>; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex overflow-hidden rounded-lg border border-border">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`px-3 py-2 text-sm font-medium ${value === v ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
          {l}
        </button>
      ))}
    </div>
  )
}

function SearchBox({ value, set, ph }: { value: string; set: (v: string) => void; ph: string }) {
  return <input type="search" placeholder={ph} aria-label={ph} value={value} onChange={(e) => set(e.target.value)} className={`${SALON_INPUT} w-72`} />
}

// One paged list of the classic ZRA screens: filters in, a table out, a pager under it.
function ZraList<T>({ action, params, cols, right, empty, render }: { action: string; params: Record<string, string | number | undefined>; cols: string[]; right?: string[]; empty: string; render: (r: T) => ReactNode }) {
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const key = JSON.stringify(params)
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    setPage(1)
  }
  const q = useSalonQuery<Paged<T> & { waiting?: number }>(action, { ...params, page, limit })
  const d = q.data
  return (
    <div>
      <div className={`overflow-x-auto ${q.isFetching && d ? 'opacity-60' : ''}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              {cols.map((c) => (
                <th key={c} className={right?.includes(c) ? THR : TH}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {q.isError ? (
              <tr>
                <td colSpan={cols.length}>
                  <Empty big="Couldn't load this list" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
                </td>
              </tr>
            ) : !d ? (
              <tr>
                <td colSpan={cols.length}>
                  <Empty big="Loading…" />
                </td>
              </tr>
            ) : !d.items.length ? (
              <tr>
                <td colSpan={cols.length}>
                  <Empty big={empty} />
                </td>
              </tr>
            ) : (
              d.items.map((r) => render(r))
            )}
          </tbody>
        </table>
      </div>
      {d && <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[25, 50, 100]} />}
    </div>
  )
}

const why = (t?: string | null) => (t ? <div className="max-w-md text-xs text-text-muted">{t}</div> : null)

function Overview({ go }: { go: (key: string) => void }) {
  const q = useSalonQuery<Overview>('zraOverview')
  const d = q.data
  if (q.isError) return <Empty big="Couldn't load the ZRA overview" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
  if (!d) return <Empty big="Loading…" />
  const sum = (...xs: Counts[]): Counts => xs.reduce((a, x) => ({ ok: a.ok + (x?.ok ?? 0), queued: a.queued + (x?.queued ?? 0), failed: a.failed + (x?.failed ?? 0), none: a.none + (x?.none ?? 0) }), { ok: 0, queued: 0, failed: 0, none: 0 })
  const last = (k: string) => (d.last[k]?.last_ok ? zraWhen(d.last[k].last_ok) : 'never')
  const dv = d.device
  const card = (title: string, c: Counts, to: string, note?: string) => {
    const total = c.ok + c.queued + c.failed + c.none
    const todo = c.failed + c.none + c.queued
    const tone = c.failed ? 'border-danger-fg/40' : todo ? 'border-warning-fg/40' : 'border-success-fg/40'
    return (
      <button key={title} type="button" onClick={() => go(to)} className={`flex flex-col items-start gap-1 rounded-2xl border bg-surface p-4 text-left hover:bg-surface-hover ${tone}`}>
        <span className="text-sm font-semibold text-text!">{title}</span>
        <b className="text-2xl text-text!">{todo.toLocaleString()}</b>
        <span className="text-xs text-text-muted">
          {todo ? 'still to do' : 'all accepted'} · {total.toLocaleString()} in all
        </span>
        <span className="flex flex-wrap gap-1">
          {c.failed > 0 && <Tag tone="bad">{c.failed.toLocaleString()} refused</Tag>}
          {c.none > 0 && <Tag>{c.none.toLocaleString()} not sent</Tag>}
          {c.queued > 0 && <Tag tone="warn">{c.queued.toLocaleString()} queued</Tag>}
          {c.ok > 0 && <Tag tone="ok">{c.ok.toLocaleString()} accepted</Tag>}
        </span>
        {note && <small className="text-xs text-text-muted">{note}</small>}
      </button>
    )
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {card('Sales invoices', sum(d.sales.invoice), 'sales', `Last accepted ${last('sales')}`)}
        {card('Credit notes', sum(d.sales.credit), 'sales')}
        {card('Customers', sum(d.parties.customer), 'parties', `Last accepted ${last('customers')}`)}
        {card('Vendors', sum(d.parties.vendor), 'parties')}
        {card('Products and services', sum(d.items.product, d.items.service), 'items', `Last registered ${last('products')}`)}
        {card('Stock movements', sum(d.stock), 'stock', `Last accepted ${last('stockmovement')}`)}
        {card('Purchase invoices', sum(d.purchases), 'purchases', `Last accepted ${last('purchase')}`)}
        <button type="button" onClick={() => go('purchases')} className={`flex flex-col items-start gap-1 rounded-2xl border bg-surface p-4 text-left hover:bg-surface-hover ${d.zra_purchases_waiting ? 'border-warning-fg/40' : 'border-success-fg/40'}`}>
          <span className="text-sm font-semibold text-text!">Purchases reported by suppliers</span>
          <b className="text-2xl text-text!">{d.zra_purchases_waiting.toLocaleString()}</b>
          <span className="text-xs text-text-muted">waiting to be recorded</span>
        </button>
        <button type="button" onClick={() => go('imports')} className={`flex flex-col items-start gap-1 rounded-2xl border bg-surface p-4 text-left hover:bg-surface-hover ${d.imports.waiting ? 'border-warning-fg/40' : 'border-success-fg/40'}`}>
          <span className="text-sm font-semibold text-text!">Customs imports (ASYCUDA)</span>
          <b className="text-2xl text-text!">{d.imports.waiting.toLocaleString()}</b>
          <span className="text-xs text-text-muted">
            waiting to approve · {d.imports.total.toLocaleString()} in all
          </span>
        </button>
      </div>
      <Panel title="ZRA connection">
        <dl className="grid gap-x-6 gap-y-3 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ['Module', dv.on ? <Tag tone="ok">ON</Tag> : <Tag tone="bad">OFF</Tag>],
              ['TPIN', <span className="font-mono">{dv.tpin || '—'}</span>],
              ['Branch', <span className="font-mono">{dv.branch || '—'}</span>],
              ['Device serial', <span className="font-mono">{dv.serial || '—'}</span>],
              ['Mode', dv.sync === 'offline' ? 'Offline (calls are queued)' : 'Online'],
              ['VAT', dv.vat === 'non-vat' ? 'Not VAT registered (TOT)' : dv.vat || '—'],
              ['Server address', dv.url_set ? 'Set' : <Tag tone="bad">Not set</Tag>],
            ] as Array<[string, ReactNode]>
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-text-muted">{k}</dt>
              <dd className="text-text!">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  )
}

interface Party {
  id: number
  name: string
  tpin?: string
  customer: boolean
  vendor: boolean
  phone?: string
  zra?: string
  tpin_ok: boolean
}
interface Item {
  id: number
  ref: string
  label: string
  service: boolean
  price: number
  vat_code?: string
  class?: string
  zra?: string
  missing: string[]
}
interface Move {
  id: number
  date: string
  qty: number
  dir: string
  label: string
  product: string
  warehouse: string
  zra?: string
  registered: boolean
}
interface SupplierSale {
  id: number
  invoice: string
  supplier?: string
  tpin?: string
  branch?: string
  date?: string
  tax: number
  total: number
  vendor?: { name: string } | null
}
interface ImportLine {
  id: number
  declaration?: string
  dcl_no?: string
  task?: string
  seq?: string
  date?: string
  hs?: string
  name: string
  origin?: string
  qty?: number
  pkg?: number
  amount?: number
  currency?: string
  agent?: string
  supplier?: string
  status: string
  note?: string
  match?: { label: string; registered: boolean } | null
}
interface PendingPurchase {
  id: number
  ref: string
  vendor_ref?: string
  vendor: string
  date?: string
  total: number
  code?: string
  message?: string
}
interface CallRow {
  id: number
  what: string
  path: string
  code?: string
  message?: string
  when: string
  type?: string
  record?: number
  ok: boolean
}
interface PendingSale {
  id: number
  ref: string
  type: string
  date?: string | null
  client: string
  total: number
  status: string
  zra: string
  zra_text?: string | null
}

function Imports() {
  const [state, setState] = useState('')
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const waiting = useSalonQuery<{ waiting: number }>('zraImports', { state: '', q: '', page: 1, limit: 1 }).data?.waiting
  return (
    <Panel title="Customs imports (ASYCUDA)">
      <div className="space-y-3 p-4">
        <p className="text-sm text-text-muted">Goods you imported, sent to ZRA by customs. Approve each line with the product it becomes in your stock, or cancel it with a reason.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Seg
            label="Status"
            value={state}
            onChange={setState}
            options={[
              ['', `Waiting${waiting ? ` (${waiting})` : ''}`],
              ['approved', 'Approved'],
              ['cancelled', 'Cancelled'],
              ['all', 'All'],
            ]}
          />
          <SearchBox value={qIn} set={setQIn} ph="Search item, declaration, HS code, agent" />
        </div>
      </div>
      <ZraList<ImportLine>
        action="zraImports"
        params={{ state, q }}
        cols={['Declaration', 'Item', 'Qty', 'Value', 'Agent', 'Status']}
        right={['Qty', 'Value']}
        empty="Nothing here."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={TD}>
              <b className="font-mono">{r.declaration || '—'}</b>
              <div className="text-xs text-text-muted">
                {r.dcl_no}
                {r.date ? ` · ${ymd(r.date)}` : ''}
              </div>
              <div className="font-mono text-xs text-text-muted">
                Task {r.task}
                {r.seq ? ` / ${r.seq}` : ''}
              </div>
            </td>
            <td className={TD}>
              <b>{r.name}</b>
              <div className="font-mono text-xs text-text-muted">
                HS {r.hs}
                {r.origin ? ` · from ${r.origin}` : ''}
              </div>
              {r.match && (
                <div className="text-xs text-text-muted">
                  In stock as {r.match.label}
                  {r.match.registered ? '' : ' (not registered with ZRA)'}
                </div>
              )}
            </td>
            <td className={TDR}>
              {r.qty || '—'}
              {r.pkg ? <div className="text-xs text-text-muted">{r.pkg} pkg</div> : null}
            </td>
            <td className={TDR}>{r.amount ? `${r.currency ? `${r.currency} ` : ''}${money(r.amount)}` : '—'}</td>
            <td className={TD} title={r.agent || ''}>
              {(r.agent || r.supplier || '—').split(/\r?\n/)[0]}
            </td>
            <td className={TD}>
              {r.status === '3' ? <Tag tone="ok">Approved</Tag> : r.status === '4' ? <Tag tone="bad" title={r.note}>Cancelled</Tag> : <Tag tone="warn">Waiting</Tag>}
              {why(r.note)}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

function PendingSales() {
  return (
    <Panel title="Pending sales invoices">
      <p className="p-4 text-sm text-text-muted">Invoices ZRA has not accepted yet: never sent, queued or refused.</p>
      <ZraList<PendingSale>
        action="invoiceList"
        params={{ scope: 'all', zra: 'pending' }}
        cols={['Invoice', 'Date', 'Client', 'Total', 'ZRA']}
        right={['Total']}
        empty="No invoices are waiting for ZRA."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={TD}>
              <b className="font-mono">{r.ref}</b> {r.type === 'credit' && <Tag>Credit note</Tag>}
            </td>
            <td className={`${TD} whitespace-nowrap`}>{r.date ? fmtD(r.date) : '—'}</td>
            <td className={TD}>{r.client}</td>
            <td className={TDR}>{money(r.total)}</td>
            <td className={TD}>
              <ZraState s={r.zra === 'ok' ? 'ok' : r.zra === 'failed' ? 'failed' : 'none'} msg={r.zra_text} />
              {r.zra === 'failed' && why(r.zra_text)}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

function Parties() {
  const [f, setF] = useState({ kind: '', state: '' })
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  return (
    <Panel title="Customers and vendors not accepted by ZRA">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <Seg label="Which" value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={[['', 'All'], ['customer', 'Customers'], ['vendor', 'Vendors']]} />
        <Seg label="ZRA status" value={f.state} onChange={(v) => setF({ ...f, state: v })} options={[['', 'Any'], ['none', 'Not sent'], ['failed', 'Refused'], ['queued', 'Queued']]} />
        <SearchBox value={qIn} set={setQIn} ph="Search name, TPIN, phone" />
      </div>
      <ZraList<Party>
        action="zraParties"
        params={{ ...f, q }}
        cols={['Name', 'TPIN', 'Type', 'ZRA']}
        empty="Every customer and vendor is accepted by ZRA."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={TD}>
              <b>{r.name}</b>
              {r.phone && <div className="text-xs text-text-muted">{r.phone}</div>}
            </td>
            <td className={`${TD} font-mono`}>
              {r.tpin || '—'}
              {!r.tpin_ok && <div className="text-xs text-text-muted">The TPIN must be 10 digits - fix it on the client or vendor first.</div>}
            </td>
            <td className={TD}>{[r.customer && 'Customer', r.vendor && 'Vendor'].filter(Boolean).join(', ')}</td>
            <td className={TD}>
              <ZraState msg={r.zra} />
              {r.zra && r.zra !== 'It is succeeded' && why(r.zra)}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

function Items() {
  const [f, setF] = useState({ type: '', state: '' })
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  return (
    <Panel title="Products and services not registered with ZRA">
      <div className="space-y-3 p-4">
        <p className="text-sm text-text-muted">ZRA must know every item before it can be sold, bought or moved in stock. Each needs its ZRA classification and tax category.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Seg label="Which" value={f.type} onChange={(v) => setF({ ...f, type: v })} options={[['', 'All'], ['product', 'Products'], ['service', 'Services']]} />
          <Seg label="ZRA status" value={f.state} onChange={(v) => setF({ ...f, state: v })} options={[['', 'Any'], ['none', 'Not sent'], ['failed', 'Refused']]} />
          <SearchBox value={qIn} set={setQIn} ph="Search name or ref" />
        </div>
      </div>
      <ZraList<Item>
        action="zraItems"
        params={{ ...f, q }}
        cols={['Item', 'Price', 'Tax', 'Classification', 'ZRA']}
        right={['Price']}
        empty="Everything for sale is registered with ZRA."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={TD}>
              <b>{r.label}</b>
              <div className="text-xs text-text-muted">
                {r.ref}
                {r.service ? ' · service' : ''}
              </div>
            </td>
            <td className={TDR}>{money(r.price)}</td>
            <td className={TD}>{r.vat_code || <Tag tone="bad">none</Tag>}</td>
            <td className={`${TD} font-mono`}>
              {r.class || <Tag tone="bad">missing</Tag>}
              {r.missing.length > 0 && <div className="text-xs text-text-muted">Needs {r.missing.join(' and ')} first (edit the item).</div>}
            </td>
            <td className={TD}>
              <ZraState s={r.zra ? undefined : 'none'} msg={r.zra} />
              {why(r.zra)}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

function Moves() {
  const [f, setF] = useState({ state: '', date_from: '', date_to: '' })
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  return (
    <Panel title="Stock movements">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <Seg label="ZRA status" value={f.state} onChange={(v) => setF({ ...f, state: v })} options={[['', 'Not sent'], ['failed', 'Refused'], ['queued', 'Queued (offline)']]} />
        <Field label="From">
          <input type="date" aria-label="From" value={f.date_from} onChange={(e) => setF({ ...f, date_from: e.target.value })} className={SALON_INPUT} />
        </Field>
        <Field label="To">
          <input type="date" aria-label="To" value={f.date_to} onChange={(e) => setF({ ...f, date_to: e.target.value })} className={SALON_INPUT} />
        </Field>
        <SearchBox value={qIn} set={setQIn} ph="Search product or note" />
      </div>
      <ZraList<Move>
        action="zraMoves"
        params={{ ...f, q }}
        cols={['Date', 'Product', 'Qty', 'Warehouse', 'ZRA']}
        right={['Qty']}
        empty="No stock movements here."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={`${TD} whitespace-nowrap`}>{zraWhen(r.date)}</td>
            <td className={TD}>
              <b>{r.product}</b>
              <div className="text-xs text-text-muted">{r.label}</div>
              {!r.registered && <div className="text-xs text-text-muted">Register this product with ZRA first (Products tab).</div>}
            </td>
            <td className={`${TDR} whitespace-nowrap`}>
              {r.dir === 'In' ? '+' : '−'}
              {Math.abs(r.qty)}
            </td>
            <td className={TD}>{r.warehouse}</td>
            <td className={TD}>
              <ZraState msg={r.zra} />
              {r.zra && r.zra !== 'It is succeeded' && why(r.zra)}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

function SupplierSales() {
  const [view, setView] = useState('zra')
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const done = view === 'done'
  return (
    <div className="space-y-4">
      <Seg label="Purchases" value={view} onChange={setView} options={[['zra', 'Reported by suppliers'], ['done', 'Already recorded']]} />
      <Panel title={done ? 'Supplier sales already recorded' : 'Sales your suppliers reported to ZRA'}>
        <div className="space-y-3 p-4">
          {!done && <p className="text-sm text-text-muted">Each is a sale a supplier made to you and sent to ZRA. Record it as a purchase so your input VAT counts.</p>}
          <SearchBox value={qIn} set={setQIn} ph="Search supplier, TPIN or invoice" />
        </div>
        <ZraList<SupplierSale>
          action="zraPurchases"
          params={{ state: done ? 'done' : '', q }}
          cols={['Supplier', 'Invoice', 'Date', 'Tax', 'Amount', 'Vendor']}
          right={['Tax', 'Amount']}
          empty="Nothing here."
          render={(r) => (
            <tr key={r.id} className="border-b border-border last:border-0">
              <td className={TD}>
                <b>{r.supplier || '—'}</b>
                <div className="font-mono text-xs text-text-muted">
                  TPIN {r.tpin}
                  {r.branch ? ` · branch ${r.branch}` : ''}
                </div>
              </td>
              <td className={`${TD} font-mono`}>{r.invoice}</td>
              <td className={`${TD} whitespace-nowrap`}>{ymd(r.date)}</td>
              <td className={TDR}>{money(r.tax)}</td>
              <td className={TDR}>
                <b>{money(r.total)}</b>
              </td>
              <td className={TD}>{r.vendor ? <Tag tone="ok">{r.vendor.name}</Tag> : <Tag>New vendor</Tag>}</td>
            </tr>
          )}
        />
      </Panel>
    </div>
  )
}

function PendingPurchases() {
  return (
    <Panel title="Pending purchase invoices">
      <p className="p-4 text-sm text-text-muted">Open the purchase in Purchases and use "Send to ZRA" once the problem is fixed.</p>
      <ZraList<PendingPurchase>
        action="zraPendingPurchases"
        params={{}}
        cols={['Purchase', 'Vendor', 'Date', 'Amount', 'ZRA said']}
        right={['Amount']}
        empty="Every purchase invoice is accepted by ZRA."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={TD}>
              <b className="font-mono">{r.ref}</b>
              {r.vendor_ref && <div className="text-xs text-text-muted">Vendor ref {r.vendor_ref}</div>}
            </td>
            <td className={TD}>{r.vendor}</td>
            <td className={`${TD} whitespace-nowrap`}>{r.date ? fmtD(r.date) : '—'}</td>
            <td className={TDR}>{money(r.total)}</td>
            <td className={TD}>
              {r.code ? <Tag tone="bad">{r.code}</Tag> : <Tag>Not sent</Tag>}
              {why(r.message)}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

function Log() {
  const [f, setF] = useState({ type: '', result: '' })
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const kinds = useSalonQuery<{ types: string[] }>('zraCalls', { page: 1, limit: 1 }).data?.types ?? []
  return (
    <Panel title="Every call to ZRA">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <select aria-label="Kind" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={SALON_INPUT}>
          <option value="">All kinds</option>
          {kinds.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <Seg label="Result" value={f.result} onChange={(v) => setF({ ...f, result: v })} options={[['', 'All'], ['ok', 'Accepted'], ['failed', 'Refused']]} />
        <SearchBox value={qIn} set={setQIn} ph="Search message, code or record no." />
      </div>
      <ZraList<CallRow>
        action="zraCalls"
        params={{ ...f, q }}
        cols={['When', 'Call', 'Result', 'Record']}
        empty="No calls."
        render={(r) => (
          <tr key={r.id} className="border-b border-border last:border-0">
            <td className={`${TD} whitespace-nowrap`}>{zraWhen(r.when)}</td>
            <td className={TD}>
              <b>{r.what}</b>
              <div className="font-mono text-xs text-text-muted">{r.path}</div>
            </td>
            <td className={TD}>
              {r.ok ? <Tag tone="ok">000</Tag> : <Tag tone="bad">{r.code || '—'}</Tag>}
              {why(r.message)}
            </td>
            <td className={`${TD} font-mono`}>
              {r.type}
              {r.record ? ` #${r.record}` : ''}
            </td>
          </tr>
        )}
      />
    </Panel>
  )
}

export function SalonZra() {
  const [tab, setTab] = useState('overview')
  const [sub, setSub] = useState<Record<string, string>>({})
  const go = (k: string) => {
    const t = GO[k] ?? [k, '']
    setTab(t[0])
    if (t[1]) setSub((s) => ({ ...s, [t[0]]: t[1] }))
  }
  const subs = SUBS[tab]
  const cur = subs ? (sub[tab] ?? subs[0][0]) : ''
  const body: Record<string, ReactNode> = {
    'overview/': <Overview go={go} />,
    'asycuda/': <Imports />,
    'sales/pending': <PendingSales />,
    'customer/unuploaded': <Parties />,
    'purchase/auto': <SupplierSales />,
    'purchase/pending': <PendingPurchases />,
    'iteminfo/unuploaded': <Moves />,
    'unprod/': <Items />,
    'more/log': <Log />,
  }
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="ZRA sections" className="flex flex-wrap overflow-hidden rounded-lg border border-border">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {subs && <Seg label="Pages" value={cur} onChange={(v) => setSub({ ...sub, [tab]: v })} options={subs} />}
      {body[`${tab}/${cur}`]}
    </div>
  )
}
