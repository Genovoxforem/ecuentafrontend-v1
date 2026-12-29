import { useState } from 'react'
import { Check, Download, Eye, Plus, Printer, Search } from 'lucide-react'
import { resolveBackendUrl } from '../../../api/backends'
import { salonGet } from '../salon.api'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { SalonPurchaseForm } from './SalonPurchaseForm'
import { useSalonRight } from './SalonPickers'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, SalonPager, TD, TDR, TH, THR, Tag, downloadCsv, fmtD, money, qtyFmt, useDebounced, type TagTone } from './SalonUi'

// Salon & Spa > Purchases (classic #/purchases): two tabs, Purchases (action=purchaseList, one purchase with purchaseView&id=) and Vendors (action=vendorList).
// Wired: Print (docPdf {type: purchase, id} gives the PDF address) and New purchase (SalonPurchaseForm, purchaseCreate). Not wired yet: New vendor, Pay / Record
// payment, the ZRA fix, Send to ZRA and the vendor branch code.
interface Purchase {
  id: number
  ref: string
  ref_supplier?: string | null
  credit_note: boolean
  vendor_id: number
  vendor?: string | null
  date?: string | null
  due?: string | null
  total: number
  remaining: number
  status: string
  zra: 'ok' | 'failed' | 'none' | string
  zra_text?: string | null
}
interface PurchaseList {
  purchases: Purchase[]
  pagination: { page: number; limit: number; total: number; pages: number }
  totals: { count: number; total: number; due: number }
}
interface Vendor {
  id: number
  name: string
  code?: string | null
  tpin?: string | null
  phone?: string | null
  email?: string | null
  town?: string | null
  active: boolean
  purchases: number
  purchased: number
  owed: number
  last_purchase?: string | null
}
interface VendorList {
  vendors: Vendor[]
  pagination: { page: number; limit: number; total: number; pages: number }
}

// PU_STATUS of the classic app: tone and label.
const PU_STATUS: Record<string, [TagTone, string]> = { draft: ['muted', 'Draft'], unpaid: ['warn', 'Unpaid'], partial: ['info', 'Part paid'], paid: ['ok', 'Paid'], abandoned: ['muted', 'Abandoned'] }
const F0 = { state: '', zra: '', date_from: '', date_to: '' }

function ZraTag({ z, text }: { z: string; text?: string | null }) {
  if (z === 'ok')
    return (
      <Tag tone="ok">
        <Check size={11} /> ZRA
      </Tag>
    )
  if (z === 'failed') return <Tag tone="bad" title={text || 'ZRA rejected'}>ZRA failed</Tag>
  return <span className="text-xs text-text-muted">—</span>
}

interface PurchaseDetail {
  purchase: {
    ref: string
    ref_supplier?: string | null
    credit_note: boolean
    source_ref?: string | null
    date?: string | null
    note?: string | null
    status: string
    made_by?: string | null
    vendor: { id: number; name: string; tpin?: string | null; branch_code?: string | null; code?: string | null }
    total_ht: number
    vat: number
    total: number
    paid: number
    remaining: number
    received_into?: { label: string } | null
  }
  lines: Array<{ id: number; label: string; ref?: string | null; lot?: string | null; qty: number; unit: number; vat_rate: number; vat_code?: string | null; discount: number; total: number }>
  payments: Array<{ id: number; method?: string | null; date?: string | null; bank?: string | null; number?: string | null; amount: number }>
  zra: { enabled: boolean; state: string; message?: string | null; id?: string | null; hint?: string | null }
}

function PurchaseView({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useSalonQuery<PurchaseDetail>('purchaseView', { id })
  const d = q.data
  const v = d?.purchase
  const z = d?.zra
  const st = v ? (PU_STATUS[v.status] ?? (['muted', v.status] as [TagTone, string])) : null
  return (
    <SalonModal wide title={v ? `${v.credit_note ? 'Credit note' : 'Purchase'} ${v.ref}` : 'Purchase'} onClose={onClose} footer={<button type="button" className={SALON_BTN} onClick={onClose}>Close</button>}>
      {q.isError ? (
        <p className="text-sm text-danger-fg">{q.error instanceof Error ? q.error.message : 'Unknown error.'}</p>
      ) : !d || !v || !z || !st ? (
        <p className="text-sm text-text-muted">Loading…</p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone={st[0]}>{st[1]}</Tag>
                {v.credit_note && <Tag>Credit note{v.source_ref ? ` for ${v.source_ref}` : ''}</Tag>}
                <ZraTag z={z.state} text={z.message} />
              </div>
              <p className="text-base font-bold text-text!">{v.vendor.name}</p>
              <p className="font-mono text-xs text-text-muted">{[v.vendor.tpin && `TPIN ${v.vendor.tpin}`, v.vendor.branch_code && `Branch ${v.vendor.branch_code}`].filter(Boolean).join(' · ')}</p>
              {v.vendor.code && <p className="text-xs text-text-muted">Vendor code {v.vendor.code}</p>}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-text-muted">Vendor invoice no.</dt>
              <dd className="font-mono">{v.ref_supplier || '—'}</dd>
              <dt className="text-text-muted">Invoice date</dt>
              <dd>{v.date ? fmtD(v.date) : '—'}</dd>
              {v.received_into && (
                <>
                  <dt className="text-text-muted">Received into</dt>
                  <dd>{v.received_into.label}</dd>
                </>
              )}
              {v.made_by && (
                <>
                  <dt className="text-text-muted">Made by</dt>
                  <dd>{v.made_by}</dd>
                </>
              )}
            </dl>
          </div>
          <div className="grid grid-cols-3 gap-3" role="group" aria-label="Amounts">
            {(
              [
                ['Total', v.total, ''],
                ['Paid', v.paid, ''],
                ['To pay', v.remaining, v.remaining > 0.004 ? 'text-danger-fg' : 'text-success-fg'],
              ] as const
            ).map(([l, n, cls]) => (
              <div key={l} className="rounded-xl border border-border bg-surface-alt p-3">
                <span className="block text-xs text-text-muted">{l}</span>
                <b className={`text-lg ${cls}`}>K{money(n)}</b>
              </div>
            ))}
          </div>
          <div>
            <h4 className="mb-2 text-sm font-bold text-text!">Items</h4>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-alt">
                    <th className={TH}>Item</th>
                    <th className={THR}>Qty</th>
                    <th className={THR}>Unit price</th>
                    <th className={THR}>VAT</th>
                    <th className={THR}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lines.length ? (
                    d.lines.map((l) => (
                      <tr key={l.id} className="border-b border-border last:border-0">
                        <td className={TD}>
                          <b>{l.label}</b>
                          {(l.ref || l.lot || l.discount > 0) && <div className="text-xs text-text-muted">{[l.ref, l.lot ? `Lot ${l.lot}` : '', l.discount ? `${l.discount}% discount` : ''].filter(Boolean).join(' · ')}</div>}
                        </td>
                        <td className={TDR}>{qtyFmt(l.qty)}</td>
                        <td className={TDR}>{money(l.unit)}</td>
                        <td className={`${TDR} text-text-muted`}>
                          {(Number(l.vat_rate) || 0).toFixed(2)}%{l.vat_code ? ` (${l.vat_code})` : ''}
                        </td>
                        <td className={TDR}>
                          <b>{money(l.total)}</b>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className={`${TD} text-text-muted`}>
                        No items.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={4} className={TD}>Excl. VAT</td>
                    <td className={TDR}>{money(v.total_ht)}</td>
                  </tr>
                  <tr>
                    <td colSpan={4} className={TD}>VAT</td>
                    <td className={TDR}>{money(v.vat)}</td>
                  </tr>
                  <tr className="border-t border-border font-bold">
                    <td colSpan={4} className={TD}>Total</td>
                    <td className={TDR}>{money(v.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <section>
              <h4 className="mb-2 text-sm font-bold text-text!">Payments</h4>
              {d.payments.length ? (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {d.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                      <span>
                        <b>{p.method || 'Payment'}</b>
                        <span className="block text-xs text-text-muted">{[p.date ? fmtD(String(p.date).slice(0, 10)) : '', p.bank, p.number].filter(Boolean).join(' · ')}</span>
                      </span>
                      <b>K{money(p.amount)}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-text-muted">No payment recorded.</p>
              )}
            </section>
            <section>
              <h4 className="mb-2 text-sm font-bold text-text!">ZRA</h4>
              {z.state === 'ok' ? (
                <p className="text-sm text-success-fg">
                  Accepted by ZRA.{v.received_into ? ` Goods received into ${v.received_into.label}.` : ''}
                  {z.id ? <span className="ml-2 font-mono text-text-muted">ZRA ref. {z.id}</span> : null}
                </p>
              ) : z.state === 'failed' ? (
                <p className="text-sm text-danger-fg">
                  <b>ZRA did not accept it.</b> {z.message || ''}
                  {z.hint && <span className="mt-1 block text-text-muted">{z.hint}</span>}
                </p>
              ) : (
                <p className="text-sm text-text-muted">{!z.enabled ? 'ZRA is not switched on.' : v.status === 'draft' ? 'Not sent - the purchase is still a draft.' : 'Not sent to ZRA yet.'}</p>
              )}
            </section>
          </div>
          {v.note && (
            <p className="text-sm">
              <b>Note:</b> {v.note}
            </p>
          )}
        </div>
      )}
    </SalonModal>
  )
}

function PurchasesTab() {
  const [f, setF] = useState(F0)
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const [open, setOpen] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [printing, setPrinting] = useState<number | null>(null)
  const [printErr, setPrintErr] = useState('')
  const canCreate = useSalonRight()('ecuenta.purchase.create')
  const list = useSalonQuery<PurchaseList>('purchaseList', { ...f, q, page, limit })
  // Print: the tab opens at once (keeps pop-up blockers quiet), then points at the PDF.
  const print = async (p: Purchase) => {
    const w = window.open('', '_blank')
    setPrinting(p.id)
    setPrintErr('')
    try {
      const x = await salonGet<{ url: string }>('docPdf', { type: 'purchase', id: p.id })
      const u = resolveBackendUrl(x.url)
      if (w) w.location.href = u
      else window.location.href = u
    } catch (e) {
      w?.close()
      setPrintErr(e instanceof Error ? e.message : 'Could not open the PDF.')
    } finally {
      setPrinting(null)
    }
  }
  const d = list.data
  const filtered = !!(q || f.state || f.zra || f.date_from || f.date_to)
  const setFilter = (k: keyof typeof F0, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      if (k === 'date_from' && v && n.date_to && n.date_to < v) n.date_to = v
      if (k === 'date_to' && v && n.date_from && n.date_from > v) n.date_from = v
      return n
    })
    setPage(1)
  }
  return (
    <Panel
      title="Purchases"
      action={
        <span className="flex items-center gap-2">
        <button
          type="button"
          className={SALON_BTN}
          disabled={!d || !d.purchases.length}
          onClick={() =>
            d &&
            downloadCsv(
              'purchases.csv',
              ['Purchase', 'Supplier invoice', 'Vendor', 'Date', 'Due', 'Credit note', 'Total (K)', 'To pay (K)', 'Status', 'ZRA', 'ZRA message'],
              d.purchases.map((p) => [p.ref, p.ref_supplier ?? '', p.vendor ?? '', p.date ?? '', p.due ?? '', p.credit_note ? 'Yes' : '', p.total.toFixed(2), p.remaining.toFixed(2), (PU_STATUS[p.status] ?? ['', p.status])[1], p.zra === 'ok' ? 'Accepted' : p.zra === 'failed' ? 'Failed' : 'Not sent', p.zra === 'failed' ? (p.zra_text ?? '') : '']),
            )
          }
        >
          <Download size={14} /> Export CSV
        </button>
        {canCreate && (
          <button type="button" className={SALON_BTN_PRIMARY} onClick={() => setCreating(true)}>
            <Plus size={14} /> New purchase
          </button>
        )}
        </span>
      }
    >
      {open != null && <PurchaseView id={open} onClose={() => setOpen(null)} />}
      {creating && <SalonPurchaseForm onClose={() => setCreating(false)} />}
      {printErr && (
        <p role="alert" className="mx-4 mt-4 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {printErr}
        </p>
      )}
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="relative w-80">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Search invoice no., supplier ref or vendor…" aria-label="Search purchases" value={qIn} onChange={(e) => { setQIn(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <Field label="Status">
            <select value={f.state} onChange={(e) => setFilter('state', e.target.value)} className={SALON_INPUT}>
              <option value="">All</option>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
              <option value="draft">Draft</option>
              <option value="abandoned">Abandoned</option>
            </select>
          </Field>
          <Field label="ZRA">
            <select value={f.zra} onChange={(e) => setFilter('zra', e.target.value)} className={SALON_INPUT}>
              <option value="">Any</option>
              <option value="ok">Accepted by ZRA</option>
              <option value="failed">ZRA failed</option>
              <option value="none">Not sent</option>
            </select>
          </Field>
          <Field label="From">
            <input type="date" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} className={SALON_INPUT} />
          </Field>
          <Field label="To">
            <input type="date" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} className={SALON_INPUT} />
          </Field>
        </div>
        {d && (
          <div className="flex flex-wrap items-center gap-2" role="status">
            <Tag>
              {d.totals.count} purchase{d.totals.count === 1 ? '' : 's'}
            </Tag>
            <Tag>Total K{money(d.totals.total)}</Tag>
            {d.totals.due > 0 && <Tag tone="bad">Still to pay K{money(d.totals.due)}</Tag>}
            {filtered && (
              <button type="button" className="text-sm text-brand hover:underline" onClick={() => { setQIn(''); setF(F0); setPage(1) }}>
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
      <div className={`overflow-x-auto border-t border-border ${list.isFetching && d ? 'opacity-60' : ''}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              <th className={TH}>Purchase</th>
              <th className={TH}>Vendor</th>
              <th className={TH}>Date</th>
              <th className={THR}>Total</th>
              <th className={TH}>Status</th>
              <th className={TH}>ZRA</th>
              <th className={TH}>
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.isError ? (
              <tr>
                <td colSpan={7}>
                  <Empty big="Couldn't load the purchases" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                </td>
              </tr>
            ) : !d ? (
              <tr>
                <td colSpan={7}>
                  <Empty big="Loading purchases…" />
                </td>
              </tr>
            ) : !d.purchases.length ? (
              <tr>
                <td colSpan={7}>
                  <Empty big={filtered ? 'No purchases match these filters.' : 'No purchases yet.'} />
                </td>
              </tr>
            ) : (
              d.purchases.map((p) => {
                const [tone, label] = PU_STATUS[p.status] ?? (['muted', p.status] as [TagTone, string])
                return (
                  <tr key={p.id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <b>{p.ref}</b>
                      {p.credit_note && (
                        <>
                          {' '}
                          <Tag>Credit note</Tag>
                        </>
                      )}
                      {p.ref_supplier && <div className="text-xs text-text-muted">Supplier inv. {p.ref_supplier}</div>}
                    </td>
                    <td className={TD}>{p.vendor || '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {p.date ? fmtD(p.date) : '—'}
                      {(p.status === 'unpaid' || p.status === 'partial') && p.due ? <div className="text-xs text-text-muted">due {fmtD(p.due)}</div> : null}
                    </td>
                    <td className={`${TDR} whitespace-nowrap`}>
                      <b>K{money(p.total)}</b>
                      {p.remaining > 0 && <div className="text-xs text-text-muted">to pay K{money(p.remaining)}</div>}
                    </td>
                    <td className={TD}>
                      <Tag tone={tone}>{label}</Tag>
                    </td>
                    <td className={TD}>
                      <ZraTag z={p.zra} text={p.zra_text} />
                      {p.zra === 'failed' && p.zra_text && <div className="max-w-xs truncate text-xs text-text-muted" title={p.zra_text}>{p.zra_text}</div>}
                    </td>
                    <td className={`${TD} whitespace-nowrap text-right`}>
                      <button type="button" className={`${SALON_BTN} mr-2`} disabled={printing === p.id} onClick={() => void print(p)} aria-label={`Print ${p.ref}`} title="Print the invoice">
                        <Printer size={14} /> Print
                      </button>
                      <button type="button" className={SALON_BTN} onClick={() => setOpen(p.id)} aria-label={`Open ${p.ref}`}>
                        <Eye size={14} /> Open
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
      {d && <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />}
    </Panel>
  )
}

function VendorsTab() {
  const [qIn, setQIn] = useState('')
  const q = useDebounced(qIn.trim(), 300)
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(25)
  const list = useSalonQuery<VendorList>('vendorList', { q, status, page, limit })
  const d = list.data
  return (
    <Panel
      title="Vendors"
      action={
        <button
          type="button"
          className={SALON_BTN}
          disabled={!d || !d.vendors.length}
          onClick={() =>
            d &&
            downloadCsv(
              'vendors.csv',
              ['Vendor', 'Code', 'TPIN', 'Phone', 'Email', 'Town', 'Status', 'Purchases', 'Purchased (K)', 'Last purchase', 'Owed (K)'],
              d.vendors.map((v) => [v.name, v.code ?? '', v.tpin ?? '', v.phone ?? '', v.email ?? '', v.town ?? '', v.active ? 'Open' : 'Closed', v.purchases || 0, v.purchased.toFixed(2), v.last_purchase ?? '', v.owed.toFixed(2)]),
            )
          }
        >
          <Download size={14} /> Export CSV
        </button>
      }
    >
      <div className="flex flex-wrap items-center gap-3 p-4">
        <label className="relative w-80">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
          <input type="search" placeholder="Search name, code, TPIN, phone…" aria-label="Search vendors" value={qIn} onChange={(e) => { setQIn(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
        </label>
        <select aria-label="Vendor status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className={SALON_INPUT}>
          <option value="">All vendors</option>
          <option value="active">Open</option>
          <option value="closed">Closed</option>
        </select>
      </div>
      <div className={`overflow-x-auto border-t border-border ${list.isFetching && d ? 'opacity-60' : ''}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt">
              <th className={TH}>Vendor</th>
              <th className={TH}>TPIN</th>
              <th className={TH}>Contact</th>
              <th className={TH}>Purchases</th>
              <th className={THR}>Owed</th>
            </tr>
          </thead>
          <tbody>
            {list.isError ? (
              <tr>
                <td colSpan={5}>
                  <Empty big="Couldn't load the vendors" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                </td>
              </tr>
            ) : !d ? (
              <tr>
                <td colSpan={5}>
                  <Empty big="Loading vendors…" />
                </td>
              </tr>
            ) : !d.vendors.length ? (
              <tr>
                <td colSpan={5}>
                  <Empty big={q || status ? 'No vendors match.' : 'No vendors yet.'} />
                </td>
              </tr>
            ) : (
              d.vendors.map((v) => (
                <tr key={v.id} className="border-b border-border last:border-0">
                  <td className={TD}>
                    <b>{v.name}</b> {!v.active && <Tag>Closed</Tag>}
                    <div className="text-xs text-text-muted">{[v.code, v.town].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>{v.tpin || '—'}</td>
                  <td className={TD}>
                    {v.phone || '—'}
                    {v.email && <div className="text-xs text-text-muted">{v.email}</div>}
                  </td>
                  <td className={TD}>
                    {v.purchases}
                    {v.purchases > 0 && (
                      <div className="text-xs text-text-muted">
                        K{money(v.purchased)}
                        {v.last_purchase ? ` · last ${fmtD(v.last_purchase)}` : ''}
                      </div>
                    )}
                  </td>
                  <td className={TDR}>{v.owed > 0 ? <b className="text-warning-fg">K{money(v.owed)}</b> : <span className="text-text-muted">—</span>}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {d && <SalonPager page={d.pagination.page} pages={d.pagination.pages} limit={d.pagination.limit} total={d.pagination.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 25, 50, 100]} />}
    </Panel>
  )
}

export function SalonPurchases() {
  const boot = useSalonBoot()
  const rights = boot.data?.rights ?? {}
  const tabs = ([['purchases', 'Purchases', 'ecuenta.purchase.read'], ['vendors', 'Vendors', 'ecuenta.vendor.read']] as const).filter((t) => !!rights[t[2]])
  const [tab, setTab] = useState<'purchases' | 'vendors'>('purchases')
  if (boot.data && !tabs.length) return <Empty big={'Seeing vendors and purchases needs the "Read suppliers" or "Read supplier invoices" permission.'} />
  const current = tabs.some((t) => t[0] === tab) ? tab : (tabs[0]?.[0] ?? 'purchases')
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Purchases sections" className="inline-flex overflow-hidden rounded-lg border border-border">
        {tabs.map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={current === t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-medium ${current === t ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {current === 'vendors' ? <VendorsTab /> : <PurchasesTab />}
    </div>
  )
}
