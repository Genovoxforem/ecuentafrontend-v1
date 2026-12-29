import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, CheckCircle2, Landmark } from 'lucide-react'
import type { CapitalOptions, CapitalPayment } from '../../../api/thirdPartyCapital'
import { inputClasses } from '../forms/StepFormFields'
import { ROUTES } from '../../../routes'

// The "Capital payment" panel under the Capital field of the live New Customer wizard (capital-posting.js, SCCapital.wizard;
// newecuenta 28 Dec 2026): once a capital is typed it offers to record the payment now — as a bank entry (ticked by default) or as a
// direct ledger posting — and the wizard posts it after the third party is saved. Wording, defaults and checks follow that script.

export interface CapitalPanelHandle {
  // The payment to post after the save, or null when nothing is to be posted (no capital still to pay, or "Record … now" unticked).
  payload: () => CapitalPayment | null
  // '' when fine, else the message live shows (Cap.check).
  validate: () => string
}

const money = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = (v: string | number | null | undefined) => {
  const n = parseFloat(String(v ?? '').replace(/[\s,]/g, ''))
  return Number.isFinite(n) ? n : 0
}
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function check(p: CapitalPayment, max: number): string {
  const a = num(p.amount)
  if (!(a > 0)) return 'Enter the capital amount to post'
  if (a > max + 0.005) return `The amount is more than the capital still to be paid (${money(max)})`
  if (!p.date) return 'Enter the payment date'
  if (!p.capital_account) return 'Choose the capital account'
  if (p.mode === 'bank') {
    if (!p.bank.account_id) return 'Choose the bank account'
    if (!p.bank.payment_mode_id) return 'Choose the payment mode'
  } else {
    if (!p.ledger.other_account) return 'Choose the account on the other side of the entry'
    if (p.ledger.other_account === p.capital_account) return 'The other account cannot be the capital account'
    if (!p.ledger.journal) return 'Choose the journal'
  }
  return ''
}

function Lbl({ text, req, children, hint, wide }: { text: string; req?: boolean; children: ReactNode; hint?: ReactNode; wide?: boolean }) {
  return (
    <label className={`flex flex-col gap-1 ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="text-xs font-medium text-text-muted">
        {text}
        {req && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
      {hint && <small className="text-xs text-text-faint">{hint}</small>}
    </label>
  )
}

export function CapitalPaymentPanel({
  options,
  loadError,
  capital,
  side,
  currency,
  handleRef,
}: {
  options: CapitalOptions | undefined
  loadError: string
  capital: string
  side: 'customer' | 'vendor'
  currency: string
  handleRef: { current: CapitalPanelHandle | null }
}) {
  const o = options
  const paid = num(o?.summary?.paid)
  const max = Math.max(0, Math.round((num(capital) - paid) * 100) / 100)
  const canBank = !!(o?.flags.bank && o?.rights.bank)
  const canLedger = !!(o?.flags.accounting && o?.rights.ledger)
  const vendor = side === 'vendor'
  const cur = currency || o?.summary?.currency || o?.company_currency || ''
  const banks = (o?.bank_accounts ?? []).filter((b) => !cur || b.currency === cur)
  const sideInfo = o?.sides[side]

  const [postNow, setPostNow] = useState(true)
  const [amount, setAmount] = useState('')
  const touched = useRef(false)
  const [date, setDate] = useState(today)
  const [useBank, setUseBank] = useState(true)
  const [bankId, setBankId] = useState('')
  const [modeId, setModeId] = useState('')
  const [number, setNumber] = useState('')
  const [other, setOther] = useState('')
  const [journal, setJournal] = useState('')
  const [capAcc, setCapAcc] = useState('')
  const [note, setNote] = useState('')

  // Defaults once the options arrive, and again when the side or the currency changes (live redraws the panel then).
  useEffect(() => {
    if (!o) return
    setUseBank(canBank)
    const def = banks.some((b) => b.id === o.default_bank_account) ? o.default_bank_account : banks[0]?.id
    setBankId(def ? String(def) : '')
    setModeId(o.default_payment_mode ? String(o.default_payment_mode) : '')
    setOther(o.default_other_account || '')
    setJournal(o.default_journal || '')
    setCapAcc(sideInfo?.capital_account || '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o, side, cur])
  // The amount follows the capital still to be paid while the user has not typed one.
  useEffect(() => {
    if (!touched.current) setAmount(max > 0 ? String(max) : '')
  }, [max])

  const canPost = canBank || canLedger
  const shown = !!o && max > 0 && canPost
  const payment: CapitalPayment = {
    mode: useBank ? 'bank' : 'ledger',
    amount,
    date,
    capital_account: capAcc,
    note: note.trim(),
    bank: { account_id: bankId, payment_mode_id: modeId, number: number.trim() },
    ledger: { other_account: other, journal },
  }
  // Read by the wizard on Save; refreshed after every render.
  useEffect(() => {
    handleRef.current = {
      payload: () => (shown && postNow ? payment : null),
      validate: () => (shown && postNow ? check(payment, max) : ''),
    }
  })

  if (loadError) return <div className="text-xs text-text-faint sm:col-span-2">Capital payment options could not be loaded: {loadError}</div>
  if (!o) return null
  if (!shown) {
    if (!(paid > 0)) return null
    return (
      <div className="flex items-center gap-1.5 text-xs text-text-faint sm:col-span-2">
        <CheckCircle2 size={13} /> Capital paid so far: {money(paid)} (bank {money(num(o.summary?.paid_bank))} · ledger {money(num(o.summary?.paid_ledger))}).
      </div>
    )
  }

  const accountOptions = (
    <>
      <option value="">— choose —</option>
      {o.accounts.map((a) => (
        <option key={a.code} value={a.code}>
          {a.code + (a.label ? ' — ' + a.label : '')}
        </option>
      ))}
    </>
  )
  const acc = (code: string) => {
    const a = o.accounts.find((x) => x.code === code)
    return code ? code + (a ? ' ' + a.label : '') : '?'
  }
  const amt = num(amount)
  const bankLabel = banks.find((b) => String(b.id) === bankId)?.label ?? '?'

  return (
    <div className="rounded-xl border border-border bg-surface-hover/40 p-3 sm:col-span-2">
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <label className="flex items-center gap-2 text-sm text-text">
          <input type="checkbox" checked={postNow} onChange={(e) => setPostNow(e.target.checked)} />
          <span>
            <b>Record the capital payment now</b>
            {paid > 0 && ` Already paid: ${money(paid)}.`}
          </span>
        </label>
      </div>
      <small className="mt-1 block text-xs text-text-faint">Untick to record it later from the third party's Capital tile.</small>
      {postNow && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-4">
            <Lbl text="Amount" req hint={`Still to be paid: ${money(max)}`}>
              <div className="flex">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => {
                    touched.current = true
                    setAmount(e.target.value)
                  }}
                  className={`${inputClasses} rounded-r-none`}
                />
                <span className="flex items-center rounded-r-lg border border-l-0 border-input-border bg-surface-hover px-2.5 text-xs font-semibold text-text-muted">{cur}</span>
              </div>
            </Lbl>
            <Lbl text="Payment date" req>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClasses} />
            </Lbl>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className={`flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text ${canBank && canLedger ? '' : 'opacity-70'}`}>
                <input type="checkbox" checked={useBank} disabled={!(canBank && canLedger)} onChange={(e) => setUseBank(e.target.checked)} />
                <span>
                  <b>Use bank</b> — record a bank entry {vendor ? 'paid from' : 'received in'} a bank account
                </span>
              </label>
              <small className="text-xs text-text-faint">
                {canBank && canLedger
                  ? 'Untick to post the capital directly to the general ledger (a journal entry, no bank transaction).'
                  : !canBank
                    ? 'Bank entries are not available to you here — the capital is posted directly to the ledger.'
                    : 'Ledger postings are not available to you here — the capital is recorded as a bank entry.'}
              </small>
            </div>
          </div>
          {useBank ? (
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-4">
              <Lbl text="Bank account" req>
                <select value={bankId} onChange={(e) => setBankId(e.target.value)} className={inputClasses}>
                  {banks.length ? (
                    banks.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.label}
                      </option>
                    ))
                  ) : (
                    <option value="">No open bank account in {cur}</option>
                  )}
                </select>
              </Lbl>
              <Lbl text="Payment mode" req>
                <select value={modeId} onChange={(e) => setModeId(e.target.value)} className={inputClasses}>
                  <option value="">— choose —</option>
                  {o.payment_modes.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </Lbl>
              <Lbl text="Cheque / transfer no.">
                <input type="text" maxLength={50} value={number} onChange={(e) => setNumber(e.target.value)} className={inputClasses} />
              </Lbl>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-4">
              <Lbl
                text={vendor ? 'Credit account (paid from)' : 'Debit account (received in)'}
                req
                wide
                hint={vendor ? 'Where the capital is paid from.' : 'Where the capital is held — a bank / cash GL account, or a shareholder receivable when it is not yet received.'}
              >
                <select value={other} onChange={(e) => setOther(e.target.value)} className={inputClasses}>
                  {accountOptions}
                </select>
              </Lbl>
              <Lbl text="Journal" req>
                <select value={journal} onChange={(e) => setJournal(e.target.value)} className={inputClasses}>
                  {o.journals.map((j) => (
                    <option key={j.code} value={j.code}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </Lbl>
            </div>
          )}
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-4">
            <Lbl
              text="Capital account"
              req
              wide
              hint={
                sideInfo && !sideInfo.configured ? (
                  <span className="text-warning-fg">
                    No capital account is set up for {vendor ? 'vendors' : 'customers'} — the {vendor ? 'supplier' : 'customer'} account is proposed.{' '}
                    <Link to={ROUTES.ledgerDefaultAccounts} target="_blank" rel="noopener" className="underline">
                      Set the capital account
                    </Link>
                  </span>
                ) : undefined
              }
            >
              <select value={capAcc} onChange={(e) => setCapAcc(e.target.value)} className={inputClasses}>
                {accountOptions}
              </select>
            </Lbl>
            <Lbl text="Note" wide>
              <input type="text" maxLength={200} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} className={inputClasses} />
            </Lbl>
          </div>
          {amt > 0 && (
            <p className="flex items-start gap-1.5 text-xs text-text-muted">
              {useBank ? (
                <>
                  <Landmark size={13} className="mt-px shrink-0" />
                  <span>
                    Bank entry:{' '}
                    <b>
                      {vendor ? '−' : '+'}
                      {money(amt)} {cur}
                    </b>{' '}
                    {vendor ? 'out of' : 'into'} <b>{bankLabel}</b>, against <b>{acc(capAcc)}</b>. It reaches the ledger through the bank journal.
                  </span>
                </>
              ) : (
                <>
                  <BookOpen size={13} className="mt-px shrink-0" />
                  <span>
                    Journal <b>{journal || '?'}</b>: Debit <b>{acc(vendor ? capAcc : other)}</b> {money(amt)} · Credit <b>{acc(vendor ? other : capAcc)}</b> {money(amt)} — no bank
                    transaction.
                  </span>
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
