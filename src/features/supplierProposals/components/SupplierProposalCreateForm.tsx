import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Calculator, FileText, Layers, LoaderCircle, ShoppingCart, SlidersHorizontal, User } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { StickyFormShell } from '../../../shared/components/layout/StickyFormShell'
import { Field, inputClasses } from '../../../shared/components/forms/FormField'
import { SearchableSelect } from '../../../shared/components/forms/SearchableSelect'
import { useCustomerDetail } from '../../customers/customerDetail.queries'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { DateNow, ItemTable, NotSaved, NotSavedNote, ScanBox, SectionCard, SumRow, TotalsTiles, lineTotals, today, useBarcodeScan, type ItemLine } from '../../purchases/components/purchaseOnePage'
import { formatMoney } from '../../../utils/format'
import { useCreateSupplierProposal, useSupplierProposalCreateForm, useSupplierProposalDefaults } from '../supplierProposals.queries'

const API = 'supplier_proposal/fapi/create.php'
const WHY = `Not saved: ${API} has no field for it yet.`

// New price request as the live one page "New Supplier Proposal" (supplier_proposal/index_v2.php, newecuenta 18 Dec 2026): Vendor &
// Proposal Details, Item Table and Additional Information on the left; Proposal Summary, Totals and Notes on the right; Cancel / Save
// Draft / Create Proposal. Save: create.php (header), then each line through lines.php?action=add, then for Create Proposal
// actions.php?action=validate. None of these writes has been run against live from this page.
// `fixedCustomerId` powers SupplierProposalCreateFromCustomerForm.tsx (a vendor's own "Create A Price Request" button): vendor locked.
export function SupplierProposalCreateForm({ fixedCustomerId, backTo }: { fixedCustomerId?: string; backTo?: string } = {}) {
  const { data: form, isLoading, isError, error, refetch } = useSupplierProposalCreateForm()
  const { data: fixedVendor } = useCustomerDetail(fixedCustomerId)
  const createProposal = useCreateSupplierProposal()
  const navigate = useNavigate()
  const listLink = backTo ?? ROUTES.supplierProposalList

  const [vendorId, setVendorId] = useState(fixedCustomerId ?? '')
  const [date, setDate] = useState(today())
  const [deliveryDate, setDeliveryDate] = useState('')
  const [projectId, setProjectId] = useState('')
  const [currency, setCurrency] = useState('')
  const [lines, setLines] = useState<ItemLine[]>([])
  const [bankAccountId, setBankAccountId] = useState('')
  const [paymentTermsId, setPaymentTermsId] = useState('')
  const [paymentTypeId, setPaymentTypeId] = useState('')
  const [shippingMethodId, setShippingMethodId] = useState('')
  const [formError, setFormError] = useState('')
  const { data: defaults } = useSupplierProposalDefaults(vendorId)
  const scan = useBarcodeScan(setLines)

  // The vendor's own payment terms, mode, bank and shipping method (then the install default), into fields still blank.
  useEffect(() => {
    if (!defaults) return
    setPaymentTermsId((p) => p || defaults.paymentTermsId)
    setPaymentTypeId((p) => p || defaults.paymentTypeId)
    setBankAccountId((p) => p || defaults.bankAccountId)
    setShippingMethodId((p) => p || defaults.shippingMethodId)
  }, [defaults])

  if (isLoading) return <LegacyLoadingCard label="Loading price request form…" />
  if (isError || !form) return <LegacyErrorCard title="Couldn't load the price request form" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />

  const t = lineTotals(lines)
  function submit(validate: boolean) {
    if (!form) return
    setFormError('')
    if (!vendorId) return setFormError('Vendor is required.')
    if (!paymentTypeId) return setFormError('Payment Type is required.')
    if (validate && !lines.length) return setFormError('Add at least one line to create the proposal.')
    createProposal.mutate(
      {
        vendorId,
        paymentTermsId,
        paymentTypeId,
        bankAccountId,
        shippingMethodId,
        deliveryDate,
        template: form.defaultTemplate,
        projectId,
        currency: currency || form.defaultCurrency,
        lines: lines.map((l) => ({ productId: l.productId || undefined, description: l.label, qty: l.qty, unitPriceHt: l.unitPriceHt, vatRate: l.vatRate, discountPercent: l.discPercent })),
        validate,
      },
      {
        onSuccess: (id) => navigate(id ? ROUTES.supplierProposalDetail.replace(':id', id) : listLink),
        onError: (err) => setFormError(err instanceof Error ? err.message : 'The price request could not be created.'),
      },
    )
  }

  const btn = 'flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60'
  return (
    <StickyFormShell
      scrollsInternally={false}
      header={
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <User size={20} className="text-brand" /> New Supplier Proposal
        </h2>
      }
      footerLeft={
        <div className="text-sm leading-tight text-text!">
          <p>Total Amount: {lines.length ? formatMoney(t.ttc) : ''}</p>
          <p>Total Quantity: {lines.length ? t.qty : ''}</p>
          {formError && <p role="alert" className="mt-1 font-medium text-danger">{formError}</p>}
        </div>
      }
      footerRight={
        <div className="flex items-center gap-2">
          <Link to={listLink} className={`${btn} bg-danger text-white hover:opacity-90`}>
            Cancel
          </Link>
          <button type="button" disabled={createProposal.isPending} onClick={() => submit(false)} className={`${btn} border border-border bg-surface-alt text-text hover:bg-surface-hover`}>
            Save Draft
          </button>
          <button type="button" disabled={createProposal.isPending} onClick={() => submit(true)} className={`${btn} bg-success text-white hover:opacity-90`}>
            {createProposal.isPending && <LoaderCircle size={14} className="animate-spin" />} Create Proposal
          </button>
        </div>
      }
    >
      <div className="grid flex-1 shrink-0 grid-cols-1 gap-4 lg:grid-cols-[1fr_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionCard icon={User} title="Vendor & Proposal Details" subtitle="Supplier, dates, currency & project">
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-3">
              <Field label="Vendor" required>
                {fixedCustomerId ? (
                  <div className={inputClasses}>
                    <Link to={ROUTES.customerDetail.replace(':id', fixedCustomerId)} className="text-brand hover:underline">
                      {fixedVendor?.name ?? 'Loading…'}
                    </Link>
                  </div>
                ) : (
                  <SearchableSelect value={vendorId} onChange={setVendorId} options={form.vendors} placeholder="Search third party" />
                )}
              </Field>
              <NotSaved label="Date" why={WHY}>
                <DateNow value={date} onChange={setDate} disabled />
              </NotSaved>
              <Field label="DeliveryDate">
                <input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className={inputClasses} />
              </Field>
              <Field label="Project">
                <SearchableSelect value={projectId} onChange={setProjectId} options={form.projects} placeholder="Select a project" />
              </Field>
              <Field label="Currency">
                <SearchableSelect value={currency || form.defaultCurrency} onChange={setCurrency} options={form.currencies} placeholder="Currency" />
              </Field>
            </div>
            <NotSavedNote api={API} fields={['Date']} />
          </SectionCard>

          <SectionCard icon={ShoppingCart} title="Item Table" subtitle="Add products or services to this proposal" right={<ScanBox onScan={scan} disabled={!vendorId} />}>
            <ItemTable lines={lines} setLines={setLines} vendorChosen={!!vendorId} noVendorText="Please Select A Supplier First To Add Products." defaultVat={0} />
          </SectionCard>

          <SectionCard icon={SlidersHorizontal} title="Additional Information" subtitle="Bank, payment & shipping">
            <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-3">
              <Field label="Bank account">
                <SearchableSelect value={bankAccountId} onChange={setBankAccountId} options={form.bankAccounts} placeholder="Select a bank account" />
              </Field>
              <Field label="Payment Terms">
                <SearchableSelect value={paymentTermsId} onChange={setPaymentTermsId} options={form.paymentTerms} placeholder="Select a payment terms" />
              </Field>
              <Field label="Payment Type" required>
                <SearchableSelect value={paymentTypeId} onChange={setPaymentTypeId} options={form.paymentTypes} placeholder="Select a payment type" />
              </Field>
              <Field label="Shipping method">
                <SearchableSelect value={shippingMethodId} onChange={setShippingMethodId} options={form.shippingMethods} placeholder="Select a shipping method" />
              </Field>
            </div>
          </SectionCard>
        </div>

        <div className="flex flex-col gap-4">
          <SectionCard icon={Calculator} title="Proposal Summary" subtitle="Totals & VAT">
            <div className="space-y-2 text-sm">
              <SumRow label="Total (excl. tax)" value={formatMoney(t.ht)} />
              <SumRow label="Total tax" value={formatMoney(t.vat)} />
              <SumRow label="Total (inc. tax)" value={formatMoney(t.ttc)} strong />
            </div>
          </SectionCard>
          <SectionCard icon={Layers} title="Totals">
            <TotalsTiles qty={String(t.qty)} items={t.items} />
          </SectionCard>
          <SectionCard icon={FileText} title="Notes">
            <div title={WHY} className="space-y-3 opacity-50">
              <Field label="Note (public)">
                <textarea disabled rows={2} className={`${inputClasses} resize-none`} />
              </Field>
              <Field label="Note (private)">
                <textarea disabled rows={2} className={`${inputClasses} resize-none`} />
              </Field>
            </div>
            <NotSavedNote api={API} fields={['Note (public)', 'Note (private)']} />
          </SectionCard>
        </div>
      </div>
    </StickyFormShell>
  )
}
