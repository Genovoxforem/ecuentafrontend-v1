import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { salonGet, salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { Field, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal } from './SalonUi'

// Bank > "New bank account" / "Edit" (live BankAccountModal, the account card of Ecuenta): bankForm (currencies, countries, accounting accounts, journals, defaults),
// bankGet {id}, bankSave (new: ref, label, type, currency, country_id, account_number, journal_id, reconcilable, min_allowed, comment, bank details unless it is a cash
// account, opening_balance + opening_date; edit: id + closed instead) and bankDelete {id} (only an account with no entries).
interface BankFormData {
  currencies: Array<{ code: string; label: string }>
  countries: Array<{ id: number; code: string; label: string }>
  journals: Array<{ id: number; label: string }>
  accounts: Array<{ code: string; label: string }>
  required: { account_number?: boolean; journal_new?: boolean }
  defaults: { currency?: string; country_id?: number; journal_id?: number }
}
interface BankAccountCard {
  id: number
  ref: string
  label: string
  type: number
  currency: string
  closed: boolean
  country_id?: number | null
  bank: string
  number: string
  code_banque: string
  code_guichet: string
  bic: string
  iban: string
  domiciliation: string
  proprio: string
  account_number: string
  journal_id?: number | null
  reconcilable: boolean
  min_allowed: string
  comment: string
  entries: number
  can_delete: boolean
  delete_why?: string
  editable: boolean
}
const todayIso = () => new Date().toISOString().slice(0, 10)
type F = Record<string, string | boolean>
const TYPES: Array<[string, string]> = [['3', 'Current account'], ['2', 'Savings account'], ['1', 'Cash']]

export function SalonBankAccountForm({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient()
  const isNew = !id
  const form = useSalonQuery<BankFormData>('bankForm')
  const F0 = form.data
  const [cur, setCur] = useState<BankAccountCard | null>(null)
  const [f, setF] = useState<F | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState<{ field: string; msg: string } | null>(null)
  const [ask, setAsk] = useState(false)
  const [refTouched, setRefTouched] = useState(!isNew)

  useEffect(() => {
    if (isNew) return
    salonGet<{ account: BankAccountCard }>('bankGet', { id })
      .then((r) => {
        const a = r.account
        setCur(a)
        setF({ ref: a.ref, label: a.label, type: String(a.type || 3), currency: a.currency, country_id: a.country_id ? String(a.country_id) : '', closed: a.closed ? '1' : '0', bank: a.bank, number: a.number, code_banque: a.code_banque, code_guichet: a.code_guichet, bic: a.bic, iban: a.iban, domiciliation: a.domiciliation, proprio: a.proprio, account_number: a.account_number, journal_id: a.journal_id ? String(a.journal_id) : '', reconcilable: a.reconcilable, min_allowed: a.min_allowed, comment: a.comment })
      })
      .catch((e) => setErr({ field: '', msg: e instanceof Error ? e.message : 'Could not load the account.' }))
  }, [id, isNew])
  useEffect(() => {
    if (!isNew || !F0 || f) return
    setF({ ref: '', label: '', type: '3', currency: F0.defaults.currency || '', country_id: F0.defaults.country_id ? String(F0.defaults.country_id) : '', closed: '0', bank: '', number: '', code_banque: '', code_guichet: '', bic: '', iban: '', domiciliation: '', proprio: '', account_number: '', journal_id: F0.defaults.journal_id ? String(F0.defaults.journal_id) : '', reconcilable: true, min_allowed: '', comment: '', opening_balance: '0', opening_date: todayIso() })
  }, [F0, f, isNew])

  const set = (k: string, v: string | boolean) => {
    setF((x) => (x ? { ...x, [k]: v } : x))
    if (err && (err.field === k || !err.field)) setErr(null)
  }
  const bad = (k: string) => (err?.field === k ? 'border-danger-fg!' : '')
  const ready = !!(F0 && f && (isNew || cur))
  const cash = f?.type === '1'
  const text = (k: string, label: string, o: { req?: boolean; max?: number; ph?: string; mono?: boolean; area?: boolean; wide?: boolean; help?: string; type?: string; on?: (v: string) => void } = {}): ReactNode => (
    <div className={o.wide ? 'sm:col-span-2' : ''}>
      <Field label={`${label}${o.req ? ' *' : ''}`}>
        {o.area ? (
          <textarea rows={2} maxLength={o.max} className="w-full rounded-lg border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:border-brand" value={String(f?.[k] ?? '')} onChange={(e) => set(k, e.target.value)} />
        ) : (
          <input type={o.type || 'text'} maxLength={o.max} placeholder={o.ph} className={`${SALON_INPUT} w-full ${o.mono ? 'font-mono' : ''} ${bad(k)}`} value={String(f?.[k] ?? '')} onChange={(e) => (o.on ? o.on(e.target.value) : set(k, e.target.value))} />
        )}
      </Field>
      {o.help && <small className="mt-1 block text-xs text-text-muted">{o.help}</small>}
    </div>
  )
  const save = async () => {
    if (!F0 || !f) return
    const req: Array<[string, string]> = [['label', 'Enter the account name.'], ['ref', 'Enter a short reference, for example STANBIC.'], ['currency', 'Choose the currency.'], ['country_id', 'Choose the country.']]
    for (const [k, m] of req) if (!String(f[k] || '').trim()) return setErr({ field: k, msg: m })
    if (F0.required.account_number && !f.account_number) return setErr({ field: 'account_number', msg: 'Choose the accounting account - every bank account needs one.' })
    if (isNew && F0.required.journal_new && !f.journal_id) return setErr({ field: 'journal_id', msg: 'Choose the accounting journal.' })
    if (isNew && !f.opening_date) return setErr({ field: 'opening_date', msg: 'Choose the date of the opening balance.' })
    if (!isNew && cur && !cur.closed && f.closed === '1' && !window.confirm(`Close "${cur.label}"?\n\nA closed account is kept with all its entries but is no longer offered for new payments.`)) return
    const p: Record<string, string | number> = { ref: String(f.ref).trim(), label: String(f.label).trim(), type: String(f.type), currency: String(f.currency), country_id: String(f.country_id), account_number: String(f.account_number), journal_id: String(f.journal_id || 0), reconcilable: f.reconcilable ? 1 : 0, min_allowed: String(f.min_allowed || '').trim(), comment: String(f.comment || '') }
    if (!cash) for (const k of ['bank', 'number', 'code_banque', 'code_guichet', 'bic', 'iban', 'proprio', 'domiciliation']) p[k] = String(f[k] || '').trim()
    if (isNew) {
      p.opening_balance = String(f.opening_balance || '0').trim()
      p.opening_date = String(f.opening_date)
    } else {
      p.id = id
      p.closed = String(f.closed)
    }
    setBusy('save')
    setErr(null)
    try {
      await salonPost('bankSave', p)
      await qc.invalidateQueries({ queryKey: ['salon'] })
      onClose()
    } catch (e) {
      setErr({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
      setBusy('')
    }
  }
  const del = async () => {
    setBusy('del')
    setErr(null)
    try {
      await salonPost('bankDelete', { id })
      await qc.invalidateQueries({ queryKey: ['salon'] })
      onClose()
    } catch (e) {
      setErr({ field: '', msg: e instanceof Error ? e.message : 'Could not delete.' })
      setBusy('')
      setAsk(false)
    }
  }
  const footer = !ready ? (
    <button type="button" className={SALON_BTN} onClick={onClose}>
      Close
    </button>
  ) : (
    <>
      {!isNew && cur?.editable && (
        <span className="mr-auto">
          {ask ? (
            <span role="group" aria-label="Delete this account?" className="inline-flex items-center gap-2 text-sm">
              <span className="text-text-muted">Delete this account?</span>
              <button type="button" disabled={!!busy} className="rounded-lg px-2 py-1.5 font-medium text-danger-fg hover:bg-danger-bg" onClick={() => void del()}>
                {busy === 'del' ? 'Deleting…' : 'Delete'}
              </button>
              <button type="button" disabled={!!busy} className="rounded-lg px-2 py-1.5 hover:bg-surface-hover" onClick={() => setAsk(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" disabled={!cur.can_delete || !!busy} title={cur.can_delete ? 'Delete this bank account' : cur.delete_why} className="rounded-lg px-3 py-2 text-sm font-medium text-danger-fg hover:bg-danger-bg disabled:opacity-40" onClick={() => setAsk(true)}>
              Delete account
            </button>
          )}
        </span>
      )}
      <button type="button" className={SALON_BTN} onClick={onClose}>
        Cancel
      </button>
      <button type="button" className={SALON_BTN_PRIMARY} disabled={!!busy || (!!cur && !cur.editable)} onClick={() => void save()}>
        {busy === 'save' ? 'Saving…' : isNew ? 'Create bank account' : 'Save changes'}
      </button>
    </>
  )
  const H = ({ children }: { children: ReactNode }) => <h4 className="border-b border-border pb-1 text-sm font-bold text-text! sm:col-span-2">{children}</h4>
  return (
    <SalonModal wide title={isNew ? 'New bank account' : `Edit bank account${cur ? ` · ${cur.label}` : ''}`} onClose={onClose} footer={footer}>
      {!ready || !f || !F0 ? (
        err ? (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err.msg}
          </p>
        ) : (
          <p className="text-sm text-text-muted">Loading…</p>
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <H>Account</H>
          {text('label', 'Account name', { req: true, max: 30, ph: 'For example Stanbic current account', on: (v) => { set('label', v); if (!refTouched) set('ref', v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)) } })}
          {text('ref', 'Reference', { req: true, max: 12, mono: true, ph: 'STANBIC', help: 'Short code, up to 12 letters or digits.', on: (v) => { setRefTouched(true); set('ref', v.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12)) } })}
          <Field label="Type *">
            <select className={`${SALON_INPUT} w-full`} value={String(f.type)} onChange={(e) => set('type', e.target.value)}>
              {TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <div>
            <Field label="Currency *">
              <select className={`${SALON_INPUT} w-full ${bad('currency')}`} value={String(f.currency)} disabled={!isNew && !!cur && cur.entries > 1} onChange={(e) => set('currency', e.target.value)}>
                {F0.currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {c.label}
                  </option>
                ))}
              </select>
            </Field>
            {!isNew && cur && cur.entries > 1 && <small className="mt-1 block text-xs text-text-muted">Fixed: the account already has entries.</small>}
          </div>
          <Field label="Country *">
            <select className={`${SALON_INPUT} w-full ${bad('country_id')}`} value={String(f.country_id)} onChange={(e) => set('country_id', e.target.value)}>
              <option value="">Choose a country…</option>
              {F0.countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          {!isNew && (
            <Field label="Status">
              <select className={`${SALON_INPUT} w-full`} value={String(f.closed)} onChange={(e) => set('closed', e.target.value)}>
                <option value="0">Open</option>
                <option value="1">Closed</option>
              </select>
            </Field>
          )}
          {cash ? (
            <p className="text-xs text-text-muted sm:col-span-2">A cash account (till, petty cash) has no bank details.</p>
          ) : (
            <>
              <H>Bank details</H>
              {text('bank', 'Bank name', { max: 60, ph: 'For example Stanbic Bank Zambia' })}
              {text('number', 'Account number', { max: 255, mono: true })}
              {text('code_guichet', 'Branch code', { max: 6, mono: true })}
              {text('code_banque', 'Bank code', { max: 128, mono: true })}
              {text('bic', 'SWIFT / BIC', { max: 11, mono: true, on: (v) => set('bic', v.toUpperCase().replace(/\s/g, '')) })}
              {text('iban', 'IBAN', { max: 34, mono: true, on: (v) => set('iban', v.toUpperCase().replace(/\s/g, '')) })}
              {text('proprio', 'Account holder', { max: 60 })}
              {text('domiciliation', 'Bank address', { area: true, max: 255 })}
            </>
          )}
          <H>Accounting</H>
          <div>
            <Field label={`Accounting account${F0.required.account_number ? ' *' : ''}`}>
              <input
                list="bk-accounts"
                aria-label="Accounting account"
                placeholder="Choose an account…"
                className={`${SALON_INPUT} w-full ${bad('account_number')}`}
                value={String(f.account_number)}
                onChange={(e) => set('account_number', e.target.value.split(' - ')[0].trim())}
              />
            </Field>
            <datalist id="bk-accounts">
              {F0.accounts.map((a) => (
                <option key={a.code} value={`${a.code} - ${a.label}`} />
              ))}
            </datalist>
          </div>
          <Field label={`Accounting journal${isNew && F0.required.journal_new ? ' *' : ''}`}>
            <select className={`${SALON_INPUT} w-full ${bad('journal_id')}`} value={String(f.journal_id)} onChange={(e) => set('journal_id', e.target.value)}>
              <option value="">{isNew ? 'Choose…' : 'None'}</option>
              {F0.journals.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.label}
                </option>
              ))}
            </select>
          </Field>
          {isNew && (
            <>
              <H>Opening balance</H>
              {text('opening_balance', 'Balance at the start', { help: 'The money already in the account. 0 for a new account.', on: (v) => set('opening_balance', v.replace(/[^0-9.,-]/g, '')) })}
              {text('opening_date', 'On date', { req: true, type: 'date' })}
            </>
          )}
          <H>More</H>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" role="switch" aria-label="Reconcile with bank statements" checked={!!f.reconcilable} onChange={(e) => set('reconcilable', e.target.checked)} /> Reconcile with bank statements: <b>{f.reconcilable ? 'ON' : 'OFF'}</b>
          </label>
          {text('min_allowed', 'Minimum allowed balance', { help: 'Optional. Lower balances are flagged.', on: (v) => set('min_allowed', v.replace(/[^0-9.,-]/g, '')) })}
          {text('comment', 'Note', { area: true, wide: true })}
          {!isNew && cur && !cur.can_delete && cur.editable && <p className="text-xs text-warning-fg sm:col-span-2">Can't be deleted: {cur.delete_why}</p>}
          {!isNew && cur && !cur.editable && <p className="text-xs text-warning-fg sm:col-span-2">This account belongs to another company and is changed there.</p>}
          {err && (
            <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg sm:col-span-2">
              {err.msg}
            </p>
          )}
        </div>
      )}
    </SalonModal>
  )
}
