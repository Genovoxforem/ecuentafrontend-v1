import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AlertTriangle, Calendar, Check, CreditCard, MessageCircle, Plus, Printer, Users, X } from 'lucide-react'
import { salonGet, salonPost, SalonApiError } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { billNo, printReceipt, type SalonReceipt } from '../receiptPrint'
import { InvoiceViewModal, useInvoiceActions } from './SalonInvoiceActions'
import { ClientPick, SearchPick, useSalonRight, type PickedClient } from './SalonPickers'
import { Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, Tag, WaPrompt, fmtD, money, PAY_NAME } from './SalonUi'

// Salon & Spa > Checkout > the bill on the right (classic Checkout in app.js): items and who did them, retail products, discount, totals, payments taken, "Take payment"
// with the bank account of each method (payBanks / payBankSet) and the Lenco mobile-money prompt, then the invoice (invoiceCreate, sent to ZRA), the payment posted to
// the bank (paymentPost) and the receipt (billReceipt / billReceiptIssue). After a payment the invoice, the ZRA resend, the bank posting and the receipt follow by
// themselves when Invoices from Checkout is on, exactly as the live bill does. None of the writes here was run on the live salon (newecuenta is production).
// Not built: the Lenco card form (needs the Lenco script), gift card / loyalty points / membership (their switches are off on live), Refund (hidden on live).
export interface BillLine {
  id: number
  label: string
  kind: string
  qty: number
  price: number
  staff_id?: number | null
}
export interface BillTender {
  id: number
  method: string
  amount: number
  state: string
}
interface GroupPay {
  role: 'lead' | 'member' | string
  lead_bill_id?: number
  lead_name?: string
  members: Array<{ name: string }>
  others: Array<{ name: string; soc_id?: number | null; total?: number; paid_apart?: boolean }>
}
export interface Bill {
  id: number
  appointment_id: number | null
  soc_id: number | null
  client_name?: string | null
  client_email?: string | null
  state: string
  total: number
  subtotal?: number
  facture_id?: number | null
  discount: number
  discount_reason?: string | null
  refunded: number
  allocated: number
  balance: number
  lines: BillLine[]
  tenders: BillTender[]
  fiscal?: { state: string; rcpt_no?: string; error_text?: string } | null
  receipt_at?: string | null
  receipt_channel?: string | null
  finance_writes?: boolean
  group?: { label: string; pct: number; amount: number; scope_label: string } | null
  group_pay?: GroupPay | null
  inv_date?: { days_back: number; back?: boolean; date?: string; allowed: number; why?: string; service_date?: string } | null
}
interface StaffRow {
  id: number
  name: string
  active: boolean
  away?: string[]
}
interface PayMethod {
  method: string
  name: string
  ok: boolean
  label: string
  msg?: string
  suggest?: { id: number; label: string } | null
}
interface PayBanks {
  methods: Record<string, PayMethod>
  banks: Array<{ id: number; label: string; cash: boolean }>
  can_set: boolean
}
interface LencoCfg {
  enabled: boolean
  operators?: string[]
  card?: boolean
}

const PAY_COLOR: Record<string, string> = { cash: '#12835f', card: '#2f6fe4', airtel: '#d6232a', mtn: '#e0a800', mobile: '#b4852f', lenco: '#6d3beb', other: '#8a8f98' }
const NO_DRAWER = 'Open the cash drawer first (Daily cash closing, below).'
const pad = (n: number) => String(n).padStart(2, '0')
const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const errText = (e: unknown, fallback = 'Could not save.') => (e instanceof Error ? e.message : fallback)

// A group bill lists the paying guest's items first, then each other guest's items under their name.
type Row = BillLine | { head: string }
const groupRows = (b: Bill): Row[] => {
  if (!b.group_pay || b.group_pay.role !== 'lead') return b.lines
  const own = b.lines.filter((l) => l.kind !== 'grp')
  const by: Record<string, BillLine[]> = {}
  b.lines
    .filter((l) => l.kind === 'grp')
    .forEach((l) => {
      const i = String(l.label).indexOf(': ')
      const n = i > 0 ? l.label.slice(0, i) : 'Guest'
      ;(by[n] = by[n] || []).push({ ...l, label: i > 0 ? l.label.slice(i + 2) : l.label })
    })
  return [{ head: `${b.group_pay.lead_name || b.client_name || 'Guest'} (paying)` }, ...own, ...Object.keys(by).flatMap((n) => [{ head: n } as Row, ...by[n]])]
}

function FiscalBadge({ f }: { f?: Bill['fiscal'] }) {
  if (!f) return null
  if (f.state === 'ACCEPTED') return <Tag tone="ok">Fiscalised{f.rcpt_no ? ` · ${f.rcpt_no}` : ''}</Tag>
  if (f.state === 'REJECTED') return <Tag tone="bad">ZRA rejected{f.error_text ? ` · ${f.error_text}` : ''}</Tag>
  return <Tag tone="warn">{f.state}</Tag>
}

const Sum = ({ label, val, cls = '' }: { label: string; val: ReactNode; cls?: string }) => (
  <div className={`flex items-center justify-between py-1 text-sm ${cls}`}>
    <span className={cls.includes('total') ? 'font-bold' : 'text-text-muted'}>{label}</span>
    <b className={cls.includes('total') ? 'text-lg' : cls.includes('bad') ? 'text-danger-fg' : cls.includes('ok') ? 'text-success-fg' : cls.includes('due') ? 'text-warning-fg' : ''}>{val}</b>
  </div>
)

export function BillPanel({ bill, setBill, drawerClosed }: { bill: Bill; setBill: (b: Bill) => void; drawerClosed: boolean }) {
  const can = useSalonRight()
  const staff = (useSalonQuery<{ staff: StaffRow[] }>('staffList').data?.staff ?? []).filter((s) => s.active)
  const pbq = useSalonQuery<PayBanks>('payBanks')
  const pb = pbq.data
  const lenco = useSalonQuery<LencoCfg>('lencoConfig').data
  const inv = useInvoiceActions()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [tender, setTender] = useState({ method: 'cash', amount: '' })
  const [retail, setRetail] = useState<{ id: number; label: string } | null>(null)
  const [adjEdit, setAdj] = useState<{ discount: string; reason: string } | null>(null)
  const adj = adjEdit ?? { discount: bill.discount ? String(bill.discount) : '', reason: bill.discount_reason || '' }
  const [finishErr, setFinishErr] = useState<{ bill: number; msg: string } | null>(null)
  const [wa, setWa] = useState<{ url: string; title: string } | null>(null)
  const [pbPick, setPbPick] = useState<Record<string, string>>({})
  const [lc, setLc] = useState({ phone: '', operator: 'airtel', ref: '', status: '' })
  const alive = useRef(true)
  useEffect(() => () => void (alive.current = false), [])

  const editable = !bill.facture_id && !['PAID', 'VOID', 'REFUNDED'].includes(bill.state)
  const ok = (text: string) => setMsg({ ok: true, text })
  const fail = (e: unknown) => {
    if (e instanceof SalonApiError && e.code === 'bank_required') void pbq.refetch()
    setMsg({ ok: false, text: errText(e) })
  }
  // One write that answers with the fresh bill: the bill on screen is replaced by it.
  const post = async <T extends { bill?: Bill }>(action: string, params: Record<string, string | number>, done?: string): Promise<T | null> => {
    setMsg(null)
    try {
      const d = await salonPost<T>(action, params)
      if (d.bill) setBill(d.bill)
      if (done) ok(done)
      return d
    } catch (e) {
      fail(e)
      return null
    }
  }
  const pbFor = (m: string) => pb?.methods?.[m]
  const bankBlocked = (m: string) => !!pbFor(m) && !pbFor(m)?.ok

  const setBank = async (m: string) => {
    const s = pbFor(m)
    const id = pbPick[m] || (s?.suggest ? String(s.suggest.id) : '')
    if (!id) return setMsg({ ok: false, text: 'Choose the bank account.' })
    setBusy(true)
    try {
      const r = await salonPost<PayBanks>('payBankSet', { method: m, bank_id: id })
      void pbq.refetch()
      ok(`${r.methods[m].name} payments now go into ${r.methods[m].label}`)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }
  const bankBox = (m: string) => {
    const s = pbFor(m)
    if (!pb || !s) return null
    if (s.ok) return <div className="mt-1 flex items-center gap-1 text-xs text-text-muted"><Check size={13} />{s.name} goes into <b>{s.label}</b></div>
    const opts = (pb.banks ?? []).filter((b) => m === 'cash' || !b.cash)
    const v = pbPick[m] || (s.suggest ? String(s.suggest.id) : '')
    return (
      <div role="alert" className="mt-2 rounded-lg border border-danger-fg/30 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
        <b>{s.msg}</b>
        {pb.can_set ? (
          opts.length ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select aria-label={`Bank account for ${s.name} payments`} className={`${SALON_INPUT} w-56`} value={v} onChange={(e) => setPbPick({ ...pbPick, [m]: e.target.value })}>
                {opts.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.label}
                    {b.cash ? ' (cash)' : ''}
                  </option>
                ))}
              </select>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={busy || !v} onClick={() => void setBank(m)}>
                Use this account
              </button>
              <small className="basis-full text-text-muted">It is saved in Admin setup › Bank accounts for salon payments.</small>
            </div>
          ) : (
            <span> There is no open {m === 'cash' ? '' : 'current '}bank account. Create one on the Bank page first.</span>
          )
        ) : (
          <span> Ask the main administrator to choose it in Admin setup › Bank accounts for salon payments.</span>
        )}
      </div>
    )
  }

  const addTender = async () => {
    const amt = parseFloat(tender.amount)
    if (!(amt > 0)) return setMsg({ ok: false, text: 'Enter an amount.' })
    setBusy(true)
    const d = await post('tenderTake', { bill_id: bill.id, method: tender.method, amount: amt })
    if (d) setTender({ method: 'cash', amount: '' })
    setBusy(false)
  }
  const pollLenco = async (ref: string, tries: number): Promise<void> => {
    try {
      const d = await salonPost<{ state: string; bill: Bill }>('billLencoPoll', { bill_id: bill.id, reference: ref })
      if (!alive.current) return
      if (d.state === 'paid') {
        setBill(d.bill)
        setLc({ phone: '', operator: 'airtel', ref: '', status: '' })
        ok('Mobile-money payment received')
      } else if (tries > 0) {
        setLc((l) => ({ ...l, status: 'Waiting for the customer to confirm…' }))
        setTimeout(() => void pollLenco(ref, tries - 1), 4000)
      } else setLc((l) => ({ ...l, ref: '', status: 'Timed out waiting for confirmation — ask the customer to retry.' }))
    } catch (e) {
      if (alive.current) setLc((l) => ({ ...l, ref: '', status: e instanceof SalonApiError && e.code === 'lenco_not_confirmed' ? 'Payment was not completed.' : errText(e) }))
    }
  }
  const startLenco = async () => {
    if (!lc.phone.trim()) return setMsg({ ok: false, text: 'Enter the customer’s mobile number.' })
    setBusy(true)
    try {
      const d = await salonPost<{ reference: string }>('billLencoInit', { bill_id: bill.id, phone: lc.phone, operator: lc.operator })
      setLc((l) => ({ ...l, ref: d.reference, status: 'Prompt sent — the customer approves on their phone.' }))
      void pollLenco(d.reference, 30)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const addRetail = async () => {
    if (!retail) return setMsg({ ok: false, text: 'Pick a product.' })
    const d = await post('billLineAdd', { bill_id: bill.id, product_id: retail.id, qty: 1, kind: 'product' }, 'Added to bill')
    if (d) setRetail(null)
  }
  const removeLine = (id: number) => void post('billLineRemove', { id })
  const saveDiscount = async () => {
    await post('billDiscountSet', { bill_id: bill.id, amount: adj.discount || 0, reason: adj.reason }, 'Discount saved')
    setAdj(null)
  }
  const setLineStaff = async (l: BillLine, v: string) => {
    const d = await post<{ bill: Bill; repriced?: { old: number; new: number }; price_kept?: string }>('billLineStaff', { bill_id: bill.id, line_id: l.id, staff_id: v || 0 })
    if (!d) return
    const note = d.repriced ? ` · price K${money(d.repriced.new)} (was K${money(d.repriced.old)})` : d.price_kept === 'payment' ? ' · price kept (a payment is already on the bill)' : ''
    ok(`${l.label} — done by ${staff.find((s) => String(s.id) === v)?.name ?? 'nobody'}${note}`)
  }

  const issueReceipt = async (ch: 'print' | 'whatsapp', b: Bill = bill) => {
    try {
      const d = await salonGet<{ receipt: SalonReceipt }>('billReceipt', { bill_id: b.id })
      if (ch === 'print' && !printReceipt(d.receipt)) return
      const x = await salonPost<{ bill: Bill; wa_url?: string }>('billReceiptIssue', { bill_id: b.id, channel: ch })
      setBill(x.bill)
      if (ch === 'print') ok('Receipt printed')
      else if (x.wa_url) setWa({ url: x.wa_url, title: 'Send receipt on WhatsApp' })
      else setMsg({ ok: false, text: 'This client has no phone number.' })
    } catch (e) {
      fail(e)
    }
  }
  const invoice = async () => {
    setBusy(true)
    setFinishErr(null)
    const d = await post('invoiceCreate', { bill_id: bill.id }, 'Invoice created')
    if (!d) setFinishErr({ bill: bill.id, msg: 'The invoice could not be made.' })
    setBusy(false)
  }
  const postPay = async () => {
    setBusy(true)
    const d = await post<{ bill: Bill; wa_url?: string }>('paymentPost', { bill_id: bill.id }, 'Payment posted')
    if (d?.wa_url) setWa({ url: d.wa_url, title: 'Send receipt on WhatsApp' })
    setBusy(false)
  }

  // Every payment, full or part, goes straight on: the first one makes the invoice (validated and sent to ZRA), a later one on an invoice ZRA has not accepted sends it
  // again, then each payment is posted to the bank, and when the bill is fully paid the receipt is printed once (payeach_v1 / zrapay_v1 of the live app).
  const autoDone = useRef<Record<string, boolean>>({})
  const finish = async (start: Bill) => {
    let b = start
    setBusy(true)
    try {
      const fresh = !b.facture_id
      if (!b.facture_id) {
        b = (await salonPost<{ bill: Bill }>('invoiceCreate', { bill_id: b.id })).bill
        setBill(b)
      }
      if (!fresh && b.facture_id && (!b.fiscal || b.fiscal.state !== 'ACCEPTED') && b.tenders.some((t) => t.state === 'ALLOCATED')) {
        try {
          await salonPost('invoiceZraResend', { id: b.facture_id })
          ok('Invoice sent to ZRA again · accepted')
        } catch (e) {
          setMsg({ ok: false, text: `ZRA has not accepted the invoice yet: ${errText(e)}` })
        }
        b = (await salonGet<{ bill: Bill }>('billGet', { id: b.id })).bill
        setBill(b)
      }
      if (b.facture_id && b.tenders.some((t) => t.state === 'ALLOCATED')) {
        const pr = await salonPost<{ bill: Bill; wa_url?: string }>('paymentPost', { bill_id: b.id })
        b = pr.bill
        setBill(b)
        if (pr.wa_url) setWa({ url: pr.wa_url, title: 'Send receipt on WhatsApp' })
      }
      if (b.balance <= 0.001 && !b.receipt_at) {
        await issueReceipt('print', b)
        ok('Invoice paid · receipt printing')
      } else if (b.balance > 0.001) ok(`Part payment recorded on invoice · K${money(b.balance)} still to pay`)
    } catch (e) {
      setFinishErr({ bill: b.id, msg: errText(e) })
      setMsg({ ok: false, text: `Payment taken, but the invoice could not be finished: ${errText(e)}` })
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (!bill.finance_writes || !bill.tenders.length) return
    if (['VOID', 'REFUNDED'].includes(bill.state)) return
    const live = bill.tenders.filter((t) => t.state !== 'VOID')
    if (!live.length) return
    const unposted = live.some((t) => t.state === 'ALLOCATED')
    const full = bill.balance <= 0.001
    if (bill.facture_id && !unposted && (!full || bill.receipt_at)) return
    const key = `${bill.id}:${live.length}:${full ? 'f' : 'p'}`
    if (autoDone.current[key]) return
    autoDone.current[key] = true
    void finish(bill)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill.id, bill.balance, bill.tenders.length])

  const rows = groupRows(bill)
  const showPay = bill.state !== 'PAID' && bill.balance > 0
  const gp = bill.group_pay
  const awayToday = (s: StaffRow) => (s.away ?? []).includes(todayStr())

  return (
    <Panel flat>
      <div className="space-y-4 p-4">
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
            {msg.text}
          </p>
        )}
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-text!">{bill.client_name || 'Walk-in'}</h2>
            <span className="text-sm text-text-muted">
              Bill {billNo(bill.id)} · {bill.state === 'OPEN' ? 'open' : bill.state.toLowerCase()}
            </span>
          </div>
          <FiscalBadge f={bill.fiscal} />
        </header>

        {!bill.soc_id && !bill.facture_id && (
          <div role="note" className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-hover px-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <b>Walk-in, not linked to a client.</b>
              <span className="block text-text-muted">The invoice will go to the default <b>Walk-in Customer</b>. To invoice in the client's name (with TPIN), link them:</span>
            </div>
            <div className="w-64">
              <ClientPick
                value={null}
                placeholder="Link to a client…"
                onPick={(c: PickedClient | null) => {
                  if (c) void post('billSetClient', { bill_id: bill.id, soc_id: c.id }, `Bill linked to ${c.name}`)
                }}
              />
            </div>
          </div>
        )}

        {gp && (
          <GroupPayBox
            bill={bill}
            busy={busy}
            onOpen={async (leadId) => {
              setMsg(null)
              try {
                const d = await salonGet<{ bill: Bill }>('billGet', { id: leadId })
                setBill(d.bill)
              } catch (e) {
                fail(e)
              }
            }}
            onSplit={async () => {
              if (!window.confirm('Go back to a separate bill for each person?')) return
              setBusy(true)
              await post('billGroupSplit', { bill_id: bill.id }, 'Separate bills again')
              setBusy(false)
            }}
            onGroup={async (soc) => {
              setBusy(true)
              const d = await post<{ bill: Bill; added: string[]; apart: string[] }>('billGroupOpen', { appointment_id: bill.appointment_id ?? 0, payer_soc_id: soc || '' })
              if (d) ok(`One bill for ${d.added.length + 1} people${d.apart.length ? ` · ${d.apart.join(', ')} pay separately` : ''}`)
              setBusy(false)
              return !!d
            }}
          />
        )}

        <section aria-label="Items" className="space-y-2">
          <ul role="list" className="divide-y divide-border rounded-lg border border-border">
            {bill.lines.length ? (
              rows.map((l) =>
                'head' in l ? (
                  <li key={`h${l.head}`} className="bg-surface-hover px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-text-muted">
                    {l.head}
                  </li>
                ) : (
                  <li key={l.id} className="flex items-start gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <b className="text-sm">{l.label}</b>
                      {l.kind === 'product' && <span className="ml-2"><Tag>Retail</Tag></span>}
                      {l.qty > 1 && <span className="ml-2 text-sm text-text-muted">× {l.qty}</span>}
                      {l.kind === 'service' && !String(l.label).startsWith('Package: ') &&
                        (editable ? (
                          <div className="mt-1 flex items-center gap-2 text-xs text-text-muted">
                            <span>Done by</span>
                            <select aria-label={`Who did ${l.label}`} className={`${SALON_INPUT} h-8 w-48 ${l.staff_id ? '' : 'border-warning-fg'}`} value={l.staff_id ? String(l.staff_id) : ''} onChange={(e) => void setLineStaff(l, e.target.value)}>
                              <option value="">Choose staff…</option>
                              {staff
                                .filter((s) => !awayToday(s) || s.id === l.staff_id)
                                .map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                    {awayToday(s) ? ' (away)' : ''}
                                  </option>
                                ))}
                            </select>
                          </div>
                        ) : (
                          <div className="mt-1 text-xs text-text-muted">{staff.find((s) => s.id === l.staff_id)?.name ?? 'No staff recorded'}</div>
                        ))}
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{money(l.price * l.qty)}</span>
                    {editable && l.kind !== 'grp' && (bill.state === 'OPEN' || can('refund.process')) && (
                      <button type="button" aria-label={`Remove ${l.label}`} title="Remove" className="grid h-7 w-7 place-items-center rounded-lg text-text-muted hover:bg-surface-hover" onClick={() => removeLine(l.id)}>
                        <X size={14} />
                      </button>
                    )}
                  </li>
                ),
              )
            ) : (
              <li className="px-3 py-3 text-sm text-text-muted">No items on this bill.</li>
            )}
          </ul>
          {editable && (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <SearchPick
                  label={retail?.label ?? null}
                  placeholder="Add a retail product (hair, oil, wigs…)"
                  searchPh="Search products…"
                  action="catalogSearch"
                  params={{ limit: 40, type: 'product' }}
                  clearable
                  toOptions={(d) => ((d.products as Array<{ id: number; label: string; price?: number }>) ?? []).map((p) => ({ id: p.id, label: p.label, sub: `K${money(p.price)}`, raw: p as unknown as Record<string, unknown> }))}
                  onPick={(o) => setRetail(o ? { id: o.id, label: o.label } : null)}
                />
              </div>
              <button type="button" className={SALON_BTN} disabled={!retail} onClick={() => void addRetail()}>
                <Plus size={14} /> Add item
              </button>
            </div>
          )}
        </section>

        {editable && can('discount.approve') && (
          <section aria-label="Discount" className="flex flex-wrap items-end gap-3">
            <Field label="Discount (K)">
              <input type="number" min="0" step="0.01" inputMode="decimal" className={`${SALON_INPUT} w-32`} value={adj.discount} onChange={(e) => setAdj({ ...adj, discount: e.target.value })} />
            </Field>
            <Field label="Reason">
              <input className={`${SALON_INPUT} w-56`} placeholder="optional" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} />
            </Field>
            <button type="button" className={SALON_BTN} onClick={() => void saveDiscount()}>
              Apply
            </button>
          </section>
        )}

        <section aria-label="Totals" className="rounded-lg border border-border px-3 py-2">
          <Sum label="Subtotal" val={money(bill.subtotal != null ? bill.subtotal : bill.total)} />
          {bill.group && bill.group.amount > 0 && <Sum label={`${bill.group.label} · ${bill.group.pct}% off ${bill.group.scope_label}`} val={`− ${money(bill.group.amount)}`} />}
          {bill.discount > 0 && <Sum label={`Discount${bill.discount_reason ? ` · ${bill.discount_reason}` : ''}`} val={`− ${money(bill.discount)}`} />}
          <Sum label="Total" val={`K${money(bill.total)}`} cls="total" />
          {bill.tenders.length > 0 && (
            <ul role="list" className="my-1 divide-y divide-border border-y border-border">
              {bill.tenders.map((t) => (
                <li key={t.id} className="flex items-center gap-2 py-1.5 text-sm">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: PAY_COLOR[t.method] || '#888' }} />
                  <span className="flex-1">{PAY_NAME[t.method] || t.method}</span>
                  <span className="tabular-nums">{money(t.amount)}</span>
                  <span className="w-36 text-right text-xs text-text-muted">{t.state === 'POSTED' ? 'in bank' : bill.facture_id ? 'not in the bank yet' : 'waiting for invoice'}</span>
                </li>
              ))}
            </ul>
          )}
          <Sum label="Paid" val={money(bill.allocated)} />
          <Sum label={bill.balance <= 0.001 ? 'Fully paid' : 'Balance to pay'} val={`K${money(Math.max(0, bill.balance))}`} cls={`balance ${bill.balance <= 0.001 ? 'ok' : 'due'}`} />
          {bill.refunded > 0 && <Sum label="Refunded" val={`− ${money(bill.refunded)}`} cls="bad" />}
        </section>

        {showPay && (
          <section aria-label="Take payment" className="space-y-2">
            <h3 className="text-sm font-bold text-text!">Take payment</h3>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Tender">
                <select className={`${SALON_INPUT} w-40`} value={tender.method} onChange={(e) => setTender({ ...tender, method: e.target.value })}>
                  <option value="cash">Cash</option>
                  <option value="airtel">Airtel Money</option>
                  <option value="mtn">MTN MoMo</option>
                  <option value="card">Card</option>
                </select>
              </Field>
              <Field label="Amount">
                <span className="flex items-center gap-2">
                  <input type="number" min="0" step="0.01" inputMode="decimal" className={`${SALON_INPUT} w-36`} placeholder={money(bill.balance)} value={tender.amount} onChange={(e) => setTender({ ...tender, amount: e.target.value })} />
                  <button type="button" className={SALON_BTN} title="Fill the full balance" onClick={() => setTender({ ...tender, amount: String(bill.balance) })}>
                    Exact
                  </button>
                </span>
              </Field>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={busy || drawerClosed || bankBlocked(tender.method)} title={drawerClosed ? NO_DRAWER : bankBlocked(tender.method) ? 'Choose the bank account for this payment first' : ''} onClick={() => void addTender()}>
                <Check size={14} /> Add payment
              </button>
            </div>
            {bankBox(tender.method)}
            {lenco?.enabled && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Mobile money prompt (Lenco)">
                    <input inputMode="tel" className={`${SALON_INPUT} w-44`} placeholder="09…" value={lc.phone} onChange={(e) => setLc({ ...lc, phone: e.target.value })} />
                  </Field>
                  <Field label="Operator">
                    <select className={`${SALON_INPUT} w-32`} value={lc.operator} onChange={(e) => setLc({ ...lc, operator: e.target.value })}>
                      {(lenco.operators ?? []).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button type="button" className={SALON_BTN} disabled={busy || !!lc.ref || drawerClosed || bankBlocked(lc.operator)} title={drawerClosed ? NO_DRAWER : ''} onClick={() => void startLenco()}>
                    {lc.ref ? 'Waiting…' : 'Send prompt'}
                  </button>
                  {lenco.card && (
                    <button type="button" className={SALON_BTN} disabled title="The Lenco card form is not wired yet">
                      <CreditCard size={14} /> Card form
                    </button>
                  )}
                </div>
                {lc.status && <p role="status" className="rounded-lg bg-surface-hover px-3 py-2 text-sm">{lc.status}</p>}
                {lc.operator !== tender.method && bankBox(lc.operator)}
              </div>
            )}
          </section>
        )}

        {bill.tenders.length > 0 && bill.balance <= 0.001 && (bill.facture_id || !bill.finance_writes) && (
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${bill.receipt_at ? 'bg-success-bg text-success-fg' : 'bg-warning-bg text-warning-fg'}`}>
            <span className="flex items-center gap-2">
              {bill.receipt_at ? <Check size={15} /> : <AlertTriangle size={15} />}
              {bill.receipt_at ? `Receipt issued (${bill.receipt_channel === 'whatsapp' ? 'WhatsApp' : 'printed'})` : <span><b>Give the receipt.</b> No receipt = no sale.</span>}
            </span>
            <span className="flex gap-2">
              <button type="button" className={bill.receipt_at ? SALON_BTN : SALON_BTN_PRIMARY} onClick={() => void issueReceipt('print')}>
                <Printer size={14} /> Print
              </button>
              <button type="button" className={SALON_BTN} disabled={!bill.soc_id} title={bill.soc_id ? 'Send to the client on WhatsApp' : 'Walk-in: no phone on file — print instead'} onClick={() => void issueReceipt('whatsapp')}>
                <MessageCircle size={14} /> WhatsApp
              </button>
            </span>
          </div>
        )}

        {!busy && !bill.facture_id && bill.tenders.some((t) => t.state !== 'VOID') && !['PAID', 'VOID', 'REFUNDED'].includes(bill.state) && (
          <div role="alert" className="flex items-start gap-2 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <div>
              <b>{bill.balance <= 0.001 ? 'Paid · invoice pending' : `Part paid · K${money(bill.balance)} left`}</b>
              <span className="block">{finishErr && finishErr.bill === bill.id ? finishErr.msg : 'Press Create invoice to send it to ZRA.'}</span>
            </div>
          </div>
        )}
        {!bill.facture_id && bill.inv_date && bill.inv_date.days_back > 0 && (
          <div role="note" className="flex items-start gap-2 rounded-lg bg-surface-hover px-3 py-2 text-sm">
            <Calendar size={15} className="mt-0.5 shrink-0" />
            <span>
              {bill.inv_date.back ? (
                <>The invoice will be dated <b>{fmtD(bill.inv_date.date)}</b>, the day of the visit ({bill.inv_date.days_back} day{bill.inv_date.days_back === 1 ? '' : 's'} back; up to {bill.inv_date.allowed} allowed in Company setup).</>
              ) : bill.inv_date.why === 'too_old' ? (
                <>The visit was on {fmtD(bill.inv_date.service_date)}, {bill.inv_date.days_back} days back - more than the {bill.inv_date.allowed} day{bill.inv_date.allowed === 1 ? '' : 's'} allowed in Company setup, so the invoice will be dated <b>today</b>.</>
              ) : (
                <>The visit was on {fmtD(bill.inv_date.service_date)}. Back-dating is off (Company setup &gt; Invoice back date is empty), so the invoice will be dated <b>today</b>.</>
              )}
            </span>
          </div>
        )}

        <footer className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
          {bill.facture_id ? (
            <button type="button" title="View the invoice" className="inline-flex items-center gap-1 rounded-full bg-success-bg px-3 py-1.5 text-sm font-medium text-success-fg" onClick={() => inv.setViewId(bill.facture_id ?? null)}>
              <Check size={14} /> Invoice #{bill.facture_id} · View
            </button>
          ) : bill.state === 'PAID' && +bill.total <= 0.004 ? (
            <Tag tone="ok"><Check size={13} />Closed · nothing to pay</Tag>
          ) : (
            <button type="button" className={SALON_BTN} disabled={busy} onClick={() => void invoice()}>
              Create invoice{bill.finance_writes ? '' : ' (finance off)'}
            </button>
          )}
          {bill.facture_id && bill.state !== 'PAID' && bill.allocated > 0 && (
            <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void postPay()}>
              Post payment
            </button>
          )}
          {bill.state === 'REFUNDED' && <Tag tone="bad">Refunded</Tag>}
        </footer>
        {!bill.finance_writes && !bill.facture_id && <p className="text-xs text-text-muted">Invoicing and ZRA are off (Settings &gt; Invoices from Checkout): payments here are recorded in the salon only.</p>}
        {(bill.discount > 0 || (bill.group && bill.group.amount > 0)) && !bill.facture_id && bill.finance_writes && (
          <p className="text-xs text-text-muted">
            {bill.group && bill.group.amount > 0 ? `The ${bill.group.label} discount goes only on the ${bill.group.scope_label} lines. ` : ''}The discount goes on the invoice as a discount on each line, and ZRA gets the full price, the discount and the tax on the lower amount.
          </p>
        )}
      </div>
      <InvoiceViewModal a={inv} />
      {wa && <WaPrompt url={wa.url} title={wa.title} onClose={() => setWa(null)} />}
    </Panel>
  )
}

// A group booking paid as one bill: one invoice, one ZRA receipt, one payment (grpbill_v1 of the live app).
function GroupPayBox({ bill, busy, onOpen, onSplit, onGroup }: { bill: Bill; busy: boolean; onOpen: (leadId: number) => void | Promise<void>; onSplit: () => void | Promise<void>; onGroup: (soc: number) => Promise<boolean> }) {
  const g = bill.group_pay as GroupPay
  const [open, setOpen] = useState(false)
  const [payer, setPayer] = useState('')
  const [other, setOther] = useState<PickedClient | null>(null)
  const [err, setErr] = useState('')
  if (g.role === 'member')
    return (
      <div role="note" className="flex items-center gap-2 rounded-lg bg-surface-hover px-3 py-2 text-sm">
        <Users size={15} />
        <span>
          Paid on the group bill {billNo(g.lead_bill_id ?? 0)}
          {g.lead_name ? ` (${g.lead_name})` : ''}.{' '}
          <button type="button" className="font-medium text-brand hover:underline" onClick={() => void onOpen(g.lead_bill_id ?? 0)}>
            Open the group bill
          </button>
        </span>
      </div>
    )
  if (g.role === 'lead')
    return (
      <div role="note" className="flex items-center gap-2 rounded-lg bg-surface-hover px-3 py-2 text-sm">
        <Users size={15} />
        <span>
          <b>Group bill</b> - one invoice for {g.members.length + 1} people: this visit and {g.members.map((m) => m.name).join(', ')}.{bill.group ? ` ${bill.group.label} ${bill.group.pct}% applies to everyone.` : ''}
          {!bill.facture_id && bill.state === 'OPEN' && !bill.tenders.length && (
            <>
              {' '}
              <button type="button" className="font-medium text-brand hover:underline" disabled={busy} onClick={() => void onSplit()}>
                Separate bills
              </button>
            </>
          )}
        </span>
      </div>
    )
  const can = g.others.filter((o) => !o.paid_apart)
  const apart = g.others.filter((o) => o.paid_apart)
  if (!can.length || bill.facture_id || bill.state !== 'OPEN' || bill.tenders.length) return null
  const go = async () => {
    const soc = payer === 'other' ? (other ? other.id : 0) : parseInt(payer, 10) || 0
    if (payer === 'other' && !soc) return setErr('Choose who pays.')
    setErr('')
    if (await onGroup(soc)) setOpen(false)
  }
  return (
    <div role="region" aria-label="Group booking" className="rounded-lg border border-border px-3 py-2 text-sm">
      {!open ? (
        <div className="flex flex-wrap items-center gap-2">
          <Users size={15} />
          <span>Part of a group booking with {g.others.map((o) => o.name).join(', ')}.</span>
          <button type="button" className={SALON_BTN} onClick={() => setOpen(true)}>
            Pay for the whole group (one invoice)
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <b>One invoice for the group</b>
          <p className="text-text-muted">
            {can.map((o) => `${o.name} (K${money(o.total)})`).join(', ')} go on this bill.
            {apart.length ? ` ${apart.map((o) => o.name).join(', ')} ${apart.length === 1 ? 'has' : 'have'} already paid separately.` : ''}
          </p>
          <Field label="Invoice in the name of">
            <select aria-label="Who pays" className={`${SALON_INPUT} w-72`} value={payer} onChange={(e) => setPayer(e.target.value)}>
              <option value="">This person ({bill.client_name || 'walk-in'})</option>
              {g.others.filter((o) => o.soc_id).map((o) => (
                <option key={o.soc_id} value={String(o.soc_id)}>
                  {o.name}
                </option>
              ))}
              <option value="other">Someone else…</option>
            </select>
          </Field>
          {payer === 'other' && <ClientPick value={other} onPick={setOther} placeholder="Choose the client who pays" />}
          <p className="text-xs text-text-muted">Discount: the customer group of the person the invoice is in the name of applies to everyone's services. For a group deal, use Discount on the bill. For each person's own customer group discount, keep separate bills.</p>
          {err && <p role="alert" className="text-danger-fg">{err}</p>}
          <div className="flex gap-2">
            <button type="button" className={SALON_BTN} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void go()}>
              {busy ? 'Adding…' : 'Put everyone on this bill'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
