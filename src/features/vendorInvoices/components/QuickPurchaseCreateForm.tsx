import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Calculator, FileText, Layers, LoaderCircle, PlusCircle, ShoppingCart, SlidersHorizontal, Truck, Lock } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { InBanner } from '../../../shared/components/layout/bannerSlot'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { useVendorOptions } from '../../customers/customerOptions'
import { usePurchaseOrderFormOptions } from '../../purchaseOrders/purchaseOrderFapi'
import { useCreateVendorInvoice } from '../vendorInvoices.queries'
import { DateNow, ItemTable, NotSaved, NotSavedNote, ScanBox, SectionCard, SumRow, TotalsTiles, lineTotals, today, useBarcodeScan, type ItemLine } from '../../purchases/components/purchaseOnePage'

const API = 'fourn/facture/fapi/create.php'
const WHY = `Not saved: ${API} has no field for it yet.`
const fmt4 = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })

// Create Quick Purchase as the live one page (fourn/facture/purchase.php?action=create, newecuenta 18 Dec 2026): Vendor & Invoice
// Details, Item Table and Additional Information on the left; Invoice Summary, Totals and Notes on the right; Save as Draft / Save as
// Invoice in the footer. Save posts fourn/facture/fapi/create.php (header, lines and the optional validation in one transaction).
export function QuickPurchaseCreateForm() {
  const navigate = useNavigate()
  const create = useCreateVendorInvoice()
  const { data: vendors, isLoading: vendorsLoading } = useVendorOptions()
  const [vendorId, setVendorId] = useState('')
  const { data: opts } = usePurchaseOrderFormOptions(vendorId || undefined)

  const [refSupplier, setRefSupplier] = useState('')
  const [date, setDate] = useState(today())
  const [dueDate, setDueDate] = useState(today())
  const [lines, setLines] = useState<ItemLine[]>([])
  const [warehouseId, setWarehouseId] = useState('')
  const [fkAccount, setFkAccount] = useState('')
  const [paymentDate, setPaymentDate] = useState(today())
  const [modeId, setModeId] = useState('')
  const [termId, setTermId] = useState('')
  const [incotermId, setIncotermId] = useState('')
  const [incotermLocation, setIncotermLocation] = useState('')
  const [formError, setFormError] = useState('')
  const scan = useBarcodeScan(setLines)

  // The vendor's own terms, payment type and bank (form_options.php?socid), into fields still blank; terms default to "Due Upon Receipt" as live.
  useEffect(() => {
    const d = opts?.defaults
    if (!d) return
    setTermId((p) => p || (d.payment_term_id ? String(d.payment_term_id) : String(opts.payment_terms.find((t) => /due upon receipt/i.test(t.label))?.value ?? '')))
    if (vendorId) {
      setModeId((p) => p || (d.payment_mode_id ? String(d.payment_mode_id) : ''))
      setFkAccount((p) => p || (d.bank_account_id ? String(d.bank_account_id) : ''))
    }
    setWarehouseId((p) => p || (d.warehouse_id ? String(d.warehouse_id) : ''))
  }, [opts, vendorId])

  const t = lineTotals(lines)
  const cur = opts?.defaults.currency_code || 'ZMW'
  const choices = (list?: { value: string | number; label: string }[]) => (list ?? []).map((o) => ({ value: String(o.value), label: o.label }))

  function reset() {
    setVendorId('')
    setRefSupplier('')
    setDate(today())
    setDueDate(today())
    setLines([])
    setFkAccount('')
    setModeId('')
    setIncotermId('')
    setIncotermLocation('')
    setFormError('')
  }

  function submit(validate: boolean) {
    setFormError('')
    if (!vendorId) return setFormError('Vendor is required.')
    if (!refSupplier.trim()) return setFormError('Supplier Invoice No is required.')
    if (!lines.length) return setFormError('Add at least one line.')
    if (!warehouseId) return setFormError('Warehouse is required.')
    if (!fkAccount) return setFormError('Bank account is required.')
    if (!modeId) return setFormError('Payment Type is required.')
    create.mutate(
      {
        vendorId,
        refSupplier: refSupplier.trim(),
        date,
        dueDate,
        paymentTermId: termId,
        incotermId,
        incotermLocation,
        fkAccount,
        modeReglementId: modeId,
        warehouseId,
        validate,
        lines: lines.map((l) => ({ productId: l.productId, supplierRef: l.supplierRef, label: l.label, qty: l.qty, unitPriceHt: l.unitPriceHt, vatRate: l.vatRate, discPercent: l.discPercent, productType: l.productType })),
      },
      {
        onSuccess: (res) => navigate(res.id ? ROUTES.vendorInvoiceDetail.replace(':id', String(res.id)) : ROUTES.vendorInvoiceList),
        onError: (e) => setFormError(e instanceof Error ? e.message : 'The invoice could not be created.'),
      },
    )
  }

  const btn = 'flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60'
  return (
    <StickyFormShell
      scrollsInternally={false}
      header={
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
            <Lock size={20} className="text-brand" /> New purchase invoice <span className="text-sm font-normal text-text-muted">Create a new invoice for your supplier</span>
          </h2>
          <InBanner>
            <button type="button" onClick={reset} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-hover">
              <PlusCircle size={14} /> New Purchase
            </button>
          </InBanner>
        </div>
      }
      footerLeft={
        <div className="text-sm leading-tight text-text!">
          <p>Total Amount: {fmt4(t.ttc)}</p>
          <p>Total Quantity: {t.qty.toFixed(2)}</p>
          {formError && <p role="alert" className="mt-1 font-medium text-danger">{formError}</p>}
        </div>
      }
      footerRight={
        <div className="flex items-center gap-2">
          <button type="button" disabled={create.isPending} onClick={() => submit(false)} className={`${btn} border border-border bg-surface-alt text-text hover:bg-surface-hover`}>
            Save as Draft
          </button>
          <button type="button" disabled={create.isPending} onClick={() => submit(true)} className={`${btn} bg-brand text-white hover:bg-brand-hover`}>
            {create.isPending && <LoaderCircle size={14} className="animate-spin" />} Save as Invoice
          </button>
          <button type="button" onClick={reset} title="Clears this form (nothing is saved yet)" className={`${btn} bg-danger text-white hover:opacity-90`}>
            Delete
          </button>
        </div>
      }
    >
      <div className="grid flex-1 shrink-0 grid-cols-1 gap-4 lg:grid-cols-[1fr_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard icon={Truck} title="Vendor & Invoice Details" subtitle="Supplier, reference, dates, currency & project">
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-3">
              <Field label="Vendor" required>
                <SearchableSelect value={vendorId} onChange={setVendorId} options={(vendors ?? []).map((v) => ({ value: v.id, label: v.name }))} placeholder={vendorsLoading ? 'Loading…' : 'Search third party'} />
              </Field>
              <Field label="Supplier Invoice No" required>
                <input value={refSupplier} onChange={(e) => setRefSupplier(e.target.value)} className={inputClasses} />
              </Field>
              <Field label="Invoice date" required>
                <DateNow value={date} onChange={setDate} />
              </Field>
              <NotSaved label="Project" why={WHY}>
                <select disabled className={inputClasses}>
                  <option>Select a project</option>
                </select>
              </NotSaved>
              <Field label="Type" required>
                <select className={inputClasses} value="0" onChange={() => undefined}>
                  <option value="0">Standard invoice</option>
                </select>
              </Field>
              <NotSaved label="Currency" why={WHY}>
                <select disabled className={inputClasses}>
                  {choices(opts?.currencies).filter((c) => c.value === cur).map((c) => <option key={c.value}>{c.label}</option>)}
                  {!opts?.currencies?.some((c) => String(c.value) === cur) && <option>{cur}</option>}
                </select>
              </NotSaved>
              <Field label="Payment due on">
                <DateNow value={dueDate} onChange={setDueDate} />
              </Field>
            </div>
            <NotSavedNote api={API} fields={['Project', 'Currency']} />
          </SectionCard>

          <SectionCard icon={ShoppingCart} title="Item Table" subtitle="Add products or services to this invoice" right={<ScanBox onScan={scan} disabled={!vendorId} />}>
            <ItemTable lines={lines} setLines={setLines} vendorChosen={!!vendorId} noVendorText="Select a supplier first." defaultVat={16} />
          </SectionCard>

          <SectionCard icon={SlidersHorizontal} title="Additional Information" subtitle="Warehouse, payment & shipment">
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-3">
              <Field label="Warehouse" required>
                <SearchableSelect value={warehouseId} onChange={setWarehouseId} options={choices(opts?.warehouses)} placeholder="Warehouse" />
              </Field>
              <Field label="Bank account" required>
                <SearchableSelect value={fkAccount} onChange={setFkAccount} options={choices(opts?.bank_accounts)} placeholder="Select a bank account" />
              </Field>
              <NotSaved label="Date" why={WHY}>
                <DateNow value={paymentDate} onChange={setPaymentDate} disabled />
              </NotSaved>
              <Field label="Payment Type" required>
                <SearchableSelect value={modeId} onChange={setModeId} options={choices(opts?.payment_modes)} placeholder="Select a payment type" />
              </Field>
              <Field label="Payment Terms">
                <SearchableSelect value={termId} onChange={setTermId} options={choices(opts?.payment_terms)} placeholder="Select a payment terms" />
              </Field>
              <Field label="Incoterms">
                <div className="flex gap-2">
                  <SearchableSelect value={incotermId} onChange={setIncotermId} options={choices(opts?.incoterms)} placeholder="Select a incoterms" />
                  <input value={incotermLocation} onChange={(e) => setIncotermLocation(e.target.value)} aria-label="Incoterms location" className={inputClasses} />
                </div>
              </Field>
              <NotSaved label="Upload Documents" why={WHY}>
                <input type="file" disabled className={inputClasses} />
              </NotSaved>
              <div className="md:col-span-2">
                <NotSaved label="Payment Note" why={WHY}>
                  <input disabled placeholder="Note" className={inputClasses} />
                </NotSaved>
              </div>
            </div>
            <div className="mt-3 flex justify-end">
              <button type="button" disabled title={WHY} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium text-brand opacity-50">
                + Add Shipment Details
              </button>
            </div>
            <NotSavedNote api={API} fields={['Date', 'Upload Documents', 'Payment Note', 'Shipment Details']} />
          </SectionCard>
        </div>

        <div className="flex flex-col gap-4">
          <SectionCard icon={Calculator} title="Invoice Summary" subtitle="Totals, VAT & balance">
            <div className="space-y-2 text-sm">
              <SumRow label="Sub Total :" value={`${fmt4(t.ht)} ${cur}`} />
              <SumRow label="VAT :" value={fmt4(t.vat)} />
              <SumRow label="Total (excl. tax) :" value={fmt4(t.ht)} />
              <SumRow label="Items :" value={`${t.qty.toFixed(2)} (${t.items})`} />
              <SumRow label="Total (inc. tax) :" value={fmt4(t.ttc)} />
              <div title={WHY} className="flex items-center justify-between gap-3 opacity-50">
                <span className="text-text-muted">Discount :</span>
                <span className="flex gap-1.5">
                  <input disabled defaultValue="0.00" className={`${inputClasses} !w-24 text-right`} />
                  <select disabled className={`${inputClasses} !w-20`}>
                    <option>%</option>
                    <option>{cur}</option>
                  </select>
                </span>
              </div>
              <SumRow label="Paid Amount :" value={`${fmt4(0)} ${cur}`} />
              <label title={WHY} className="flex items-center gap-2 text-text-muted opacity-50">
                <input type="checkbox" disabled /> UseAdvancePayment : 0.00
              </label>
              <SumRow label={`Total(${cur})`} value={fmt4(t.ttc)} strong />
              <div title={WHY} className="flex items-center justify-between gap-3 opacity-50">
                <span className="font-semibold text-text!">Received Amount ({cur})</span>
                <input disabled defaultValue="0.0000" className={`${inputClasses} !w-32 text-right`} />
              </div>
              <SumRow label={`Balance Amount (${cur})`} value={fmt4(t.ttc)} />
            </div>
            <NotSavedNote api={API} fields={['Discount', 'UseAdvancePayment', 'Received Amount']} />
          </SectionCard>
          <SectionCard icon={Layers} title="Totals">
            <TotalsTiles qty={t.qty.toFixed(2)} items={t.items} />
          </SectionCard>
          <SectionCard icon={FileText} title="Notes">
            <div title={WHY} className="opacity-50">
              <textarea disabled rows={2} placeholder="Add any additional notes here..." className={`${inputClasses} resize-none`} />
            </div>
            <NotSavedNote api={API} fields={['Notes']} />
          </SectionCard>
        </div>
      </div>
    </StickyFormShell>
  )
}
