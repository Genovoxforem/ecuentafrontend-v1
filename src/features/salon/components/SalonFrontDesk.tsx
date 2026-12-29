import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeftRight, Banknote, Check, ChevronDown, Clock, CreditCard, Database, Eye, Lock, Smartphone, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { salonGet, salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { useSalonRight } from './SalonPickers'
import { billNo } from '../receiptPrint'
import { BillPanel, type Bill } from './SalonCheckoutBill'
import { Empty, Field, Panel, QueryGate, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, STATUS_NAME, TD, TDR, TH, THR, Tag, fmtD, money } from './SalonUi'

// Salon & Spa > Checkout (classic #/checkout): "Ready to check out · today" (the arrived, in-service and completed visits of action=todayBoard), the bill on the right
// and "Daily cash closing": open the drawer (cashOpen), change the float (cashFloat), count and close (cashClose).
// The bill itself (open, items, discount, payments, invoice, receipt) is SalonCheckoutBill.tsx.
interface BoardAppt {
  id: number
  client_name?: string | null
  start: string
  end: string
  total?: number
  status?: string
}
interface Session {
  id: number
  opening_float: number
  opened_at: string
  cash_taken: number
  cash_refunds?: number
  expected: number
  by_method?: Record<string, number>
  unreceipted?: Array<{ number: string; client: string; total: number }>
}
const STAGES = ['arrived', 'in_progress', 'completed']
const METHODS: Array<[string, string, string]> = [['cash', 'Cash', '#16a34a'], ['airtel', 'Airtel Money', '#dc2626'], ['mtn', 'MTN MoMo', '#eab308'], ['card', 'Card', '#2563eb']]
const BLANK = { cash: '', airtel: '', mtn: '', card: '' }
const M_ICON: Record<string, LucideIcon> = { cash: Banknote, airtel: Smartphone, mtn: ArrowLeftRight, card: CreditCard }
const TOTAL_COLOR = '#8b5cf6'
// A tile / row icon in the colour of its payment method.
const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`

// opened_at is UTC: shown on this device's clock, with the date when it is not today.
const openedAt = (v: string) => {
  const d = new Date(`${String(v || '').replace(' ', 'T')}Z`)
  return Number.isNaN(d.getTime()) ? null : d
}
const dayDiff = (v: string) => {
  const d = openedAt(v)
  if (!d) return 0
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const n = new Date()
  return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - a.getTime()) / 86400000)
}
const openedLabel = (v: string) => {
  const d = openedAt(v)
  if (!d) return String(v || '')
  const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return dayDiff(v) > 0 ? `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} ${t}` : t
}

function CashDrawer() {
  const qc = useQueryClient()
  const can = useSalonRight()
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches').data?.branches ?? []
  const [pick, setPick] = useState('')
  const branch = pick || String(branches[0]?.id ?? '')
  const q = useSalonQuery<{ session: Session | null; close_time: string }>('cashCurrent', { branch_id: branch }, !!branch)
  const [flt, setFlt] = useState('')
  const [count, setCount] = useState(BLANK)
  const [fl, setFl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const sess = q.data?.session
  const canClose = can('cash.close')
  const reload = () => {
    void qc.invalidateQueries({ queryKey: ['salon', 'cashCurrent'] })
    window.dispatchEvent(new Event('salon-drawer'))
  }
  const run = async (fn: () => Promise<string>) => {
    setBusy(true)
    setMsg(null)
    try {
      setMsg({ ok: true, text: await fn() })
      reload()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  const open = () =>
    run(async () => {
      await salonPost('cashOpen', { branch_id: branch, opening_float: flt || 0 })
      setFlt('')
      return 'Drawer opened'
    })
  const saveFloat = () => {
    if (fl === null || fl === '' || Number.isNaN(+fl) || +fl < 0) return setMsg({ ok: false, text: 'Enter the float: the cash put in the drawer when it was opened.' })
    void run(async () => {
      const r = await salonPost<{ unchanged?: boolean; was: number; opening_float: number }>('cashFloat', { id: sess?.id ?? 0, opening_float: fl })
      setFl(null)
      return r.unchanged ? 'Float unchanged' : `Float changed from K${money(r.was)} to K${money(r.opening_float)}`
    })
  }
  const close = () => {
    if (!sess) return
    if (count.cash === '') return setMsg({ ok: false, text: 'Count the physical cash and enter it first.' })
    const params: Record<string, string | number> = { id: sess.id, counted: count.cash }
    ;(['airtel', 'mtn', 'card'] as const).forEach((m) => {
      if (count[m] !== '') params[`counted_${m}`] = count[m]
    })
    void run(async () => {
      const d = await salonPost<{ shortages?: string[] }>('cashClose', params)
      setCount(BLANK)
      return d.shortages?.length ? `Drawer closed with a difference (recorded under your name): ${d.shortages.join(', ')}` : 'Drawer closed — everything matches'
    })
  }
  const by = sess?.by_method ?? {}
  const expectedFor = (m: string) => (m === 'cash' ? (sess?.expected ?? 0) : by[m] || 0)
  const live = (m: string) => (count[m as keyof typeof BLANK] === '' ? null : Math.round((parseFloat(count[m as keyof typeof BLANK]) - expectedFor(m)) * 100) / 100)
  const days = sess ? dayDiff(sess.opened_at) : 0
  const late = !!sess && (days > 0 || (() => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}` >= (q.data?.close_time || '19:30') })())
  const varTag = (v: number | null) => (v == null ? <span className="text-text-muted">—</span> : Math.abs(v) < 0.005 ? <Tag tone="ok">Matches</Tag> : v < 0 ? <Tag tone="bad">Short {money(-v)}</Tag> : <Tag tone="warn">Over {money(v)}</Tag>)
  return (
    <details open className="group rounded-2xl border border-border bg-surface overflow-clip">
      <summary className="flex cursor-pointer list-none items-center gap-3 border-b border-border bg-surface-alt px-4 py-3 [&::-webkit-details-marker]:hidden">
        <CreditCard size={18} className="shrink-0 text-brand" />
        <h3 className="text-sm font-bold text-text!">Daily cash closing</h3>
        <span className="ml-auto text-xs text-text-muted">Open the drawer, count and close</span>
        <ChevronDown size={16} className="shrink-0 text-text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-4 p-4">
        {branches.length > 1 && (
          <select aria-label="Branch" className={`${SALON_INPUT} w-48`} value={branch} onChange={(e) => setPick(e.target.value)}>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        )}
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {msg.text}
          </p>
        )}
        {q.isError ? (
          <Empty big="Couldn't load the drawer" text={q.error instanceof Error ? q.error.message : undefined} />
        ) : !q.data ? (
          <p className="text-sm text-text-muted">Loading…</p>
        ) : sess ? (
          <>
            {late ? (
              <p className="flex items-center gap-2 rounded-lg border border-warning-fg/40 bg-warning-bg px-3 py-2 text-sm font-semibold text-warning-fg">
                <Clock size={16} className="shrink-0" />
                {days > 0 ? `Open since ${openedLabel(sess.opened_at)} (${days} day${days === 1 ? '' : 's'}) — count the drawer and close.` : `It is past ${q.data.close_time} — count the drawer and close.`}
              </p>
            ) : (
              <p className="text-sm text-text-muted">{`Drawer open since ${openedLabel(sess.opened_at)} · closing time ${q.data.close_time}`}</p>
            )}
            <div className="flex flex-wrap items-center gap-3 text-sm">
              {fl === null ? (
                <>
                  <span>
                    Opening float <b>K{money(sess.opening_float)}</b>
                  </span>
                  <button type="button" className="font-medium text-brand hover:underline" onClick={() => setFl(String(sess.opening_float || ''))}>
                    Change float
                  </button>
                </>
              ) : (
                <>
                  <label className="flex items-center gap-2">
                    <span>Opening float (cash put in the drawer when it was opened)</span>
                    <input type="number" min="0" step="0.01" inputMode="decimal" autoFocus className={`${SALON_INPUT} w-32`} value={fl} onChange={(e) => setFl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveFloat(); if (e.key === 'Escape') setFl(null) }} />
                  </label>
                  <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={saveFloat}>
                    {busy ? 'Saving…' : 'Save float'}
                  </button>
                  <button type="button" className={SALON_BTN} onClick={() => setFl(null)}>
                    Cancel
                  </button>
                  <span className="text-xs text-text-muted">{(sess.cash_taken || 0) > 0.004 || (sess.cash_refunds || 0) > 0.004 ? 'Cash has already gone in or out, so this needs the "Accept cash variances at close" permission. It is recorded under your name.' : 'Recorded under your name.'}</span>
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {METHODS.map(([m, l, c]) => {
                const Ic = M_ICON[m]
                return (
                  <div key={m} className="rounded-xl border px-3 py-2" style={{ borderColor: tint(c, 60), background: tint(c, 10) }}>
                    <div className="mb-1" style={{ color: c }}>
                      <Ic size={16} />
                    </div>
                    <div className="text-[0.7rem] font-semibold uppercase tracking-wide text-text-muted">{l}</div>
                    <div className="text-lg font-bold text-text!">K{money(m === 'cash' ? sess.cash_taken : by[m] || 0)}</div>
                    {m === 'cash' && (sess.cash_refunds ?? 0) > 0.004 && <div className="text-xs text-text-muted">K{money(sess.cash_refunds)} paid back on credit notes</div>}
                  </div>
                )
              })}
              <div className="rounded-xl border px-3 py-2" style={{ borderColor: tint(TOTAL_COLOR, 60), background: tint(TOTAL_COLOR, 10) }}>
                <div className="mb-1" style={{ color: TOTAL_COLOR }}>
                  <Database size={16} />
                </div>
                <div className="text-[0.7rem] font-semibold uppercase tracking-wide text-text-muted">Total taken</div>
                <div className="text-lg font-bold text-text!">K{money(by.total || 0)}</div>
                {by.other ? <div className="text-xs text-text-muted">incl. other K{money(by.other)}</div> : null}
              </div>
            </div>
            {canClose ? (
              <>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className={TH}>Method</th>
                      <th className={THR}>System says</th>
                      <th className={TH}>You counted</th>
                      <th className={TH}>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {METHODS.map(([m, l, c]) => {
                      const Ic = M_ICON[m]
                      return (
                      <tr key={m} className="border-b border-border last:border-0">
                        <td className={TD}>
                          <div className="flex items-center gap-3">
                            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ color: c, background: tint(c, 14) }}>
                              <Ic size={16} />
                            </span>
                            <span>
                              <span className="font-semibold">{l}</span>
                              {m === 'cash' && <div className="text-xs text-text-muted">{`float K${money(sess.opening_float)} + cash sales${(sess.cash_refunds ?? 0) > 0.004 ? ` - K${money(sess.cash_refunds)} paid back` : ''}`}</div>}
                            </span>
                          </div>
                        </td>
                        <td className={TDR}>
                          <b>K{money(expectedFor(m))}</b>
                        </td>
                        <td className={TD}>
                          <input type="number" step="0.01" inputMode="decimal" aria-label={`Counted ${l}`} placeholder={m === 'cash' ? 'Count' : 'Optional'} className={`${SALON_INPUT} w-32`} value={count[m as keyof typeof BLANK]} onChange={(e) => setCount({ ...count, [m]: e.target.value })} />
                        </td>
                        <td className={TD}>{varTag(live(m))}</td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
                {(sess.unreceipted?.length ?? 0) > 0 && (
                  <p className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                    <b>{sess.unreceipted?.length} paid sale(s) without a receipt</b>
                    <span className="block text-xs">{sess.unreceipted?.map((u) => `${u.number} ${u.client} K${money(u.total)}`).join(' · ')}</span>
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={close}>
                    <Lock size={14} /> Close drawer
                  </button>
                  <span className="text-xs text-text-muted">{can('cash.variance') ? 'You can close even with a shortage or a sale without a receipt; it is recorded under your name.' : 'A shortage or a sale without a receipt needs the “Accept cash variances at close” permission.'}</span>
                </div>
              </>
            ) : (
              <p className="text-sm text-text-muted">Closing the drawer needs the “Close the cash drawer” permission.</p>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Opening float (cash in drawer)">
              <input type="number" step="0.01" className={`${SALON_INPUT} w-48`} value={flt} onChange={(e) => setFlt(e.target.value)} />
            </Field>
            <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void open()}>
              Open drawer
            </button>
          </div>
        )}
      </div>
    </details>
  )
}

// The picture of the empty bill side: a shopping bag, a plant and the card terminal (decoration only).
function NoBillArt() {
  return (
    <svg width="190" height="150" viewBox="0 0 190 150" aria-hidden="true" className="text-brand">
      <ellipse cx="95" cy="128" rx="82" ry="14" fill="currentColor" opacity=".12" />
      <path d="M118 28q0-18 17-18t17 18" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" opacity=".85" />
      <path d="M108 30h54l6 94h-66z" fill="currentColor" opacity=".9" />
      <g transform="translate(-20 0)"><path d="M52 124h-3c-3-14 2-26 12-30-8-6-9-16-3-24 3 8 9 12 15 14 6-4 9-12 5-22 12 6 16 18 10 30 9 4 13 16 11 32z" fill="#16a34a" opacity=".85" />
      <rect x="44" y="100" width="34" height="26" rx="4" fill="currentColor" opacity=".25" /></g>
      <path d="M78 112l32-10 22 8v14H78z" fill="currentColor" opacity=".7" />
      <rect x="92" y="62" width="48" height="52" rx="6" transform="rotate(-14 92 62)" fill="currentColor" opacity=".55" />
      <rect x="98" y="70" width="34" height="26" rx="3" transform="rotate(-14 98 70)" fill="#0f172a" opacity=".85" />
      <rect x="80" y="116" width="62" height="10" rx="5" fill="currentColor" opacity=".9" />
    </svg>
  )
}

interface QueueBill {
  id: number
  state?: string
  total?: number
  taken?: number
  full?: boolean
  paid?: boolean
  inv_paid?: boolean
  invoice_id?: number | null
}
interface QueueAppt extends BoardAppt {
  identifier?: string
  services?: string[]
  staff?: string[]
  bill?: QueueBill | null
  due?: number
  carried?: boolean
  date?: string
  group?: string
  vip?: boolean
}
interface NoInvoiceBill {
  id: number
  ref: string
  client_name?: string | null
  date: string
  total: number
  paid: number
  full?: boolean
  invoice?: string | null
  not_in_bank?: number
  methods: string[]
  zra_refused?: boolean
}
const METHOD_WORD: Record<string, string> = { cash: 'cash', card: 'card', airtel: 'Airtel', mtn: 'MTN', mobile: 'mobile money', lenco: 'Lenco' }
// A visit whose bill is paid in full is "paid" even before its invoice exists; an invoice alone is not a payment.
const isPaid = (x: QueueAppt) => !!(x.bill && (x.bill.paid || x.bill.full || x.bill.inv_paid || (x.bill.invoice_id && !((x.bill.total ?? 0) > 0.004))))
const owes = (x: QueueAppt) => (x.bill?.invoice_id && !isPaid(x) ? Math.max(0, (x.bill.total ?? 0) - (x.bill.taken ?? 0)) : 0)
const noInv = (x: QueueAppt) => !!(x.bill?.full && !x.bill.invoice_id && !x.bill.paid)
const NO_DRAWER = 'Open the cash drawer first (Daily cash closing, below).'

type CoTab = 'due' | 'paid' | 'all' | 'noinv'
const Seg = ({ id, tab, setTab, children }: { id: CoTab; tab: CoTab; setTab: (t: CoTab) => void; children: string }) => (
  <button type="button" aria-pressed={tab === id} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === id ? 'bg-brand text-white' : 'text-text-muted hover:bg-surface-hover'}`} onClick={() => setTab(id)}>
    {children}
  </button>
)

export function SalonCheckout() {
  const qc = useQueryClient()
  const can = useSalonRight()
  const board = useSalonQuery<{ date: string; board: Record<string, QueueAppt[]>; carried?: QueueAppt[] }>('todayBoard')
  const ni = useSalonQuery<{ bills: NoInvoiceBill[] }>('billsNoInvoice', {}, can('payment.take'))
  const drawer = useSalonQuery<{ session: Session | null }>('cashCurrent')
  const drawerClosed = drawer.data !== undefined && !drawer.data.session
  const [bill, setBill] = useState<Bill | null>(null)
  const [tab, setTab] = useState<CoTab>('due')
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const all: QueueAppt[] = [...STAGES.flatMap((k) => (board.data?.board[k] ?? []).map((a) => ({ ...a, status: k }))), ...(board.data?.carried ?? [])]
  const dueList = all.filter((x) => !isPaid(x))
  const paidList = all.filter(isPaid)
  const niList = ni.data?.bills ?? []
  const term = q.trim().toLowerCase()
  const match = (x: QueueAppt) => !term || [x.client_name, x.identifier, (x.services ?? []).join(' '), (x.staff ?? []).join(' ')].join(' ').toLowerCase().includes(term)
  const cand = (tab === 'paid' ? paidList : tab === 'all' ? all : dueList).filter(match)
  const load = async (action: 'billOpen' | 'billGet', params: Record<string, string | number>) => {
    setErr('')
    try {
      const d = action === 'billOpen' ? await salonPost<{ bill: Bill }>(action, params) : await salonGet<{ bill: Bill }>(action, params)
      setBill(d.bill)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not open the bill.')
    }
  }
  // After a payment or an invoice the visit list and the cash tiles refresh at once (they showed "Check out" for up to a minute).
  const paidKey = bill ? `${bill.id}|${bill.state}|${bill.allocated}|${bill.facture_id ?? ''}|${bill.tenders.map((t) => t.state).join()}` : ''
  const lastPaid = useRef('')
  useEffect(() => {
    const prev = lastPaid.current
    lastPaid.current = paidKey
    if (!paidKey || !prev || prev.split('|')[0] !== paidKey.split('|')[0]) return
    void qc.invalidateQueries({ queryKey: ['salon', 'todayBoard'] })
    void qc.invalidateQueries({ queryKey: ['salon', 'billsNoInvoice'] })
    void qc.invalidateQueries({ queryKey: ['salon', 'cashCurrent'] })
  }, [paidKey, qc])
  const sel = (id: number) => bill?.id === id
  const emptyNote = (
    <>
      No guests are waiting to pay. Check guests in from{' '}
      <Link to="/salon/reception" className="font-medium text-brand hover:underline">
        Reception
      </Link>{' '}
      first.
    </>
  )
  return (
    <div className="grid min-h-0 flex-1 content-start items-start gap-4 overflow-y-auto lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[minmax(0,1fr)] lg:content-stretch lg:items-stretch lg:overflow-hidden">
      <div className="min-h-0 space-y-4 lg:overflow-y-auto">
        {drawerClosed && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-warning-fg/40 bg-warning-bg px-4 py-3 text-warning-fg">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>
              <b>The cash drawer is not open.</b>
              <div className="text-sm">{can('cash.session') ? 'Open it in Daily cash closing below before checking out or taking payments.' : 'Ask a manager to open the cash drawer. Checkout and payments are blocked until then.'}</div>
            </div>
          </div>
        )}
        <QueryGate q={board} label="Loading…">
          <Panel
            flat
            icon={
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-success-bg text-success-fg">
                <Check size={18} />
              </span>
            }
            subtitle={tab !== 'noinv' && !term && !all.length ? emptyNote : undefined}
            title={tab === 'noinv' ? 'Bills to finish · every day' : 'Ready to check out · today'}
            action={<span className="text-xs text-text-muted">{tab === 'noinv' ? `${niList.length} bill${niList.length === 1 ? '' : 's'}` : `${dueList.length} to pay${paidList.length ? ` · ${paidList.length} paid` : ''}`}</span>}
          >
            {(all.length > 0 || niList.length > 0 || tab === 'noinv') && (
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
                <div role="group" aria-label="Which visits" className="flex gap-1">
                  <Seg id="due" tab={tab} setTab={setTab}>{`To pay (${dueList.length})`}</Seg>
                  <Seg id="paid" tab={tab} setTab={setTab}>{`Paid (${paidList.length})`}</Seg>
                  <Seg id="all" tab={tab} setTab={setTab}>All</Seg>
                  {(niList.length > 0 || tab === 'noinv') && <Seg id="noinv" tab={tab} setTab={setTab}>{`To finish (${niList.length})`}</Seg>}
                </div>
                {all.length > 6 && <input type="search" aria-label="Search guests" placeholder="Client, ref, service or stylist…" className={`${SALON_INPUT} ml-auto w-56`} value={q} onChange={(e) => setQ(e.target.value)} />}
              </div>
            )}
            {err && <p role="alert" className="mx-4 mt-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">{err}</p>}
            {tab === 'noinv' ? (
              (() => {
                const L = niList.filter((b) => !term || `${b.client_name ?? ''} ${b.ref}`.toLowerCase().includes(term))
                return L.length ? (
                  <>
                    <p className="px-4 pt-3 text-xs text-text-muted">Opening a bill finishes it the same way as at checkout: the invoice is made and sent to ZRA if it is missing, and the payments go to the bank.</p>
                    <ul role="list" className="divide-y divide-border">
                      {L.map((b) => (
                        <li key={b.id} className="flex items-center gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <b className="text-sm text-text!">{b.client_name || 'Walk-in'}</b>
                            <span className="block text-xs text-text-muted">{b.ref} · visit {fmtD(b.date)}</span>
                            <span className="mt-1 flex flex-wrap gap-1">
                              {b.invoice ? (
                                <>
                                  <Tag tone="info" title={`Invoice ${b.invoice} is made; these payments are not in the bank yet`}>
                                    Invoiced · K{money(b.not_in_bank)} not in the bank{b.methods.length ? ` (${b.methods.map((m) => METHOD_WORD[m] || m).join(', ')})` : ''}
                                  </Tag>
                                  {b.zra_refused && <Tag tone="bad">ZRA refused the invoice</Tag>}
                                </>
                              ) : b.full ? (
                                <Tag tone="warn" title="Paid in full - the invoice is not made">Paid · no invoice</Tag>
                              ) : (
                                <Tag tone="info" title="Part paid - no invoice yet">Part paid K{money(b.paid)} of K{money(b.total)} · no invoice</Tag>
                              )}
                            </span>
                          </div>
                          <b className="text-sm">K{money(b.total)}</b>
                          <button type="button" aria-pressed={sel(b.id)} className={sel(b.id) ? SALON_BTN_PRIMARY : SALON_BTN} onClick={() => void load('billGet', { id: b.id })}>
                            Open bill
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-text-muted">{term ? `No bill matches "${q.trim()}".` : 'Nothing to finish: every bill has its invoice and its payments are in the bank.'}</p>
                )
              })()
            ) : cand.length ? (
              <ul role="list" className="divide-y divide-border">
                {cand.map((a) => {
                  const pay = a.bill?.total != null ? a.bill.total : a.due != null ? a.due : a.total
                  const less = (a.total ?? 0) - (pay ?? 0) > 0.004
                  const name = a.client_name || 'Walk-in'
                  const open = bill?.appointment_id === a.id
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <b className="text-sm text-text!">
                          {name}
                          {a.vip && <span className="ml-1"><Tag tone="warn" title="VIP client">VIP</Tag></span>}
                        </b>
                        {a.carried && <span className="ml-2"><Tag tone="warn" title="A visit from an earlier day, checked out today - the payment is in today's cash drawer">From {fmtD(a.date)}</Tag></span>}
                        <span className="block text-xs text-text-muted">
                          {a.start}–{a.end} · {STATUS_NAME[a.status ?? ''] || a.status}
                          {a.bill?.id ? ` · ${billNo(a.bill.id)}` : ''}
                          {a.bill?.state === 'TENDERED' && !a.bill.full && (a.bill.taken ?? 0) > 0 ? ' · part paid' : ''}
                        </span>
                        {owes(a) > 0.004 && <Tag tone="warn" title="The invoice is made, but the client has not paid it yet. Press Check out to take the payment.">Invoiced · K{money(owes(a))} not paid</Tag>}
                      </div>
                      <span className="text-right text-sm font-bold" title={less ? `Services K${money(a.total)}${a.group ? ` · ${a.group} customer group discount` : ' · after discounts'}` : ''}>
                        {less && <s className="mr-1 font-normal text-text-muted">K{money(a.total)}</s>}K{money(pay)}
                      </span>
                      {isPaid(a) ? (
                        <span className="flex items-center gap-2">
                          {noInv(a) ? <Tag tone="warn" title="The money is taken, but the invoice was not made. Open the bill to see why and make it."><AlertTriangle size={12} />Paid · no invoice</Tag> : <Tag tone="ok" title={a.bill?.invoice_id ? `Invoice #${a.bill.invoice_id}` : ''}><Check size={12} />Paid</Tag>}
                          <button type="button" aria-pressed={sel(a.bill?.id ?? 0)} aria-label={`View the paid bill of ${name}`} className={sel(a.bill?.id ?? 0) ? SALON_BTN_PRIMARY : SALON_BTN} onClick={() => void load('billGet', { id: a.bill?.id ?? 0 })}>
                            <Eye size={14} /> View
                          </button>
                        </span>
                      ) : (
                        <button type="button" aria-pressed={open} aria-label={`Check out ${name}`} className={open ? SALON_BTN_PRIMARY : SALON_BTN} disabled={drawerClosed} title={drawerClosed ? NO_DRAWER : ''} onClick={() => void load('billOpen', { appointment_id: a.id })}>
                          Check out
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : !term && tab !== 'paid' && !all.length ? null : (
              <p className="px-4 py-8 text-center text-sm text-text-muted">{term ? `No guest matches "${q.trim()}".` : tab === 'paid' ? 'No visit has been paid yet today.' : 'Every visit today is paid.'}</p>
            )}
          </Panel>
        </QueryGate>
        {(can('cash.session') || can('cash.close')) && <CashDrawer />}
      </div>
      <div className={`flex min-h-0 flex-col lg:overflow-y-auto [&>section]:flex-1 ${bill ? '' : '[&>section]:flex [&>section]:flex-col'}`}>
      {bill ? (
        <BillPanel key={bill.id} bill={bill} setBill={setBill} drawerClosed={drawerClosed} />
      ) : (
        <Panel flat>
          <div className="grid flex-1 place-content-center place-items-center gap-2 px-6 py-16 text-center">
            <NoBillArt />
            <b className="text-base text-text!">No bill open</b>
            <p className="text-sm text-text-muted">
              Pick a guest on the left and press <b className="rounded-md bg-brand px-2 py-0.5 text-xs text-white">Check out.</b>
            </p>
          </div>
        </Panel>
      )}
      </div>
    </div>
  )
}
