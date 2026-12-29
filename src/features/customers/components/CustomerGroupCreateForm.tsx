import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Check, Info, LoaderCircle, Percent, Tags, TriangleAlert } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { formatMoney, formatNumber } from '../../../utils/format'
import {
  checkGroupLabel,
  groupMethodText,
  useCreateCustomerGroup,
  useCustomerGroupDetail,
  useGroupProducts,
  useUpdateCustomerGroup,
  PRODUCTS_PAGE_SIZE,
  type CustomerGroupDetail,
} from '../customerGroups.queries'

// New / Edit customer group, drawn as the live wizard (societe/new_card.php#new and #edit/<id>, societe/js/customer-groups-ws.js, newecuenta
// 28 Dec 2026): 1 Details -> 2 Pricing -> 3 Review -> 4 Done. The same calls as the live page on societe/fapi/customer_group.php: check_label,
// products (the price grid), create / update (prices + remove_prices) and get (edit).

export const btn = 'inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50'
export const btnPrimary = 'inline-flex h-9 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white! hover:bg-brand-hover disabled:opacity-60'
const btnSm = 'inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-50'
const input = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const th = 'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'

// K.num of the live page: the number as typed, no forced decimals ("16.5")
const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}
const r2 = (n: number) => Math.round(n * 100) / 100

export function GroupEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="status" className="px-4 py-8 text-center">
      <p className="font-semibold text-text!">{title}</p>
      {children && <p className="mt-1 text-sm text-text-muted">{children}</p>}
    </div>
  )
}

const STEPS = ['Details', 'Pricing', 'Review', 'Done']
function Stepper({ step }: { step: number }) {
  return (
    <Card className="!h-auto !flex-row flex-wrap items-center gap-y-2 !px-4 !py-3">
      <div aria-label="Wizard progress" className="flex w-full flex-wrap items-center gap-y-2">
        {STEPS.map((s, i) => {
          const n = i + 1
          const st = n < step ? 'done' : n === step ? 'now' : 'next'
          return (
            <div key={s} aria-current={st === 'now' ? 'step' : undefined} className={`flex min-w-[120px] items-center ${i < 3 ? 'flex-1' : ''}`}>
              <span
                className={`mr-2 inline-flex h-[26px] w-[26px] items-center justify-center rounded-full text-xs font-bold ${st === 'done' ? 'bg-emerald-600 text-white' : st === 'now' ? 'bg-brand text-white' : 'bg-slate-400/25 text-slate-500'}`}
              >
                {st === 'done' ? '✓' : n}
              </span>
              <span className={`text-[13px] text-text! ${st === 'now' ? 'font-bold' : 'font-medium'}`}>{s}</span>
              {i < 3 && <span className={`mx-2.5 h-0.5 flex-1 ${n < step ? 'bg-emerald-600' : 'bg-border'}`} />}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function Field({ label, required, help, error, children }: { label: string; required?: boolean; help?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-[240px] flex-1 flex-col gap-1">
      <span className="text-[13px] font-semibold text-text!">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
      {help && <span className="text-xs text-text-muted">{help}</span>}
      <span role="alert" className="text-xs text-danger">
        {error}
      </span>
    </div>
  )
}

interface GroupValues {
  label: string
  description: string
  method: 1 | 2
  discount: string
  discountType: 0 | 1
}
type ProductInfo = { ref: string; label: string; sellPrice: number | null; taxRate: number }

// Live wizard state W: the group, the prices as typed ('' = cleared), the stored prices (edit) and what is known about each product.
function initialState(g?: CustomerGroupDetail) {
  const values: GroupValues = g
    ? { label: g.label, description: g.description ?? '', method: g.discountMethod === 2 ? 2 : 1, discount: g.discountMethod === 1 ? String(g.discount) : '', discountType: g.discountType === 1 ? 1 : 0 }
    : { label: '', description: '', method: 1, discount: '', discountType: 0 }
  const prices: Record<number, string> = {}
  const stored: Record<number, number> = {}
  const info: Record<number, ProductInfo> = {}
  for (const p of g?.prices ?? []) {
    stored[p.productId] = p.price
    prices[p.productId] = String(p.price)
    info[p.productId] = { ref: p.ref, label: p.label, sellPrice: null, taxRate: p.taxRate }
  }
  return { values, prices, stored, info }
}

// changes(): what step 3 counts and what is sent.
function priceChanges(prices: Record<number, string>, stored: Record<number, number>) {
  const set: Array<{ productId: number; price: number }> = []
  const removed: number[] = []
  let added = 0
  let changed = 0
  for (const [k, raw] of Object.entries(prices)) {
    const id = Number(k)
    const v = String(raw).trim()
    const had = stored[id] != null
    if (v === '') {
      if (had) removed.push(id)
      continue
    }
    set.push({ productId: id, price: num(v) ?? 0 })
    if (!had) added += 1
    else if (num(v) !== Number(stored[id])) changed += 1
  }
  return { set, removed, added, changed }
}

export function CustomerGroupWizard({ id }: { id?: string }) {
  const detail = useCustomerGroupDetail(id)
  // "Create another" opens the route again: a new location key starts a fresh wizard
  const { key: locationKey } = useLocation()
  const back = id ? ROUTES.customerGroupDetail.replace(':id', id) : ROUTES.customerGroupList
  if (id && detail.isError)
    return (
      <div className="px-[16px] py-4">
        <GroupEmpty title="Could not load the group">{detail.error?.message}</GroupEmpty>
        <div className="text-center">
          <Link to={ROUTES.customerGroupList} className={btn}>
            ← All groups
          </Link>
        </div>
      </div>
    )
  if (id && !detail.data)
    return (
      <div role="status" aria-busy="true" className="flex items-center gap-2 px-[16px] py-6 text-sm text-text-muted">
        <LoaderCircle size={16} className="animate-spin" /> Loading…
      </div>
    )
  return <WizardBody key={`${id ?? 'new'}-${locationKey}`} id={id} original={detail.data} back={back} />
}

function WizardBody({ id, original, back }: { id?: string; original?: CustomerGroupDetail; back: string }) {
  const navigate = useNavigate()
  const confirm = useConfirm()
  const createGroup = useCreateCustomerGroup()
  const updateGroup = useUpdateCustomerGroup()
  const [start] = useState(() => initialState(original))
  const [step, setStep] = useState(1)
  const [g, setG] = useState<GroupValues>(start.values)
  const [prices, setPrices] = useState<Record<number, string>>(start.prices)
  const stored = start.stored
  const info = useRef<Record<number, ProductInfo>>(start.info)
  // W.info: every product seen in the grid, so "Only products with a group price" can list rows of other pages
  const remember = useCallback((rows: Array<ProductInfo & { productId: number }>) => {
    for (const r of rows) info.current[r.productId] = { ref: r.ref, label: r.label, sellPrice: r.sellPrice, taxRate: r.taxRate }
  }, [])
  const known = useCallback((pid: number) => info.current[pid], [])
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<{ label?: string; discount?: string }>({})
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'warn' | 'bad' } | null>(null)
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<{ id: number; prices: number } | null>(null)
  const labelSeq = useRef(0)
  const saving = createGroup.isPending || updateGroup.isPending
  const isEdit = Boolean(id)

  // The live page asks before leaving a wizard with unsaved changes.
  useEffect(() => {
    if (!dirty || step === 4) return
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty, step])

  async function leave(to: string) {
    if (dirty && step < 4) {
      const ok = await confirm({ title: 'Leave the wizard?', message: 'Your changes are not saved.', warningTitle: '', confirmLabel: 'Leave', variant: 'default' })
      if (!ok) return
    }
    navigate(to)
  }

  const set = (patch: Partial<GroupValues>) => {
    setG((cur) => ({ ...cur, ...patch }))
    setDirty(true)
  }
  const goTo = (n: number) => {
    setStep(n)
    window.scrollTo?.({ top: 0 })
  }

  // checkLabel(): false = taken, true = free (or the check failed: the server re-checks on save)
  async function checkLabel(): Promise<boolean> {
    const v = g.label.trim()
    if (!v) return false
    const my = ++labelSeq.current
    try {
      const res = await checkGroupLabel(v, id)
      if (my === labelSeq.current) setErrors((e) => ({ ...e, label: res.available ? '' : 'Another group already uses this name.' }))
      return res.available
    } catch {
      return true
    }
  }

  async function nextFromDetails() {
    if (!g.label.trim()) {
      setErrors((e) => ({ ...e, label: 'Enter a group name.' }))
      document.getElementById('cgLabel')?.focus()
      return
    }
    setChecking(true)
    const ok = await checkLabel()
    setChecking(false)
    if (!ok) {
      document.getElementById('cgLabel')?.focus()
      return
    }
    setNotice(null)
    goTo(2)
  }

  function nextFromPricing() {
    if (g.method === 1) {
      const d = num(g.discount)
      if (d === null || d < 0 || d > 100) {
        setErrors((e) => ({ ...e, discount: 'Enter a percentage between 0 and 100.' }))
        document.getElementById('cgDiscount')?.focus()
        return
      }
      if (Math.round(d) !== d) {
        set({ discount: String(Math.round(d)) })
        setNotice({ text: `Percentages are stored as whole numbers — rounded to ${Math.round(d)} %.`, tone: 'warn' })
      } else setNotice(null)
    } else {
      const bad = Object.values(prices).filter((v) => String(v).trim() !== '' && (num(v) === null || (num(v) as number) < 0))
      if (bad.length) {
        setNotice({ text: `${bad.length} product price(s) are not valid numbers ≥ 0.`, tone: 'bad' })
        return
      }
      setNotice(null)
    }
    goTo(3)
  }

  async function save() {
    const ch = priceChanges(prices, stored)
    const input = {
      label: g.label.trim(),
      description: g.description,
      discountMethod: g.method,
      discount: g.method === 1 ? (num(g.discount) ?? 0) : 0,
      discountType: g.method === 1 ? g.discountType : 0,
      ...(g.method === 2 ? { prices: ch.set, removePrices: ch.removed } : {}),
    }
    setNotice(null)
    try {
      const res = id ? await updateGroup.mutateAsync({ id: Number(id), input }) : await createGroup.mutateAsync(input)
      setDirty(false)
      setResult({ id: Number(res.id), prices: res.pricesSaved })
      goTo(4)
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Request failed'
      // 409 = the name is taken: back to step 1 with the message under the name (live save()).
      if (/already|exists|unique/i.test(msg)) {
        setNotice({ text: `${msg} — change the name.`, tone: 'bad' })
        setErrors((er) => ({ ...er, label: msg }))
        goTo(1)
        return
      }
      setNotice({ text: msg, tone: 'bad' })
    }
  }

  const title = isEdit ? `Edit customer group${original ? ` — ${original.label}` : ''}` : 'New customer group'
  const noticeEl = notice && (
    <p role={notice.tone === 'bad' ? 'alert' : 'status'} className={`text-sm ${notice.tone === 'bad' ? 'text-danger' : notice.tone === 'warn' ? 'text-warning-fg' : 'text-success-fg'}`}>
      {notice.text}
    </p>
  )

  return (
    <div className="flex flex-col gap-3 px-[16px] py-4">
      {/* data-banner-keep: the live wizard prints "← All groups  New customer group" under its page heading */}
      <div data-banner-keep className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => void leave(back)}>
          ← {isEdit ? 'Back to group' : 'All groups'}
        </button>
        <h2 className="m-0 text-[17px] font-semibold text-text!">{title}</h2>
      </div>
      <Stepper step={step} />

      {step === 1 && (
        <>
          <Card className="!h-auto">
            <h3 className="mb-1 text-[15px] font-semibold text-text!">Group details</h3>
            <p className="mb-3 text-sm text-text-muted">The name is what you pick on the customer card.</p>
            <div className="flex flex-wrap gap-4">
              <Field label="Group name" required help="Must be unique." error={errors.label}>
                <input
                  id="cgLabel"
                  aria-label="Group name"
                  maxLength={500}
                  autoComplete="off"
                  autoFocus
                  value={g.label}
                  placeholder="e.g. Wholesale, VIP, Staff"
                  aria-invalid={errors.label ? true : undefined}
                  onChange={(e) => {
                    set({ label: e.target.value })
                    setErrors((er) => ({ ...er, label: '' }))
                  }}
                  onBlur={() => void checkLabel()}
                  className={`${input} ${errors.label ? '!border-danger' : ''}`}
                />
              </Field>
              <Field label="Description">
                <textarea
                  aria-label="Description"
                  rows={2}
                  maxLength={500}
                  value={g.description}
                  placeholder="Who belongs to this group (optional)"
                  onChange={(e) => set({ description: e.target.value })}
                  style={{ minHeight: '3.5rem' }}
                  className={`${input} h-auto resize-y py-2`}
                />
              </Field>
            </div>
          </Card>
          {noticeEl}
          <div className="flex justify-end gap-2">
            <button type="button" className={btn} onClick={() => void leave(back)}>
              Cancel
            </button>
            <button type="button" className={btnPrimary} disabled={checking} onClick={() => void nextFromDetails()}>
              Next: pricing →
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <Card className="!h-auto">
            <h3 className="mb-1 text-[15px] font-semibold text-text!">How should this group be priced?</h3>
            <p className="mb-3 text-sm text-text-muted">Pick one method. You can change it later.</p>
            <div role="radiogroup" aria-label="Pricing method" className="flex flex-wrap gap-3">
              {(
                [
                  [1, <Percent key="p" size={14} />, 'Percentage on every price', 'One rule for all products — e.g. 10 % off for wholesale.'],
                  [2, <Tags key="t" size={14} />, 'Own price per product', 'Set a fixed group price for chosen products; others keep the normal price.'],
                ] as const
              ).map(([val, icon, label, text]) => {
                const on = g.method === val
                return (
                  <label key={val} className={`flex min-w-[260px] flex-1 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${on ? 'border-brand bg-brand/10' : 'border-transparent bg-surface-alt'}`}>
                    <input type="radio" name="cgMethod" value={val} checked={on} onChange={() => set({ method: val })} className="mt-1" />
                    <span>
                      <span className="inline-flex items-center gap-1 font-bold text-text!">
                        {icon} {label}
                      </span>
                      <br />
                      <span className="text-[12.5px] text-text-muted">{text}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </Card>
          {g.method === 1 ? (
            <PercentPanel g={g} error={errors.discount} onChange={(patch) => (set(patch), setErrors((er) => ({ ...er, discount: '' })))} />
          ) : (
            <PricePanel id={id} prices={prices} remember={remember} known={known} onPrices={(next) => (setPrices(next), setDirty(true))} onNotice={setNotice} />
          )}
          {noticeEl}
          <div className="flex justify-between gap-2">
            <button type="button" className={btn} onClick={() => (setNotice(null), goTo(1))}>
              ← Details
            </button>
            <button type="button" className={btnPrimary} onClick={nextFromPricing}>
              Next: review →
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <ReviewStep g={g} isEdit={isEdit} original={original} prices={prices} stored={stored} notice={noticeEl} saving={saving} onBack={() => (setNotice(null), goTo(2))} onSave={() => void save()} />
      )}

      {step === 4 && result && (
        <Card className="!h-auto items-center !p-7 text-center">
          <div className="inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600">
            <Check size={24} />
          </div>
          <h3 className="mb-1 mt-2.5 text-lg font-semibold text-text!">
            {g.label}
            {original ? ' saved' : ' created'}
          </h3>
          <p className="mb-4 text-sm text-text-muted">
            {g.method === 1 ? groupMethodText({ discountMethod: 1, discount: num(g.discount) ?? 0, discountType: g.discountType }) : `${result.prices} product price change(s) saved`}. Assign the group to
            customers on their card.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link to={ROUTES.customerGroupDetail.replace(':id', String(result.id))} className={btnPrimary}>
              View group
            </Link>
            <button type="button" className={btn} onClick={() => navigate(ROUTES.customerGroupCreate, { state: { again: Date.now() } })}>
              Create another
            </button>
            <Link to={ROUTES.customerGroupList} className={btn}>
              All groups
            </Link>
          </div>
        </Card>
      )}
    </div>
  )
}

function PercentPanel({ g, error, onChange }: { g: GroupValues; error?: string; onChange: (patch: Partial<GroupValues>) => void }) {
  const d = num(g.discount) ?? 0
  const f = g.discountType === 1 ? 1 + d / 100 : 1 - d / 100
  return (
    <Card className="!h-auto">
      <div className="flex flex-wrap items-start gap-4">
        <Field label="Percentage" required help="Whole number, 0–100." error={error}>
          <input
            id="cgDiscount"
            aria-label="Percentage"
            type="number"
            min={0}
            max={100}
            step={1}
            inputMode="numeric"
            value={g.discount}
            aria-invalid={error ? true : undefined}
            onChange={(e) => onChange({ discount: e.target.value })}
            className={`${input} max-w-[160px] ${error ? '!border-danger' : ''}`}
          />
        </Field>
        <div className="flex min-w-[240px] flex-1 flex-col gap-1">
          <span className="text-[13px] font-semibold text-text!">Direction</span>
          <div role="radiogroup" aria-label="Direction" className="inline-flex w-fit gap-1 rounded-lg bg-surface p-1">
            {(
              [
                [0, 'Decrease (discount)'],
                [1, 'Increase (mark-up)'],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={g.discountType === t}
                onClick={() => onChange({ discountType: t })}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${g.discountType === t ? 'bg-brand text-white!' : 'text-brand hover:bg-surface-hover'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2.5 text-[13px] text-text-muted">
        Example: a product sold at <b className="text-text!">{formatMoney(100)}</b> costs <b className="text-text!">{formatMoney(100 * f)}</b> for this group.
      </div>
    </Card>
  )
}

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function Diff({ row, value }: { row?: { sellPrice: number | null }; value: string }) {
  const x = num(value)
  if (x === null || !row || row.sellPrice == null || !row.sellPrice) return <span className="text-text-faint">—</span>
  const pc = ((x - row.sellPrice) / row.sellPrice) * 100
  return <span className={pc < 0 ? 'text-emerald-600 dark:text-emerald-400' : pc > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-text-muted'}>{`${pc > 0 ? '+' : ''}${r2(pc)} %`}</span>
}

// pricePanel(): the product grid of the "Own price per product" method.
function PricePanel({
  id,
  prices,
  remember,
  known,
  onPrices,
  onNotice,
}: {
  id?: string
  prices: Record<number, string>
  remember: (rows: Array<ProductInfo & { productId: number }>) => void
  known: (productId: number) => ProductInfo | undefined
  onPrices: (next: Record<number, string>) => void
  onNotice: (n: { text: string; tone: 'ok' | 'warn' | 'bad' } | null) => void
}) {
  const [q, setQ] = useState('')
  const search = useDebounced(q.trim(), 350)
  const [offset, setOffset] = useState(0)
  const [only, setOnly] = useState(false)
  const [pct, setPct] = useState('')
  const products = useGroupProducts(id, search, offset, PRODUCTS_PAGE_SIZE)
  const rows = products.data?.rows

  useEffect(() => {
    if (rows) remember(rows)
  }, [rows, remember])

  const priced = Object.values(prices).filter((v) => String(v).trim() !== '').length
  const visible: Array<{ productId: number; ref: string; label: string; sellPrice: number | null; taxRate: number }> = only
    ? Object.keys(prices)
        .filter((k) => String(prices[Number(k)]).trim() !== '')
        .map((k) => {
          const pid = Number(k)
          const r = rows?.find((x) => x.productId === pid)
          const seen = known(pid)
          return r ?? { productId: pid, ref: seen?.ref ?? '', label: seen?.label ?? '', sellPrice: seen?.sellPrice ?? null, taxRate: seen?.taxRate ?? 0 }
        })
    : (rows ?? [])

  function fill() {
    const p = num(pct)
    if (p === null || p < 0 || p > 100) {
      onNotice({ text: 'Enter a percentage between 0 and 100 to fill from the selling price.', tone: 'bad' })
      return
    }
    const next = { ...prices }
    let n = 0
    for (const r of visible) {
      if (r.sellPrice != null) {
        next[r.productId] = String(r2(r.sellPrice * (1 - p / 100)))
        n += 1
      }
    }
    onPrices(next)
    onNotice({ text: `${n} row(s) filled at selling price −${p} %.`, tone: 'ok' })
  }

  return (
    <Card className="!h-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" aria-label="Search products" placeholder="Search ref or name…" value={q} onChange={(e) => (setQ(e.target.value), setOffset(0))} className={`${input} max-w-[260px]`} />
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-brand/10 px-2 py-1 text-xs font-semibold text-text!">
            <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Only products with a group price
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-text-muted">{priced} product(s) priced</span>
          <input type="number" step="any" placeholder="%" aria-label="Percent of selling price" value={pct} onChange={(e) => setPct(e.target.value)} className={`${input} !w-20`} />
          <button type="button" className={btnSm} title="Fill the group price of the rows shown from their selling price" onClick={fill}>
            Fill shown rows: selling price −%
          </button>
        </div>
      </div>
      <div className="mt-2">
        {products.isError && !only ? (
          <GroupEmpty title="Could not load products">{products.error?.message}</GroupEmpty>
        ) : !rows && !only ? (
          <div role="status" aria-busy="true" className="flex items-center gap-2 py-4 text-sm text-text-muted">
            <LoaderCircle size={16} className="animate-spin" /> Loading…
          </div>
        ) : visible.length === 0 ? (
          <GroupEmpty title={only ? 'No group prices yet' : 'No products'}>
            {only ? 'Untick the filter and type a group price next to a product.' : 'No product of this entity matches the search.'}
          </GroupEmpty>
        ) : (
          <>
            <div className="max-h-[460px] overflow-auto">
              <table data-no-autopage data-no-sort className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className={th}>
                      Ref
                    </th>
                    <th scope="col" className={th}>
                      Product
                    </th>
                    <th scope="col" className={`${th} !text-right`}>
                      Selling price (incl. tax)
                    </th>
                    <th scope="col" className={`${th} !text-right`}>
                      VAT %
                    </th>
                    <th scope="col" className={`${th} w-[170px] !text-right`}>
                      Group price
                    </th>
                    <th scope="col" className={`${th} !text-right`}>
                      Difference
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const v = prices[r.productId] ?? ''
                    const bad = v.trim() !== '' && (num(v) === null || (num(v) as number) < 0)
                    return (
                      <tr key={r.productId} className="border-b border-border/60">
                        <td className="px-3 py-2 text-text">{r.ref || `#${r.productId}`}</td>
                        <td className="px-3 py-2 text-text">{r.label}</td>
                        <td className="px-3 py-2 text-right text-text">{r.sellPrice != null ? formatMoney(r.sellPrice) : '—'}</td>
                        <td className="px-3 py-2 text-right text-text">{formatNumber(r.taxRate || 0)}</td>
                        <td className="px-3 py-1.5 text-right">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Group price for ${r.ref || r.productId}`}
                            value={v}
                            aria-invalid={bad ? true : undefined}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => onPrices({ ...prices, [r.productId]: e.target.value.trim() })}
                            className={`${input} !h-[30px] !px-2 text-right ${bad ? '!border-danger' : ''}`}
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Diff row={r} value={v} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {!only && (
              <div className="mt-2 flex justify-end gap-1.5">
                <button type="button" className={btnSm} disabled={!offset} onClick={() => setOffset(Math.max(0, offset - PRODUCTS_PAGE_SIZE))}>
                  ‹ Prev
                </button>
                <button type="button" className={btnSm} disabled={!products.data?.hasMore} onClick={() => setOffset(offset + PRODUCTS_PAGE_SIZE)}>
                  Next ›
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

function ReviewStep({
  g,
  isEdit,
  original,
  prices,
  stored,
  notice,
  saving,
  onBack,
  onSave,
}: {
  g: GroupValues
  isEdit: boolean
  original?: CustomerGroupDetail
  prices: Record<number, string>
  stored: Record<number, number>
  notice: ReactNode
  saving: boolean
  onBack: () => void
  onSave: () => void
}) {
  const ch = priceChanges(prices, stored)
  const storedCount = Object.keys(stored).length
  const row = (k: string, v: ReactNode) => (
    <tr className="border-b border-border/60">
      <th scope="row" className="w-[220px] px-3 py-2 text-left font-semibold text-text!">
        {k}
      </th>
      <td className="px-3 py-2 text-text">{v}</td>
    </tr>
  )
  const assigned = original?.customersAssigned ?? 0
  return (
    <>
      <Card className="!h-auto">
        <h3 className="mb-2 text-[15px] font-semibold text-text!">Check and {isEdit ? 'save' : 'create'}</h3>
        <table data-no-autopage data-no-sort className="w-full text-sm">
          <tbody>
            {row('Group name', <b>{g.label}</b>)}
            {row('Description', g.description || '—')}
            {row('Pricing', g.method === 1 ? groupMethodText({ discountMethod: 1, discount: num(g.discount) ?? 0, discountType: g.discountType }) : 'Own price per product')}
            {g.method === 2 &&
              row(
                'Product prices',
                <>
                  <b>{ch.set.length}</b> priced{isEdit ? ` · ${ch.added} new · ${ch.changed} changed · ${ch.removed.length} removed` : ''}
                </>,
              )}
            {original && row('Customers affected', `${formatNumber(assigned)} assigned third part${assigned === 1 ? 'y' : 'ies'}`)}
          </tbody>
        </table>
        {original && original.discountMethod === 2 && g.method === 1 && storedCount > 0 && (
          <p className="mt-2 flex items-center gap-1 text-sm text-text-muted">
            <Info size={14} /> The {storedCount} stored product price(s) are kept but not used while the group is on the percentage method.
          </p>
        )}
        {g.method === 2 && !ch.set.length && (
          <p className="mt-2 flex items-center gap-1 text-sm text-amber-600 dark:text-amber-400">
            <TriangleAlert size={14} /> No product has a group price — customers of this group will pay normal prices.
          </p>
        )}
      </Card>
      {notice}
      <div className="flex justify-between gap-2">
        <button type="button" className={btn} onClick={onBack}>
          ← Pricing
        </button>
        <button type="button" className={btnPrimary} disabled={saving} onClick={onSave}>
          {saving ? (
            <>
              <LoaderCircle size={14} className="animate-spin" /> Saving…
            </>
          ) : isEdit ? (
            'Save changes'
          ) : (
            'Create group'
          )}
        </button>
      </div>
    </>
  )
}
