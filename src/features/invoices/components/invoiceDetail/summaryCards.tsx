import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, ExternalLink, Gift, Pencil, ReceiptText, User } from 'lucide-react'
import { ROUTES } from '../../../../routes'
import { Card } from '../../../../shared/components/dashboard/DashboardKit'
import { useEditSalesInvoiceField } from '../../salesInvoice.queries'
import type { SalesInvoiceData } from '../../salesInvoiceApi'
import { TabTitle, selectCls } from './InvoiceDetailShared'

const DRAFT_ONLY = 'The server accepts this change on draft invoices only.'
const NO_DUE_DATE_EDIT = 'Changing the due date is not available here yet.'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-text-faint">{label}</p>
      <div className="mt-0.5 flex items-center gap-2 font-semibold text-text! break-words">{children}</div>
    </div>
  )
}

// The classic card's pencil: the value turns into a list, and picking one saves it at once.
function PickValue({ label, text, current, options, disabledReason, onPick }: { label: string; text: string; current?: number; options: { id: string; label: string }[]; disabledReason: string; onPick: (id: number) => void }) {
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <select
        autoFocus
        aria-label={label}
        defaultValue={current || ''}
        onBlur={() => setEditing(false)}
        onChange={(e) => {
          setEditing(false)
          if (e.target.value) onPick(Number(e.target.value))
        }}
        className={`${selectCls} !w-52`}
      >
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    )
  }
  return (
    <>
      <span>{text || '—'}</span>
      <button type="button" aria-label={`Edit ${label}`} title={disabledReason || 'Edit'} disabled={!!disabledReason} onClick={() => setEditing(true)} className="text-text-faint hover:text-brand disabled:opacity-40 disabled:hover:text-text-faint">
        <Pencil size={13} />
      </button>
    </>
  )
}

export function InvoiceDetailsCard({ data }: { data: SalesInvoiceData }) {
  const inv = data.invoice
  const edit = useEditSalesInvoiceField(inv.id)
  const reason = inv.statut === '0' ? '' : DRAFT_ONLY
  const paymentType = inv.mode_reglement ? `${inv.mode_reglement}${inv.mode_reglement_label ? ` - ${inv.mode_reglement_label}` : ''}` : ''
  return (
    <Card className="!h-auto">
      <TabTitle>Invoice Details</TabTitle>
      <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <Field label="Type">{inv.type_label || '—'}</Field>
        {!!inv.fk_facture_source && (
          <Field label="Origin Invoice">
            <Link to={ROUTES.invoiceDetail.replace(':id', String(inv.fk_facture_source))} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
              {inv.origin_ref || `#${inv.fk_facture_source}`} <ExternalLink size={11} />
            </Link>
          </Field>
        )}
        <Field label="Discounts">{inv.discount_info || '—'}</Field>
        <Field label="Invoice Date">{inv.date || '—'}</Field>
        <Field label="Payment Terms">
          <PickValue label="Payment Terms" text={inv.cond_reglement_label} current={inv.cond_reglement_id} options={data.cond_options} disabledReason={reason} onPick={(id) => edit.mutate({ cond_reglement_id: id })} />
        </Field>
        <Field label="Payment Due On">
          <span>{inv.date_due || '—'}</span>
          <button type="button" aria-label="Edit Payment Due On" title={NO_DUE_DATE_EDIT} disabled className="text-text-faint opacity-40">
            <Pencil size={13} />
          </button>
        </Field>
        <Field label="Payment Type">
          <PickValue label="Payment Type" text={paymentType} current={inv.mode_reglement_id} options={data.mode_options.map((o) => ({ id: o.id, label: `${o.code} - ${o.label}` }))} disabledReason={reason} onPick={(id) => edit.mutate({ mode_reglement_id: id })} />
        </Field>
        <Field label="Currency">{inv.multicurrency_code || inv.currency || '—'}</Field>
        {!!inv.bank_label && <Field label="Bank Account">{inv.bank_label}</Field>}
        {!!inv.incoterms && <Field label="Incoterms">{inv.incoterms}</Field>}
        {!!inv.lpo_number?.trim() && <Field label="LPO Number">{inv.lpo_number}</Field>}
      </div>
      {edit.isError && <p className="mt-2 text-xs text-danger">{edit.error instanceof Error ? edit.error.message : 'Could not save the change.'}</p>}
      <div className="mt-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-hover px-2.5 py-1 text-xs font-medium text-text-muted">
          <BookOpen size={13} /> {inv.ventil_compta ? 'Posted to Ledger' : 'Not Posted to Ledger'}
        </span>
      </div>
    </Card>
  )
}

export function CustomerCard({ data }: { data: SalesInvoiceData }) {
  const c = data.customer
  const currency = data.invoice.multicurrency_code || data.invoice.currency
  const rw = data.zra?.reward ?? null
  const rwUsed = !!rw && (rw.participate || rw.entered_draw === true || rw.entered_draw === 1 || rw.entered_draw === '1' || !!rw.message)
  return (
    <Card className="!h-auto">
      <h3 className="flex items-center gap-2 font-semibold text-text!">
        <User size={16} className="text-brand" /> Customer
      </h3>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Field label="Customer">
          {c.id ? (
            <Link to={ROUTES.customerDetail.replace(':id', c.id)} className="text-brand hover:underline">
              {c.name || '—'}
            </Link>
          ) : (
            c.name || '—'
          )}
        </Field>
        <Field label="TPIN">{c.tpin || '—'}</Field>
        <Field label="Branch">{c.branch || '—'}</Field>
        <Field label="Currency">{currency || '—'}</Field>
        <Field label="Phone">{c.phone || '—'}</Field>
        {/* live renderCustomerCard (invoice-v2.js): with a reward block, "ZRA Reward" is the gift + mobile (or "Entered") when used, else
            "Reward not used for this invoice" */}
        {rw && (
          <Field label="ZRA Reward">
            {rwUsed ? (
              <span className="flex items-center gap-1">
                <Gift size={14} className="text-success" /> {rw.mobile || 'Entered'}
              </span>
            ) : (
              <span className="font-normal text-text-faint">Reward not used for this invoice</span>
            )}
          </Field>
        )}
      </div>
    </Card>
  )
}

function Amount({ label, value, strong }: { label: ReactNode; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? 'border-t border-border pt-2' : ''}`}>
      <span className={strong ? 'font-semibold text-text!' : 'text-text-muted'}>{label}</span>
      <span className={strong ? 'font-bold text-brand' : 'font-medium text-text!'}>{value}</span>
    </div>
  )
}

// Base-currency amounts first; a foreign-currency invoice adds its own block, as on the classic card.
export function PriceDetailsCard({ data }: { data: SalesInvoiceData }) {
  const inv = data.invoice
  const base = inv.currency || inv.currency_symbol
  const foreign = !!inv.multicurrency_code && inv.multicurrency_code !== base && Number(inv.multicurrency_total_ttc) !== 0
  const rate = Number(inv.total_tva) > 0 && Number(inv.total_ht) > 0 ? `(${((Number(inv.total_tva) / Number(inv.total_ht)) * 100).toFixed(2)}%)` : ''
  const small = (text: string) => <small className="text-text-faint">{text}</small>
  return (
    <Card className="!h-auto">
      <h3 className="flex items-center gap-2 font-semibold text-text!">
        <ReceiptText size={16} className="text-brand" /> Price Details
      </h3>
      <div className="mt-3 space-y-2 text-sm">
        <Amount label={<>Subtotal {small('(Excl. Tax)')}</>} value={`${inv.total_ht_f} ${base}`} />
        <Amount label={<>VAT {small(rate)}</>} value={`${inv.total_tva_f} ${base}`} />
        <Amount label={<>Total {small('(Incl. Tax)')}</>} value={`${inv.total_ttc_f} ${base}`} strong />
        {foreign && (
          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-bold uppercase text-text-faint">Foreign Currency: {inv.multicurrency_code}</p>
            <Amount label="Subtotal" value={`${inv.multicurrency_total_ht_f} ${inv.multicurrency_code}`} />
            <Amount label="VAT" value={`${inv.multicurrency_total_tva_f} ${inv.multicurrency_code}`} />
            <Amount label="Total" value={`${inv.multicurrency_total_ttc_f} ${inv.multicurrency_code}`} strong />
          </div>
        )}
      </div>
    </Card>
  )
}
