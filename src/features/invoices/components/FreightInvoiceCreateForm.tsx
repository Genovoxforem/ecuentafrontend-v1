import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, List, LoaderCircle, Plus, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { todayIso } from '../../../utils/dates'
import { useCustomerOptions } from '../../customers/customerOptions'
import { usePaymentTerms } from '../invoiceFormOptions.queries'
import { useCreateFreightInvoice, useFreightFormSettings, useFreightOptions, type FreightCreated, type FreightCreateInput } from '../freightInvoices.data'

// New freight invoice, drawn as the live page (compta/facture/freight-invoice.php + its freight-lines script, newecuenta 28 Dec 2026): the Invoice card,
// "Transport details printed on the freight invoice", the Freight lines (basis / description / quantity / unit / rate incl. VAT / amount / service
// product) with the live suggestions (quantity from distance / load, tonne-km = t × km, insurance premium = cargo value × %), the notes and
// "Validate now and submit to ZRA" (ticked, as on the live page). Options from compta/facture/fapi/freight_invoices.php?action=options (API #583);
// saved with POST {action:'create', …} (API #584) under the live form's field names. The create call was tested by the backend team on whtest; it
// has not been run on newecuenta (a validated invoice goes to ZRA).

const input = 'h-9 w-full rounded-md border border-input-border bg-input-bg px-3 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const select = `${input} pr-8`
const btn = 'inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-50'
const th = 'px-1.5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-text-faint'

const num = (v: string | number | null | undefined) => {
  const n = parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}
const fmt = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Field({ label, required, children, className = '' }: { label: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-xs font-semibold text-text!">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
    </label>
  )
}

interface Line {
  key: number
  basis: string
  desc: string
  qty: string
  rate: string
  product: string
  // the service product follows the basis until the user picks another one
  productAuto: boolean
  qtyTouched: boolean
  rateTouched: boolean
}

const TRANSPORT = [
  ['route_origin', 'From (origin)', 'text', true],
  ['route_destination', 'To (destination)', 'text', true],
  ['route_via', 'Via', 'text', false],
  ['distance_km', 'Distance (km)', 'number', false],
  ['weight_t', 'Load (tonnes)', 'number', false],
  ['volume_m3', 'Volume (m³)', 'number', false],
  ['vehicle_reg', 'Vehicle registration', 'text', false],
  ['trailer_reg', 'Trailer registration', 'text', false],
  ['vehicle_type', 'Vehicle type', 'text', false],
  ['driver_name', 'Driver', 'text', false],
  ['driver_licence', 'Driver licence no.', 'text', false],
  ['waybill_no', 'Waybill / consignment no.', 'text', false],
  ['delivery_note_no', 'Delivery note no.', 'text', false],
  ['date_loading', 'Loading date', 'datetime-local', false],
  ['date_delivery', 'Delivery date', 'datetime-local', false],
  ['odometer_start', 'Odometer start', 'number', false],
  ['odometer_end', 'Odometer end', 'number', false],
  ['cargo_desc', 'Cargo description', 'text', false],
  ['cargo_value', 'Cargo value (for insurance)', 'number', false],
  ['insurance_pct', 'Insurance rate (% of cargo value)', 'number', false],
] as const
type TransportKey = (typeof TRANSPORT)[number][0]

export function FreightInvoiceCreateForm() {
  const navigate = useNavigate()
  const options = useFreightOptions()
  const settings = useFreightFormSettings()
  const { data: terms } = usePaymentTerms()
  const { data: customers, isLoading: customersLoading } = useCustomerOptions()
  const create = useCreateFreightInvoice()

  const [socid, setSocid] = useState('')
  const [date, setDate] = useState(todayIso())
  const [refClient, setRefClient] = useState('')
  const [term, setTerm] = useState('')
  const [mode, setMode] = useState('')
  const [account, setAccount] = useState('')
  const [t, setT] = useState<Record<TransportKey, string>>(() => Object.fromEntries(TRANSPORT.map(([k]) => [k, ''])) as Record<TransportKey, string>)
  const [notePublic, setNotePublic] = useState('')
  const [notePrivate, setNotePrivate] = useState('')
  const [validateNow, setValidateNow] = useState(true)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<FreightCreated | null>(null)

  const bases = useMemo(() => options.data?.bases ?? [], [options.data])
  const basis = (code: string) => bases.find((b) => b.code === code)
  const products = options.data?.service_products ?? []
  const productOptions = products.map((p) => ({ value: String(p.id), label: `${p.ref} - ${p.label}`, keywords: p.ref }))
  const vatOf = (l: Line) => {
    const pid = Number(l.product || basis(l.basis)?.product_id)
    const v = products.find((p) => p.id === pid)?.vat_rate
    return v == null ? 16 : num(v)
  }

  // suggest(): the quantity proposed from the transport details
  const suggest = (code: string, tr: Record<TransportKey, string> = t) => {
    const km = num(tr.distance_km) || Math.max(0, num(tr.odometer_end) - num(tr.odometer_start))
    const tonnes = num(tr.weight_t)
    const v = ({ KM: km, TON: tonnes, TKM: Math.round(km * tonnes * 100) / 100, M3: num(tr.volume_m3), TRIP: 1, FIXED: 1, INS: 1 } as Record<string, number>)[code]
    return v ? String(v) : ''
  }
  // premium(): goods-in-transit cover proposed from cargo value × insurance %
  const premium = (tr: Record<TransportKey, string> = t) => {
    const v = num(tr.cargo_value)
    const p = num(tr.insurance_pct)
    return v > 0 && p > 0 ? String(Math.round(v * p) / 100) : ''
  }

  const [seq, setSeq] = useState(3)
  const [lines, setLines] = useState<Line[] | null>(null)
  // the two starting lines (Per kilometre, Per tonne) once the bases are known
  const shown: Line[] =
    lines ??
    (['KM', 'TON'] as const).map((code, i) => ({ key: i + 1, basis: code, desc: '', qty: '', rate: '', product: String(basis(code)?.product_id ?? ''), productAuto: true, qtyTouched: false, rateTouched: false }))

  const setLine = (key: number, patch: Partial<Line>) => setLines(shown.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  function changeBasis(l: Line, code: string) {
    const patch: Partial<Line> = { basis: code }
    const s = suggest(code)
    if (s !== '') patch.qty = s
    if (code === 'INS') {
      if (!l.rate) patch.rate = premium()
      if (!l.desc) patch.desc = 'Goods in transit insurance'
    }
    if (!l.product || l.productAuto) {
      const mp = basis(code)?.product_id
      patch.product = mp ? String(mp) : ''
      patch.productAuto = Boolean(mp)
    }
    setLine(l.key, patch)
  }

  function changeTransport(k: TransportKey, v: string) {
    const next = { ...t, [k]: v }
    setT(next)
    // changing distance / load refreshes the untouched suggested quantities; cargo value / insurance % the untouched insurance rates
    if (['distance_km', 'weight_t', 'volume_m3', 'odometer_start', 'odometer_end'].includes(k))
      setLines(shown.map((l) => (['KM', 'TON', 'TKM', 'M3'].includes(l.basis) && !l.qtyTouched ? { ...l, qty: suggest(l.basis, next) } : l)))
    if (k === 'cargo_value' || k === 'insurance_pct') setLines(shown.map((l) => (l.basis === 'INS' && !l.rateTouched ? { ...l, rate: premium(next) } : l)))
  }

  const totals = shown.reduce(
    (acc, l) => {
      const a = num(l.qty) * num(l.rate)
      acc.total += a
      acc.ht += a / (1 + vatOf(l) / 100)
      return acc
    },
    { total: 0, ht: 0 },
  )

  async function submit() {
    setError('')
    if (!socid) return setError('Choose the customer')
    if (!date) return setError('Enter the invoice date')
    if (!t.route_origin.trim() || !t.route_destination.trim()) return setError('Enter the route: From (origin) and To (destination)')
    const filled = shown.filter((l) => num(l.qty) > 0 && num(l.rate) > 0)
    if (!filled.length) return setError('Enter quantity and rate on at least one line')
    const numOrUndef = (v: string) => (v.trim() === '' ? undefined : num(v))
    const textOrUndef = (v: string) => (v.trim() === '' ? undefined : v.trim())
    const body: FreightCreateInput = {
      socid: Number(socid),
      date,
      ref_client: textOrUndef(refClient),
      cond_reglement_id: term ? Number(term) : undefined,
      mode_reglement_id: mode ? Number(mode) : undefined,
      fk_account: account ? Number(account) : undefined,
      route_origin: t.route_origin.trim(),
      route_destination: t.route_destination.trim(),
      route_via: textOrUndef(t.route_via),
      distance_km: numOrUndef(t.distance_km),
      weight_t: numOrUndef(t.weight_t),
      volume_m3: numOrUndef(t.volume_m3),
      vehicle_reg: textOrUndef(t.vehicle_reg),
      trailer_reg: textOrUndef(t.trailer_reg),
      vehicle_type: textOrUndef(t.vehicle_type),
      driver_name: textOrUndef(t.driver_name),
      driver_licence: textOrUndef(t.driver_licence),
      waybill_no: textOrUndef(t.waybill_no),
      delivery_note_no: textOrUndef(t.delivery_note_no),
      date_loading: textOrUndef(t.date_loading),
      date_delivery: textOrUndef(t.date_delivery),
      odometer_start: numOrUndef(t.odometer_start),
      odometer_end: numOrUndef(t.odometer_end),
      cargo_desc: textOrUndef(t.cargo_desc),
      cargo_value: numOrUndef(t.cargo_value),
      insurance_pct: numOrUndef(t.insurance_pct),
      note_public: textOrUndef(notePublic),
      note_private: textOrUndef(notePrivate),
      validate_now: validateNow,
      lines: filled.map((l) => ({ basis: l.basis, qty: num(l.qty), rate: num(l.rate), ...(l.desc.trim() ? { description: l.desc.trim() } : {}), ...(l.product ? { fk_product: Number(l.product) } : {}) })),
    }
    try {
      const res = await create.mutateAsync(body)
      // anything the server did not take is shown before leaving the page
      if (res.ignored_fields.length || res.warning) setCreated(res)
      else navigate(ROUTES.invoiceDetail.replace(':id', String(res.id)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The freight invoice could not be created.')
    }
  }

  const banner = (
    <>
      <BannerNote>Customer invoice billed per kilometre, tonne, tonne-km or trip. Validating submits it to ZRA like any sales invoice.</BannerNote>
      <InBanner>
        <Link to={ROUTES.freightInvoiceList} className="flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover">
          <List size={14} /> Freight invoices
        </Link>
      </InBanner>
    </>
  )

  if (created)
    return (
      <div className="px-[16px] py-4">
        {banner}
        <Card className="!h-auto">
          <p className="font-semibold text-text!">{created.message || `Freight invoice ${created.ref} created`}</p>
          {created.warning && <p className="mt-1 text-sm text-warning-fg">{created.warning}</p>}
          {created.ignored_fields.length > 0 && <p className="mt-1 text-sm text-warning-fg">The server did not take these fields: {created.ignored_fields.join(', ')}.</p>}
          <div className="mt-3">
            <Link to={ROUTES.invoiceDetail.replace(':id', String(created.id))} className={btn}>
              Open {created.ref}
            </Link>
          </div>
        </Card>
      </div>
    )

  if (options.isError)
    return (
      <div className="px-[16px] py-4">
        {banner}
        <Card className="!h-auto">
          <p role="alert" className="text-sm text-danger">
            {options.error instanceof Error ? options.error.message : 'The freight invoice options could not be loaded.'}
          </p>
        </Card>
      </div>
    )
  if (options.data && (!options.data.enabled || !options.data.schema_installed))
    return (
      <div className="px-[16px] py-4">
        {banner}
        <Card className="!h-auto">
          <p className="text-sm text-text-muted">Freight invoicing is not enabled on this server.</p>
        </Card>
      </div>
    )

  const customerOptions = (customers ?? []).map((c) => ({ value: c.id, label: c.name, keywords: `${c.ref} ${c.tpin} ${c.phone}` }))
  return (
    <div className="flex flex-col gap-3 px-[16px] py-4">
      {banner}
      <Card className="!h-auto">
        {/* data-banner-keep: the card's own title, not the page title (the live page shows it under its heading) */}
        <h3 data-banner-keep className="mb-2 text-[15px] font-semibold text-text!">
          Invoice
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-7">
          <Field label="Customer" required className="xl:col-span-2">
            <SearchableSelect ariaLabel="Customer" value={socid} onChange={setSocid} options={customerOptions} placeholder={customersLoading ? 'Loading…' : 'Search customer by name, TPIN or phone'} />
          </Field>
          <Field label="Invoice date" required>
            <span className="flex gap-1">
              <input type="date" aria-label="Invoice date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
              <button type="button" className={btn} onClick={() => setDate(todayIso())}>
                Now
              </button>
            </span>
          </Field>
          <Field label="Customer ref / PO">
            <input aria-label="Customer ref / PO" value={refClient} onChange={(e) => setRefClient(e.target.value)} className={input} />
          </Field>
          <Field label="Payment terms">
            <select aria-label="Payment terms" value={term} onChange={(e) => setTerm(e.target.value)} className={select}>
              <option value="">Select a payment terms</option>
              {(terms ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.text}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment type">
            <select aria-label="Payment type" value={mode} onChange={(e) => setMode(e.target.value)} className={select}>
              <option value="">Select a payment type</option>
              {(settings.data?.mode_options ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Bank account">
            <select aria-label="Bank account" value={account} onChange={(e) => setAccount(e.target.value)} className={select}>
              <option value="">Select a bank account</option>
              {(settings.data?.bank_options ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      <Card className="!h-auto">
        <h3 className="mb-2 text-[15px] font-semibold text-text!">
          Transport details <span className="ml-1 text-xs font-normal text-text-muted">printed on the freight invoice</span>
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-7">
          {TRANSPORT.map(([k, label, type, required]) => (
            <Field key={k} label={label} required={required}>
              <input
                aria-label={label}
                type={type}
                min={type === 'number' ? 0 : undefined}
                step={type === 'number' ? 'any' : undefined}
                value={t[k]}
                onChange={(e) => changeTransport(k, e.target.value)}
                autoComplete="off"
                className={input}
              />
            </Field>
          ))}
        </div>
      </Card>

      <Card className="!h-auto">
        <h3 className="mb-1 text-[15px] font-semibold text-text!">Freight lines</h3>
        <p className="mb-2 text-xs text-text-muted">
          Pick the billing basis; quantity fills from the distance / load above (tonne-km = tonnes × km) and can be changed. Rates are <b>VAT inclusive</b>. Use the <b>Insurance</b> basis for goods-in-transit
          cover: its rate is proposed from the cargo value × insurance %. Each basis bills its mapped service product so ZRA gets the right unit.
        </p>
        {options.isLoading ? (
          <p role="status" aria-busy="true" className="flex items-center gap-2 py-3 text-sm text-text-muted">
            <LoaderCircle size={14} className="animate-spin" /> Loading…
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table data-no-autopage data-no-sort className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={`${th} w-[150px]`}>Basis</th>
                  <th className={th}>Description</th>
                  <th className={`${th} w-[110px] !text-right`}>Quantity</th>
                  <th className={`${th} w-[60px]`}>Unit</th>
                  <th className={`${th} w-[120px] !text-right`}>Rate (Incl. VAT)</th>
                  <th className={`${th} w-[100px] !text-right`}>Amount (Incl. VAT)</th>
                  <th className={`${th} w-[230px]`}>Service Product</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.key} className="border-b border-border/60">
                    <td className="px-1.5 py-1.5">
                      <select aria-label="Basis" value={l.basis} onChange={(e) => changeBasis(l, e.target.value)} className={select}>
                        {bases.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input aria-label="Description" value={l.desc} placeholder="Auto: basis + route" onChange={(e) => setLine(l.key, { desc: e.target.value })} className={input} />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <input aria-label="Quantity" type="number" step="any" min={0} value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value, qtyTouched: true })} className={`${input} text-right`} />
                    </td>
                    <td className="px-1.5 py-1.5 font-semibold capitalize text-text">{basis(l.basis)?.unit ?? ''}</td>
                    <td className="px-1.5 py-1.5">
                      <input aria-label="Rate (Incl. VAT)" type="number" step="any" min={0} value={l.rate} onChange={(e) => setLine(l.key, { rate: e.target.value, rateTouched: true })} className={`${input} text-right`} />
                    </td>
                    <td className="px-1.5 py-1.5 text-right font-semibold text-text">{fmt(num(l.qty) * num(l.rate))}</td>
                    <td className="px-1.5 py-1.5">
                      <SearchableSelect ariaLabel="Service product" value={l.product} onChange={(v) => setLine(l.key, { product: v, productAuto: false })} options={productOptions} placeholder="Search a service…" />
                    </td>
                    <td className="px-1 text-center">
                      <button type="button" aria-label="Remove line" title="Remove line" disabled={shown.length <= 1} onClick={() => setLines(shown.filter((x) => x.key !== l.key))} className="text-danger hover:opacity-80 disabled:opacity-40">
                        <X size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={5} className="px-1.5 py-2 text-right text-sm font-semibold text-text!">
                    Excl. VAT {fmt(totals.ht)} &nbsp; VAT {fmt(totals.total - totals.ht)} &nbsp; Total Incl. VAT
                  </td>
                  <td className="px-1.5 py-2 text-right font-bold text-text!">{fmt(totals.total)}</td>
                  <td colSpan={2} />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-2">
          <button
            type="button"
            className={btn}
            onClick={() => {
              const mp = basis('TRIP')?.product_id
              setLines([...shown, { key: seq, basis: 'TRIP', desc: '', qty: suggest('TRIP'), rate: '', product: mp ? String(mp) : '', productAuto: true, qtyTouched: false, rateTouched: false }])
              setSeq(seq + 1)
            }}
          >
            <Plus size={14} /> Add line
          </button>
        </div>
      </Card>

      <Card className="!h-auto">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Field label="Public note (on the invoice)">
            <textarea aria-label="Public note (on the invoice)" rows={2} value={notePublic} onChange={(e) => setNotePublic(e.target.value)} className={`${input} h-auto py-2`} />
          </Field>
          <Field label="Private note">
            <textarea aria-label="Private note" rows={2} value={notePrivate} onChange={(e) => setNotePrivate(e.target.value)} className={`${input} h-auto py-2`} />
          </Field>
        </div>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-text!">
            <input type="checkbox" checked={validateNow} onChange={(e) => setValidateNow(e.target.checked)} /> Validate now and submit to ZRA
          </label>
          <div className="flex gap-2">
            <Link to={ROUTES.freightInvoiceList} className={btn}>
              Cancel
            </Link>
            <button type="button" disabled={create.isPending} onClick={() => void submit()} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand px-3 text-sm font-medium text-white! hover:bg-brand-hover disabled:opacity-60">
              {create.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />} {create.isPending ? 'Saving…' : 'Create freight invoice'}
            </button>
          </div>
        </div>
      </Card>
    </div>
  )
}
