import { useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  AddressBook, ArrowCounterClockwise, Envelope, File, FileText, FolderOpen, Lock, NoteBlank, PencilSimple, Receipt, Stack, Trash, Truck, X,
} from '@phosphor-icons/react'
import { ROUTES } from '../../../routes'
import { ErrorState } from '../../../shared/components/ErrorState'
import { formatDateTimeAmPm } from '../../../utils/format'
import { usDateFromIso } from '../../../utils/dates'
import { useShipmentCard, useShipmentCustomer, type ShipmentCard } from '../shipmentCard.data'
import { StockTrackingPanel } from './StockTrackingPanel'

// The live Shipment card (expedition/card.php?id=N, drawn by expedition/js/card-spa.js; read 29 Dec 2026 on SH2612-0001):
// header, tabs Shipment / Contacts / Documents / Notes, Shipment details, Shipment lines, the action buttons, the
// "Stock tracking" panel (BUG-293) and the Customer / Linked Files / Linked objects cards. Read from expedition/fapi/card.php.
// Every button that saves is shown switched off: the writes are not run from the app on the live server.

const OFF = 'Not available in this app yet'
type Tab = 'shipping' | 'contact' | 'documents' | 'note'

// Live status badge words and colours (badge-status0 / 4 / 6 / 9 of the classic list).
const STATUS: Record<number, { cls: string; title: string }> = {
  0: { cls: 'bg-neutral-bg text-neutral-fg', title: 'Draft' },
  1: { cls: 'bg-warning-bg text-warning-fg', title: 'Validated (products to ship or already shipped)' },
  2: { cls: 'bg-success-bg text-success-fg', title: 'Closed (processed)' },
  [-1]: { cls: 'bg-danger-bg text-danger-fg', title: 'Cancelled' },
}

function CardBox({ title, right, children, body = true }: { title: ReactNode; right?: ReactNode; children: ReactNode; body?: boolean }) {
  return (
    <section className="mb-3 rounded-xl border border-border bg-surface-alt">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h5 className="flex items-center gap-2 text-sm font-semibold text-text">{title}</h5>
        {right}
      </div>
      {body ? <div className="p-4">{children}</div> : children}
    </section>
  )
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="break-words text-right text-sm font-semibold text-text">{value === null || value === undefined || value === '' ? '—' : value}</dd>
    </div>
  )
}

function OffButton({ label, icon, danger }: { label: string; icon: ReactNode; danger?: boolean }) {
  return (
    <button type="button" disabled title={OFF}
      className={`mb-2 mr-2 inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium opacity-60 ${danger ? 'border border-danger text-danger' : 'bg-brand text-white'}`}>
      {icon}{label}
    </button>
  )
}

// The live renderActions() list for each status, with the rights live gave Vox_admin (edit, delete, validate, delivery;
// "Create invoice" needs perms.invoice, which live answered false, and the key API sends no rights).
function Actions({ status }: { status: number }) {
  const b: ReactNode[] = []
  if (status === 0) b.push(<OffButton key="v" label="Validate" icon={<FileText size={14} />} />, <OffButton key="d" label="Distribute" icon={<Stack size={14} />} />)
  if (status === 1) b.push(<OffButton key="sd" label="Set to draft" icon={<ArrowCounterClockwise size={14} />} />)
  if (status === 2 || status === 3) b.push(<OffButton key="ro" label="Reopen" icon={<ArrowCounterClockwise size={14} />} />)
  if (status === 1)
    b.push(
      <OffButton key="em" label="Send email" icon={<Envelope size={14} />} />,
      <OffButton key="cd" label="Create delivery" icon={<File size={14} />} />,
      <OffButton key="cb" label="Classify billed" icon={<Receipt size={14} />} />,
      <OffButton key="cc" label="Classify closed" icon={<Lock size={14} />} />,
    )
  b.push(<OffButton key="ca" label="Cancel" icon={<X size={14} />} danger />)
  if (status !== 3) b.push(<OffButton key="de" label="Delete" icon={<Trash size={14} />} danger />)
  return <div className="mb-3">{b}</div>
}

const fmtNum = (v: number | null) => (v === null || v === undefined ? '' : String(v))

function ShipmentTab({ data }: { data: ShipmentCard }) {
  const s = data.shipment
  const { data: soc } = useShipmentCustomer(s.customer?.id ?? 0)
  const address = [s.customer?.address, [s.customer?.zip, s.customer?.town].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <div className="md:col-span-2">
        <CardBox title="Shipment details" right={<button type="button" disabled title={OFF} className="inline-flex items-center gap-1 rounded-md border border-brand px-2.5 py-1 text-xs text-brand opacity-60"><PencilSimple size={13} />Edit</button>}>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Delivery date" value={usDateFromIso(s.dates.delivery_planned)} />
            <Field label="Customer ref" value={s.ref_customer} />
            <Field label="Tracking number" value={s.tracking.tracking_number} />
            <Field label="Tracking URL" value={s.tracking.tracking_url} />
            <Field label="Shipping method" value={s.tracking.shipping_method} />
            <Field label="Weight" value={fmtNum(s.measures.weight)} />
            <Field label="Width" value={fmtNum(s.measures.width)} />
            <Field label="Height" value={fmtNum(s.measures.height)} />
            <Field label="Depth" value={fmtNum(s.measures.depth)} />
            <Field label="Validated" value={s.dates.validation ? formatDateTimeAmPm(s.dates.validation) : 'Not validated'} />
          </dl>
        </CardBox>
        <CardBox title={<><Stack size={16} aria-hidden="true" />Shipment lines</>} right={<span className="text-xs text-text-muted">{data.lines.length} lines</span>} body={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-hover/60"><tr>
                <th className="px-3 py-2 text-left text-xs font-semibold text-text-muted">Product</th>
                <th className="px-3 py-2 text-right text-xs font-semibold text-text-muted">Ordered</th>
                <th className="px-3 py-2 text-right text-xs font-semibold text-text-muted">Shipped</th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-text-muted">Warehouse</th>
                <th className="px-3 py-2 text-right text-xs font-semibold text-text-muted">Actions</th>
              </tr></thead>
              <tbody>
                {data.lines.length ? data.lines.map((l) => (
                  <tr key={l.id} className="border-t border-border hover:bg-surface-hover">
                    <td className="px-3 py-2">
                      {l.product ? <Link to={ROUTES.productDetail.replace(':id', String(l.product.id))} className="text-brand hover:underline">{l.product.ref} — {l.product.label}</Link> : l.description}
                      {l.batches.length > 0 && <span className="ml-1 rounded bg-info-bg px-1.5 text-xs text-info-fg">{l.batches.length} batch</span>}
                      {l.product && l.description && <div className="text-xs text-text-muted">{l.description}</div>}
                      {l.batches.length > 0 && <div className="text-xs text-text-muted">{l.batches.map((b) => `${b.batch} × ${b.qty}`).join(', ')}</div>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{l.qty_ordered}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{l.qty_shipped}</td>
                    <td className="px-3 py-2">{l.warehouse ? <>{l.warehouse.label} <span className="text-text-muted">({l.qty_shipped})</span></> : 'Not allocated'}</td>
                    <td className="px-3 py-2 text-right">
                      {s.status === 0 ? <button type="button" disabled title={OFF} className="rounded-md bg-surface-hover px-2 py-1 text-xs opacity-60">Distribute</button> : <span className="text-text-muted">Read-only</span>}
                    </td>
                  </tr>
                )) : <tr><td colSpan={5} className="py-3 text-center text-text-muted">No lines.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardBox>
        <Actions status={s.status} />
        <StockTrackingPanel type="shipping" id={s.id} />
      </div>
      <aside className="md:col-span-1" aria-label="Customer and documents">
        <CardBox title="Customer">
          <div className="mb-2 font-semibold text-text">
            {s.customer ? <Link to={ROUTES.customerDetail.replace(':id', String(s.customer.id))} className="hover:underline">{s.customer.name}</Link> : 'No customer'}
          </div>
          <p className="mb-2 text-xs text-text">{address || 'No address provided'}</p>
          <dl className="text-xs">
            <dt className="font-semibold">Email</dt><dd className="mb-1 break-words">{soc?.email || '—'}</dd>
            <dt className="font-semibold">Phone</dt><dd>{soc?.phone || '—'}</dd>
          </dl>
        </CardBox>
        <LinkedFiles />
      </aside>
    </div>
  )
}

// Live Linked Files card: "GENERATE PDF" (model + language, Generate) and the FILES list. The key API has no file list
// for a shipment and Generate is a write, so the card says so instead of claiming "No documents".
function LinkedFiles() {
  return (
    <CardBox title={<><FolderOpen size={16} className="text-brand" />Linked Files</>}>
      <p className="text-xs text-text-muted">The shipment's files and the PDF build are not available in this app yet.</p>
    </CardBox>
  )
}

export function ShipmentCardPage() {
  const { id } = useParams<{ id: string }>()
  const sid = Number(id) || 0
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>(() => (['contact', 'documents', 'note'].includes(params.get('tab') || '') ? (params.get('tab') as Tab) : 'shipping'))
  const { data, isLoading, error, refetch } = useShipmentCard(sid)

  if (isLoading) return <div className="p-6 text-sm text-text-muted" aria-busy="true">Loading…</div>
  if (error || !data) return <div className="p-6"><ErrorState title="Couldn't load the shipment" message={(error as Error)?.message || 'Backend returned 404.'} onRetry={() => refetch()} /></div>

  const s = data.shipment
  const st = STATUS[s.status] || STATUS[0]
  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: 'shipping', label: 'Shipment', icon: <Truck size={15} /> },
    { id: 'contact', label: 'Contacts', icon: <AddressBook size={15} /> },
    { id: 'documents', label: 'Documents', icon: <File size={15} /> },
    { id: 'note', label: 'Notes', icon: <NoteBlank size={15} /> },
  ]
  const pick = (t: Tab) => {
    setTab(t)
    const p = new URLSearchParams(params)
    p.set('tab', t)
    setParams(p, { replace: true })
  }

  return (
    <div className="p-4 md:p-6">
      <section className="mb-4 rounded-xl border border-border bg-surface-alt p-4">
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-text">{s.ref}</h3>
              <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${st.cls}`} title={st.title}>{s.status_label}</span>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-text-muted">
              {s.customer && <span>Customer: <Link to={ROUTES.customerDetail.replace(':id', String(s.customer.id))} className="text-brand hover:underline">{s.customer.name}</Link></span>}
              {s.origin && s.origin.type === 'commande' && <span>Order: <Link to={ROUTES.orderDetail.replace(':id', String(s.origin.id))} className="text-brand hover:underline">{s.origin.ref}</Link></span>}
              <span>Customer ref: {s.ref_customer || 'Not provided'}</span>
            </div>
          </div>
          <div className="md:text-right">
            <div className="font-semibold text-text">Delivery: {usDateFromIso(s.dates.delivery_planned) || 'Not scheduled'}</div>
            <div className="text-xs text-text-muted">Created {formatDateTimeAmPm(s.dates.creation)}</div>
          </div>
        </div>
      </section>

      <div role="tablist" className="mb-3 flex flex-wrap gap-1 border-b border-border">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => pick(t.id)}
            className={`-mb-px flex items-center gap-1 border-b-2 px-3 py-2 text-sm ${tab === t.id ? 'border-brand font-semibold text-brand' : 'border-transparent text-text-muted hover:text-text'}`}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === 'shipping' && <ShipmentTab data={data} />}
        {tab === 'contact' && (
          <CardBox title="Contacts"><p className="text-sm text-text-muted">The shipment's contacts are not available in this app yet.</p></CardBox>
        )}
        {tab === 'documents' && <LinkedFiles />}
        {tab === 'note' && (
          <CardBox title="Notes">
            <label className="mb-1 block text-sm font-bold text-text" htmlFor="sh-note-public">Public note</label>
            <textarea id="sh-note-public" readOnly rows={4} value={s.note_public || ''} className="mb-3 w-full rounded-md border border-input-border bg-input-bg p-2 text-sm" />
            <label className="mb-1 block text-sm font-bold text-text" htmlFor="sh-note-private">Private note</label>
            <textarea id="sh-note-private" readOnly rows={4} value={s.note_private || ''} className="mb-3 w-full rounded-md border border-input-border bg-input-bg p-2 text-sm" />
            <button type="button" disabled title={OFF} className="rounded-md border border-brand px-3 py-1.5 text-sm text-brand opacity-60">Save notes</button>
          </CardBox>
        )}
      </div>
    </div>
  )
}
