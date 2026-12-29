import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Download, Eye, Printer, RefreshCw } from 'lucide-react'
import { resolveBackendUrl } from '../../../api/backends'
import { salonGet, salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { printReceipt, billNo, type SalonReceipt } from '../receiptPrint'
import { CreditNoteModal, creditNoteNote } from './SalonCreditNoteForm'
import { useSalonRight } from './SalonPickers'
import { SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, TD, TDR, TH, THR, Tag, fmtD, money, qtyFmt } from './SalonUi'

// The buttons at the end of an invoice / credit note row (classic Invoices and Credit notes): View, PDF (invoicePdf) and, when ZRA did not accept it, Send to ZRA
// (invoiceZraResend). View opens invoiceView: client, dates, amounts, lines, ZRA receipt. Not built here: Receipt reprint, making a credit note from an invoice,
// validating a draft credit note and paying a credit note back (the live View window has them).
export interface InvoiceRowLike {
  id: number
  ref: string
  status: string
  zra: string
}
interface InvoiceViewData {
  invoice: { id: number; ref: string; type: string; date?: string | null; due_date?: string | null; created_by?: string | null; status: string; bill_id?: number | null; source_ref?: string; ref_client?: string; note?: string; total_ht: number; vat: number; total: number; paid: number; credits: number; balance: number; client: { name: string; tpin?: string | null; phone?: string | null; email?: string | null; address?: string | null } }
  lines: Array<{ id: number; label: string; ref?: string; note?: string; qty: number; unit_ht?: number | null; unit_ttc: number; vat_rate?: number; vat_code?: string; discount?: number; total: number }>
  payments: Array<{ id?: number; date?: string; method?: string; bank?: string; ref?: string; number?: string; amount: number }>
  credit_notes?: Array<{ id: number; ref: string; total: number; draft?: boolean; zra?: string }>
  refund?: { due: number; left: number; why?: string; payment_type?: string; bank_account?: number | null; payment_types: Array<{ code: string; label: string }>; bank_accounts: Array<{ id: number; label: string; cash?: boolean }> } | null
  zra: { state: string; message?: string; hint?: string; receipt_no?: string; sdc_id?: string; mrc_no?: string; datetime?: string; internal_data?: string; signature?: string; qr_url?: string }
  currency: string
}

export function useInvoiceActions() {
  const qc = useQueryClient()
  const [pdfBusy, setPdfBusy] = useState<number | null>(null)
  const [zraBusy, setZraBusy] = useState<number | null>(null)
  const [viewId, setViewId] = useState<number | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const openPdf = async (r: InvoiceRowLike) => {
    // Open the tab at once (keeps pop-up blockers quiet), then point it at the PDF.
    const w = window.open('', '_blank')
    setPdfBusy(r.id)
    setNote(null)
    try {
      const x = await salonGet<{ url: string; generated?: boolean }>('invoicePdf', { id: r.id })
      const u = resolveBackendUrl(x.url)
      if (w) w.location.href = u
      else window.location.href = u
      if (x.generated) setNote({ ok: true, text: `PDF generated for ${r.ref}` })
    } catch (e) {
      w?.close()
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not open the PDF.' })
    } finally {
      setPdfBusy(null)
    }
  }
  const resend = async (r: InvoiceRowLike) => {
    setZraBusy(r.id)
    setNote(null)
    try {
      await salonPost('invoiceZraResend', { id: r.id })
      setNote({ ok: true, text: `${r.ref} accepted by ZRA` })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'ZRA did not accept it.' })
    } finally {
      setZraBusy(null)
      void qc.invalidateQueries({ queryKey: ['salon'] })
    }
  }
  return { pdfBusy, zraBusy, viewId, setViewId, note, setNote, openPdf, resend }
}
export type InvoiceActions = ReturnType<typeof useInvoiceActions>

export const InvoiceNote = ({ a }: { a: InvoiceActions }) =>
  a.note ? (
    <p role={a.note.ok ? 'status' : 'alert'} className={`mb-3 rounded-lg px-3 py-2 text-sm ${a.note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
      {a.note.text}
    </p>
  ) : null

// "Send to ZRA" under the ZRA tag of a row.
export function SendToZra({ r, a }: { r: InvoiceRowLike; a: InvoiceActions }) {
  if (r.zra !== 'failed' || r.status === 'draft') return null
  return (
    <div className="mt-1">
      <button type="button" className={SALON_BTN} disabled={a.zraBusy === r.id} aria-label={`Send ${r.ref} to ZRA again`} onClick={() => void a.resend(r)}>
        <RefreshCw size={13} /> {a.zraBusy === r.id ? 'Sending…' : 'Send to ZRA'}
      </button>
    </div>
  )
}

// View + PDF at the end of a row.
export function RowButtons({ r, a, openDraft }: { r: InvoiceRowLike; a: InvoiceActions; openDraft?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <button type="button" className={SALON_BTN} aria-label={`View ${r.ref}`} onClick={() => a.setViewId(r.id)}>
        <Eye size={13} /> {r.status === 'draft' && openDraft ? 'Open' : 'View'}
      </button>
      {r.status === 'draft' ? (
        <span className="text-xs text-text-muted" title="This invoice is still a draft">
          Draft
        </span>
      ) : (
        <button type="button" className={SALON_BTN} disabled={a.pdfBusy === r.id} aria-label={`Open PDF of ${r.ref}`} onClick={() => void a.openPdf(r)}>
          <Download size={13} /> {a.pdfBusy === r.id ? 'Preparing…' : 'PDF'}
        </button>
      )}
    </span>
  )
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-xs text-text-muted">{label}</dt>
    <dd className="text-sm font-medium">{children}</dd>
  </div>
)


const INV_STATUS: Record<string, [string, 'ok' | 'warn' | 'muted']> = { draft: ['Draft', 'muted'], unpaid: ['Unpaid', 'warn'], partial: ['Part paid', 'warn'], paid: ['Paid', 'ok'], abandoned: ['Abandoned', 'muted'] }
const CN_STATUS_VIEW: Record<string, [string, 'ok' | 'warn' | 'muted']> = { draft: ['Draft', 'muted'], unpaid: ['Open', 'warn'], partial: ['Part settled', 'warn'], paid: ['Settled', 'ok'] }
const vatLabel = (l: { vat_rate?: number; vat_code?: string }) => `${(+(l.vat_rate ?? 0) || 0).toFixed(2)}%${l.vat_code ? ` (${l.vat_code})` : ''}`
const Rcpt = ({ label, val, mono }: { label: string; val?: string; mono?: boolean }) => (val ? <Fact label={label}><span className={mono ? 'font-mono text-xs' : ''}>{val}</span></Fact> : null)

// The invoice / credit note window of Invoices, Credit notes and Checkout: items, payments, ZRA receipt and, as the live window has them, Receipt (reprint),
// Credit note (from a validated invoice), Validate and send to ZRA (a draft credit note) and Pay back (money owed on a credit note).
export function InvoiceViewModal({ a }: { a: InvoiceActions }) {
  const id = a.viewId
  const qc = useQueryClient()
  const can = useSalonRight()
  const q = useSalonQuery<InvoiceViewData>('invoiceView', { id: id ?? 0 }, id != null)
  const [cnOpen, setCnOpen] = useState(false)
  const [cnAsk, setCnAsk] = useState(false)
  const [cnBusy, setCnBusy] = useState(false)
  const [rf, setRf] = useState<{ payment_type: string; bank_account: string } | null>(null)
  const [rfAsk, setRfAsk] = useState(false)
  const [rfBusy, setRfBusy] = useState(false)
  const [rfErr, setRfErr] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  if (id == null) return null
  const d = q.data
  const v = d?.invoice
  const credit = v?.type === 'credit'
  const z = d?.zra
  const row: InvoiceRowLike = { id, ref: v?.ref ?? '', status: v?.status ?? '', zra: z?.state ?? '' }
  const canCn = can('creditnote.create') && can('ecuenta.invoice.create')
  const refresh = () => void qc.invalidateQueries({ queryKey: ['salon'] })
  const rfAcc = rf && d?.refund ? d.refund.bank_accounts.find((x) => String(x.id) === rf.bank_account) : undefined
  const rfCash = !!rfAcc && !!rfAcc.cash && !!rf?.payment_type && rf.payment_type !== '01'
  const reprint = async () => {
    if (!v?.bill_id) return
    setMsg(null)
    try {
      const r = await salonGet<{ receipt: SalonReceipt }>('billReceipt', { bill_id: v.bill_id })
      if (!printReceipt(r.receipt)) return
      await salonPost('billReceiptIssue', { bill_id: v.bill_id, channel: 'print' })
      setMsg({ ok: true, text: 'Receipt printed' })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not print.' })
    }
  }
  const validate = async () => {
    setCnAsk(false)
    setCnBusy(true)
    setMsg(null)
    try {
      const r = await salonPost<Parameters<typeof creditNoteNote>[0]>('creditNoteValidate', { id })
      setMsg(creditNoteNote({ ...r, total: undefined }))
      refresh()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not validate.' })
    } finally {
      setCnBusy(false)
    }
  }
  const payBack = async () => {
    if (!rf) return
    setRfAsk(false)
    setRfErr('')
    setRfBusy(true)
    try {
      const r = await salonPost<{ amount?: number; bank?: string; ref?: string; note?: string; none?: boolean; error?: boolean; skipped?: string }>('creditNoteRefund', { id, payment_type: rf.payment_type, bank_account: rf.bank_account })
      setMsg(creditNoteNote({ refund: r }, { refundOnly: true }))
      setRf(null)
      refresh()
    } catch (e) {
      setRfErr(e instanceof Error ? e.message : 'Could not pay back.')
    } finally {
      setRfBusy(false)
    }
  }
  const stTag = v ? (credit ? CN_STATUS_VIEW[v.status] : INV_STATUS[v.status]) ?? [v.status, 'muted' as const] : null
  return (
    <>
      <SalonModal
        wide
        title={v ? `${credit ? 'Credit note' : 'Invoice'} ${v.ref}` : 'Invoice'}
        onClose={() => a.setViewId(null)}
        footer={
          cnAsk && v ? (
            <>
              <span className="mr-auto self-center text-sm">Validate {v.ref} and send it to ZRA? It cannot be undone.</span>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={cnBusy} onClick={() => void validate()}>
                Yes, send it
              </button>
              <button type="button" className={SALON_BTN} onClick={() => setCnAsk(false)}>
                Not yet
              </button>
            </>
          ) : (
            <>
              {v?.bill_id ? (
                <button type="button" className={SALON_BTN} onClick={() => void reprint()}>
                  <Printer size={14} /> Receipt
                </button>
              ) : null}
              {v && canCn && !credit && ['paid', 'unpaid', 'partial'].includes(v.status) && (
                <button type="button" className={SALON_BTN} onClick={() => setCnOpen(true)}>
                  <RefreshCw size={14} /> Credit note
                </button>
              )}
              {v && canCn && credit && v.status === 'draft' && (
                <button type="button" className={SALON_BTN} disabled={cnBusy} onClick={() => setCnAsk(true)}>
                  <Check size={14} /> {cnBusy ? 'Sending…' : 'Validate and send to ZRA'}
                </button>
              )}
              {v && canCn && credit && d?.refund && d.refund.due > 0.004 && !rf && (
                <button type="button" className={SALON_BTN} onClick={() => { setRfErr(''); setRf({ payment_type: d.refund?.payment_type || '', bank_account: d.refund?.bank_account ? String(d.refund.bank_account) : '' }) }}>
                  <RefreshCw size={14} /> Pay back K{money(d.refund.due)}
                </button>
              )}
              {v && z?.state === 'failed' && v.status !== 'draft' && (
                <button type="button" className={SALON_BTN} disabled={a.zraBusy === id} onClick={() => void a.resend(row)}>
                  <RefreshCw size={14} /> {a.zraBusy === id ? 'Sending…' : 'Send to ZRA'}
                </button>
              )}
              {v && v.status !== 'draft' && (
                <button type="button" className={SALON_BTN} disabled={a.pdfBusy === id} onClick={() => void a.openPdf(row)}>
                  <Download size={14} /> {a.pdfBusy === id ? 'Preparing…' : 'PDF'}
                </button>
              )}
              <button type="button" className={SALON_BTN_PRIMARY} onClick={() => a.setViewId(null)}>
                Close
              </button>
            </>
          )
        }
      >
        {q.isError ? (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {q.error instanceof Error ? q.error.message : 'Could not load.'}
          </p>
        ) : !d || !v || !z ? (
          <p className="py-6 text-center text-sm text-text-muted">Loading…</p>
        ) : (
          <div className="space-y-4">
            {msg && (
              <p role={msg.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
                {msg.text}
              </p>
            )}
            <div className="flex flex-wrap justify-between gap-4">
              <div>
                <div className="mb-1 flex flex-wrap gap-1">
                  {stTag && <Tag tone={stTag[1]}>{stTag[0]}</Tag>}
                  {credit && <Tag>{`Credit note${v.source_ref ? ` for ${v.source_ref}` : ''}`}</Tag>}
                  {z.state === 'ok' ? <Tag tone="ok"><Check size={11} />ZRA</Tag> : z.state === 'failed' ? <Tag tone="bad" title={z.message || 'ZRA rejected'}>ZRA failed</Tag> : null}
                </div>
                <b className="block text-base">{v.client.name}</b>
                {v.client.tpin && <span className="font-mono text-xs text-text-muted">TPIN {v.client.tpin}</span>}
                {[v.client.phone, v.client.email, v.client.address].filter(Boolean).length > 0 && <div className="text-sm text-text-muted">{[v.client.phone, v.client.email, v.client.address].filter(Boolean).join(' · ')}</div>}
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-1">
                <Fact label="Invoice date">{v.date ? fmtD(v.date) : '—'}</Fact>
                {v.due_date && v.due_date !== v.date && <Fact label="Due">{fmtD(v.due_date)}</Fact>}
                {v.bill_id ? <Fact label="Salon bill">{billNo(v.bill_id)}</Fact> : null}
                {v.ref_client ? <Fact label="Client ref.">{v.ref_client}</Fact> : null}
                {v.created_by ? <Fact label="Made by">{v.created_by}</Fact> : null}
              </dl>
            </div>
            <div role="group" aria-label="Amounts" className="grid gap-3 sm:grid-cols-3">
              {(credit
                ? [['Credit note total', Math.abs(v.total)], ['Refunded / used', Math.abs(v.paid + v.credits)], [v.status === 'draft' ? 'Not sent yet' : 'Still owed to the client', Math.abs(v.balance)]]
                : [['Total', v.total], [`Paid${v.credits > 0.004 ? ' + credits' : ''}`, v.paid + v.credits], ['Balance', v.balance]]
              ).map(([l, n]) => (
                <div key={String(l)} className="rounded-xl border border-border px-4 py-3">
                  <span className="block text-xs text-text-muted">{l}</span>
                  <b className="text-lg">K{money(Number(n))}</b>
                </div>
              ))}
            </div>
            {credit && d.refund && d.refund.left > 0.004 && d.refund.due <= 0.004 && d.refund.why && v.status !== 'draft' && <p className="text-sm text-text-muted">{d.refund.why}</p>}
            {rf && d.refund && (
              <div role="group" aria-labelledby="cn-rf-h" className="space-y-3 rounded-xl border border-border px-4 py-3">
                <b id="cn-rf-h">
                  Pay K{money(d.refund.due)} back to {v.client.name}
                </b>
                {d.refund.why && <span className="block text-sm text-text-muted">{d.refund.why}</span>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
                    Payment type *
                    <select className={SALON_INPUT} value={rf.payment_type} onChange={(e) => { setRf({ ...rf, payment_type: e.target.value }); setRfAsk(false) }}>
                      <option value="">Select a payment type</option>
                      {d.refund.payment_types.map((x) => (
                        <option key={x.code} value={x.code}>
                          {x.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
                    Bank account *
                    <select className={`${SALON_INPUT} ${rfCash ? 'border-danger-fg' : ''}`} value={rf.bank_account} onChange={(e) => { setRf({ ...rf, bank_account: e.target.value }); setRfAsk(false) }}>
                      <option value="">Select a bank account</option>
                      {d.refund.bank_accounts.map((x) => (
                        <option key={x.id} value={String(x.id)}>
                          {x.label}
                          {x.cash ? ' (cash)' : ''}
                        </option>
                      ))}
                    </select>
                    {rfCash && rfAcc && <small className="font-normal text-danger-fg">"{rfAcc.label}" is a cash account and takes only Cash.</small>}
                  </label>
                </div>
                {rfErr && (
                  <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                    {rfErr}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {rfAsk ? (
                    <>
                      <span className="text-sm">
                        Pay K{money(d.refund.due)} back from {rfAcc ? rfAcc.label : ''}? One bank entry is made.
                      </span>
                      <button type="button" className={SALON_BTN_PRIMARY} disabled={rfBusy} onClick={() => void payBack()}>
                        Yes, pay it back
                      </button>
                      <button type="button" className={SALON_BTN} onClick={() => setRfAsk(false)}>
                        Not yet
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className={SALON_BTN_PRIMARY} disabled={rfBusy || !rf.payment_type || !rf.bank_account || rfCash} onClick={() => setRfAsk(true)}>
                        {rfBusy ? 'Paying back…' : `Pay back K${money(d.refund.due)}`}
                      </button>
                      <button type="button" className={SALON_BTN} onClick={() => setRf(null)}>
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            <h4 className="text-sm font-bold text-text!">Items</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Item</th>
                  <th className={THR}>Qty</th>
                  <th className={THR}>Unit price (excl. tax)</th>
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
                        {(l.ref || l.note || l.discount) && <div className="text-xs text-text-muted">{[l.ref, l.note, l.discount ? `${l.discount}% discount` : ''].filter(Boolean).join(' · ')}</div>}
                      </td>
                      <td className={TDR}>{qtyFmt(l.qty)}</td>
                      <td className={TDR}>{money(l.unit_ht ?? l.unit_ttc)}</td>
                      <td className={`${TDR} text-text-muted`}>{vatLabel(l)}</td>
                      <td className={TDR}>
                        <b>{money(l.total)}</b>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className={`${TD} text-text-muted`}>
                      No lines.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className={TD}>
                    Excl. VAT
                  </td>
                  <td className={TDR}>{money(v.total_ht)}</td>
                </tr>
                <tr>
                  <td colSpan={4} className={TD}>
                    VAT
                  </td>
                  <td className={TDR}>{money(v.vat)}</td>
                </tr>
                <tr className="font-bold">
                  <td colSpan={4} className={TD}>
                    Total ({d.currency})
                  </td>
                  <td className={TDR}>{money(v.total)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="grid gap-4 sm:grid-cols-2">
              <section aria-labelledby="iv-pay-h">
                <h4 id="iv-pay-h" className="mb-1 text-sm font-bold text-text!">
                  {credit ? 'Paid back' : 'Payments'}
                </h4>
                {d.payments.length ? (
                  <ul role="list" className="divide-y divide-border text-sm">
                    {d.payments.map((p, i) => (
                      <li key={p.id ?? i} className="flex justify-between gap-3 py-1.5">
                        <span>
                          <b>
                            {credit && p.amount < 0 ? 'Paid back · ' : ''}
                            {p.method || 'Payment'}
                          </b>
                          <span className="block text-xs text-text-muted">
                            {fmtD(String(p.date || '').slice(0, 10))}
                            {p.bank ? ` · ${p.bank}` : ''}
                            {p.ref ? ` · ${p.ref}` : p.number ? ` · ${p.number}` : ''}
                          </span>
                        </span>
                        <b className="tabular-nums">K{money(credit ? Math.abs(p.amount) : p.amount)}</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-text-muted">{v.status === 'draft' ? 'Draft - no payment yet.' : credit ? 'Nothing paid back yet.' : 'No payment recorded.'}</p>
                )}
                {v.credits > 0.004 && <p className="mt-2 text-sm text-text-muted">Credit used on this invoice: K{money(v.credits)}</p>}
                {(d.credit_notes?.length ?? 0) > 0 && (
                  <p className="mt-2 text-sm text-text-muted">
                    Credit notes: {d.credit_notes?.map((c) => `${c.ref} (K${money(Math.abs(c.total))}${c.draft ? ', draft' : c.zra === 'failed' ? ', not at ZRA' : ''})`).join(', ')}
                  </p>
                )}
              </section>
              <section aria-labelledby="iv-zra-h">
                <h4 id="iv-zra-h" className="mb-1 text-sm font-bold text-text!">
                  ZRA
                </h4>
                {z.state === 'ok' ? (
                  <>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
                      <Rcpt label="Receipt no." val={z.receipt_no} mono />
                      <Rcpt label="Date and time" val={z.datetime ? `${fmtD(z.datetime.slice(0, 10))} ${z.datetime.slice(11, 16)}` : ''} />
                      <Rcpt label="SDC ID" val={z.sdc_id} mono />
                      <Rcpt label="MRC no." val={z.mrc_no} mono />
                      <Rcpt label="Internal data" val={z.internal_data} mono />
                      <Rcpt label="Signature" val={z.signature} mono />
                    </dl>
                    {z.qr_url && (
                      <a className="mt-1 inline-block text-sm text-brand hover:underline" href={z.qr_url} target="_blank" rel="noopener noreferrer">
                        Check on the ZRA portal
                      </a>
                    )}
                  </>
                ) : z.state === 'failed' ? (
                  <p role="status" className="text-sm text-danger-fg">
                    ZRA rejected it: {z.message || 'no reason given'}.{z.hint && <b className="block">{z.hint}</b>}
                  </p>
                ) : (
                  <p className="text-sm text-text-muted">{v.status === 'draft' ? 'Not sent - the invoice is still a draft.' : 'Not sent to ZRA.'}</p>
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
      {cnOpen && (
        <CreditNoteModal
          invoiceId={id}
          onClose={() => setCnOpen(false)}
          onDone={(_r, note) => {
            setCnOpen(false)
            setMsg(note)
            refresh()
          }}
        />
      )}
    </>
  )
}
