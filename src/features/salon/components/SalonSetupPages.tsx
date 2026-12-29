import { useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { salonGet, salonPost, salonUpload } from '../salon.api'
import { resolveBackendUrl } from '../../../api/backends'
import { Empty, Field, Panel, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, ScreenHead, Tag } from './SalonUi'
import { useSalonQuery } from '../salon.queries'

// The three setup pages that open from Salon > Settings in the classic app (no menu entry of their own): Company setup (action=companyGet), Invoices and ZRA
// (action=invoiceSetup, action=zraSetup) and Admin setup (action=adminSetup, main administrator only). Invoices and ZRA is wired: every block of the Invoices tab
// saves with invoiceSetupSave { part: numbering | pdf | texts | payment | switch }, the ZRA tab with zraSetupSave and zraRun (contacts ZRA live, after a confirm as in
// the live app). Company setup saves with companySave and the logos with companyLogo. Admin setup saves with adminFlag (each switch), adminBanks, adminBankType, adminLenco and adminConfig.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const Loading = ({ q, what }: { q: { isLoading: boolean; isError: boolean; error: unknown }; what: string }) =>
  q.isError ? <Empty big={`Couldn't load ${what}`} text={q.error instanceof Error ? q.error.message : 'Unknown error.'} /> : q.isLoading ? <Empty big="Loading…" /> : null

// ---- Company setup -------------------------------------------------------------------------------------------------------------------------------------
interface CompanyData {
  values: Record<string, string>
  countries: Array<{ id: number; label: string; code?: string }>
  states: Array<{ id: number; label: string }>
  currencies: Array<{ code: string; label: string }>
  legal_forms: Array<{ code: string; label: string }>
  profid_labels: Record<string, string>
  logos: Record<string, { file?: string; url?: string }>
  barcode_on: boolean
  is_super: boolean
  can_edit: boolean
}

type CompanyEdit = Record<string, string>
const LOGO_TEXT: Record<string, [string, string]> = {
  logo: ['Logo', 'Printed on invoices, receipts and documents. png or jpg.'],
  logo_squarred: ['Square logo', 'Used where a square image fits (menus, small spaces). png or jpg.'],
}

function LogoCard({ kind, logo, busy, onUpload, onRemove, stamp }: { kind: string; logo?: { file?: string; url?: string }; busy: string; onUpload: (kind: string, f: File | undefined) => void; onRemove: (kind: string) => void; stamp: number }) {
  const [title, help] = LOGO_TEXT[kind]
  const [bad, setBad] = useState(false)
  const src = logo?.url ? resolveBackendUrl(logo.url + (stamp ? `&t=${stamp}` : '')) : ''
  return (
    <div className="flex gap-4 rounded-xl border border-border p-3">
      <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-alt text-center text-[10px] font-semibold uppercase text-text-muted">
        {src && !bad ? <img src={src} alt={title} className="h-full w-full object-contain" onError={() => setBad(true)} /> : <span>No image</span>}
      </div>
      <div className="min-w-0">
        <b className="block text-sm text-text!">{title}</b>
        <small className="block text-xs text-text-muted">{help}</small>
        {logo?.file && <small className="block font-mono text-xs text-text-muted">{logo.file}</small>}
        <div className="mt-2 flex items-center gap-2">
          <label className={`${SALON_BTN} cursor-pointer ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            <input
              type="file"
              hidden
              accept=".png,.jpg,.jpeg,image/png,image/jpeg"
              disabled={!!busy}
              aria-label={`${logo?.file ? 'Change' : 'Upload'} ${title}`}
              onChange={(e) => {
                onUpload(kind, e.target.files?.[0])
                e.target.value = ''
              }}
            />
            + {busy === kind ? 'Saving…' : logo?.file ? 'Change' : 'Upload'}
          </label>
          {logo?.file && (
            <button type="button" className="rounded-lg px-2 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover" disabled={!!busy} onClick={() => onRemove(kind)}>
              Remove
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function SalonCompany() {
  const qc = useQueryClient()
  const q = useSalonQuery<CompanyData>('companyGet')
  const d = q.data
  const [edit, setEdit] = useState<CompanyEdit | null>(null)
  const [lists, setLists] = useState<{ states: CompanyData['states']; legal_forms: CompanyData['legal_forms']; profid_labels: CompanyData['profid_labels'] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [fe, setFe] = useState<{ field: string; msg: string } | null>(null)
  const [done, setDone] = useState('')
  const [logoBusy, setLogoBusy] = useState('')
  const [logoMsg, setLogoMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [stamp, setStamp] = useState(0)
  if (!d) return <Loading q={q} what="the company setup" />
  const f: CompanyEdit = edit ?? d.values
  const dirty = Object.keys(f).some((k) => String(f[k] ?? '') !== String(d.values[k] ?? ''))
  const states = lists?.states ?? d.states
  const legalForms = lists?.legal_forms ?? d.legal_forms
  const L = lists?.profid_labels ?? d.profid_labels
  const set = (k: string, v: string) => {
    setEdit({ ...f, [k]: v })
    setDone('')
    if (fe?.field === k) setFe(null)
  }
  const bad = (k: string) => (fe?.field === k ? ' border-danger-fg' : '')
  const pickCountry = async (cid: string) => {
    setEdit({ ...f, country_id: cid, state_id: '', legal_form: '' })
    setDone('')
    try {
      const r = await salonGet<{ states: CompanyData['states']; legal_forms: CompanyData['legal_forms']; profid_labels: CompanyData['profid_labels'] }>('companyStates', { country_id: cid })
      setLists({ states: r.states, legal_forms: r.legal_forms, profid_labels: r.profid_labels })
    } catch {
      // keep the lists of the saved country
    }
  }
  const save = async () => {
    if (!f.name?.trim()) return setFe({ field: 'name', msg: 'Enter the company name.' })
    if (!f.country_id) return setFe({ field: 'country_id', msg: 'Choose the country.' })
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return setFe({ field: 'email', msg: 'The email address is not valid.' })
    const warn: string[] = []
    if (f.profid1 !== d.values.profid1) warn.push(`${d.profid_labels.profid1 || 'TPIN'} (sent to ZRA on every invoice)`)
    if (f.vat_used !== d.values.vat_used) warn.push(`VAT ${f.vat_used === '1' ? 'is used' : 'is not used'} (changes how invoices are taxed and sent to ZRA)`)
    if (f.name !== d.values.name) warn.push('company name (printed on invoices and receipts)')
    if (warn.length && !window.confirm(`You are changing:\n- ${warn.join('\n- ')}\n\nSave?`)) return
    setBusy(true)
    setFe(null)
    try {
      const r = await salonPost<{ changed?: string[] }>('companySave', f)
      await qc.invalidateQueries({ queryKey: ['salon', 'companyGet'] })
      setEdit(null)
      setLists(null)
      const n = r.changed?.length ?? 0
      setDone(n ? `Company setup saved (${n} change${n === 1 ? '' : 's'})` : 'Nothing changed')
    } catch (e) {
      setFe({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  const upload = async (kind: string, file: File | undefined) => {
    if (!file) return
    if (!/\.(png|jpe?g)$/i.test(file.name)) return setLogoMsg({ ok: false, text: 'The logo must be a png or jpg image.' })
    setLogoBusy(kind)
    setLogoMsg(null)
    try {
      const fd = new FormData()
      fd.append('kind', kind)
      fd.append('file', file)
      await salonUpload('companyLogo', fd)
      await qc.invalidateQueries({ queryKey: ['salon', 'companyGet'] })
      setStamp(Date.now())
      setLogoMsg({ ok: true, text: 'Logo saved' })
    } catch (e) {
      setLogoMsg({ ok: false, text: e instanceof Error ? e.message : 'Upload failed' })
    } finally {
      setLogoBusy('')
    }
  }
  const removeLogo = async (kind: string) => {
    if (!window.confirm('Remove this logo? Invoices and receipts will no longer show it.')) return
    setLogoBusy(kind)
    setLogoMsg(null)
    try {
      await salonPost('companyLogo', { kind, remove: 1 })
      await qc.invalidateQueries({ queryKey: ['salon', 'companyGet'] })
      setLogoMsg({ ok: true, text: 'Logo removed' })
    } catch (e) {
      setLogoMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not remove.' })
    } finally {
      setLogoBusy('')
    }
  }
  const inp = (k: string, label: string, o: { req?: boolean; area?: boolean; rows?: number; wide?: boolean; type?: string; mode?: 'numeric' | 'decimal' | 'tel' | 'email'; ph?: string; max?: number; num?: boolean; help?: string } = {}) => (
    <div key={k} className={o.wide ? 'sm:col-span-2' : ''}>
      <Field label={o.req ? `${label} *` : label}>
        {o.area ? (
          <textarea rows={o.rows ?? 3} className={`w-full rounded-lg border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:border-brand${bad(k)}`} value={f[k] ?? ''} onChange={(e) => set(k, e.target.value)} />
        ) : (
          <input
            type={o.type ?? 'text'}
            inputMode={o.mode}
            placeholder={o.ph}
            maxLength={o.max}
            className={`${SALON_INPUT} w-full${bad(k)}`}
            value={f[k] ?? ''}
            onChange={(e) => set(k, o.num ? e.target.value.replace(/[^0-9.]/g, '') : e.target.value)}
          />
        )}
        {o.help && <small className="text-xs text-text-muted">{o.help}</small>}
      </Field>
    </div>
  )
  return (
    <div className="space-y-4">
      <ScreenHead sub="Your company details, used on invoices, receipts and ZRA." />
      <Panel title="Company">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          {inp('name', 'Company name', { req: true, max: 255 })}
          {inp('address', 'Address', { area: true, rows: 2 })}
          {inp('zip', 'Zip / postal code', { max: 25 })}
          {inp('town', 'Town', { max: 50 })}
          <Field label="Country *">
            <select aria-label="Country" className={`${SALON_INPUT} w-full${bad('country_id')}`} value={f.country_id ?? ''} onChange={(e) => void pickCountry(e.target.value)}>
              <option value="">Choose a country…</option>
              {d.countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          {states.length > 0 && (
            <Field label="State / province">
              <select className={`${SALON_INPUT} w-full`} value={f.state_id ?? ''} onChange={(e) => set('state_id', e.target.value)}>
                <option value="">—</option>
                {states.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Currency">
            <select className={`${SALON_INPUT} w-full${bad('currency')}`} value={f.currency ?? ''} onChange={(e) => set('currency', e.target.value)}>
              {d.currencies.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.label}
                </option>
              ))}
            </select>
          </Field>
          {inp('phone', 'Phone', { type: 'tel', mode: 'tel', max: 30 })}
          {inp('fax', 'Fax', { type: 'tel', mode: 'tel', max: 30 })}
          {inp('email', 'Email', { type: 'email', mode: 'email', max: 128 })}
          {inp('web', 'Website', { type: 'url', ph: 'https://', max: 255 })}
          {d.is_super && inp('license_key', 'Licence key', { max: 255 })}
          {d.barcode_on && inp('barcode', 'Barcode', { max: 255 })}
          {inp('note', 'Note', { area: true, rows: 3, wide: true })}
        </div>
      </Panel>
      <Panel title="Logos">
        <div className="p-4">
          {logoMsg && (
            <p role={logoMsg.ok ? 'status' : 'alert'} className={`mb-3 rounded-lg px-3 py-2 text-sm ${logoMsg.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
              {logoMsg.text}
            </p>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {(['logo', 'logo_squarred'] as const).map((k) => (
              <LogoCard key={k} kind={k} logo={d.logos[k]} busy={logoBusy} stamp={stamp} onUpload={(kind, file) => void upload(kind, file)} onRemove={(kind) => void removeLogo(kind)} />
            ))}
          </div>
        </div>
      </Panel>
      <Panel title="Company identifiers">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          {inp('managers', 'Managing director(s)', { max: 255 })}
          {inp('gdpr', 'Data protection contact', { max: 255 })}
          {inp('capital', 'Capital', { max: 50 })}
          <Field label="Legal form">
            <select className={`${SALON_INPUT} w-full`} value={f.legal_form ?? '0'} onChange={(e) => set('legal_form', e.target.value)}>
              <option value="0">—</option>
              {legalForms.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.label}
                </option>
              ))}
            </select>
          </Field>
          {L.profid1 && inp('profid1', L.profid1, { mode: 'numeric', help: 'Used for ZRA on every invoice.', max: 50 })}
          {inp('vrn', 'VRN number', { max: 50 })}
          {(['profid2', 'profid3', 'profid4', 'profid5', 'profid6'] as const).filter((k) => L[k]).map((k) => inp(k, L[k], { max: 50 }))}
          {inp('invoice_back', 'Invoice back date (days)', { mode: 'numeric', num: true, max: 2, help: "At most 30. A visit from an earlier day is invoiced with its own date (and sent to ZRA with it) when it is no more than this many days back. Empty: invoices always carry today's date." })}
          {inp('vat_id', 'VAT ID', { max: 50 })}
          {inp('object', 'Company object (activity)', { area: true, rows: 2, wide: true })}
        </div>
      </Panel>
      <Panel title="Fiscal year and sales tax">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="Fiscal year starts in">
            <select className={`${SALON_INPUT} w-full`} value={f.fiscal_month ?? '1'} onChange={(e) => set('fiscal_month', e.target.value)}>
              {MONTHS.map((m, i) => (
                <option key={m} value={String(i + 1)}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          {inp('limit_tot', 'Limit for TOT (turnover tax)', { mode: 'decimal', num: true, max: 20 })}
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-xs font-semibold text-text-muted">VAT</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['1', 'VAT is used', 'The company is VAT registered: invoices carry VAT.'],
                  ['0', 'VAT is not used', 'Not VAT registered (turnover tax): invoices go to ZRA as TOT, without VAT.'],
                ] as const
              ).map(([val, t, help]) => {
                const on = val === '1' ? f.vat_used === '1' : f.vat_used !== '1'
                return (
                  <label key={val} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${on ? 'border-brand bg-brand/10' : 'border-border'}`}>
                    <input type="radio" name="cmp-vat" className="mt-1 shrink-0 self-start" checked={on} onChange={() => set('vat_used', val)} />
                    <span>
                      <b className="block text-sm text-text!">{t}</b>
                      <small className="text-xs text-text-muted">{help}</small>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
        </div>
      </Panel>
      <div role="region" aria-label="Save company setup" className="sticky bottom-0 z-10 flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        {fe ? (
          <p role="alert" className="text-sm text-danger-fg">
            {fe.msg}
          </p>
        ) : (
          <span className="text-sm text-text-muted">{dirty ? 'You have unsaved changes.' : (done || 'All changes saved.')}</span>
        )}
        <span className="flex-1" />
        <button type="button" className={SALON_BTN} disabled={!dirty || busy} onClick={() => { setEdit(null); setLists(null); setFe(null) }}>
          Undo changes
        </button>
        <button type="button" className={SALON_BTN_PRIMARY} disabled={!dirty || busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save company setup'}
        </button>
      </div>
    </div>
  )
}

// ---- Invoices and ZRA -------------------------------------------------------------------------------------------------------------------------------
interface InvoiceSetupData {
  numbering: Array<{ key: string; name: string; info: string; example?: string; needs_mask: boolean; active: boolean; next: { invoice?: string; credit?: string; deposit?: string } }>
  masks: Record<string, string>
  pdf_models: Array<{ key: string; label: string }>
  pdf_default: string
  banks: Array<{ id: number; label: string; owner?: string }>
  rib?: string
  chq?: string
  company_name?: string
  switches: Array<{ key: string; label: string; help?: string; on: boolean }>
  free_text?: string
  watermark?: string
}
interface ZraSetupData {
  values: Record<string, string>
  enabled: boolean
  info: { when?: string; result?: string; fields: Array<{ label: string; value: string }> } | null
  other_tpins: string[]
  company_tpin?: string
}

const MASK_PH = 'FA{yy}{mm}-{0000}'
const MASK_FIELDS: Array<['invoice' | 'credit' | 'replacement' | 'deposit', string]> = [
  ['invoice', 'Invoices *'],
  ['credit', 'Credit notes'],
  ['replacement', 'Replacement invoices'],
  ['deposit', 'Down payments'],
]
type NumEdit = { module: string; mask_invoice: string; mask_credit: string; mask_replacement: string; mask_deposit: string }

// The app styles button[role=switch] as one pill with a single knob span (index.css), so the ON / OFF word sits beside it, not inside.
function Toggle({ label, on, busy, onChange }: { label: string; on: boolean; busy: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs font-bold text-text!">
      <button type="button" role="switch" aria-label={label} aria-checked={on} disabled={busy} onClick={() => onChange(!on)} className="disabled:opacity-60">
        <span />
      </button>
      <span className="w-7">{on ? 'ON' : 'OFF'}</span>
    </span>
  )
}

function InvoicesTab() {
  const qc = useQueryClient()
  const q = useSalonQuery<InvoiceSetupData>('invoiceSetup')
  const d = q.data
  const [numE, setNumE] = useState<NumEdit | null>(null)
  const [pdfE, setPdfE] = useState<string | null>(null)
  const [txE, setTxE] = useState<{ free_text: string; watermark: string } | null>(null)
  const [payE, setPayE] = useState<{ rib: string; chq: string } | null>(null)
  const [busy, setBusy] = useState('')
  const [fe, setFe] = useState<{ part: string; field: string; msg: string } | null>(null)
  const [done, setDone] = useState('')
  if (!d) return <Loading q={q} what="the invoice setup" />
  const act = d.numbering.find((m) => m.active)
  const num: NumEdit = numE ?? { module: act?.key ?? '', mask_invoice: d.masks.invoice ?? '', mask_credit: d.masks.credit ?? '', mask_replacement: d.masks.replacement ?? '', mask_deposit: d.masks.deposit ?? '' }
  const pdf = pdfE ?? d.pdf_default
  const tx = txE ?? { free_text: d.free_text ?? '', watermark: d.watermark ?? '' }
  const pay = payE ?? { rib: d.rib || '0', chq: d.chq || '0' }
  const numDirty = !act || num.module !== act.key || (num.module === 'mod_facture_mercure' && (['invoice', 'credit', 'replacement', 'deposit'] as const).some((k) => (num[`mask_${k}`] || '') !== (d.masks[k] || '')))
  const textsDirty = tx.free_text !== (d.free_text ?? '') || tx.watermark !== (d.watermark ?? '')
  const payDirty = String(pay.rib) !== String(d.rib || '0') || String(pay.chq) !== String(d.chq || '0')
  // One save per block, as in the live page: the block's own values go with { part }, then the page is read again.
  const save = async (part: string, params: Record<string, string | number>, ok: string, reset: () => void, busyKey = part) => {
    setBusy(busyKey)
    setFe(null)
    setDone('')
    try {
      await salonPost('invoiceSetupSave', { part, ...params })
      await qc.invalidateQueries({ queryKey: ['salon', 'invoiceSetup'] })
      reset()
      setDone(ok)
    } catch (e) {
      setFe({ part, field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy('')
    }
  }
  const saveNum = () => {
    if (!window.confirm('Change how invoices are numbered?\n\nNew invoices get numbers from the chosen model. Invoices already made keep their numbers.')) return
    void save('numbering', num, 'Invoice numbering saved', () => setNumE(null))
  }
  const err = (part: string) =>
    fe?.part === part ? (
      <p role="alert" className="mb-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
        {fe.msg}
      </p>
    ) : null
  const bad = (k: string) => (fe?.field === k ? ' border-danger-fg' : '')
  const mono = `${SALON_INPUT} w-full font-mono`
  return (
    <div className="space-y-4">
      {done && (
        <p role="status" className="rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
          {done}
        </p>
      )}
      <Panel title="Invoice numbering">
        <div className="p-4">
          <div role="radiogroup" aria-label="Invoice numbering model" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {d.numbering.map((m) => (
              <label key={m.key} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${num.module === m.key ? 'border-brand bg-brand/10' : 'border-border'}`}>
                <input type="radio" name="inv-num" className="mt-1 shrink-0 self-start" checked={num.module === m.key} onChange={() => setNumE({ ...num, module: m.key })} />
                <span className="min-w-0">
                  <b className="flex items-center gap-2 text-sm text-text!">
                    {m.name} {m.active && <Tag tone="ok">in use</Tag>}
                  </b>
                  <small className="mt-1 block text-xs leading-snug text-text-muted">{m.info}</small>
                  {m.next.invoice ? (
                    <small className="mt-1 block font-mono text-xs font-bold text-text!">
                      Next invoice: {m.next.invoice}
                      {m.next.credit ? ` · next credit note: ${m.next.credit}` : ''}
                    </small>
                  ) : m.example ? (
                    <small className="mt-1 block font-mono text-xs text-text-muted">For example {m.example}</small>
                  ) : m.needs_mask ? (
                    <small className="mt-1 block text-xs text-text-muted">Set the masks below.</small>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
          {num.module === 'mod_facture_mercure' && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {MASK_FIELDS.map(([k, l]) => (
                <Field key={k} label={l}>
                  <input className={mono + bad(`mask_${k}`)} placeholder={MASK_PH} value={num[`mask_${k}`]} onChange={(e) => setNumE({ ...num, [`mask_${k}`]: e.target.value })} />
                </Field>
              ))}
              <small className="text-xs text-text-muted sm:col-span-2">Mask codes: {'{yy}'} year, {'{mm}'} month, {'{0000}'} counter. Example FA{'{yy}{mm}'}-{'{0000}'} gives FA2612-0001.</small>
            </div>
          )}
          <div className="mt-4">
            {err('numbering')}
            <div className="flex justify-end">
              <button type="button" className={SALON_BTN_PRIMARY} disabled={!numDirty || busy === 'numbering' || !d.numbering.some((m) => m.key === num.module)} onClick={saveNum}>
                {busy === 'numbering' ? 'Saving…' : 'Save numbering'}
              </button>
            </div>
          </div>
        </div>
      </Panel>
      <Panel title="Invoice PDF">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="Invoice template">
            <select className={`${SALON_INPUT} w-full`} value={pdf} onChange={(e) => setPdfE(e.target.value)}>
              {d.pdf_models.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <small className="text-xs text-text-muted">The layout used for new invoice PDFs.</small>
          </Field>
          <div className="self-start sm:pt-6">
            <button type="button" className={SALON_BTN} disabled={pdf === d.pdf_default || busy === 'pdf'} onClick={() => void save('pdf', { model: pdf }, 'Invoice template saved', () => setPdfE(null))}>
              {busy === 'pdf' ? 'Saving…' : 'Save template'}
            </button>
          </div>
          <div className="sm:col-span-2">
            <Field label="Text at the bottom of every invoice">
              <textarea rows={3} className="w-full rounded-lg border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:border-brand" value={tx.free_text} onChange={(e) => setTxE({ ...tx, free_text: e.target.value })} />
              <small className="text-xs text-text-muted">For example bank details or terms. Shown on every invoice PDF.</small>
            </Field>
          </div>
          <Field label="Watermark on draft invoices">
            <input className={`${SALON_INPUT} w-full`} placeholder="e.g. DRAFT" value={tx.watermark} onChange={(e) => setTxE({ ...tx, watermark: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            {err('texts')}
            <div className="flex justify-end">
              <button type="button" className={SALON_BTN} disabled={!textsDirty || busy === 'texts'} onClick={() => void save('texts', tx, 'Invoice texts saved', () => setTxE(null))}>
                {busy === 'texts' ? 'Saving…' : 'Save texts'}
              </button>
            </div>
          </div>
        </div>
      </Panel>
      <Panel title="Payment details on invoices">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="Suggest payment by transfer to">
            <select className={`${SALON_INPUT} w-full`} value={pay.rib} onChange={(e) => setPayE({ ...pay, rib: e.target.value })}>
              <option value="0">Do not suggest</option>
              {d.banks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Suggest payment by cheque to">
            <select className={`${SALON_INPUT} w-full`} value={pay.chq} onChange={(e) => setPayE({ ...pay, chq: e.target.value })}>
              <option value="0">Do not suggest</option>
              <option value="-1">The company address ({d.company_name || 'company'})</option>
              {d.banks.map((b) => (
                <option key={b.id} value={b.id}>
                  Owner of {b.label}
                  {b.owner ? ` (${b.owner})` : ''}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            {err('payment')}
            <div className="flex justify-end">
              <button type="button" className={SALON_BTN} disabled={!payDirty || busy === 'payment'} onClick={() => void save('payment', pay, 'Payment details saved', () => setPayE(null))}>
                {busy === 'payment' ? 'Saving…' : 'Save payment details'}
              </button>
            </div>
          </div>
        </div>
      </Panel>
      <Panel title="Invoice options">
        <ul className="divide-y divide-border">
          {d.switches.map((x) => (
            <li key={x.key} className="flex items-center justify-between gap-4 px-4 py-3">
              <span>
                <b className="text-sm text-text!">{x.label}</b>
                {x.help && <span className="block text-xs text-text-muted">{x.help}</span>}
              </span>
              <Toggle label={x.label} on={x.on} busy={busy === x.key} onChange={(on) => void save('switch', { key: x.key, on: on ? 1 : 0 }, `${x.label} · ${on ? 'ON' : 'OFF'}`, () => undefined, x.key)} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  )
}

const ZRA_RUN: Record<string, [string, string]> = {
  initialize: ['Initialize', 'Asks ZRA for this TPIN, branch and device and stores the answer (the information shown below).'],
  sync: ['Sync', "Gets ZRA's code lists (units, packaging, tax types and so on)."],
  classification: ['Get classification', "Gets ZRA's item classification codes for products and services."],
}
const ZRA_KEYS = ['ZRA_Tpin', 'ZRA_Branch_code', 'ZRA_Serial_no', 'ZRA_App_url', 'ZRA_SYNC_TYPE', 'ZRA_lastReqDt'] as const

function ZraTab() {
  const qc = useQueryClient()
  const q = useSalonQuery<ZraSetupData>('zraSetup')
  const d = q.data
  const [edit, setEdit] = useState<Record<string, string> | null>(null)
  const [busy, setBusy] = useState('')
  const [fe, setFe] = useState<{ field: string; msg: string } | null>(null)
  const [res, setRes] = useState<{ what: string; ok: boolean; code?: string; message: string } | null>(null)
  const [done, setDone] = useState('')
  if (!d) return <Loading q={q} what="the ZRA setup" />
  const f: Record<string, string> = edit ?? d.values
  const dirty = ZRA_KEYS.some((k) => String(f[k] ?? '') !== String(d.values[k] ?? ''))
  const set = (k: string, v: string) => {
    setEdit({ ...f, [k]: v })
    setDone('')
    if (fe?.field === k) setFe(null)
  }
  const bad = (k: string) => (fe?.field === k ? ' border-danger-fg' : '')
  const tpinDiff = !!d.company_tpin && !!d.values.ZRA_Tpin && d.company_tpin !== d.values.ZRA_Tpin
  const save = async () => {
    const w: string[] = []
    if (f.ZRA_Tpin !== d.values.ZRA_Tpin) w.push('TPIN')
    if (f.ZRA_Branch_code !== d.values.ZRA_Branch_code) w.push('branch code')
    if (f.ZRA_App_url !== d.values.ZRA_App_url) w.push('connection address')
    if (w.length && !window.confirm(`You are changing the ZRA ${w.join(', ')}.\n\nEvery invoice is sent to ZRA with these. Save?`)) return
    setBusy('save')
    setFe(null)
    setDone('')
    try {
      const r = await salonPost<{ changed?: string[] }>('zraSetupSave', Object.fromEntries(ZRA_KEYS.map((k) => [k, f[k] ?? ''])))
      await qc.invalidateQueries({ queryKey: ['salon', 'zraSetup'] })
      setEdit(null)
      setDone(r.changed && r.changed.length ? 'ZRA setup saved' : 'Nothing changed')
    } catch (e) {
      setFe({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy('')
    }
  }
  const run = async (w: string) => {
    if (!window.confirm(`${ZRA_RUN[w][0]} with ZRA now?\n\n${ZRA_RUN[w][1]}\nThis contacts ZRA live with TPIN ${d.values.ZRA_Tpin}.`)) return
    setBusy(w)
    setRes(null)
    try {
      const r = await salonPost<{ result?: { ok: boolean; code?: string; message: string } }>('zraRun', { what: w })
      await qc.invalidateQueries({ queryKey: ['salon', 'zraSetup'] })
      setRes({ what: w, ok: !!r.result?.ok, code: r.result?.code, message: r.result?.message ?? '' })
    } catch (e) {
      setRes({ what: w, ok: false, code: (e as { code?: string }).code, message: e instanceof Error ? e.message : 'Could not run.' })
    } finally {
      setBusy('')
    }
  }
  const mono = `${SALON_INPUT} w-full font-mono`
  return (
    <div className="space-y-4">
      {!d.enabled && <p className="rounded-xl border border-border bg-surface-alt p-3 text-sm text-text-muted">The ZRA module is switched off, so invoices are not sent to ZRA.</p>}
      <Panel title="ZRA connection">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="TPIN *">
            <input className={mono + bad('ZRA_Tpin')} inputMode="numeric" maxLength={10} value={f.ZRA_Tpin ?? ''} onChange={(e) => set('ZRA_Tpin', e.target.value.replace(/\D/g, ''))} />
            {tpinDiff && <small className="text-xs text-warning-fg">The company setup has TPIN {d.company_tpin}.</small>}
          </Field>
          <Field label="Branch code *">
            <input className={mono + bad('ZRA_Branch_code')} inputMode="numeric" maxLength={3} placeholder="000" value={f.ZRA_Branch_code ?? ''} onChange={(e) => set('ZRA_Branch_code', e.target.value.replace(/\D/g, ''))} />
            <small className="text-xs text-text-muted">3 digits. 000 = head office.</small>
          </Field>
          <Field label="Device serial number *">
            <input className={mono + bad('ZRA_Serial_no')} value={f.ZRA_Serial_no ?? ''} onChange={(e) => set('ZRA_Serial_no', e.target.value)} />
          </Field>
          <Field label="Connection address *">
            <input type="url" className={mono + bad('ZRA_App_url')} placeholder="https://" value={f.ZRA_App_url ?? ''} onChange={(e) => set('ZRA_App_url', e.target.value)} />
          </Field>
          <Field label="Sending">
            <select className={`${SALON_INPUT} w-full`} value={f.ZRA_SYNC_TYPE ?? 'online'} onChange={(e) => set('ZRA_SYNC_TYPE', e.target.value)}>
              <option value="online">Online - each invoice is sent to ZRA when it is made</option>
              <option value="offline">Offline - invoices are kept and sent later</option>
            </select>
          </Field>
          <Field label="Last request date">
            <input className={mono + bad('ZRA_lastReqDt')} inputMode="numeric" maxLength={14} placeholder="yyyymmddhhmmss" value={f.ZRA_lastReqDt ?? ''} onChange={(e) => set('ZRA_lastReqDt', e.target.value.replace(/\D/g, ''))} />
            <small className="text-xs text-text-muted">ZRA sends code lists changed after this date.</small>
          </Field>
          <div className="sm:col-span-2">
            {fe && (
              <p role="alert" className="mb-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                {fe.msg}
              </p>
            )}
            {done && (
              <p role="status" className="mb-3 rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
                {done}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={SALON_BTN} disabled={!dirty || busy === 'save'} onClick={() => setEdit(null)}>
                Undo changes
              </button>
              <button type="button" className={SALON_BTN_PRIMARY} disabled={!dirty || busy === 'save'} onClick={() => void save()}>
                {busy === 'save' ? 'Saving…' : 'Save ZRA setup'}
              </button>
            </div>
          </div>
        </div>
      </Panel>
      <Panel title="ZRA actions">
        <div className="space-y-3 p-4">
          <p className="text-xs text-text-muted">These contact ZRA live.{dirty ? ' Save your changes first.' : ''}</p>
          {Object.keys(ZRA_RUN).map((w) => (
            <div key={w} className="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
              <div>
                <b className="block text-sm text-text!">{ZRA_RUN[w][0]}</b>
                <small className="text-xs text-text-muted">{ZRA_RUN[w][1]}</small>
              </div>
              <button type="button" className={SALON_BTN} disabled={!!busy || dirty || !d.enabled} onClick={() => void run(w)}>
                {busy === w ? 'Working…' : ZRA_RUN[w][0]}
              </button>
            </div>
          ))}
          {res && (
            <p role="status" className={`rounded-lg px-3 py-2 text-sm ${res.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
              {ZRA_RUN[res.what][0]}: {res.code ? `${res.code} - ` : ''}
              {res.message}
            </p>
          )}
        </div>
      </Panel>
      <Panel title="Information from ZRA">
        {d.info ? (
          <div className="p-4">
            <p className="mb-3 text-sm text-text-muted">
              Stored when this TPIN was initialized{d.info.when ? ` (${d.info.when.slice(0, 16)})` : ''}
              {d.info.result ? `: ${d.info.result}` : ''}.
            </p>
            <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3 xl:grid-cols-6">
              {d.info.fields.map((x) => (
                <div key={x.label} className="border-b border-border py-2">
                  <dt className="text-xs text-text-muted">{x.label}</dt>
                  <dd className="break-words text-sm font-bold text-text!">{x.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <p className="p-4 text-sm text-text-muted">
            Nothing stored for TPIN {d.values.ZRA_Tpin || '-'} yet. Press Initialize to get it from ZRA.{d.other_tpins.length ? ` Stored for another TPIN: ${d.other_tpins.join(', ')}.` : ''}
          </p>
        )}
      </Panel>
    </div>
  )
}

export function SalonInvoiceSetup() {
  const [tab, setTab] = useState<'invoices' | 'zra'>('invoices')
  return (
    <div className="space-y-4">
      <ScreenHead sub="Invoice numbering and options, and the ZRA connection." />
      <div role="tablist" aria-label="Setup sections" className="inline-flex overflow-hidden rounded-lg border border-border">
        {(
          [
            ['invoices', 'Invoices'],
            ['zra', 'ZRA'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-medium ${tab === k ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'invoices' ? <InvoicesTab /> : <ZraTab />}
    </div>
  )
}

// ---- Admin setup -------------------------------------------------------------------------------------------------------------------------------------
interface AdminData {
  flags: Array<{ key: string; label: string; help?: string; on: boolean }>
  config: Array<{ key: string; label: string; kind: string; group: string; help?: string; value?: string; is_set?: boolean }>
  banks: Array<{ id: number; label: string; cash?: boolean }>
  bank_mode: string
  bank_main?: string
  bank_methods: Array<{ key: string; label: string; value?: string; hint?: string }>
  paymodes: Array<{ id: string | number; label: string }>
  warehouses: Array<{ id: string | number; label: string }>
  walkin_name?: string
  lenco?: { on: boolean; api_set: boolean; api_tail?: string; api_bad?: boolean; public_key?: string; public_bad?: boolean; live: boolean }
}

type AdminCfg = AdminData['config'][number]
type AdminBank = { mode: string; main: string } & Record<string, string>

// One setting: label (+ a "saved" tag for a stored secret), the control, the help line and the setting's own key in small type, as the live page shows it.
function AdmField({ label, tag, wide, help, code, bad, children }: { label: string; tag?: boolean; wide?: boolean; help?: string; code?: string; bad?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'sm:col-span-2' : ''}>
      <label className="block">
        <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-text-muted">
          {label} {tag && <Tag tone="ok">saved</Tag>}
        </span>
        <span className={bad ? 'block [&>*]:border-danger-fg' : 'block'}>{children}</span>
      </label>
      {help && <small className="block text-xs text-text-muted">{help}</small>}
      {code && <small className="block font-mono text-xs text-text-muted">{code}</small>}
    </div>
  )
}

function LencoPanel({ L, onSaved }: { L: NonNullable<AdminData['lenco']>; onSaved: () => Promise<unknown> }) {
  const curMode = L.live ? 'live' : 'sandbox'
  const [f, setF] = useState({ api_key: '', public_key: L.public_key || '', mode: curMode })
  const [busy, setBusy] = useState(false)
  const [fe, setFe] = useState<{ field: string; msg: string } | null>(null)
  const [show, setShow] = useState(false)
  const [done, setDone] = useState('')
  const dirty = !!f.api_key.trim() || f.public_key.trim() !== (L.public_key || '') || f.mode !== curMode
  const set = (k: 'api_key' | 'public_key' | 'mode', v: string) => {
    setF({ ...f, [k]: v })
    setDone('')
    if (fe && (fe.field === k || !fe.field)) setFe(null)
  }
  const bad = (k: string) => (fe?.field === k ? ' border-danger-fg' : '')
  const save = async () => {
    const ak = f.api_key.trim()
    const pub = f.public_key.trim()
    if (ak && /^pub-/i.test(ak)) return setFe({ field: 'api_key', msg: 'That is the publishable key (it starts with pub-). The API key is the secret key.' })
    if (!pub) return setFe({ field: 'public_key', msg: 'Enter the publishable key (it starts with pub-).' })
    if (!/^pub-/i.test(pub)) return setFe({ field: 'public_key', msg: 'The publishable key starts with pub-.' })
    const parts: string[] = []
    if (ak) parts.push('the API key')
    if (pub !== (L.public_key || '')) parts.push('the publishable key')
    if (f.mode !== curMode) parts.push(`the mode to ${f.mode === 'live' ? 'Live (real money)' : 'Sandbox (test only - real payments stop)'}`)
    if (!window.confirm(`Change ${parts.join(' and ')}?\n\nAll Lenco card and mobile-money payments use these settings.`)) return
    setBusy(true)
    setFe(null)
    try {
      const r = await salonPost<{ changed?: string[] }>('adminLenco', { public_key: pub, mode: f.mode, ...(ak ? { api_key: ak } : {}) })
      setShow(false)
      await onSaved()
      setF({ api_key: '', public_key: pub, mode: f.mode })
      setDone(r.changed && r.changed.length ? 'Lenco settings saved' : 'Nothing changed')
    } catch (e) {
      setFe({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy(false)
    }
  }
  const note = 'rounded-lg border px-3 py-2 text-sm'
  return (
    <Panel title="Lenco payments">
      <div className="p-4">
        <p className="mb-3 text-xs text-text-muted">The Lenco connection for card and mobile-money payments.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-xs font-semibold text-text-muted">API key (secret)</span>
            <div className="flex gap-2">
              <input aria-label="API key (secret)" type={show ? 'text' : 'password'} autoComplete="new-password" spellCheck={false} className={`${SALON_INPUT} w-full${bad('api_key')}`} value={f.api_key} placeholder={L.api_set ? `Saved (••••${L.api_tail}) - type a new key to replace it` : 'Not set'} onChange={(e) => set('api_key', e.target.value)} />
              <button type="button" className={SALON_BTN} aria-pressed={show} onClick={() => setShow(!show)}>
                {show ? 'Hide' : 'Show'}
              </button>
            </div>
            <small className="block text-xs text-text-muted">Sends the mobile money prompt and checks every payment, card included. A new key is checked with Lenco before it is saved.</small>
            {L.api_bad ? (
              <p className={`${note} mt-2 border-danger-fg/40 bg-danger-bg text-danger-fg`}>The saved API key is a publishable key (pub-…). Enter the secret API key.</p>
            ) : !L.api_set ? (
              <p className={`${note} mt-2 border-warning-fg/40 bg-warning-bg text-warning-fg`}>No API key saved: Lenco payments cannot run.</p>
            ) : null}
          </div>
          <div>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-text-muted">Publishable key *</span>
              <input spellCheck={false} autoComplete="off" placeholder="pub-…" className={`${SALON_INPUT} w-full font-mono${bad('public_key')}`} value={f.public_key} onChange={(e) => set('public_key', e.target.value)} />
            </label>
            <small className="block text-xs text-text-muted">Opens the card payment window. Starts with pub-.</small>
          </div>
          <div>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-text-muted">Mode</span>
              <select className={`${SALON_INPUT} w-full${bad('mode')}`} value={f.mode} onChange={(e) => set('mode', e.target.value)}>
                <option value="live">Live - real money</option>
                <option value="sandbox">Sandbox - test only</option>
              </select>
            </label>
            {f.mode === 'sandbox' && <p className={`${note} mt-2 border-warning-fg/40 bg-warning-bg text-warning-fg`}>Sandbox takes no real money and needs Lenco sandbox keys.</p>}
          </div>
          <div>
            <span className="mb-1 block text-xs font-semibold text-text-muted">Lenco in the salon</span>
            <div className="flex items-center gap-2">
              {L.on ? <Tag tone="ok">ON</Tag> : <Tag>OFF</Tag>}
              <small className="text-xs text-text-muted">The "Lenco" switch at the top of this page.</small>
            </div>
          </div>
        </div>
        <div className="mt-4">
          {fe && (
            <p role="alert" className="mb-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {fe.msg}
            </p>
          )}
          {done && (
            <p role="status" className="mb-3 rounded-lg bg-success-bg px-3 py-2 text-sm text-success-fg">
              {done}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className={SALON_BTN} disabled={!dirty || busy} onClick={() => { setF({ api_key: '', public_key: L.public_key || '', mode: curMode }); setFe(null) }}>
              Undo
            </button>
            <button type="button" className={SALON_BTN_PRIMARY} disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? 'Checking with Lenco…' : 'Save Lenco settings'}
            </button>
          </div>
        </div>
      </div>
    </Panel>
  )
}

export function SalonAdminSetup() {
  const qc = useQueryClient()
  const q = useSalonQuery<AdminData>('adminSetup')
  const d = q.data
  const [cfE, setCfE] = useState<Record<string, string> | null>(null)
  const [bkE, setBkE] = useState<AdminBank | null>(null)
  const [busy, setBusy] = useState('')
  const [fe, setFe] = useState<{ field: string; msg: string } | null>(null)
  const [done, setDone] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  if (!d) return <Loading q={q} what="the admin setup" />
  const reload = () => qc.invalidateQueries({ queryKey: ['salon', 'adminSetup'] })
  const cfBase: Record<string, string> = {}
  d.config.forEach((x) => {
    cfBase[x.key] = x.value ?? ''
  })
  const cf = cfE ?? cfBase
  // No main account saved yet: the first one is offered (as the live page does), so Save bank accounts is ready.
  const bkBase: AdminBank = { mode: d.bank_mode, main: d.bank_main || (d.banks[0] ? String(d.banks[0].id) : '') }
  d.bank_methods.forEach((m) => {
    bkBase[m.key] = m.value ?? ''
  })
  const bk = bkE ?? bkBase
  const cfgDirty = d.config.some((c) => c.kind !== 'customer' && (c.kind === 'secret' ? !!(cf[c.key] || '').trim() : String(cf[c.key] ?? '') !== String(c.value ?? '')))
  const bkDirty = bk.mode !== d.bank_mode || String(bk.main) !== String(d.bank_main ?? '') || d.bank_methods.some((m) => String(bk[m.key] || '') !== String(m.value || ''))
  const bad = (k: string) => (fe?.field === k ? ' border-danger-fg' : '')
  const setC = (k: string, v: string) => {
    setCfE({ ...cf, [k]: v })
    setDone('')
    if (fe?.field === k) setFe(null)
  }
  const flip = async (k: string, on: boolean) => {
    if (k === 'SALON_LENCO' && on && !window.confirm('Switch on Lenco card and deposit payments?\n\nThis takes LIVE money from clients.')) return
    if (k === 'SALON_FINANCE_WRITES' && !on && !window.confirm('Switch off invoices from Checkout?\n\nPaid bills will no longer become invoices or reach ZRA.')) return
    setBusy(k)
    setNote(null)
    try {
      await salonPost('adminFlag', { flag: k, on: on ? 1 : 0 })
      await reload()
      setNote({ ok: true, text: `${d.flags.find((x) => x.key === k)?.label ?? k} · ${on ? 'ON' : 'OFF'}` })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy('')
    }
  }
  const saveBanks = async () => {
    if (!bk.main) return setFe({ field: 'SALON_BANK_ACCOUNT', msg: 'Choose the main bank account.' })
    setBusy('banks')
    setFe(null)
    setNote(null)
    const p: Record<string, string> = { SALON_BANK_MODE: bk.mode, SALON_BANK_ACCOUNT: bk.main }
    d.bank_methods.forEach((m) => {
      p[`SALON_BANK_${m.key}`] = bk[m.key] || ''
    })
    try {
      await salonPost('adminBanks', p)
      await reload()
      setBkE(null)
      setNote({ ok: true, text: 'Bank accounts saved' })
    } catch (e) {
      setFe({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy('')
    }
  }
  const makeCurrent = async (id: number, label: string) => {
    if (!window.confirm(`Make "${label}" a current account?\n\nIt then takes card, Airtel, MTN and Lenco payments as well as cash. Its name, balance and entries stay the same.`)) return
    setBusy('btype')
    setNote(null)
    try {
      await salonPost('adminBankType', { id })
      await reload()
      setNote({ ok: true, text: `"${label}" is now a current account` })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : 'Could not change.' })
    } finally {
      setBusy('')
    }
  }
  const saveCfg = async () => {
    setBusy('cfg')
    setFe(null)
    setDone('')
    const p: Record<string, string> = {}
    d.config.forEach((c) => {
      if (c.kind === 'customer') return
      if (c.kind === 'secret' && !(cf[c.key] || '').trim()) return
      p[c.key] = cf[c.key] ?? ''
    })
    try {
      const r = await salonPost<{ changed?: string[] }>('adminConfig', p)
      await reload()
      setCfE(null)
      const n = r.changed?.length ?? 0
      setDone(n ? `Saved: ${n} setting${n === 1 ? '' : 's'}` : 'Nothing changed')
    } catch (e) {
      setFe({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
    } finally {
      setBusy('')
    }
  }
  const cashAcc = (id: string) => d.banks.find((o) => String(o.id) === String(id))
  const main = cashAcc(bk.main)
  const NON: Array<[string, string]> = [['CARD', 'Card'], ['AIRTEL', 'Airtel'], ['MTN', 'MTN'], ['MOBILE', 'Other mobile money'], ['LENCO', 'Lenco']]
  const fall = (m: string) => (m === 'AIRTEL' || m === 'MTN' ? bk.MOBILE || bk.main : bk.main)
  const inCash = NON.filter(([m]) => cashAcc(bk.mode === 'per_method' ? bk[m] || fall(m) : bk.main)?.cash).map((x) => x[1])
  const oneCash = !!main?.cash && bk.mode !== 'per_method'
  const field = (c: AdminCfg) => {
    const v = cf[c.key] ?? ''
    let ctl: ReactNode
    const cls = `${SALON_INPUT} w-full${bad(c.key)}`
    if (c.kind === 'paymode' || c.kind === 'warehouse') {
      const list = c.kind === 'paymode' ? d.paymodes : d.warehouses
      ctl = (
        <select className={cls} value={v} onChange={(e) => setC(c.key, e.target.value)}>
          <option value="">Not set</option>
          {list.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
          {v && !list.some((o) => String(o.id) === String(v)) && <option value={v}>"{v}" - not valid, choose again</option>}
        </select>
      )
    } else if (c.kind === 'customer') {
      ctl = <div className={`${SALON_INPUT} w-full`}>{d.walkin_name || (c.value ? `#${c.value}` : 'Walk-in Customer (default)')}</div>
    } else if (c.kind === 'time') {
      ctl = <input type="time" className={cls} value={v} onChange={(e) => setC(c.key, e.target.value)} />
    } else if (c.kind === 'bool') {
      ctl = <Toggle label={c.label} on={v !== '0'} busy={false} onChange={(on) => setC(c.key, on ? '1' : '0')} />
    } else if (c.kind === 'area') {
      ctl = <textarea rows={3} className={`w-full rounded-lg border border-input-border bg-input-bg px-3 py-2 text-sm text-text outline-none focus:border-brand${bad(c.key)}`} value={v} onChange={(e) => setC(c.key, e.target.value)} />
    } else if (c.kind === 'secret') {
      ctl = <input type="password" autoComplete="new-password" className={cls} value={v} placeholder={c.is_set ? 'Saved - type a new key to replace it' : 'Not set'} onChange={(e) => setC(c.key, e.target.value)} />
    } else {
      ctl = <input inputMode={c.kind === 'int' || c.kind === 'num' ? 'decimal' : undefined} className={cls} value={v} onChange={(e) => setC(c.key, e.target.value)} />
    }
    return (
      <AdmField key={c.key} label={c.label} tag={c.kind === 'secret' && !!c.is_set} wide={c.kind === 'area'} help={c.kind === 'customer' ? 'Change it with "Walk-in customer" on the Settings page.' : c.help} code={c.key} bad={fe?.field === c.key}>
        {ctl}
      </AdmField>
    )
  }
  const groups: Array<{ name: string; items: AdminData['config'] }> = []
  d.config.forEach((c) => {
    let g = groups.find((x) => x.name === c.group)
    if (!g) groups.push((g = { name: c.group, items: [] }))
    g.items.push(c)
  })
  return (
    <div className="space-y-4">
      <ScreenHead sub="The salon's admin setup. Main administrator only." />
      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`rounded-lg px-3 py-2 text-sm ${note.ok ? 'bg-success-bg text-success-fg' : 'bg-danger-bg text-danger-fg'}`}>
          {note.text}
        </p>
      )}
      <Panel title="Switches">
        <ul className="divide-y divide-border px-4">
          {d.flags.map((x) => (
            <li key={x.key} className="flex items-center justify-between gap-4 py-3">
              <span>
                <b className="text-sm text-text!">{x.label}</b>
                <span className="block text-xs text-text-muted">
                  {x.help} <span className="font-mono">{x.key}</span>
                </span>
              </span>
              <Toggle label={x.label} on={x.on} busy={busy === x.key} onChange={(on) => void flip(x.key, on)} />
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Bank accounts for salon payments">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <fieldset className="sm:col-span-2 rounded-xl border border-border px-3 pb-3 pt-1">
            <legend className="px-1 text-xs font-semibold text-text">How checkout payments are recorded</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ['single', 'All payments into one bank account', 'Every payment method goes to the main account.'],
                  ['per_method', 'A bank account per payment method', 'For example cash into the till, mobile money into its own account.'],
                ] as const
              ).map(([k, t, help]) => (
                <label key={k} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${bk.mode === k ? 'border-brand bg-brand/10' : 'border-border'}`}>
                  <input type="radio" name="adm-bk" className="mt-1 shrink-0 self-start" checked={bk.mode === k} onChange={() => setBkE({ ...bk, mode: k })} />
                  <span>
                    <b className="block text-sm text-text!">{t}</b>
                    <small className="text-xs text-text-muted">{help}</small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <AdmField label="Main bank account *" help='Used for everything in "one account" mode, and for any method left on "use the main account".' bad={fe?.field === 'SALON_BANK_ACCOUNT'}>
            <select className={`${SALON_INPUT} w-full`} value={bk.main} onChange={(e) => { setBkE({ ...bk, main: e.target.value }); setFe(null) }}>
              <option value="">Choose…</option>
              {d.banks.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </AdmField>
          {inCash.length > 0 && (
            <div role="alert" className="sm:col-span-2 rounded-lg border border-danger-fg/40 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              <b>{oneCash ? `"${main?.label}" is a cash account.` : 'Some payments would go into a cash account.'}</b> A cash account takes only cash, so {inCash.join(', ')} payments would get no bank entry.
              {oneCash && main ? (
                <>
                  {' '}
                  To put every payment into "{main.label}", make it a current account.{' '}
                  <button type="button" className={SALON_BTN} disabled={busy === 'btype' || bkDirty} title={bkDirty ? 'Save the bank accounts first' : ''} onClick={() => void makeCurrent(main.id, main.label)}>
                    {busy === 'btype' ? 'Changing…' : 'Make it a current account'}
                  </button>
                </>
              ) : (
                ' Give them a current or savings account.'
              )}
            </div>
          )}
          {bk.mode === 'per_method' &&
            d.bank_methods.map((m) => (
              <AdmField key={m.key} label={m.label} bad={fe?.field === `SALON_BANK_${m.key}`}>
                <select className={`${SALON_INPUT} w-full`} value={bk[m.key] || ''} onChange={(e) => { setBkE({ ...bk, [m.key]: e.target.value }); setFe(null) }}>
                  <option value="">{m.hint}</option>
                  {d.banks.map((o) => (
                    <option key={o.id} value={o.id} disabled={m.key !== 'CASH' && !!o.cash}>
                      {o.label}
                      {o.cash ? ' - cash only' : ''}
                    </option>
                  ))}
                </select>
              </AdmField>
            ))}
          <div className="sm:col-span-2">
            {fe?.field === 'SALON_BANK_ACCOUNT' && (
              <p role="alert" className="mb-3 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
                {fe.msg}
              </p>
            )}
            <div className="flex justify-end">
              <button type="button" className={SALON_BTN_PRIMARY} disabled={!bkDirty || busy === 'banks'} onClick={() => void saveBanks()}>
                {busy === 'banks' ? 'Saving…' : 'Save bank accounts'}
              </button>
            </div>
          </div>
        </div>
      </Panel>
      {d.lenco && <LencoPanel key={`${d.lenco.api_tail}|${d.lenco.public_key}|${d.lenco.live}`} L={d.lenco} onSaved={reload} />}
      {groups.map((g) => (
        <Panel key={g.name} title={g.name}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">{g.items.map(field)}</div>
        </Panel>
      ))}
      <div role="region" aria-label="Save configuration" className="sticky bottom-0 z-10 flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        {fe && fe.field !== 'SALON_BANK_ACCOUNT' && !fe.field.startsWith('SALON_BANK_') ? (
          <p role="alert" className="text-sm text-danger-fg">
            {fe.msg}
          </p>
        ) : (
          <span className="text-sm text-text-muted">{cfgDirty ? 'You have unsaved changes in the settings above.' : done || 'All settings saved.'}</span>
        )}
        <span className="flex-1" />
        <button type="button" className={SALON_BTN} disabled={!cfgDirty || busy === 'cfg'} onClick={() => { setCfE(null); setFe(null) }}>
          Undo changes
        </button>
        <button type="button" className={SALON_BTN_PRIMARY} disabled={!cfgDirty || busy === 'cfg'} onClick={() => void saveCfg()}>
          {busy === 'cfg' ? 'Saving…' : 'Save settings'}
        </button>
      </div>
    </div>
  )
}
