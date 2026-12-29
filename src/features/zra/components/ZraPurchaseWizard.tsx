import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, FileText, Loader2, Pencil } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { formatMoney } from '../../../utils/format'
import {
  confirmWizard,
  invoiceIdOf,
  searchWizProducts,
  searchWizSuppliers,
  useWizardLoad,
  WizConfirmError,
  wizEntityWarehouses,
  type WizItem,
  type WizLoad,
  type WizOption,
  type WizProduct,
  type WizResult,
} from '../zraPurchaseWizard.data'
import { ACWS_BTN, ACWS_CONTROL, ACWS_PRIMARY } from '../acwsStyles'
import { AcwsBadge } from './AcwsKpi'

// "Create invoice" of ZRA > Automatic Purchase / Create Asycuda Invoice: the live full-page wizard (fourn/facture/js/zra-purchase-wizard.js,
// newecuenta 29 Dec 2026) — 1 Details (supplier picker, dates, rate, project, notes, the read-only ZRA data), 2 Items (each ZRA item mapped to a
// product with unit, qty, price, tax, discount and Use; the ZRA total difference and "Accept the difference"; ASYCUDA duty / import VAT figures and
// the optional cost lines), 3 Stock (receiving warehouse, optional transfer to another entity), 4 Payment & confirm (optional payment, review,
// progress) and the result card. Not built: "Split" (one ZRA item as several products) and the New product / New supplier drawers (their
// product_form / supplier create calls). Data: zraPurchaseWizard.data.ts.

const STEPS = ['Details', 'Items', 'Stock', 'Payment & confirm']
type Errors = Record<string, string>
interface Line {
  seq: string
  item: WizItem
  product: WizProduct | null
  fk_product: number | ''
  qty: string
  price: string
  tax_code: string
  discount: string
  conv: number
  unit: number
  skip: boolean
}
interface State {
  hdr: { socid: number | ''; supplierName: string; supplierHow: string; date: string; date_due: string; rate: string; projectid: string; note: string }
  lines: Line[]
  stock: { warehouse_id: string; transfer: { enabled: boolean; entity: string; warehouse_id: string; qty: Record<string, string> } }
  pay: { enabled: boolean; amount: string; fk_account: string; mode_id: string; date: string; note: string }
  acceptDiff: boolean
  costs: { enabled: boolean; lines: Record<string, { duty: string; vat: string }> }
}

const n = (v: unknown) => {
  const x = Number(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(x) ? x : 0
}
// + 0 turns a rounded -0 into 0 ("-0.00" otherwise)
const r2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100 + 0
const money = (v: number) => formatMoney(v)
const today = () => new Date().toISOString().slice(0, 10)
const fmtDate = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-US') : '')

function seed(D: WizLoad): State {
  return {
    hdr: { socid: D.supplier?.id ?? '', supplierName: D.supplier?.name ?? '', supplierHow: D.supplier?.how ?? '', date: D.date || today(), date_due: '', rate: String(D.rate ?? ''), projectid: '', note: '' },
    lines: D.items.map((it) => {
      const p = it.product
      const cu = p && it.conv ? p.uom.find((u) => Number(u.conv) === Number(it.conv)) : undefined
      return {
        seq: String(it.seq),
        item: it,
        product: p,
        fk_product: p ? p.id : '',
        qty: String(it.qty ?? ''),
        price: String(it.price ?? ''),
        tax_code: it.tax_code ?? '',
        discount: String(it.discount ?? 0),
        conv: cu ? cu.conv : 0,
        unit: cu ? cu.unit : p?.uom[0]?.unit ?? 0,
        skip: false,
      }
    }),
    stock: { warehouse_id: String(D.lookups.default_warehouse || D.lookups.warehouses[0]?.id || ''), transfer: { enabled: false, entity: '', warehouse_id: '', qty: {} } },
    pay: { enabled: false, amount: '', fk_account: D.lookups.banks.length === 1 ? String(D.lookups.banks[0].id) : '', mode_id: '', date: today(), note: '' },
    acceptDiff: false,
    costs: {
      enabled: false,
      lines: Object.fromEntries(D.items.map((it) => [String(it.seq), { duty: it.duty != null ? String(it.duty) : '', vat: it.import_vat != null ? String(it.import_vat) : '' }])),
    },
  }
}

// An accessible search picker (live: remotePicker): debounced, arrow keys, Enter, Escape.
function RemotePicker<T>({ placeholder, label, initial, invalid, fetcher, render, onPick }: { placeholder: string; label: string; initial?: string; invalid?: boolean; fetcher: (q: string) => Promise<T[]>; render: (x: T) => ReactNode; onPick: (x: T) => void }) {
  const [q, setQ] = useState(initial ?? '')
  const [items, setItems] = useState<T[] | null>(null)
  const [hl, setHl] = useState(0)
  const seq = useRef(0)
  useEffect(() => {
    const term = q.trim()
    if (!term || term === initial) return
    const my = ++seq.current
    const t = setTimeout(() => {
      fetcher(term)
        .then((r) => {
          if (my === seq.current) {
            setItems(r)
            setHl(0)
          }
        })
        .catch(() => my === seq.current && setItems([]))
    }, 250)
    return () => clearTimeout(t)
  }, [q, fetcher, initial])
  const pick = (x: T) => {
    setItems(null)
    onPick(x)
  }
  return (
    <div className="relative">
      <input
        role="combobox"
        aria-expanded={items !== null}
        aria-autocomplete="list"
        aria-label={label}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          if (!e.target.value.trim()) {
            seq.current++
            setItems(null)
          }
        }}
        onBlur={() => setTimeout(() => setItems(null), 150)}
        onKeyDown={(e) => {
          if (!items) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setHl((h) => Math.min(items.length - 1, h + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setHl((h) => Math.max(0, h - 1))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            if (items[hl]) pick(items[hl])
          } else if (e.key === 'Escape') setItems(null)
        }}
        className={`${ACWS_CONTROL} w-full ${invalid ? 'border-danger' : ''}`}
      />
      {items && (
        <div role="listbox" className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-md border border-border bg-surface shadow-lg">
          {items.length ? (
            items.map((x, i) => (
              <div
                key={i}
                role="option"
                aria-selected={i === hl}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(x)
                }}
                className={`flex cursor-pointer gap-2 px-3 py-1.5 text-sm ${i === hl ? 'bg-brand/10' : 'hover:bg-surface-hover'}`}
              >
                {render(x)}
              </div>
            ))
          ) : (
            <div className="px-3 py-1.5 text-sm text-text-muted">No match</div>
          )}
        </div>
      )}
    </div>
  )
}

function Field({ label, error, wide, children }: { label: ReactNode; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1 text-sm ${wide ? 'md:col-span-2' : ''}`}>
      <span className="text-xs font-medium text-text-muted">{label}</span>
      {children}
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </label>
  )
}
const Req = () => <abbr title="required">*</abbr>
const H = ({ children }: { children: ReactNode }) => <h3 className="mb-3 mt-1 text-base font-semibold text-text">{children}</h3>
function Banner({ tone, children }: { tone: 'warn' | 'bad' | 'info'; children: ReactNode }) {
  const c = tone === 'bad' ? 'border-danger/40 bg-danger-bg text-danger-fg' : tone === 'warn' ? 'border-warning/40 bg-warning-bg text-warning-fg' : 'border-info/40 bg-info-bg text-info-fg'
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-2.5 text-sm ${c}`}>
      {children}
    </div>
  )
}
function Kv({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <div className="text-xs text-text-muted">{k}</div>
          <div className="break-words text-sm text-text">{v}</div>
        </div>
      ))}
    </div>
  )
}

export function ZraPurchaseWizard({ source }: { source: 'purchase' | 'asycuda' }) {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  const back = source === 'asycuda' ? ROUTES.asycudaPurchase : ROUTES.zraAutomaticPurchase
  const load = useWizardLoad(source, id)
  const D = load.data
  const [S, setS] = useState<State | null>(null)
  const [seededFor, setSeededFor] = useState<WizLoad | undefined>(undefined)
  if (D && seededFor !== D && !S) {
    setSeededFor(D)
    setS(seed(D))
  }
  const [step, setStep] = useState(1)
  const [done, setDone] = useState<Record<number, boolean>>({})
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<Array<{ ok: boolean | null; text: string }> | null>(null)
  const [result, setResult] = useState<WizResult | null>(null)
  const [targetWh, setTargetWh] = useState<WizOption[]>([])
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 4000)
    return () => clearTimeout(t)
  }, [toast])

  const upd = (fn: (s: State) => State) => setS((s) => (s ? fn(s) : s))
  const setLine = (i: number, patch: Partial<Line>) => upd((s) => ({ ...s, lines: s.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))
  const dropErr = (...keys: string[]) =>
    setErrors((e) => {
      if (!keys.some((k) => k in e)) return e
      const x = { ...e }
      keys.forEach((k) => delete x[k])
      return x
    })

  const calc = useMemo(() => {
    if (!D || !S) return null
    const foreign = D.currency !== D.lookups.currency
    const isNet = D.price_base === 'HT'
    const rateOf = (code: string) => D.lookups.tax_codes.find((x) => x.code === code)?.rate ?? 0
    const lineTotal = (l: Line) => (l.skip ? 0 : n(l.qty) * n(l.price) * (1 - n(l.discount) / 100))
    let duty = 0
    let vat = 0
    if (S.costs.enabled && source === 'asycuda')
      S.lines.forEach((l) => {
        if (l.skip) return
        const c = S.costs.lines[l.seq] ?? { duty: '', vat: '' }
        duty += n(c.duty)
        vat += n(c.vat)
      })
    const costs = { duty: r2(duty), vat: r2(vat) }
    let ttc = 0
    let ht = 0
    let cmp = 0
    S.lines.forEach((l) => {
      const t = lineTotal(l)
      const k = 1 + rateOf(l.tax_code) / 100
      cmp += t
      if (isNet) {
        ht += t
        ttc += t * k
      } else {
        ttc += t
        ht += t / k
      }
    })
    const cx = (costs.duty + costs.vat) * (foreign ? n(S.hdr.rate) : 1)
    const totals = { ttc: r2(ttc + cx), ht: r2(ht + cx), tax: r2(ttc - ht), diff: r2(cmp - (D.zra_total || 0)) }
    const factor = (l: Line) => Number(l.product?.uom.find((u) => Number(u.conv) === Number(l.conv))?.factor) || 1
    const received = (l: Line) => (l.skip || !l.product || Number(l.product.type) !== 0 ? 0 : r2(n(l.qty) * factor(l) * 10000) / 10000)
    const stockRows = S.lines.filter((l) => received(l) > 0).map((l) => ({ key: l.seq, product: l.product as WizProduct, received: received(l) }))
    const hasStock = stockRows.length > 0
    const bankCur = () => {
      const b = D.lookups.banks.find((x) => String(x.id) === S.pay.fk_account)
      return b ? b.currency || D.lookups.currency : ''
    }
    const payCur = () => {
      const c = bankCur()
      return !c ? D.lookups.currency : c === D.currency || c === D.lookups.currency ? c : ''
    }
    const payInInvoiceCur = () => foreign && payCur() === D.currency
    const payMax = () => (!foreign || payInInvoiceCur() ? totals.ttc : n(S.hdr.rate) > 0 ? r2(totals.ttc / n(S.hdr.rate)) : 0)
    const diffBad = D.zra_total > 0 && Math.abs(totals.diff) > D.tolerance
    return { foreign, isNet, lineTotal, costs, totals, stockRows, hasStock, bankCur, payCur, payInInvoiceCur, payMax, diffBad }
  }, [D, S, source])

  if (!id) return <Banner tone="bad">No ZRA item was given. Open the wizard from a list row.</Banner>
  if (load.isLoading || (D && !S)) return <div className="rounded-xl border border-border bg-surface p-6 text-sm text-text-muted">Loading…</div>
  if (load.error || !D || !S || !calc)
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface p-8 text-center">
        <span aria-hidden="true" className="text-3xl">
          ⚠️
        </span>
        <h3 className="text-lg font-semibold text-text">Could not open this item</h3>
        <p className="text-sm text-text-muted">{load.error instanceof Error ? load.error.message : 'Request failed'}</p>
        <Link to={back} className={ACWS_BTN}>
          Back to list
        </Link>
      </div>
    )

  const L = D.lookups
  const cur = D.currency
  const canCreate = D.rights.create !== false
  const T = calc.totals

  const validate = (st: number): Errors => {
    const e: Errors = {}
    if (st >= 1) {
      if (!S.hdr.socid) e.socid = 'Choose or create the supplier'
      if (!S.hdr.date) e.date = 'Enter the invoice date'
      if (calc.foreign && !(n(S.hdr.rate) > 0)) e.rate = 'The exchange rate must be greater than 0'
    }
    if (st >= 2) {
      let any = false
      S.lines.forEach((l, i) => {
        if (l.skip) return
        any = true
        if (!l.fk_product) e[`lines.${i}.fk_product`] = 'Map this item to a product'
        if (!(n(l.qty) > 0)) e[`lines.${i}.qty`] = 'Must be > 0'
        if (n(l.price) < 0) e[`lines.${i}.price`] = 'Cannot be negative'
        if (S.costs.enabled)
          (['duty', 'vat'] as const).forEach((ck) => {
            const v = S.costs.lines[l.seq]?.[ck]
            if (v !== '' && v != null && !(n(v) >= 0)) e[`costs.${l.seq}.${ck}`] = '≥ 0'
          })
        if (!L.tax_codes.some((x) => x.code === l.tax_code)) e[`lines.${i}.tax_code`] = 'Pick a tax code'
        if (n(l.discount) < 0 || n(l.discount) > 100) e[`lines.${i}.discount`] = '0–100'
      })
      if (!any) e.lines = 'Include at least one item'
      if (S.costs.enabled) {
        const cp = L.cost_products ?? {}
        if (calc.costs.duty > 0 && !cp.duty) e.costs = 'Set ZRA_IMPORT_DUTY_PRODUCT to add a duty line'
        if (calc.costs.vat > 0 && !cp.vat) e.costs = 'Set ZRA_IMPORT_VAT_PRODUCT to add an import VAT line'
      }
      if (calc.diffBad && !S.acceptDiff) e.total = `Lines total differs from ZRA by ${money(T.diff)} ${cur}. Fix the lines or tick “accept the difference”.`
    }
    if (st >= 3 && L.stock_on_bill && calc.hasStock) {
      if (!S.stock.warehouse_id) e.warehouse_id = 'Choose the receiving warehouse'
      const tr = S.stock.transfer
      if (tr.enabled) {
        if (!tr.entity) e.transfer_entity = 'Choose the destination entity'
        if (!tr.warehouse_id) e.transfer_warehouse = 'Choose the destination warehouse'
        let some = false
        calc.stockRows.forEach((r) => {
          const q = n(tr.qty[r.key])
          if (q > 0) some = true
          if (q > r.received + 1e-9) e[`transfer_qty.${r.key}`] = `Max ${r.received}`
          if (q < 0) e[`transfer_qty.${r.key}`] = 'Cannot be negative'
        })
        if (!some) e.transfer_qty = 'Enter a quantity on at least one line'
      }
    }
    if (st >= 4 && S.pay.enabled) {
      if (!(n(S.pay.amount) > 0)) e.pay_amount = 'Enter the amount paid'
      if (!S.pay.fk_account) e.pay_account = 'Choose the bank account'
      else if (!calc.payCur()) e.pay_account = `This account is in ${calc.bankCur()}; pay from a ${D.currency} or ${L.currency} account`
      if (calc.payCur() && n(S.pay.amount) > calc.payMax() + 0.01) e.pay_amount = `Cannot exceed the invoice total (${money(calc.payMax())} ${calc.payCur()})`
      if (!S.pay.mode_id) e.pay_mode = 'Choose the payment method'
      if (!S.pay.date) e.pay_date = 'Enter the payment date'
    }
    return e
  }
  const stepOfError = (k: string) => (/^(socid|date|date_due|rate)$/.test(k) ? 1 : /^lines|^total|^costs/.test(k) ? 2 : /^warehouse|^transfer/.test(k) ? 3 : 4)

  const go = (to: number) => {
    if (to > step) {
      const d = { ...done }
      for (let s = step; s < to; s++) {
        const e = validate(s)
        if (Object.keys(e).length) {
          setErrors(e)
          setStep(s)
          setDone(d)
          setToast('Please fix the highlighted fields')
          return
        }
        d[s] = true
      }
      setDone(d)
    }
    setErrors({})
    if (to === 4 && S.pay.enabled && !S.pay.amount) upd((s) => ({ ...s, pay: { ...s.pay, amount: calc.foreign ? '' : String(r2(T.ttc)) } }))
    setStep(to)
  }

  const confirm = async () => {
    if (busy) return
    for (let s = 1; s <= 4; s++) {
      const e = validate(s)
      if (Object.keys(e).length) {
        setErrors(e)
        setStep(Math.min(s, stepOfError(Object.keys(e)[0])))
        setToast('Please fix the highlighted fields')
        return
      }
    }
    setBusy(true)
    setProgress([{ text: 'Creating the invoice, validating with ZRA and moving stock…', ok: null }])
    try {
      const r = await confirmWizard({
        source,
        id,
        accept_total_diff: S.acceptDiff ? 1 : 0,
        header: { socid: S.hdr.socid, date: S.hdr.date, date_due: S.hdr.date_due, rate: S.hdr.rate, projectid: S.hdr.projectid, note: S.hdr.note },
        lines: S.lines.map((l) => ({ seq: l.seq, skip: l.skip ? 1 : 0, fk_product: l.fk_product, qty: l.qty, price: l.price, tax_code: l.tax_code, discount: l.discount, conv: l.conv, unit: l.unit })),
        stock: { warehouse_id: S.stock.warehouse_id, transfer: S.stock.transfer.enabled ? S.stock.transfer : { enabled: false } },
        payment: S.pay.enabled ? S.pay : { enabled: false },
        costs: S.costs.enabled ? S.costs : { enabled: false },
      })
      setResult(r)
    } catch (e) {
      const err = e instanceof WizConfirmError ? e : null
      const msg = e instanceof Error ? e.message : 'Request failed'
      setProgress([...(err?.steps ?? []), { text: msg, ok: false }])
      const errs: Errors = {}
      Object.entries(err?.errors ?? {}).forEach(([k, v]) => (errs[k] = ([] as string[]).concat(v).join(' ')))
      setErrors(errs)
      const keys = Object.keys(errs).filter((k) => stepOfError(k) < 4)
      if (err?.status === 422 && keys.length) setStep(stepOfError(keys[0]))
      if (err?.status === 409) void load.refetch()
      setToast(msg)
    } finally {
      setBusy(false)
    }
  }

  if (result) {
    const ok = result.zra_ok
    const invId = result.invoice.id ? String(result.invoice.id) : invoiceIdOf(result.links?.invoice)
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-border bg-surface p-8 text-center">
        <span aria-hidden="true" className="text-4xl">
          {ok ? '✅' : '⚠️'}
        </span>
        <h2 className="text-xl font-semibold text-text">{ok ? 'Invoice created' : 'Invoice created — ZRA rejected it'}</h2>
        {!ok && <p className="text-sm text-text-muted">The item is listed under “ZRA rejected”; use “Resubmit to ZRA” there once the cause is fixed.</p>}
        <div className="font-mono text-2xl font-bold text-text">{result.invoice.ref}</div>
        <div className="text-sm text-text-muted">
          {money(result.invoice.total_ttc)} {result.invoice.currency}
        </div>
        <ol className="flex flex-col gap-1 text-sm">
          {result.steps.map((p, i) => (
            <li key={i} className={p.ok ? 'text-success-fg' : 'text-danger'}>
              {p.ok ? '✓' : '✕'} {p.text}
            </li>
          ))}
        </ol>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {invId && (
            <Link autoFocus to={ROUTES.vendorInvoiceDetail.replace(':id', invId)} className={ACWS_PRIMARY}>
              <FileText size={14} /> Open invoice
            </Link>
          )}
          {!!result.transfer && (
            <Link to={ROUTES.stockMovementsList} className={ACWS_BTN}>
              Stock movements
            </Link>
          )}
          <Link to={back} className={ACWS_BTN}>
            Back to list
          </Link>
        </div>
      </div>
    )
  }

  const num = (k: string, value: string, onChange: (v: string) => void, label: string) => (
    <span className="block">
      <input inputMode="decimal" aria-label={label} aria-invalid={!!errors[k] || undefined} value={value} onChange={(e) => onChange(e.target.value)} className={`${ACWS_CONTROL} w-24 text-right ${errors[k] ? 'border-danger' : ''}`} />
      {errors[k] && <span className="block text-xs text-danger">{errors[k]}</span>}
    </span>
  )

  const details = (
    <>
      <H>Supplier &amp; invoice</H>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Field
          label={
            <>
              Supplier <Req />
            </>
          }
          error={errors.socid}
        >
          <RemotePicker
            label="Supplier"
            placeholder="Search supplier name or TPIN"
            initial={S.hdr.supplierName}
            invalid={!!errors.socid}
            fetcher={searchWizSuppliers}
            render={(s) => (
              <>
                <b>{s.tpin || '—'}</b>
                <span>{s.name}</span>
              </>
            )}
            onPick={(s) => {
              upd((x) => ({ ...x, hdr: { ...x.hdr, socid: s.id, supplierName: s.name, supplierHow: 'selected' } }))
              dropErr('socid')
            }}
          />
        </Field>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-text-muted">Match</span>
          <div>
            {S.hdr.socid ? (
              <AcwsBadge tone="ok">{S.hdr.supplierHow === 'tpin' ? 'Matched by TPIN' : S.hdr.supplierHow === 'name' ? 'Matched by name' : S.hdr.supplierHow === 'created' ? 'Created' : 'Selected'}</AcwsBadge>
            ) : (
              <AcwsBadge tone="warn">No supplier matched</AcwsBadge>
            )}
          </div>
        </div>
        <Field label="Supplier invoice no">
          <input readOnly aria-readonly="true" value={D.ref_supplier} className={`${ACWS_CONTROL} font-mono`} />
        </Field>
        <Field
          label={
            <>
              Invoice date <Req />
            </>
          }
          error={errors.date}
        >
          <input type="date" value={S.hdr.date} aria-invalid={!!errors.date || undefined} onChange={(e) => upd((x) => ({ ...x, hdr: { ...x.hdr, date: e.target.value } }))} className={ACWS_CONTROL} />
        </Field>
        <Field label="Due date">
          <input type="date" value={S.hdr.date_due} onChange={(e) => upd((x) => ({ ...x, hdr: { ...x.hdr, date_due: e.target.value } }))} className={ACWS_CONTROL} />
        </Field>
        <Field label="Currency">
          <input readOnly aria-readonly="true" value={D.currency} className={ACWS_CONTROL} />
        </Field>
        {calc.foreign && (
          <Field label={`Rate (${D.currency} per 1 ${L.currency})`} error={errors.rate}>
            <input inputMode="decimal" value={S.hdr.rate} aria-invalid={!!errors.rate || undefined} onChange={(e) => upd((x) => ({ ...x, hdr: { ...x.hdr, rate: e.target.value } }))} className={ACWS_CONTROL} />
            {D.rate_label && <span className="text-xs text-text-muted">{D.rate_label}</span>}
          </Field>
        )}
        {L.projects.length > 0 && (
          <Field label="Project">
            <select value={S.hdr.projectid} onChange={(e) => upd((x) => ({ ...x, hdr: { ...x.hdr, projectid: e.target.value } }))} className={ACWS_CONTROL}>
              <option value="">None</option>
              {L.projects.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Notes" wide>
          <textarea rows={2} value={S.hdr.note} onChange={(e) => upd((x) => ({ ...x, hdr: { ...x.hdr, note: e.target.value } }))} className={ACWS_CONTROL} />
        </Field>
      </div>
      <div className="mt-6">
        <H>
          {source === 'purchase' ? 'ZRA purchase data' : 'ASYCUDA declaration'} <AcwsBadge tone="neutral">read only</AcwsBadge>
        </H>
        <Kv rows={Object.entries(D.zra).filter(([, v]) => v !== '' && v != null) as Array<[string, string]>} />
      </div>
    </>
  )

  const items = (
    <>
      <H>
        Items{' '}
        <span className="text-sm font-normal text-text-muted">
          — map every {calc.isNet ? 'declaration item to a product; prices are the net goods value (excl. VAT)' : 'ZRA item to a product; prices include tax'}
        </span>
      </H>
      {errors.lines && <Banner tone="bad">{errors.lines}</Banner>}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table data-no-autopage data-no-sort className="w-full text-sm">
          <thead>
            <tr>
              <th className="px-2 py-2 text-left">#</th>
              <th className="px-2 py-2 text-left">ZRA item</th>
              <th className="px-2 py-2 text-left">Product</th>
              <th className="px-2 py-2 text-left">Unit</th>
              <th className="px-2 py-2 text-right">Qty</th>
              <th className="px-2 py-2 text-right">Unit price</th>
              <th className="px-2 py-2 text-left">Tax</th>
              <th className="px-2 py-2 text-right">Disc %</th>
              <th className="px-2 py-2 text-right">Total</th>
              <th className="px-2 py-2 text-left">Use</th>
            </tr>
          </thead>
          <tbody>
            {S.lines.map((l, i) => {
              const it = l.item
              const p = l.product
              const k = `lines.${i}`
              const c = S.costs.lines[l.seq] ?? { duty: '', vat: '' }
              const fig = (v: number | null | undefined) => (v == null ? <span className="text-text-muted">not in declaration</span> : `${money(v)} ${L.currency}`)
              return [
                <tr key={l.seq} className={`border-t border-border align-top ${l.skip ? 'opacity-50' : ''}`}>
                  <td className="px-2 py-2 text-text-muted">{it.disp_seq || it.seq}</td>
                  <td className="px-2 py-2">
                    <div className="font-medium text-text">{it.name}</div>
                    <div className="text-xs text-text-muted">
                      {it.item_code ? `Code ${it.item_code} · ` : ''}ZRA {it.zra_qty} {it.zra_unit} × {money(it.zra_price)}
                      {it.zra_tax_code ? ` · tax ${it.zra_tax_code}` : ''} = <b>{money(it.zra_total)}</b>
                      {it.import_status_label && (
                        <>
                          {' · '}
                          <AcwsBadge tone={it.import_status === '3' ? 'ok' : it.import_status === '2' ? 'warn' : 'neutral'}>{it.import_status_label}</AcwsBadge>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="min-w-56 px-2 py-2">
                    {p ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span>
                          <b className="font-mono">{p.ref}</b> {p.label}
                        </span>
                        {!p.zra_synced && (
                          <span title="Not registered with ZRA">
                            <AcwsBadge tone="warn">ZRA?</AcwsBadge>
                          </span>
                        )}
                        <button type="button" onClick={() => setLine(i, { product: null, fk_product: '' })} aria-label={`Change product for item ${it.seq}`} className="rounded p-1 text-text-muted hover:bg-surface-hover">
                          <Pencil size={12} />
                        </button>
                      </span>
                    ) : (
                      <RemotePicker
                        label={`Product for ZRA item ${it.seq}`}
                        placeholder="Search product…"
                        invalid={!!errors[`${k}.fk_product`]}
                        fetcher={searchWizProducts}
                        render={(x) => (
                          <>
                            <b>{x.ref}</b>
                            <span>{x.label}</span>
                          </>
                        )}
                        onPick={(x) => {
                          const tax = !it.zra_tax_code && x.vat_code && L.tax_codes.some((t) => t.code === x.vat_code) ? x.vat_code : l.tax_code
                          setLine(i, { product: x, fk_product: x.id, conv: 0, unit: x.uom[0]?.unit ?? 0, tax_code: tax })
                          dropErr(`${k}.fk_product`)
                        }}
                      />
                    )}
                    {errors[`${k}.fk_product`] && <span className="block text-xs text-danger">{errors[`${k}.fk_product`]}</span>}
                  </td>
                  <td className="px-2 py-2">
                    {p ? (
                      <select
                        aria-label="Unit"
                        value={String(l.conv)}
                        onChange={(e) => {
                          const u = p.uom.find((q) => Number(q.conv) === Number(e.target.value))
                          setLine(i, { conv: Number(e.target.value), unit: u ? u.unit : 0 })
                        }}
                        className={ACWS_CONTROL}
                      >
                        {p.uom.map((u) => (
                          <option key={u.conv} value={String(u.conv)}>
                            {u.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-text-muted">—</span>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">{num(`${k}.qty`, l.qty, (v) => (setLine(i, { qty: v }), dropErr(`${k}.qty`)), 'Quantity')}</td>
                  <td className="px-2 py-2 text-right">{num(`${k}.price`, l.price, (v) => (setLine(i, { price: v }), dropErr(`${k}.price`)), calc.isNet ? 'Unit price excl. tax' : 'Unit price incl. tax')}</td>
                  <td className="px-2 py-2">
                    <select
                      aria-label="Tax code"
                      aria-invalid={!!errors[`${k}.tax_code`] || undefined}
                      value={l.tax_code}
                      onChange={(e) => {
                        setLine(i, { tax_code: e.target.value })
                        dropErr(`${k}.tax_code`)
                      }}
                      className={`${ACWS_CONTROL} ${errors[`${k}.tax_code`] ? 'border-danger' : ''}`}
                    >
                      <option value="">—</option>
                      {L.tax_codes.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.code}
                        </option>
                      ))}
                    </select>
                    {errors[`${k}.tax_code`] && <span className="block text-xs text-danger">{errors[`${k}.tax_code`]}</span>}
                  </td>
                  <td className="px-2 py-2 text-right">{num(`${k}.discount`, l.discount, (v) => (setLine(i, { discount: v }), dropErr(`${k}.discount`)), 'Discount percent')}</td>
                  <td className="px-2 py-2 text-right">
                    <b>{money(calc.lineTotal(l))}</b>
                  </td>
                  <td className="px-2 py-2">
                    <input type="checkbox" title="Include this item" aria-label={`Include item ${it.seq}`} checked={!l.skip} onChange={(e) => setLine(i, { skip: !e.target.checked })} />
                  </td>
                </tr>,
                source === 'asycuda' ? (
                  <tr key={`${l.seq}-imp`} className={l.skip ? 'opacity-50' : ''}>
                    <td />
                    <td colSpan={9} className="px-2 pb-3">
                      <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                        <div>
                          <div className="text-text-muted">Goods value (net)</div>
                          <div>
                            {money(it.zra_total)} {D.currency}
                          </div>
                        </div>
                        <div>
                          <div className="text-text-muted">Customs duty</div>
                          <div>{fig(it.duty)}</div>
                        </div>
                        <div>
                          <div className="text-text-muted">Import VAT</div>
                          <div>{fig(it.import_vat)}</div>
                        </div>
                        {it.zra_tax_code && (
                          <div>
                            <div className="text-text-muted">ZRA tax type</div>
                            <div>{it.zra_tax_code}</div>
                          </div>
                        )}
                        {S.costs.enabled &&
                          (['duty', 'vat'] as const).map((ck) => (
                            <div key={ck}>
                              <div className="text-text-muted">
                                {ck === 'duty' ? 'Duty' : 'Import VAT'} to add ({L.currency})
                              </div>
                              <div>
                                {num(`costs.${l.seq}.${ck}`, c[ck], (v) => upd((x) => ({ ...x, costs: { ...x.costs, lines: { ...x.costs.lines, [l.seq]: { ...c, [ck]: v } } } })), `${ck === 'duty' ? 'Customs duty' : 'Import VAT'} for item ${it.disp_seq || it.seq} (${L.currency})`)}
                              </div>
                            </div>
                          ))}
                      </div>
                    </td>
                  </tr>
                ) : null,
              ]
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-border">
              <td colSpan={8} className="px-2 py-2 text-right">
                Excl. tax {money(T.ht)} · Tax {money(T.tax)} · <span>Total</span>
              </td>
              <td className="px-2 py-2 text-right font-semibold">{money(T.ttc)}</td>
              <td />
            </tr>
            {D.zra_total > 0 && (
              <tr>
                <td colSpan={8} className="px-2 py-2 text-right">
                  ZRA total {money(D.zra_total)} · Difference
                </td>
                <td className="px-2 py-2 text-right">
                  <AcwsBadge tone={calc.diffBad ? 'bad' : 'ok'}>{money(T.diff)}</AcwsBadge>
                </td>
                <td />
              </tr>
            )}
          </tfoot>
        </table>
      </div>
      {calc.diffBad && (
        <div className="mt-3">
          <Banner tone={errors.total ? 'bad' : 'warn'}>
            {errors.total || `The lines total differs from ZRA by ${money(T.diff)} ${cur}.`}{' '}
            <label className="ml-2 inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={S.acceptDiff}
                onChange={(e) => {
                  upd((x) => ({ ...x, acceptDiff: e.target.checked }))
                  dropErr('total')
                }}
              />{' '}
              Accept the difference
            </label>
          </Banner>
        </div>
      )}
      {source === 'asycuda' &&
        (() => {
          const cp = L.cost_products ?? {}
          const ok = !!(cp.duty || cp.vat)
          return (
            <div className="mt-4 flex flex-col gap-1 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!ok}
                  checked={S.costs.enabled}
                  onChange={(e) => {
                    upd((x) => ({ ...x, costs: { ...x.costs, enabled: e.target.checked } }))
                    dropErr('costs')
                  }}
                />{' '}
                Add duty &amp; import VAT as cost lines
              </label>
              <span className="text-xs text-text-muted">
                {ok
                  ? `Paid to customs in ${L.currency}; added as 0 % service lines (${[cp.duty?.ref, cp.vat?.ref].filter(Boolean).join(', ')}), never sent to ZRA or stock.${S.costs.enabled ? ` Duty ${money(calc.costs.duty)} · Import VAT ${money(calc.costs.vat)} ${L.currency}` : ''}`
                  : 'Not available: set ZRA_IMPORT_DUTY_PRODUCT / ZRA_IMPORT_VAT_PRODUCT (service product id or ref) in the setup.'}
              </span>
              {errors.costs && <Banner tone="bad">{errors.costs}</Banner>}
            </div>
          )
        })()}
    </>
  )

  const tr = S.stock.transfer
  const setTr = (patch: Partial<State['stock']['transfer']>) => upd((x) => ({ ...x, stock: { ...x.stock, transfer: { ...x.stock.transfer, ...patch } } }))
  const stock = !L.stock_on_bill ? (
    <>
      <H>Stock</H>
      <Banner tone="info">Stock is not received from supplier invoices on this company (stock setting), so no movement will be made.</Banner>
    </>
  ) : !calc.hasStock ? (
    <>
      <H>Stock</H>
      <Banner tone="info">The included lines are services — no stock movement.</Banner>
    </>
  ) : (
    <>
      <H>Receive into</H>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Field
          label={
            <>
              Receiving warehouse <Req />
            </>
          }
          error={errors.warehouse_id}
        >
          <select value={S.stock.warehouse_id} onChange={(e) => upd((x) => ({ ...x, stock: { ...x.stock, warehouse_id: e.target.value } }))} className={ACWS_CONTROL}>
            <option value="">Choose…</option>
            {L.warehouses.map((w) => (
              <option key={w.id} value={String(w.id)}>
                {w.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-6">
        <H>
          Transfer to another entity <span className="text-sm font-normal text-text-muted">(optional)</span>
        </H>
        {!L.entities.length ? (
          <p className="text-sm text-text-muted">You have access to no other entity, so stock stays in the receiving warehouse.</p>
        ) : !D.rights.move ? (
          <p className="text-sm text-text-muted">You need the stock movement right to transfer stock.</p>
        ) : (
          <>
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={tr.enabled} onChange={(e) => setTr({ enabled: e.target.checked })} /> Move some of the received stock to another entity / branch
            </label>
            {tr.enabled && (
              <div className="mt-3 flex flex-col gap-3">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <Field
                    label={
                      <>
                        Destination entity <Req />
                      </>
                    }
                    error={errors.transfer_entity}
                  >
                    <select
                      value={tr.entity}
                      onChange={(e) => {
                        const v = e.target.value
                        setTr({ entity: v, warehouse_id: '' })
                        setTargetWh([])
                        if (v)
                          wizEntityWarehouses(v)
                            .then((w) => {
                              setTargetWh(w)
                              if (w.length === 1) setTr({ warehouse_id: String(w[0].id) })
                            })
                            .catch((err) => setToast(err instanceof Error ? err.message : 'Request failed'))
                      }}
                      className={ACWS_CONTROL}
                    >
                      <option value="">Choose…</option>
                      {L.entities.map((x) => (
                        <option key={x.id} value={String(x.id)}>
                          {x.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field
                    label={
                      <>
                        Destination warehouse <Req />
                      </>
                    }
                    error={errors.transfer_warehouse}
                  >
                    <select disabled={!tr.entity} value={tr.warehouse_id} onChange={(e) => setTr({ warehouse_id: e.target.value })} className={ACWS_CONTROL}>
                      <option value="">{tr.entity ? 'Choose…' : 'Pick the entity first'}</option>
                      {targetWh.map((w) => (
                        <option key={w.id} value={String(w.id)}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {errors.transfer_qty && <Banner tone="bad">{errors.transfer_qty}</Banner>}
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table data-no-autopage data-no-sort className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className="px-2 py-2 text-left">Product</th>
                        <th className="px-2 py-2 text-right">Received (base unit)</th>
                        <th className="px-2 py-2 text-right">Transfer qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calc.stockRows.map((r) => (
                        <tr key={r.key} className="border-t border-border">
                          <td className="px-2 py-2">
                            <b className="font-mono">{r.product.ref}</b> {r.product.label}
                          </td>
                          <td className="px-2 py-2 text-right">{r.received}</td>
                          <td className="px-2 py-2 text-right">
                            <span className="inline-flex items-start gap-1.5">
                              {num(`transfer_qty.${r.key}`, tr.qty[r.key] ?? '', (v) => setTr({ qty: { ...tr.qty, [r.key]: v } }), `Transfer quantity for ${r.product.ref}`)}
                              <button type="button" onClick={() => setTr({ qty: { ...tr.qty, [r.key]: String(r.received) } })} aria-label={`Transfer all of ${r.product.ref}`} className={`${ACWS_BTN} py-1 text-xs`}>
                                All
                              </button>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-sm text-text-muted">
                  Two linked movements per product (out of the receiving warehouse, into the destination), movement code ZRAWZ-&lt;invoice ref&gt;. The ZRA stock master is not adjusted for the transfer.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </>
  )

  const P = S.pay
  const setPay = (patch: Partial<State['pay']>) => upd((x) => ({ ...x, pay: { ...x.pay, ...patch } }))
  const wh = L.warehouses.find((w) => String(w.id) === S.stock.warehouse_id)?.label
  const ent = L.entities.find((x) => String(x.id) === tr.entity)?.label
  const inc = S.lines.filter((l) => !l.skip)
  const inBase = n(P.amount) / (n(S.hdr.rate) || 1)
  const confirmStep = (
    <>
      <H>
        Payment <span className="text-sm font-normal text-text-muted">(optional)</span>
      </H>
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={P.enabled}
          onChange={(e) => {
            const on = e.target.checked
            setPay({ enabled: on, ...(on && !P.amount && !calc.foreign ? { amount: String(r2(T.ttc)) } : {}) })
          }}
        />{' '}
        Record a payment now
      </label>
      {P.enabled && (
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Field
            label={
              <>
                Bank account <Req />
              </>
            }
            error={errors.pay_account}
          >
            <select
              value={P.fk_account}
              onChange={(e) => {
                setPay({ fk_account: e.target.value })
                dropErr('pay_account')
              }}
              className={ACWS_CONTROL}
            >
              <option value="">Choose…</option>
              {L.banks.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={
              <>
                Amount ({calc.payCur() || calc.bankCur()}) <Req />
              </>
            }
            error={errors.pay_amount}
          >
            <input inputMode="decimal" value={P.amount} onChange={(e) => setPay({ amount: e.target.value })} className={ACWS_CONTROL} />
            {calc.payInInvoiceCur() ? (
              <span className="text-xs text-text-muted">
                Paid in {D.currency} = {money(inBase)} {L.currency} at the invoice rate
              </span>
            ) : calc.foreign ? (
              <span className="text-xs text-text-muted">Bank amount in {L.currency}</span>
            ) : null}
          </Field>
          <Field
            label={
              <>
                Method <Req />
              </>
            }
            error={errors.pay_mode}
          >
            <select value={P.mode_id} onChange={(e) => setPay({ mode_id: e.target.value })} className={ACWS_CONTROL}>
              <option value="">Choose…</option>
              {L.payment_modes.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label={
              <>
                Date <Req />
              </>
            }
            error={errors.pay_date}
          >
            <input type="date" value={P.date} onChange={(e) => setPay({ date: e.target.value })} className={ACWS_CONTROL} />
          </Field>
          <Field label="Note">
            <input value={P.note} onChange={(e) => setPay({ note: e.target.value })} className={ACWS_CONTROL} />
          </Field>
        </div>
      )}
      <div className="mt-6">
        <H>Review</H>
        <Kv
          rows={
            [
              ['Supplier', S.hdr.supplierName],
              ['Supplier invoice no', <span key="ref" className="font-mono">{D.ref_supplier}</span>],
              ['Invoice date', fmtDate(S.hdr.date)],
              ['Lines', `${inc.length} of ${S.lines.length} item(s)`],
              [
                'Total',
                <Fragment key="total">
                  <b>
                    {money(T.ttc)} {cur}
                  </b>{' '}
                  (tax {money(T.tax)})
                </Fragment>,
              ],
              ...(calc.foreign ? [['Rate', S.hdr.rate] as [string, ReactNode]] : []),
              ['Stock', L.stock_on_bill && calc.hasStock ? `Receive into ${wh || '—'}` : 'No movement'],
              ...(tr.enabled ? [['Transfer', `To ${ent || '—'}`] as [string, ReactNode]] : []),
              ['Payment', P.enabled ? `${money(n(P.amount))} ${calc.payCur()}${calc.payInInvoiceCur() ? ` (= ${money(inBase)} ${L.currency})` : ''}` : 'None — pay later'],
              ...(S.costs.enabled ? [['Import cost lines', `Duty ${money(calc.costs.duty)} · VAT ${money(calc.costs.vat)} ${L.currency}`] as [string, ReactNode]] : []),
              ['ZRA', L.zra ? (source === 'purchase' ? 'Purchase confirmation sent to ZRA (savePurchase) on validation' : 'Import stock sent to ZRA (sarTyCd 01) on validation') : 'ZRA module off'],
            ] as Array<[string, ReactNode]>
          }
        />
      </div>
      {progress && (
        <div className="mt-6">
          <H>Progress</H>
          <ol aria-live="polite" className="flex flex-col gap-1 text-sm">
            {progress.map((p, i) => (
              <li key={i} className={p.ok === true ? 'text-success-fg' : p.ok === false ? 'text-danger' : 'text-text'}>
                {p.ok === true ? '✓' : p.ok === false ? '✕' : <Loader2 size={13} className="inline animate-spin" />} {p.text}
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  )

  const body = [details, items, stock, confirmStep][step - 1]
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <BannerNote>
        {source === 'purchase'
          ? 'Check the supplier and items, receive the stock, optionally pay — then confirm the purchase to ZRA.'
          : 'Check the supplier and items of the declaration, receive the stock, optionally pay — then create the import invoice.'}
      </BannerNote>
      <InBanner>
        <Link to={back} className={ACWS_BTN}>
          <ArrowLeft size={14} /> Back to list
        </Link>
      </InBanner>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        <nav role="tablist" aria-label="Wizard steps" className="flex flex-wrap gap-1.5">
          {STEPS.map((s, i) => {
            const k = i + 1
            const now = k === step
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={now}
                aria-current={now ? 'step' : undefined}
                onClick={() => go(k)}
                className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${now ? 'bg-brand text-white' : done[k] ? 'bg-success-bg text-success-fg' : 'text-text-muted hover:bg-surface-hover'}`}
              >
                <b className={`grid h-5 w-5 place-items-center rounded-full text-xs ${now ? 'bg-white/25' : 'bg-surface-hover'}`}>{done[k] && !now ? '✓' : k}</b>
                {s}
              </button>
            )
          })}
        </nav>
        <div className="flex items-center gap-2 text-sm">
          <AcwsBadge tone="info">{source === 'purchase' ? 'ZRA purchase' : 'ASYCUDA import'}</AcwsBadge> <b className="font-mono">{D.ref_supplier}</b>
        </div>
      </div>
      {D.existing && (
        <Banner tone="warn">
          An invoice already exists for this item:{' '}
          <Link to={ROUTES.vendorInvoiceDetail.replace(':id', String(D.existing.id))} className="font-semibold underline">
            {D.existing.ref}
          </Link>
          . Confirming is disabled.
        </Banner>
      )}
      {!D.schema_ok && <Banner tone="bad">The wizard lock columns (wizard_status … on llx_zrapurchases / llx_asycudaimport) are missing. Re-enable the ZRA module (or run the database structure installer) before confirming.</Banner>}
      {!canCreate && <Banner tone="warn">You can review this item but you need the right to create supplier invoices to confirm it.</Banner>}
      <section role="tabpanel" aria-label={STEPS[step - 1]} className="rounded-xl border border-border bg-surface p-4">
        {body}
      </section>
      {toast && (
        <p role="status" className="text-sm text-danger">
          {toast}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => {
              setErrors({})
              setStep(step - 1)
            }}
            className={ACWS_BTN}
          >
            <ArrowLeft size={14} /> Back
          </button>
        ) : (
          <Link to={back} className={ACWS_BTN}>
            Cancel
          </Link>
        )}
        <span className="text-sm text-text-muted">
          Total{' '}
          <b className="text-text">
            {money(T.ttc)} {cur}
          </b>
        </span>
        {step < 4 ? (
          <button type="button" onClick={() => go(step + 1)} className={ACWS_PRIMARY}>
            Next: {STEPS[step]} <ArrowRight size={14} />
          </button>
        ) : (
          <button type="button" disabled={!!D.existing || !D.schema_ok || !canCreate || busy} onClick={() => void confirm()} className={ACWS_PRIMARY}>
            {busy ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Working…
              </>
            ) : (
              <>
                <Check size={14} /> Confirm and create invoice
              </>
            )}
          </button>
        )}
      </div>
    </div>
  )
}
