import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Info, ReceiptText, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { formatMoney } from '../../../utils/format'
import { useOrderInvoices, type OrderInvoiceStatus } from '../purchaseOrderInvoices'

// "Create invoice" on a purchase order, as live card-spa-v2.js openInvoiceModal (newecuenta 29 Dec 2026):
// it first reads the invoices the order already has (API #685). With one or more it says so, lists them and
// leads to them ("Invoice already created"); with none it goes on to the invoice form. Live's own form posts to
// the classic card_spa.php, so the app keeps its vendor invoice create page for that step.
const ST: Record<OrderInvoiceStatus, [string, string]> = {
  draft: ['bg-warning-bg text-warning-fg', 'Draft'],
  validated: ['bg-info-bg text-info-fg', 'Validated'],
  paid: ['bg-success-bg text-success-fg', 'Paid'],
}

const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover'
const primary = 'inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90'

export function OrderInvoicesDialog({ id, orderRef, supplier, onClose }: { id: string; orderRef: string; supplier: string; onClose: () => void }) {
  const navigate = useNavigate()
  const q = useOrderInvoices(id, true)
  const inv = q.data
  const none = !!inv && inv.invoices.length === 0

  useEffect(() => {
    if (none) navigate(ROUTES.vendorInvoiceCreate)
  }, [none, navigate])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const exists = !!inv && inv.invoices.length > 0
  const one = inv?.invoices.length === 1
  const first = inv?.invoices[0]
  const title = exists ? 'Invoice already created' : 'Create supplier invoice'
  const detail = (invId: number) => ROUTES.vendorInvoiceDetail.replace(':id', String(invId))

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="poi-title" className="w-full max-w-3xl rounded-lg bg-surface border border-border shadow-xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 p-4 border-b border-border">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex size-8 items-center justify-center rounded-full bg-surface-alt text-brand" aria-hidden="true"><ReceiptText size={16} /></span>
            <div>
              <h2 id="poi-title" className="text-base font-semibold text-text!">{title}</h2>
              <p className="text-sm text-text-muted">From {orderRef}{supplier ? ` · ${supplier}` : ''}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {(q.isLoading || none) && <p role="status" className="text-sm text-text-faint italic">Loading…</p>}
          {q.isError && (
            <p role="alert" className="rounded-md border border-danger/40 bg-danger-bg px-3 py-2 text-sm text-danger-fg">
              {q.error instanceof Error && q.error.message ? q.error.message : 'Unable to check the invoices of this order'}
            </p>
          )}
          {exists && inv && (
            <>
              <div role="alert" className="flex items-start gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                <Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  {one ? 'An invoice was already created for this order.' : `${inv.invoices.length} invoices were already created for this order.`}
                  {inv.complete ? '' : ' Part of the order is not invoiced yet.'}
                </span>
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-surface-alt text-left text-text-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Invoice</th>
                      <th className="px-3 py-2 font-medium">Supplier ref</th>
                      <th className="px-3 py-2 font-medium">Date</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium text-right">Total TTC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inv.invoices.map((i) => (
                      <tr key={i.id} className="border-t border-border">
                        <td className="px-3 py-2"><Link to={detail(i.id)} className="text-brand hover:underline">{i.ref}</Link></td>
                        <td className="px-3 py-2">{i.refSupplier || '—'}</td>
                        <td className="px-3 py-2">{i.date}</td>
                        <td className="px-3 py-2"><span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${ST[i.status][0]}`}>{ST[i.status][1]}</span></td>
                        <td className="px-3 py-2 text-right">{formatMoney(i.totalTtc)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 p-4 border-t border-border">
          <button type="button" onClick={onClose} className={btn}>{exists ? 'Close' : 'Cancel'}</button>
          {exists && inv && !inv.complete && (
            <Link to={ROUTES.vendorInvoiceCreate} className={btn}>Invoice the rest</Link>
          )}
          {exists && first && (
            <Link to={detail(first.id)} className={primary} autoFocus>
              <ArrowRight size={14} aria-hidden="true" /> Open {first.status === 'draft' ? 'draft ' : ''}invoice{one ? '' : ` ${first.ref}`}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
