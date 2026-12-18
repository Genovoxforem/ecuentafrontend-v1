import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CircleCheck, FileText, LoaderCircle, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { useVendorOptions } from '../../customers/customerOptions'
import { useCustomerDetail } from '../../customers/customerDetail.queries'
import { usePurchaseOrderFormOptions } from '../../purchaseOrders/purchaseOrderFapi'
import { useCreateVendorInvoice } from '../vendorInvoices.queries'
import { DateNow, NotSaved, NotSavedNote, today } from '../../purchases/components/purchaseOnePage'

const API = 'fourn/facture/fapi/create.php'
const WHY = `Not saved: ${API} has no field for it yet.`

// Create Detailed Purchase as live (fourn/facture/card.php?action=create, newecuenta 18 Dec 2026): a header-only "New invoice" form
// (Vendor, Ref. Draft, Type, Ref. vendor, Label, Invoice date, Payment due on, Payment Terms, Payment Type, Bank account, Project,
// Incoterms, Currency) with Create draft / Cancel; the lines are added on the invoice card afterwards. Create draft posts
// fourn/facture/fapi/create.php with no lines and opens the new draft. Whether that call accepts an invoice with no lines is NOT
// verified (no write test on live); its answer is shown as is.
// `fixedCustomerId` powers VendorInvoiceCreateFromCustomerForm.tsx: the vendor is locked to that third-party.
export function DetailedPurchaseCreateForm({ fixedCustomerId, backTo }: { fixedCustomerId?: string; backTo?: string } = {}) {
  const navigate = useNavigate()
  const create = useCreateVendorInvoice()
  const listLink = backTo ?? ROUTES.vendorInvoiceList
  const { data: vendors, isLoading: vendorsLoading } = useVendorOptions()
  const { data: fixedVendor } = useCustomerDetail(fixedCustomerId)
  const [vendorId, setVendorId] = useState(fixedCustomerId ?? '')
  const { data: opts } = usePurchaseOrderFormOptions(vendorId || undefined)

  const [refSupplier, setRefSupplier] = useState('')
  const [label, setLabel] = useState('')
  const [date, setDate] = useState(today())
  const [dueDate, setDueDate] = useState('')
  const [termId, setTermId] = useState('')
  const [modeId, setModeId] = useState('')
  const [fkAccount, setFkAccount] = useState('')
  const [incotermId, setIncotermId] = useState('')
  const [incotermLocation, setIncotermLocation] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    const d = opts?.defaults
    if (!d) return
    setTermId((p) => p || (d.payment_term_id ? String(d.payment_term_id) : String(opts.payment_terms.find((t) => /due upon receipt/i.test(t.label))?.value ?? '')))
    if (vendorId) {
      setModeId((p) => p || (d.payment_mode_id ? String(d.payment_mode_id) : ''))
      setFkAccount((p) => p || (d.bank_account_id ? String(d.bank_account_id) : ''))
    }
  }, [opts, vendorId])

  const choices = (list?: { value: string | number; label: string }[]) => (list ?? []).map((o) => ({ value: String(o.value), label: o.label }))
  const cur = opts?.defaults.currency_code || 'ZMW'

  function submit() {
    setFormError('')
    if (!vendorId) return setFormError('Vendor is required.')
    if (!refSupplier.trim()) return setFormError('Ref. vendor is required.')
    if (!date) return setFormError('Invoice date is required.')
    if (!modeId) return setFormError('Payment Type is required.')
    create.mutate(
      { vendorId, refSupplier: refSupplier.trim(), label: label.trim(), date, dueDate, paymentTermId: termId, incotermId, incotermLocation, fkAccount, modeReglementId: modeId, warehouseId: '', validate: false, lines: [] },
      {
        onSuccess: (res) => navigate(res.id ? ROUTES.vendorInvoiceDetail.replace(':id', String(res.id)) : listLink),
        onError: (e) => setFormError(e instanceof Error ? e.message : 'The invoice could not be created.'),
      },
    )
  }

  return (
    <StickyFormShell
      scrollsInternally={false}
      header={
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <FileText size={20} className="text-brand" /> New invoice
        </h2>
      }
      footerLeft={formError ? <p role="alert" className="text-sm font-medium text-danger">{formError}</p> : undefined}
      footerRight={
        <div className="flex items-center gap-2">
          <button type="button" disabled={create.isPending} onClick={submit} className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover disabled:opacity-60">
            {create.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <CircleCheck size={14} />} Create draft
          </button>
          <Link to={listLink} className="flex items-center gap-1.5 rounded-lg bg-danger px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            <X size={14} /> Cancel
          </Link>
        </div>
      }
    >
      <Card className="!h-auto shrink-0">
        <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <Field label="Vendor" required>
              {fixedCustomerId ? (
                <div className={inputClasses}>
                  <Link to={ROUTES.customerDetail.replace(':id', fixedCustomerId)} className="text-brand hover:underline">
                    {fixedVendor?.name ?? 'Loading…'}
                  </Link>
                </div>
              ) : (
                <SearchableSelect value={vendorId} onChange={setVendorId} options={(vendors ?? []).map((v) => ({ value: v.id, label: v.name }))} placeholder={vendorsLoading ? 'Loading…' : 'Select a third party'} />
              )}
            </Field>
          </div>
          <div>
            <p className="text-sm font-medium text-text-muted">Ref.</p>
            <p className="mt-2 text-sm text-text!">Draft</p>
          </div>
          <Field label="Type" required>
            <span className="inline-flex rounded-md border border-border px-3 py-2 text-sm text-brand">Standard invoice</span>
          </Field>
          <Field label="Ref. vendor" required>
            <input value={refSupplier} onChange={(e) => setRefSupplier(e.target.value)} className={inputClasses} />
          </Field>
          <Field label="Label">
            <input value={label} onChange={(e) => setLabel(e.target.value)} className={inputClasses} />
          </Field>
          <Field label="Invoice date" required>
            <DateNow value={date} onChange={setDate} />
          </Field>
          <Field label="Payment due on">
            <DateNow value={dueDate} onChange={setDueDate} />
          </Field>
          <Field label="Payment Terms">
            <SearchableSelect value={termId} onChange={setTermId} options={choices(opts?.payment_terms)} placeholder="Select a payment terms" />
          </Field>
          <Field label="Payment Type" required>
            <SearchableSelect value={modeId} onChange={setModeId} options={choices(opts?.payment_modes)} placeholder="Select a payment type" />
          </Field>
          <Field label="Bank account">
            <SearchableSelect value={fkAccount} onChange={setFkAccount} options={choices(opts?.bank_accounts)} placeholder="Select a bank account" />
          </Field>
          <NotSaved label="Project" why={WHY}>
            <select disabled className={inputClasses}>
              <option>Select a project</option>
            </select>
          </NotSaved>
          <Field label="Incoterms">
            <div className="flex gap-2">
              <SearchableSelect value={incotermId} onChange={setIncotermId} options={choices(opts?.incoterms)} placeholder="Select a incoterms" />
              <input value={incotermLocation} onChange={(e) => setIncotermLocation(e.target.value)} aria-label="Incoterms location" className={inputClasses} />
            </div>
          </Field>
          <NotSaved label="Currency" why={WHY}>
            <select disabled className={inputClasses}>
              <option>{choices(opts?.currencies).find((c) => c.value === cur)?.label ?? cur}</option>
            </select>
          </NotSaved>
        </div>
        <NotSavedNote api={API} fields={['Project', 'Currency']} />
      </Card>
    </StickyFormShell>
  )
}
