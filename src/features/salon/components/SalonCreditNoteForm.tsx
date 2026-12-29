import { useState } from 'react'
import { Search } from 'lucide-react'
import { salonPost, SalonApiError } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { Empty, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, TD, TDR, TH, THR, fmtD, money, qtyFmt, useDebounced } from './SalonUi'

// Credit note window of the live Invoices (CreditNoteModal in app.js), the same choices as Ecuenta's "New invoice > Credit note to correct invoice":
// lines of the origin invoice (all, or chosen lines and quantities) or the remaining unpaid amount, date, payment type, bank account, reason, warehouse,
// customer ref and a private note. "Create draft" saves it; "Create and send to ZRA" validates it at once (and pays money back when a bank account is chosen).
// None of these writes was run on the live salon: a credit note is a fiscal document sent to ZRA.
interface FormLine {
  id: number
  label: string
  service?: boolean
  qty: number
  credited: number
  creditable: number
  unit_ttc: number
  discount?: number
}
interface PrevNote {
  id: number
  ref: string
  total: number
  draft?: boolean
  zra?: string
}
interface FormData {
  source: { id: number; ref: string; date: string; status: string; client: { name?: string; tpin?: string | null }; total: number; paid: number; credited: number; creditable: number; rest_unpaid: number; zra?: string; has_services?: boolean }
  lines: FormLine[]
  credit_notes: PrevNote[]
  options: { reasons: Array<{ label: string }>; payment_types: Array<{ code: string; label: string }>; bank_accounts: Array<{ id: number; label: string; cash?: boolean }>; warehouses: Array<{ id: number; label: string }> }
  defaults: { date: string; payment_type?: string; bank_account?: number | null; warehouse?: number | null; ref_client?: string }
  dates: { today: string; min: string; back_days: number }
  blocks: string[]
  refund_base?: { total: number; paid_in: number; credited: number; given_back: number } | null
}
export interface CreditNoteResult {
  ref?: string
  total?: number
  draft?: boolean
  replayed?: boolean
  zra?: string
  zra_message?: string
  warning?: string
  refund?: { none?: boolean; amount?: number; bank?: string; ref?: string; note?: string; error?: boolean; skipped?: string } | null
}

// What the live toasts say after a credit note was made or validated, as one note.
export function creditNoteNote(r: CreditNoteResult, opts: { made?: boolean; source?: string; bankLabel?: string; refundOnly?: boolean } = {}): { ok: boolean; text: string } {
  const parts: string[] = []
  let ok = true
  if (!opts.refundOnly) {
    if (r.replayed) parts.push(`Credit note ${r.ref} was already made a moment ago - nothing new was made.`)
    else if (r.draft) parts.push(`Draft credit note saved for ${opts.source} (K${money(r.total)})${opts.bankLabel ? `. It is paid back from ${opts.bankLabel} when it is sent to ZRA.` : ''}`)
    else if (r.zra === 'ok') parts.push(`Credit note ${r.ref}${r.total != null ? ` (K${money(r.total)})` : ''} sent to ZRA`)
    else {
      ok = false
      parts.push(`Credit note ${r.ref} ${opts.made ? 'was made, but' : 'is validated, but'} ZRA did not accept it${r.zra_message ? `: ${r.zra_message}` : ''}.${opts.made ? ' Open it and press Send to ZRA.' : ''}`)
    }
  }
  if (r.warning) {
    ok = false
    parts.push(r.warning)
  }
  const rf = r.refund
  if (rf && !rf.none) {
    if ((rf.amount ?? 0) > 0) parts.push(`K${money(rf.amount)} paid back from ${rf.bank} (${rf.ref})${rf.note ? `. ${rf.note}` : ''}`)
    else if (rf.error) {
      ok = false
      parts.push(`Nothing was paid back: ${rf.skipped}`)
    } else if (rf.skipped) parts.push(rf.skipped)
  }
  return { ok, text: parts.join(' · ') }
}

export function CreditNoteModal({ invoiceId, onClose, onDone }: { invoiceId: number; onClose: () => void; onDone: (r: CreditNoteResult, note: { ok: boolean; text: string }) => void }) {
  const q = useSalonQuery<FormData>('creditNoteForm', { id: invoiceId })
  const d = q.data
  type F = { withLines: boolean; withRest: boolean; qty: Record<number, string>; pick: Record<number, boolean>; date: string; payment_type: string; bank_account: string; reason: string; note_private: string; warehouse: string; ref_client: string }
  const [edit, setEdit] = useState<F | null>(null)
  const [busy, setBusy] = useState('')
  const [ask, setAsk] = useState(false)
  const [fe, setFe] = useState('')
  const [ferr, setFerr] = useState('')
  const [dAsk, setDAsk] = useState<number | null>(null)
  const lines = d?.lines ?? []
  // The form starts from the server's defaults (all creditable lines ticked) until the first edit.
  const base: F | null = d
    ? {
        withLines: true,
        withRest: false,
        qty: Object.fromEntries(lines.map((l) => [l.id, String(l.creditable)])),
        pick: Object.fromEntries(lines.map((l) => [l.id, l.creditable > 0])),
        date: d.defaults.date,
        payment_type: d.defaults.payment_type || '',
        bank_account: d.defaults.bank_account ? String(d.defaults.bank_account) : '',
        reason: '',
        note_private: '',
        warehouse: d.defaults.warehouse ? String(d.defaults.warehouse) : '',
        ref_client: d.defaults.ref_client || '',
      }
    : null
  const f = edit ?? base
  const upd = (fn: (x: F) => F) => f && setEdit(fn(f))
  const set = (k: keyof F, v: string) => {
    upd((x) => ({ ...x, [k]: v }))
    if (fe === k) {
      setFe('')
      setFerr('')
    }
  }
  const chosen = f ? lines.filter((l) => f.pick[l.id] && +f.qty[l.id] > 0) : []
  const total = !f || !d ? 0 : f.withRest ? d.source.rest_unpaid : chosen.reduce((a, l) => a + Math.min(+f.qty[l.id] || 0, l.creditable) * l.unit_ttc, 0)
  const tickLines = (on: boolean) =>
    upd((x) => {
      const pick: Record<number, boolean> = {}
      const qty = { ...x.qty }
      lines.forEach((l) => {
        pick[l.id] = on && l.creditable > 0
        if (on) qty[l.id] = String(l.creditable)
      })
      return { ...x, withLines: on, withRest: on ? false : x.withRest, pick, qty }
    })
  const tickRest = (on: boolean) => upd((x) => ({ ...x, withRest: on, withLines: on ? false : x.withLines }))
  const zraBlock = d?.blocks.find((b) => /ZRA/.test(b))
  const full = !!d && d.source.creditable <= 0.004
  const tooMuch = !!f && !f.withRest && chosen.some((l) => +f.qty[l.id] > l.creditable + 0.0005)
  const rb = d?.refund_base
  const acc = d && f ? d.options.bank_accounts.find((x) => String(x.id) === String(f.bank_account)) : undefined
  const payBack = !rb || total <= 0.004 ? 0 : Math.round(Math.max(0, Math.min(total, Math.max(0, rb.paid_in - (rb.total - rb.credited - total)) - rb.given_back)) * 100) / 100
  const cashOnly = !!acc && !!acc.cash && !!f?.payment_type && f.payment_type !== '01'
  const fail = (e: unknown) => {
    const fld = e instanceof SalonApiError ? (e as SalonApiError & { field?: string }).field : ''
    if (fld) setFe(fld)
    setFerr(e instanceof Error ? e.message : 'Could not save.')
  }
  const save = async (validate: boolean) => {
    if (!f || !d) return
    setAsk(false)
    setFe('')
    setFerr('')
    setBusy(validate ? 'zra' : 'draft')
    try {
      const r = await salonPost<CreditNoteResult>('creditNoteCreate', {
        invoice_id: invoiceId,
        with: f.withRest ? 'rest' : 'lines',
        validate: validate ? 1 : 0,
        date: f.date,
        payment_type: f.payment_type,
        bank_account: f.bank_account || 0,
        reason: f.reason,
        note_private: f.note_private,
        warehouse: f.warehouse || 0,
        ref_client: f.ref_client,
        lines: JSON.stringify(chosen.map((l) => ({ id: l.id, qty: +f.qty[l.id] }))),
      })
      onDone(r, creditNoteNote(r, { made: true, source: d.source.ref, bankLabel: acc?.label }))
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
    }
  }
  const sendDraft = async (c: PrevNote) => {
    setDAsk(null)
    setBusy(`draft${c.id}`)
    setFerr('')
    try {
      const r = await salonPost<CreditNoteResult>('creditNoteValidate', { id: c.id })
      onDone(r, creditNoteNote({ ...r, total: c.total }))
    } catch (e) {
      fail(e)
    } finally {
      setBusy('')
    }
  }
  const bad = (k: string) => (fe === k ? 'border-danger-fg' : '')
  const o = d?.options
  return (
    <SalonModal
      wide
      title={d ? `Credit note to correct ${d.source.ref}` : 'Credit note'}
      onClose={onClose}
      footer={
        d && f ? (
          ask ? (
            <>
              <span className="mr-auto self-center text-sm">
                Send a credit note of K{money(total)} for {d.source.ref} to ZRA{acc && payBack > 0.004 ? ` and pay K${money(payBack)} back from ${acc.label}` : ''}? It cannot be undone.
              </span>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={!!busy} onClick={() => void save(true)}>
                Yes, send it
              </button>
              <button type="button" className={SALON_BTN} onClick={() => setAsk(false)}>
                Not yet
              </button>
            </>
          ) : (
            <>
              <button type="button" className={SALON_BTN} onClick={onClose}>
                Cancel
              </button>
              <button type="button" className={SALON_BTN} disabled={!!busy || full || tooMuch || total <= 0.004} onClick={() => void save(false)}>
                {busy === 'draft' ? 'Saving…' : 'Create draft'}
              </button>
              <button
                type="button"
                className={SALON_BTN_PRIMARY}
                disabled={!!busy || full || !!zraBlock || tooMuch || total <= 0.004}
                title={zraBlock || ''}
                onClick={() => {
                  if (cashOnly && acc) {
                    setFe('bank_account')
                    setFerr(`"${acc.label}" is a cash account and takes only Cash. Choose Cash, or another bank account.`)
                    return
                  }
                  setAsk(true)
                }}
              >
                {busy === 'zra' ? 'Sending…' : 'Create and send to ZRA'}
              </button>
            </>
          )
        ) : (
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Close
          </button>
        )
      }
    >
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Could not load.'}
        </p>
      ) : !d || !f || !o ? (
        <p className="py-6 text-center text-sm text-text-muted">Loading…</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <b>{d.source.client.name || '—'}</b>
              {d.source.client.tpin && <span className="ml-2 font-mono text-xs text-text-muted">TPIN {d.source.client.tpin}</span>}
              <div className="text-sm text-text-muted">
                {d.source.ref} · {fmtD(d.source.date)} · {d.source.status}
              </div>
            </div>
            <dl className="flex gap-6 text-sm">
              <div>
                <dt className="text-xs text-text-muted">Invoice</dt>
                <dd>K{money(d.source.total)}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Already credited</dt>
                <dd>K{money(d.source.credited)}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">Can still be credited</dt>
                <dd>
                  <b>K{money(d.source.creditable)}</b>
                </dd>
              </div>
            </dl>
          </div>
          {d.blocks.map((b) => (
            <p key={b} role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {b}
            </p>
          ))}
          {d.credit_notes
            .filter((c) => c.draft)
            .map((c) => (
              <div key={c.id} role="status" className="rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                <b>
                  Draft credit note {c.ref} for K{money(c.total)} is not sent yet.
                </b>
                <span className="block">Its lines are counted below as already credited. Send it to ZRA here; the buttons at the bottom make a new, separate credit note.</span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {dAsk === c.id ? (
                    <>
                      <span>
                        Validate {c.ref} (K{money(c.total)}) and send it to ZRA? It cannot be undone.
                      </span>
                      <button type="button" className={SALON_BTN_PRIMARY} disabled={!!busy} onClick={() => void sendDraft(c)}>
                        Yes, send it
                      </button>
                      <button type="button" className={SALON_BTN} onClick={() => setDAsk(null)}>
                        Not yet
                      </button>
                    </>
                  ) : (
                    <button type="button" className={SALON_BTN_PRIMARY} disabled={!!busy || !!zraBlock} title={zraBlock || ''} onClick={() => setDAsk(c.id)}>
                      {busy === `draft${c.id}` ? 'Sending…' : 'Validate and send to ZRA'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          {d.credit_notes.some((c) => !c.draft) && (
            <p className="text-sm text-text-muted">
              Credit notes already made:{' '}
              {d.credit_notes
                .filter((c) => !c.draft)
                .map((c) => `${c.ref} K${money(c.total)}${c.zra === 'failed' ? ' (not at ZRA)' : ''}`)
                .join(', ')}
            </p>
          )}
          <fieldset className="space-y-1 rounded-lg border border-border px-3 py-2">
            <legend className="px-1 text-xs font-semibold text-text-muted">{d.credit_notes.some((c) => c.draft) ? 'Or make another credit note: what to credit' : 'What to credit'}</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.withLines} onChange={(e) => tickLines(e.target.checked)} />
              <span>Create Credit Note with lines from the origin invoice</span>
            </label>
            <label className={`flex items-center gap-2 text-sm ${d.source.rest_unpaid > 0.004 && !d.source.has_services ? '' : 'opacity-60'}`} title={d.source.has_services ? 'Not for an invoice with services - services cannot be credited' : ''}>
              <input type="checkbox" checked={f.withRest} disabled={!(d.source.rest_unpaid > 0.004) || !!d.source.has_services} onChange={(e) => tickRest(e.target.checked)} />
              <span>
                Create Credit Note with remaining unpaid of origin invoice <span className="text-text-muted">({d.source.rest_unpaid > 0.004 ? `K${money(d.source.rest_unpaid)}` : 'nothing unpaid'})</span>
              </span>
            </label>
          </fieldset>
          {f.withRest ? (
            <p className="text-sm">
              One line: <b>K{money(d.source.rest_unpaid)}</b>, the amount still unpaid on {d.source.ref}.
            </p>
          ) : (
            <div className={`overflow-x-auto rounded-lg border ${fe === 'lines' ? 'border-danger-fg' : 'border-border'}`}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-alt">
                    <th className={TH}>
                      <span className="sr-only">Credit</span>
                    </th>
                    <th className={TH}>Item</th>
                    <th className={THR}>Invoiced</th>
                    <th className={THR}>Credited</th>
                    <th className={THR}>Qty to credit</th>
                    <th className={THR}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const on = !!f.pick[l.id]
                    const qn = +f.qty[l.id] || 0
                    const over = on && qn > l.creditable + 0.0005
                    return (
                      <tr key={l.id} className={`border-b border-border last:border-0 ${l.creditable <= 0 ? 'opacity-60' : ''}`}>
                        <td className={TD}>
                          <input type="checkbox" aria-label={`Credit ${l.label}`} checked={on} disabled={l.creditable <= 0} onChange={(e) => upd((x) => ({ ...x, pick: { ...x.pick, [l.id]: e.target.checked }, withLines: false }))} />
                        </td>
                        <td className={TD}>
                          <b>{l.label}</b>
                          <div className="text-xs text-text-muted">
                            K{money(l.unit_ttc)} each{l.discount ? ` · ${l.discount}% discount` : ''}
                            {l.service ? ' · service - cannot be credited' : l.creditable <= 0 ? ' · fully credited' : ''}
                          </div>
                        </td>
                        <td className={TDR}>{qtyFmt(l.qty)}</td>
                        <td className={`${TDR} text-text-muted`}>{l.credited ? qtyFmt(l.credited) : '—'}</td>
                        <td className={TDR}>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max={l.creditable}
                            step="any"
                            aria-label={`Quantity to credit for ${l.label}`}
                            disabled={!on}
                            className={`${SALON_INPUT} w-24 text-right ${over ? 'border-danger-fg' : ''}`}
                            value={f.qty[l.id] ?? ''}
                            onChange={(e) => upd((x) => ({ ...x, qty: { ...x.qty, [l.id]: e.target.value } }))}
                          />
                          {over && <div className="text-xs text-danger-fg">At most {qtyFmt(l.creditable)}</div>}
                        </td>
                        <td className={TDR}>
                          <b>{on ? money(Math.min(qn, l.creditable) * l.unit_ttc) : '—'}</b>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={5} className={`${TH} normal-case`}>
                      Credit note total
                    </th>
                    <th className={THR}>K{money(total)}</th>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
              Credit note date *
              <input type="date" min={d.dates.min} max={d.dates.today} className={`${SALON_INPUT} ${bad('date')}`} value={f.date} onChange={(e) => set('date', e.target.value)} />
              <small className="font-normal">{d.dates.back_days > 0 ? `Up to ${d.dates.back_days} day${d.dates.back_days === 1 ? '' : 's'} back (Company setup > Invoice back date).` : 'Today only: back-dating is off in Company setup.'}</small>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
              Payment type *
              <select className={`${SALON_INPUT} ${bad('payment_type')}`} value={f.payment_type} onChange={(e) => set('payment_type', e.target.value)}>
                <option value="">Select a payment type</option>
                {o.payment_types.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
              Bank account (money paid back from)
              <select className={`${SALON_INPUT} ${bad('bank_account')} ${cashOnly ? 'border-danger-fg' : ''}`} value={f.bank_account} onChange={(e) => set('bank_account', e.target.value)}>
                <option value="">No refund now - keep it as credit</option>
                {o.bank_accounts.map((x) => (
                  <option key={x.id} value={String(x.id)}>
                    {x.label}
                    {x.cash ? ' (cash)' : ''}
                  </option>
                ))}
              </select>
              <small aria-live="polite" className={`font-normal ${cashOnly ? 'text-danger-fg' : ''}`}>
                {cashOnly && acc ? (
                  `"${acc.label}" is a cash account and takes only Cash.`
                ) : total <= 0.004 ? (
                  'Choose what to credit; the amount paid back shows here.'
                ) : !acc ? (
                  `Nothing is paid back now. The K${money(total)} stays as credit for the client; you can pay it back later from the credit note.`
                ) : payBack <= 0.004 ? (
                  `Nothing is paid back: the client has not paid more on ${d.source.ref} than they will owe. It stays as credit.`
                ) : (
                  <>
                    <b>K{money(payBack)}</b> is paid back from {acc.label} when the credit note is sent to ZRA: one bank entry, recorded on the credit note.
                    {payBack < total - 0.004 && rb ? ` Only K${money(payBack)}: the client paid K${money(rb.paid_in)} on ${d.source.ref}. The other K${money(total - payBack)} stays as credit.` : ''}
                  </>
                )}
              </small>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
              Credit note reason *
              <select className={`${SALON_INPUT} ${bad('reason')}`} value={f.reason} onChange={(e) => set('reason', e.target.value)}>
                <option value="">Select Credit Note Reason</option>
                {o.reasons.map((x) => (
                  <option key={x.label} value={x.label}>
                    {x.label}
                  </option>
                ))}
              </select>
              <small className="font-normal">Printed on the credit note and sent to ZRA.</small>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
              Warehouse *
              <select className={`${SALON_INPUT} ${bad('warehouse')}`} value={f.warehouse} onChange={(e) => set('warehouse', e.target.value)}>
                <option value="">Select a warehouse</option>
                {o.warehouses.map((x) => (
                  <option key={x.id} value={String(x.id)}>
                    {x.label}
                  </option>
                ))}
              </select>
              <small className="font-normal">Products on the credit note go back into this warehouse.</small>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted">
              Ref. customer
              <input className={`${SALON_INPUT} ${bad('ref_client')}`} value={f.ref_client} onChange={(e) => set('ref_client', e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-text-muted sm:col-span-2">
              Note (private) *
              <textarea rows={3} className={`${SALON_INPUT} h-auto py-2 ${bad('note_private')}`} placeholder="What happened and why the credit note is made" value={f.note_private} onChange={(e) => set('note_private', e.target.value)} />
              <small className="font-normal">Only staff see it.</small>
            </label>
          </div>
          {ferr && (
            <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {ferr}
            </p>
          )}
        </div>
      )}
    </SalonModal>
  )
}

// "New credit note": choose the invoice (validated ones only), then the credit note window opens for it.
export function InvoicePickModal({ onPick, onClose }: { onPick: (id: number) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const term = useDebounced(text, 300)
  const q = useSalonQuery<{ items: Array<{ id: number; ref: string; date: string; client: string; total: number; status: string }> }>('invoiceList', { scope: 'all', type: 'invoice', q: term, page: 1, limit: 10, sort: 'date', dir: 'desc' })
  const rows = (q.data?.items ?? []).filter((r) => r.status !== 'draft')
  return (
    <SalonModal
      title="New credit note: choose the invoice"
      onClose={onClose}
      footer={
        <button type="button" className={SALON_BTN} onClick={onClose}>
          Cancel
        </button>
      }
    >
      <label className="relative mb-3 block">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
        <input type="search" aria-label="Find the invoice" placeholder="Invoice no., client or TPIN…" className={`${SALON_INPUT} w-full pl-9`} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Could not load.'}
        </p>
      ) : !q.data ? (
        <p className="py-4 text-center text-sm text-text-muted">Loading…</p>
      ) : !rows.length ? (
        <Empty big="No validated invoice matches." />
      ) : (
        <ul role="list" className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <span>
                <b className="font-mono">{r.ref}</b>
                <span className="block text-xs text-text-muted">
                  {fmtD(r.date)} · {r.client} · K{money(r.total)}
                </span>
              </span>
              <button type="button" className={SALON_BTN_PRIMARY} aria-label={`Choose ${r.ref}`} onClick={() => onPick(r.id)}>
                Choose
              </button>
            </li>
          ))}
        </ul>
      )}
    </SalonModal>
  )
}
