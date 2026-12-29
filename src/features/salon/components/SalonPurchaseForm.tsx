import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Check, Pencil, Plus, X } from 'lucide-react'
import { salonGet, salonPost } from '../salon.api'
import { useSalonQuery } from '../salon.queries'
import { SearchPick } from './SalonPickers'
import { Field, SALON_BTN, SALON_BTN_PRIMARY, SALON_INPUT, SalonModal, money, qtyFmt } from './SalonUi'

// Purchases > "New purchase" (live NewPurchaseModal, three sections): the vendor's invoice, the items bought, and the warehouse / payment.
// Reads: vendorList (vendor search), purchaseRefCheck {vendor_id, ref} (is the invoice number used), purchaseProducts {q} (items), purchaseForm (warehouses, banks, payment types).
// Write: purchaseCreate {vendor_id, ref_supplier, date, warehouse_id, bank_id, paytype_id, paid, pay_date, lines: JSON [{product_id, qty, price}], zra_purchase_id, import_task}.
// Saving receives the goods into the warehouse and records the purchase with ZRA. Not built: New vendor from inside the form, and the ZRA "Use / Leave out" prefill.
interface Vendor {
  id: number
  name: string
  code?: string | null
  tpin?: string | null
}
interface Item {
  id: number
  ref?: string
  label: string
  type?: string
  vat?: number | null
  vat_code?: string | null
  price?: number
  stock?: number | null
}
interface Line {
  k: string
  product: Item
  qty: string
  price: string
}
interface RefCheck {
  exists?: boolean
  ref?: string
  other_vendor?: string
  other_ref?: string
}
interface FormData {
  warehouses: Array<{ id: number; label: string }>
  banks: Array<{ id: number; label: string }>
  paytypes: Array<{ id: number; label: string }>
  defaults?: { warehouse_id?: number; bank_id?: number; paytype_id?: number }
}

const buyVat = (p: Item) => (p.vat_code ? `VAT ${(Number(p.vat) || 0).toFixed(2)}% (${p.vat_code})` : `VAT ${(Number(p.vat) || 0).toFixed(2)}% · no VAT category`)
const today = () => new Date().toISOString().slice(0, 10)
const BLANK = { product: null as Item | null, qty: '1', price: '' }

export function SalonPurchaseForm({ vendor, onClose }: { vendor?: Vendor | null; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useSalonQuery<FormData>('purchaseForm')
  const fd = form.data
  const [v, setV] = useState<Vendor | null>(vendor ?? null)
  const [f, setF] = useState({ ref: '', date: today(), wh: '', bank: '', pt: '', paid: true, paydate: today() })
  const [lines, setLines] = useState<Line[]>([])
  const [entry, setEntry] = useState(BLANK)
  const [editK, setEditK] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<{ field: string; msg: string } | null>(null)
  const [refChk, setRefChk] = useState<(RefCheck & { for: string }) | null>(null)

  useEffect(() => {
    const d = fd?.defaults
    if (d) setF((x) => ({ ...x, wh: x.wh || String(d.warehouse_id || ''), bank: x.bank || String(d.bank_id || ''), pt: x.pt || String(d.paytype_id || '') }))
  }, [fd])
  // Is the invoice number already used? Checked while typing, as the live form does.
  useEffect(() => {
    const ref = f.ref.trim()
    if (!ref) {
      setRefChk(null)
      return
    }
    let live = true
    const t = setTimeout(() => {
      salonGet<RefCheck>('purchaseRefCheck', { vendor_id: v ? v.id : 0, ref })
        .then((d) => live && setRefChk({ ...d, for: ref }))
        .catch(() => live && setRefChk(null))
    }, 350)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [f.ref, v])

  const refNow = refChk && refChk.for === f.ref.trim() ? refChk : null
  const refDup = !!refNow && (!!refNow.exists || !!refNow.other_vendor)
  const lineTotal = (l: { qty: string; price: string }) => (parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0)
  const total = lines.reduce((t, l) => t + lineTotal(l), 0)
  const vatIn = lines.reduce((t, l) => {
    const lt = lineTotal(l)
    const r = Number(l.product.vat) || 0
    return t + (r > 0 ? lt - lt / (1 + r / 100) : 0)
  }, 0)
  const bad = (k: string) => (err?.field === k ? 'border-danger-fg!' : '')

  const putEntry = () => {
    const m = !entry.product ? 'Choose a product.' : !(parseFloat(entry.qty) > 0) ? 'Enter a quantity above 0.' : entry.price === '' || parseFloat(entry.price) < 0 ? 'Enter the unit price.' : ''
    if (m) return setErr({ field: 'entry', msg: m })
    const row = { ...entry, product: entry.product as Item }
    if (editK) setLines((ls) => ls.map((l) => (l.k === editK ? { ...row, k: editK } : l)))
    else setLines((ls) => [...ls, { ...row, k: Math.random().toString(36).slice(2) }])
    setEntry(BLANK)
    setEditK(null)
    setErr(null)
  }
  const save = async () => {
    const miss: [string, string] | null = !v
      ? ['vendor', 'Choose the vendor.']
      : !f.ref.trim()
        ? ['ref_supplier', 'Enter the vendor invoice number.']
        : refDup
          ? ['ref_supplier', refNow?.exists ? `Invoice ${f.ref.trim()} from ${v.name} is already recorded as ${refNow.ref}.` : `Invoice number ${f.ref.trim()} is already used by ${refNow?.other_vendor} (${refNow?.other_ref}).`]
          : !f.date
            ? ['date', 'Enter the invoice date.']
            : editK
              ? ['entry', 'Finish editing the item: press Update item or Cancel.']
              : entry.product
                ? ['entry', `Press Add item to put ${entry.product.label} on the purchase.`]
                : !lines.length
                  ? ['entry', 'Add at least one item.']
                  : !f.wh
                    ? ['warehouse', 'Choose the warehouse the goods go into.']
                    : !f.bank
                      ? ['bank', 'Choose the bank account.']
                      : !f.pt
                        ? ['paytype', 'Choose the payment type.']
                        : f.paid && !f.paydate
                          ? ['paydate', 'Enter the payment date.']
                          : null
    if (miss) return setErr({ field: miss[0], msg: miss[1] })
    if (!v) return
    setBusy(true)
    setErr(null)
    try {
      await salonPost('purchaseCreate', {
        vendor_id: v.id,
        ref_supplier: f.ref.trim(),
        date: f.date,
        warehouse_id: f.wh,
        bank_id: f.bank,
        paytype_id: f.pt,
        paid: f.paid ? 1 : 0,
        pay_date: f.paydate,
        lines: JSON.stringify(lines.map((l) => ({ product_id: l.product.id, qty: parseFloat(l.qty), price: parseFloat(l.price) }))),
        zra_purchase_id: '',
        import_task: '',
      })
      await qc.invalidateQueries({ queryKey: ['salon'] })
      onClose()
    } catch (e) {
      setErr({ field: (e as { field?: string }).field ?? '', msg: e instanceof Error ? e.message : 'Could not save.' })
      setBusy(false)
    }
  }
  const section = (n: number, title: string, count?: number) => (
    <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-text!">
      <span className="grid h-5 w-5 place-items-center rounded-full bg-brand text-xs text-white" aria-hidden="true">
        {n}
      </span>
      {title}
      {count ? <span className="rounded-full bg-surface-hover px-2 text-xs font-medium text-text-muted">{count}</span> : null}
    </h4>
  )
  const sel = (label: string, key: 'wh' | 'bank' | 'pt', field: string, opts: Array<{ id: number; label: string }>) => (
    <Field label={`${label} *`}>
      <select className={`${SALON_INPUT} w-full ${bad(field)}`} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
        <option value="">Choose…</option>
        {opts.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
  return (
    <SalonModal
      wide
      title="New purchase"
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-sm text-text-muted">
            {lines.length} item{lines.length === 1 ? '' : 's'} · Total <b className="text-text">K{money(total)}</b>
          </span>
          <button type="button" className={SALON_BTN} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={SALON_BTN_PRIMARY} disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save purchase'}
          </button>
        </>
      }
    >
      <div className="space-y-6">
        <section aria-label="Vendor invoice">
          {section(1, 'Vendor invoice')}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Vendor *">
              <SearchPick
                label={v?.name ?? null}
                placeholder="Choose a vendor…"
                searchPh="Name, code or TPIN…"
                action="vendorList"
                params={{ limit: 30, status: 'active' }}
                toOptions={(d) => ((d.vendors as Vendor[]) ?? []).map((x) => ({ id: x.id, label: x.name, sub: [x.code, x.tpin ? `TPIN ${x.tpin}` : ''].filter(Boolean).join(' · '), raw: x as unknown as Record<string, unknown> }))}
                onPick={(o) => setV(o ? (o.raw as unknown as Vendor) : null)}
              />
            </Field>
            <Field label="Vendor invoice no. *">
              <input className={`${SALON_INPUT} w-full ${bad('ref_supplier')} ${refDup ? 'border-danger-fg!' : ''}`} inputMode="numeric" maxLength={30} placeholder="Numbers only" value={f.ref} onChange={(e) => setF({ ...f, ref: e.target.value.replace(/\D/g, '').slice(0, 30) })} />
              <small aria-live="polite" className={`mt-1 block text-xs ${refDup ? 'text-danger-fg' : 'text-text-muted'}`}>
                {!f.ref.trim()
                  ? 'As printed on their invoice, numbers only.'
                  : refNow
                    ? refNow.exists
                      ? `Already recorded for this vendor as ${refNow.ref}.`
                      : refNow.other_vendor
                        ? `Already used by ${refNow.other_vendor} (${refNow.other_ref}). Enter a different number.`
                        : 'Not recorded yet.'
                    : 'Checking…'}
              </small>
            </Field>
            <Field label="Invoice date *">
              <input type="date" className={`${SALON_INPUT} w-full ${bad('date')}`} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            </Field>
          </div>
        </section>

        <section aria-label="Items">
          {section(2, 'Items', lines.length)}
          <div className={`rounded-xl border p-3 ${editK ? 'border-brand bg-brand/5' : 'border-border'} ${bad('entry') ? 'border-danger-fg!' : ''}`}>
            {editK && <p className="mb-2 text-xs text-text-muted">Editing item {lines.findIndex((l) => l.k === editK) + 1}: change it, then press Update item.</p>}
            <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,2fr)_6rem_9rem_7rem_auto]">
              <Field label="Item *">
                <SearchPick
                  label={entry.product?.label ?? null}
                  placeholder="Choose a product…"
                  searchPh="Name, ref or barcode…"
                  action="purchaseProducts"
                  params={{}}
                  toOptions={(d) => ((d.products as Item[]) ?? []).map((p) => ({ id: p.id, label: p.label, sub: [p.ref, buyVat(p), p.type === 'service' ? 'service' : p.stock != null ? `in stock ${qtyFmt(p.stock)}` : '', p.price ? `last cost K${money(p.price)}` : ''].filter(Boolean).join(' · '), raw: p as unknown as Record<string, unknown> }))}
                  onPick={(o) => {
                    const p = o ? (o.raw as unknown as Item) : null
                    setEntry((en) => ({ ...en, product: p, price: p && p.price && en.price === '' ? String(p.price) : en.price }))
                  }}
                />
              </Field>
              <Field label="Qty *">
                <input type="number" min="0" step="any" inputMode="decimal" className={`${SALON_INPUT} w-full`} value={entry.qty} onChange={(e) => setEntry({ ...entry, qty: e.target.value })} />
              </Field>
              <Field label="Unit price incl. VAT *">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  className={`${SALON_INPUT} w-full`}
                  value={entry.price}
                  onChange={(e) => setEntry({ ...entry, price: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      putEntry()
                    }
                  }}
                />
              </Field>
              <Field label="Line total">
                <b className="block h-9 content-center text-sm">K{money(lineTotal(entry))}</b>
              </Field>
              <div className="flex gap-2">
                <button type="button" className={SALON_BTN_PRIMARY} onClick={putEntry}>
                  {editK ? <><Check size={14} /> Update item</> : <><Plus size={14} /> Add item</>}
                </button>
                {editK && (
                  <button type="button" className={SALON_BTN} onClick={() => { setEntry(BLANK); setEditK(null); setErr(null) }}>
                    Cancel
                  </button>
                )}
              </div>
            </div>
            {entry.product && <p className="mt-2 text-xs text-text-muted">{buyVat(entry.product)}</p>}
          </div>
          {lines.length ? (
            <>
              <ul aria-label="Items on this purchase" className="mt-3 divide-y divide-border rounded-xl border border-border">
                {lines.map((l, n) => (
                  <li key={l.k} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-surface-hover text-xs" aria-hidden="true">
                      {n + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <b className="block truncate">{l.product.label}</b>
                      <span className="text-xs text-text-muted">{[l.product.ref, buyVat(l.product)].filter(Boolean).join(' · ')}</span>
                    </div>
                    <span className="text-text-muted">
                      {qtyFmt(parseFloat(l.qty))} × K{money(parseFloat(l.price))}
                    </span>
                    <b className="w-28 text-right tabular-nums">K{money(lineTotal(l))}</b>
                    <button type="button" title="Edit" aria-label={`Edit ${l.product.label}`} disabled={!!editK && editK !== l.k} className="rounded-lg p-1.5 hover:bg-surface-hover disabled:opacity-40" onClick={() => { setEntry({ product: l.product, qty: l.qty, price: l.price }); setEditK(l.k); setErr(null) }}>
                      <Pencil size={14} />
                    </button>
                    <button type="button" title="Remove" aria-label={`Remove ${l.product.label}`} className="rounded-lg p-1.5 text-danger-fg hover:bg-danger-bg" onClick={() => { setLines((ls) => ls.filter((x) => x.k !== l.k)); if (editK === l.k) { setEntry(BLANK); setEditK(null) } }}>
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 ml-auto w-64 space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-text-muted">VAT included</dt>
                  <dd>K{money(vatIn)}</dd>
                </div>
                <div className="flex justify-between border-t border-border pt-1 font-bold">
                  <dt>Total</dt>
                  <dd>K{money(total)}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mt-3 rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-text-muted">
              No items yet. Choose a product above and press <b>Add item</b>.
            </p>
          )}
        </section>

        <section aria-label="Stock and payment">
          {section(3, 'Stock and payment')}
          <div className="grid gap-4 sm:grid-cols-3">
            {sel('Warehouse', 'wh', 'warehouse', fd?.warehouses ?? [])}
            {sel('Bank account', 'bank', 'bank', fd?.banks ?? [])}
            {sel('Payment type', 'pt', 'paytype', fd?.paytypes ?? [])}
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={f.paid} onChange={(e) => setF({ ...f, paid: e.target.checked })} /> Paid in full now (from the bank account above)
            </label>
            {f.paid ? (
              <Field label="Payment date *">
                <input type="date" className={`${SALON_INPUT} ${bad('paydate')}`} value={f.paydate} onChange={(e) => setF({ ...f, paydate: e.target.value })} />
              </Field>
            ) : (
              <p className="text-sm text-warning-fg">Saved as unpaid. Pay it later with Pay on the Purchases list.</p>
            )}
          </div>
        </section>
        {err ? (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
            {err.msg}
          </p>
        ) : (
          <p className="text-xs text-text-muted">Saving receives the goods into the warehouse and records the purchase with ZRA.</p>
        )}
      </div>
    </SalonModal>
  )
}
