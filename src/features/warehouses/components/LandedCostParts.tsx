import { Link } from 'react-router-dom'
import { ROUTES } from '../../../routes'
import type { LcInvoiceRef, LcProduct, LcSourceRef } from '../landedCost.data'

// Pieces shared by the two live Landed Cost pages (fourn/facture/js/landed-cost.js invoiceLink / productCell / sourceText / kpi).
export function LcInvoiceLink({ i }: { i: LcInvoiceRef }) {
  return (
    <Link to={ROUTES.vendorInvoiceDetail.replace(':id', String(i.id))} className="text-brand hover:underline">
      {i.ref}
    </Link>
  )
}
export function LcProductCell({ p }: { p: LcProduct }) {
  return (
    <div>
      <Link to={ROUTES.productDetail.replace(':id', String(p.id))} className="text-brand hover:underline">
        {p.ref}
      </Link>
      {p.label && <div className="text-xs text-text-muted">{p.label}</div>}
    </div>
  )
}
export function LcSourceText({ s }: { s: LcSourceRef | null }) {
  if (!s) return <span className="text-text-muted">Typed amount</span>
  return s.kind === 'invoice' ? <LcInvoiceLink i={{ id: s.id, ref: s.ref, refSupplier: '', date: '' }} /> : <>{s.ref}</>
}
export function Kpi({ label, value, note, tone = '' }: { label: string; value: React.ReactNode; note?: string; tone?: string }) {
  return (
    <div className={`rounded-lg border border-border bg-surface p-3 ${tone}`}>
      <div className="text-xs font-medium uppercase tracking-wide text-text-muted">{label}</div>
      <div className="text-xl font-semibold text-text">{value}</div>
      <div className="text-xs text-text-muted">{note}</div>
    </div>
  )
}
