import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Plus, Trash2, type LucideIcon } from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { formatMoney } from '../../../utils/format'
import { useProductOptions } from '../../products/products.queries'

// Pieces of the live one-page purchase forms (fourn/facture/purchase.php?action=create and supplier_proposal/index_v2.php, newecuenta
// 18 Dec 2026): a card with a round icon, a title and a grey subtitle; dates with a "Now" button; the item table with one entry row and
// an Add button; fields the live page has but the create API cannot store are drawn greyed, with the reason, instead of being dropped.

export const today = () => new Date().toISOString().slice(0, 10)

export function SectionCard({ icon: Icon, title, subtitle, right, children, className = '' }: { icon: LucideIcon; title: string; subtitle?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={`!h-auto shrink-0 !p-0 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand/15 text-brand">
            <Icon size={16} />
          </span>
          <div>
            <h3 className="font-semibold leading-tight text-text!">{title}</h3>
            {subtitle && <p className="text-xs text-text-muted">{subtitle}</p>}
          </div>
        </div>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </Card>
  )
}

export function DateNow({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="flex gap-2">
      <input type="date" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${inputClasses} disabled:opacity-50`} />
      <button type="button" disabled={disabled} onClick={() => onChange(today())} className="shrink-0 rounded-lg border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50">
        Now
      </button>
    </div>
  )
}

// A live field the create call has no parameter for: shown, greyed, with the reason on hover.
export function NotSaved({ label, children, why }: { label: string; children: ReactNode; why: string }) {
  return (
    <div title={why} className="opacity-50 [&_*]:cursor-not-allowed">
      <Field label={label}>{children}</Field>
    </div>
  )
}
export function NotSavedNote({ api, fields }: { api: string; fields: string[] }) {
  if (!fields.length) return null
  return (
    <p className="mt-3 text-xs text-text-faint">
      Greyed: {fields.join(', ')}. They are on the live page, but {api} has no field for them yet, so the app cannot save them.
    </p>
  )
}

// A number box that keeps what is typed (a controlled number input snaps an emptied box back to 0).
export function NumberBox({ value, onChange, className = '', disabled }: { value: number; onChange: (n: number) => void; className?: string; disabled?: boolean }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText((prev) => (Number(prev) === value ? prev : String(value))), [value])
  return (
    <input
      type="number"
      min={0}
      step="any"
      disabled={disabled}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value)
        onChange(Number(e.target.value) || 0)
      }}
      onBlur={() => setText(String(value))}
      className={`${inputClasses} text-right disabled:opacity-50 ${className}`}
    />
  )
}

export interface ItemLine {
  key: number
  productId: string
  label: string
  supplierRef: string
  qty: number
  unitPriceHt: number
  vatRate: number
  vatCode: string
  discPercent: number
  productType: number
}
let seq = 0
const emptyLine = (vatRate: number, vatCode: string): ItemLine => ({ key: ++seq, productId: '', label: '', supplierRef: '', qty: 1, unitPriceHt: 0, vatRate, vatCode, discPercent: 0, productType: 0 })
export const lineNet = (l: ItemLine) => l.qty * l.unitPriceHt * (1 - l.discPercent / 100)

export function lineTotals(lines: ItemLine[]) {
  const ht = lines.reduce((s, l) => s + lineNet(l), 0)
  const vat = lines.reduce((s, l) => s + lineNet(l) * (l.vatRate / 100), 0)
  return { ht, vat, ttc: ht + vat, qty: lines.reduce((s, l) => s + l.qty, 0), items: lines.length }
}

// The live item table: the added lines, then one entry row (product search, VAT, unit price excl. / inc., qty, discount, total, Add).
// Products can be picked only once a vendor is chosen, as live ("SelectSupplierFirst"). Live also has a lot Expiry date and a "P"
// (amount) discount on the entry row; the create calls take neither, so they are not offered.
export function ItemTable({ lines, setLines, vendorChosen, noVendorText, defaultVat }: { lines: ItemLine[]; setLines: (fn: (l: ItemLine[]) => ItemLine[]) => void; vendorChosen: boolean; noVendorText: string; defaultVat: number }) {
  const { data: products } = useProductOptions()
  const vatChoices = useMemo(() => {
    const m = new Map<string, { rate: number; code: string }>()
    for (const p of products ?? []) m.set(`${p.vatRatePct}|${p.vatCode ?? ''}`, { rate: p.vatRatePct, code: p.vatCode ?? '' })
    for (const r of [0, 16]) if (![...m.values()].some((v) => v.rate === r)) m.set(`${r}|`, { rate: r, code: '' })
    return [...m.values()].sort((a, b) => b.rate - a.rate || a.code.localeCompare(b.code))
  }, [products])
  const def = vatChoices.find((v) => v.rate === defaultVat) ?? { rate: defaultVat, code: '' }
  const [entry, setEntry] = useState<ItemLine>(() => emptyLine(def.rate, def.code))
  const productOptions = useMemo(() => (products ?? []).map((p) => ({ value: p.id, label: p.label, description: `${p.ref} • ${formatMoney(p.priceExclTax)}`, keywords: `${p.ref} ${p.barcode}` })), [products])
  const pick = (id: string) => {
    const p = products?.find((x) => x.id === id)
    setEntry((e) => (p ? { ...e, productId: id, label: p.label, unitPriceHt: p.priceExclTax, vatRate: p.vatRatePct, vatCode: p.vatCode ?? '', productType: p.type === 'service' ? 1 : 0 } : { ...e, productId: '' }))
  }
  const [err, setErr] = useState('')
  const add = () => {
    if (!entry.productId && !entry.label.trim()) return setErr('Select a product or type a description.')
    if (entry.qty <= 0) return setErr('Quantity must be greater than 0.')
    setErr('')
    setLines((l) => [...l, entry])
    setEntry(emptyLine(def.rate, def.code))
  }
  const vatSelect = (l: ItemLine, on: (p: Partial<ItemLine>) => void) => (
    <select value={`${l.vatRate}|${l.vatCode}`} onChange={(e) => { const [r, c] = e.target.value.split('|'); on({ vatRate: Number(r), vatCode: c }) }} className={`${inputClasses} !w-28`}>
      {[...vatChoices, ...(vatChoices.some((v) => v.rate === l.vatRate && v.code === l.vatCode) ? [] : [{ rate: l.vatRate, code: l.vatCode }])].map((v) => (
        <option key={`${v.rate}|${v.code}`} value={`${v.rate}|${v.code}`}>
          {v.rate}%{v.code ? ` (${v.code})` : ''}
        </option>
      ))}
    </select>
  )
  const th = 'px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint whitespace-nowrap'
  const row = (l: ItemLine, on: (p: Partial<ItemLine>) => void, action: ReactNode, isEntry = false) => (
    <tr key={isEntry ? 'entry' : l.key} className="border-b border-border/60 align-top">
      <td className="min-w-[240px] px-2 py-2">
        {/* live shows the product search at once, with its "select a supplier first" line under it until a vendor is chosen */}
        {isEntry ? (
          <>
            <SearchableSelect value={l.productId} onChange={pick} options={productOptions} placeholder="Search product or service" disabled={!vendorChosen} />
            {!vendorChosen && <p className="mt-1 text-xs font-medium text-text-muted">{noVendorText}</p>}
          </>
        ) : null}
        <input value={l.label} disabled={isEntry && !vendorChosen} onChange={(e) => on({ label: e.target.value })} placeholder="Description" className={`${inputClasses} mt-1 disabled:opacity-50`} />
        <input value={l.supplierRef} disabled={isEntry && !vendorChosen} onChange={(e) => on({ supplierRef: e.target.value })} placeholder="Supplier Ref" className={`${inputClasses} mt-1 disabled:opacity-50`} />
      </td>
      <td className="px-2 py-2">{vatSelect(l, on)}</td>
      <td className="px-2 py-2"><NumberBox value={l.unitPriceHt} onChange={(n) => on({ unitPriceHt: n })} className="!w-28" /></td>
      <td className="px-2 py-2"><NumberBox value={Math.round(l.unitPriceHt * (1 + l.vatRate / 100) * 100) / 100} onChange={(n) => on({ unitPriceHt: n / (1 + l.vatRate / 100) })} className="!w-28" /></td>
      <td className="px-2 py-2"><NumberBox value={l.qty} onChange={(n) => on({ qty: n })} className="!w-20" /></td>
      <td className="px-2 py-2">
        <div className="flex gap-1">
          <NumberBox value={l.discPercent} onChange={(n) => on({ discPercent: Math.min(100, n) })} className="!w-16" />
          <span className="self-center text-sm text-text-muted">%</span>
        </div>
      </td>
      <td className="px-2 py-2.5 text-right font-medium tabular-nums text-text!">{formatMoney(lineNet(l) * (1 + l.vatRate / 100))}</td>
      <td className="px-2 py-2">{action}</td>
    </tr>
  )
  return (
    <>
      <div className="max-h-[48vh] overflow-auto rounded-lg border border-border">
        <table data-no-autopage data-no-sort className="w-full text-sm">
          <thead className="sticky top-0 z-[1] bg-surface">
            <tr className="border-b border-border">
              <th className={th}>Product / Service</th>
              <th className={th}>VAT</th>
              <th className={`${th} text-right`}>Unit price (excl.)</th>
              <th className={`${th} text-right`}>Unit price (inc. tax)</th>
              <th className={`${th} text-right`}>Qty</th>
              <th className={th}>Disc.</th>
              <th className={`${th} text-right`}>Total (incl.)</th>
              <th className={th}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) =>
              row(
                l,
                (p) => setLines((all) => all.map((x) => (x.key === l.key ? { ...x, ...p } : x))),
                <button type="button" title="Remove line" onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))} className="rounded-md p-2 text-text-faint hover:bg-surface-hover hover:text-danger">
                  <Trash2 size={14} />
                </button>,
              ),
            )}
            {row(
              entry,
              (p) => setEntry((e) => ({ ...e, ...p })),
              <button type="button" disabled={!vendorChosen} onClick={add} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-50">
                <Plus size={14} /> Add
              </button>,
              true,
            )}
          </tbody>
        </table>
      </div>
      {err && <p className="mt-2 text-sm text-danger">{err}</p>}
    </>
  )
}

// Barcode / reference scan into the table, as the live "Scan or type barcode…" box: a known product is added as a line (or its qty +1).
export function useBarcodeScan(setLines: (fn: (l: ItemLine[]) => ItemLine[]) => void) {
  const { data: products } = useProductOptions()
  return (code: string): string => {
    const p = products?.find((x) => x.barcode === code.trim() || x.ref === code.trim())
    if (!p) return `No product with barcode ${code.trim()}.`
    setLines((all) => {
      const hit = all.find((l) => l.productId === p.id)
      if (hit) return all.map((l) => (l === hit ? { ...l, qty: l.qty + 1 } : l))
      return [...all, { ...emptyLine(p.vatRatePct, p.vatCode ?? ''), productId: p.id, label: p.label, unitPriceHt: p.priceExclTax, productType: p.type === 'service' ? 1 : 0 }]
    })
    return ''
  }
}

export function ScanBox({ onScan, disabled }: { onScan: (code: string) => string; disabled?: boolean }) {
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  return (
    <div className="flex items-center gap-2">
      {err && <span className="text-xs text-danger">{err}</span>}
      <input
        value={v}
        disabled={disabled}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !v.trim()) return
          e.preventDefault()
          const m = onScan(v)
          setErr(m)
          if (!m) setV('')
        }}
        placeholder="Scan or type barcode..."
        className={`${inputClasses} w-56 disabled:opacity-50`}
      />
    </div>
  )
}

export function SumRow({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 ${strong ? 'border-t border-border pt-2.5 text-base font-bold' : ''}`}>
      <span className={strong ? 'text-text!' : 'text-text-muted'}>{label}</span>
      <span className="font-medium tabular-nums text-text!">{value}</span>
    </div>
  )
}

export function TotalsTiles({ qty, items }: { qty: string; items: number }) {
  return (
    <div className="grid grid-cols-2 gap-2 text-center">
      <div className="rounded-lg bg-surface-alt py-3">
        <p className="text-sm text-text-muted">Total Quantity</p>
        <p className="text-xl font-bold tabular-nums text-text!">{qty}</p>
      </div>
      <div className="rounded-lg bg-surface-alt py-3">
        <p className="text-sm text-text-muted">Items</p>
        <p className="text-xl font-bold tabular-nums text-text!">{items}</p>
      </div>
    </div>
  )
}
