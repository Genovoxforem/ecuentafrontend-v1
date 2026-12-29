import { useState, type ComponentType, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { Badge, Banner, Cur, EmptyState } from '../../fixedAsset/components/AssetUi'
import { GHOST_BTN, PRIMARY_BTN, TD, TDR, TH, THR, useDebounced } from '../../fixedAsset/assetUiHelpers'
import { fmtDate, money } from '../../fixedAsset/assetModels'
import { ROUTES } from '../../../routes'
import { fetchInvoiceForPlan, useInstallmentTemplates, useLaybyZraEnabled, useOpenInvoices } from '../installments.data'
import { apiFailure, invoicePath, planPath } from '../installmentHelpers'
import type { InvoiceForPlan } from '../installmentModels'
import { FILTER_INPUT, InstallmentHeading, InstallmentSubNav, QueryStates, StatusBadge, ZraBadge } from './InstallmentUi'

// Existing invoice (live installment/invoices.php): search the layby-module invoices, pick one (a radio per row), read its detail card, then
// "Create Layby plan →" opens the plan wizard with that invoice. Data: plans.php?action=invoices (list) and action=invoice&id= (the pick).
export function InstallmentExistingPage({ icon }: { icon: ComponentType<{ size?: number; className?: string }> }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [page, setPage] = useState(1)
  const list = useOpenInvoices(q, page)
  const zra = useLaybyZraEnabled().data === true
  const reserve = useInstallmentTemplates(!!list.data).data?.settings?.reserve_stock
  const [picked, setPicked] = useState<InvoiceForPlan | null>(null)
  const [error, setError] = useState('')
  const items = list.data?.items ?? []

  function pick(id: number) {
    setError('')
    fetchInvoiceForPlan(id).then(setPicked, (e) => setError(apiFailure(e)))
  }

  const ok = !!picked && picked.can_plan
  const hint = !picked ? 'Select an invoice, then start the plan wizard.' : ok ? (picked.state.draft ? 'Draft — the wizard opens at the items step.' : 'The wizard opens at the layby plan step.') : 'This invoice is not eligible — see the reason above.'

  return (
    <div className="space-y-4">
      <InstallmentHeading icon={icon} title="Existing invoice">
        Pick an invoice to split into dated payments.
      </InstallmentHeading>
      <InstallmentSubNav active="existing" />
      <Card className="!h-auto space-y-3">
        <input
          className={`${FILTER_INPUT} !w-full`}
          aria-label="Search invoices"
          placeholder="Search invoice ref, customer ref or customer…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
        <QueryStates loading={list.isLoading} error={list.error} onRetry={() => list.refetch()} what="the invoices" />
        {!list.isLoading && !list.error && items.length === 0 && <EmptyState title="No layby-module invoice matches — planned, layby or wizard-created invoices appear here." />}
        {items.length > 0 && (
          <div className="overflow-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface">
                  <th className={TH} />
                  <th className={TH}>Invoice</th>
                  {zra && <th className={TH}>Invoice No</th>}
                  {zra && <th className={TH}>ZRA</th>}
                  <th className={TH}>Date</th>
                  <th className={TH}>Customer</th>
                  <th className={THR}>Total</th>
                  <th className={THR}>Paid</th>
                  <th className={THR}>Outstanding</th>
                  <th className={TH}>Plan / payments</th>
                </tr>
              </thead>
              <tbody>
                {items.map((x) => (
                  <tr key={x.id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      {x.is_credit_note ? (
                        <span className="text-text-muted" title="Credit notes cannot be planned">
                          —
                        </span>
                      ) : (
                        <input type="radio" name="inv" aria-label={`Use ${x.ref}`} checked={picked?.id === x.id} disabled={!!x.credit_note} title={x.credit_note ? 'A credit note was issued for this invoice' : undefined} onChange={() => pick(x.id)} />
                      )}
                    </td>
                    <td className={TD}>
                      <b>{x.ref}</b>
                      {x.draft && <StatusBadge status="draft" />}
                      {x.is_credit_note && <Badge tone="warn">Credit note</Badge>}
                      {x.is_credit_note && x.source_invoice && (
                        <div className="text-xs text-text-muted">
                          of{' '}
                          <Link className="text-brand hover:underline" to={invoicePath(x.source_invoice.id)}>
                            {x.source_invoice.ref}
                          </Link>
                        </div>
                      )}
                      {!x.is_credit_note && x.credit_note && (
                        <div>
                          <Link to={invoicePath(x.credit_note.id)} title={`${x.credit_note.count} credit note${x.credit_note.count === 1 ? '' : 's'} booked on this invoice`}>
                            <Badge tone="warn">
                              ↩ CN {x.credit_note.ref}
                              {x.credit_note.count > 1 ? ` +${x.credit_note.count - 1}` : ''}
                            </Badge>
                          </Link>
                        </div>
                      )}
                    </td>
                    {zra && <td className={TD}>{x.zra_no || <span className="text-text-muted">—</span>}</td>}
                    {zra && (
                      <td className={TD}>
                        <ZraBadge state={x.zra_state} label={x.zra_label} qr={x.zra_qr} />
                      </td>
                    )}
                    <td className={TD}>{fmtDate(x.date)}</td>
                    <td className={TD}>{x.customer}</td>
                    <td className={TDR}>
                      <Cur value={x.total} currency={x.currency} />
                    </td>
                    <td className={TDR}>{money(x.paid)}</td>
                    <td className={`${TDR} font-bold`}>{money(x.remain)}</td>
                    <td className={TD}>
                      {x.plan ? (
                        <>
                          <Link to={planPath(x.plan.id)} className="font-bold text-brand hover:underline">
                            {x.plan.ref}
                          </Link>{' '}
                          <StatusBadge status={x.plan.status} />
                          <div className="text-xs text-text-muted">
                            {x.plan.paid} paid · {x.plan.pending} pending
                          </div>
                          {x.plan.delivered ? <div className="text-xs">✓ delivered</div> : x.plan.reserved ? <div className="text-xs text-text-muted">stock: {x.plan.reserved} reserved</div> : null}
                        </>
                      ) : x.credit_note ? (
                        <span className="text-text-muted">Credit note done</span>
                      ) : (
                        <span className="text-text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.data?.pagination && <ListPagination page={list.data.pagination.page} perPage={list.data.pagination.limit} total={list.data.pagination.total} onPageChange={setPage} />}
        {error && <Banner tone="bad">{error}</Banner>}
        {picked && <InvoiceCard v={picked} reserve={reserve} />}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-sm text-text-muted">{hint}</span>
          <div className="flex gap-2">
            <Link to={ROUTES.installmentList} className={GHOST_BTN}>
              Cancel
            </Link>
            <button type="button" className={PRIMARY_BTN} disabled={!ok} onClick={() => picked && navigate(`${ROUTES.installmentNew}?invoice=${picked.id}`)}>
              Create Layby plan →
            </button>
          </div>
        </div>
      </Card>
    </div>
  )
}

// live ip-ui.js invoiceDetail: customer facts (left), KPIs and the eligibility / reservation banners (right)
function InvoiceCard({ v, reserve }: { v: InvoiceForPlan; reserve?: number | string }) {
  const s = v.state
  const rs = v.reservations ?? []
  const openRes = rs.filter((r) => r.status === 0)
  const stock =
    v.live_plan?.delivered ? (
      <>
        <b>Delivered</b> {fmtDate(v.live_plan.date_delivery ?? '')}
      </>
    ) : openRes.length ? (
      <>
        <b>Reserved</b> — {openRes.map((r) => `${r.product} ×${r.qty}${r.warehouse ? ` @ ${r.warehouse}` : ''}`).join(', ')} — held in the shop
      </>
    ) : rs.length ? (
      `Released / delivered (${[...new Set(rs.map((r) => r.status_label))].join(', ')})`
    ) : (
      <span className="text-text-muted">Not reserved</span>
    )
  const rows: Array<[string, ReactNode]> = [
    ['Customer', <>{v.customer.name}{v.customer.tpin ? <span className="text-text-muted"> TPIN {v.customer.tpin}</span> : null}</>],
    ['Address', v.customer.address || '—'],
    ['Invoice', <>{v.ref}{v.ref_client ? ` · ${v.ref_client}` : ''}</>],
    ['Date / due', `${fmtDate(v.date)} / ${fmtDate(v.due)}`],
    ['Currency', `${s.currency}${s.foreign ? ` @ ${s.rate}` : ''}`],
    [
      'ZRA',
      v.zra && (v.zra.zra_no || v.zra.zra_state) ? (
        <>
          {v.zra.zra_no ? <b>{v.zra.zra_no} </b> : null}
          <ZraBadge state={v.zra.zra_state} label={v.zra.zra_label} qr={v.zra.zra_qr} />
        </>
      ) : (
        <span className="text-text-muted">Not submitted</span>
      ),
    ],
    [
      'Credit notes',
      v.credit_notes && v.credit_notes.length ? (
        <>
          {v.credit_notes.map((cn, i) => (
            <span key={cn.id}>
              {i > 0 ? ' · ' : ''}
              <Link className="text-brand hover:underline" to={invoicePath(cn.id)}>
                {cn.ref}
              </Link>
            </span>
          ))}
        </>
      ) : (
        <span className="text-text-muted">None</span>
      ),
    ],
    ['Stock reservation', stock],
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([k, val]) => (
            <tr key={k} className="border-b border-border last:border-0">
              <td className="w-36 py-2 text-text-muted">{k}</td>
              <td className="py-2 text-text">{val}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Kpi label="Invoice total" value={`${money(s.total)} ${s.currency}`} />
          <Kpi label="Already paid" value={`${money(s.total - s.remain)} ${s.currency}`} note={`${v.payments.length} payment(s)`} />
          <Kpi label="Eligible for installments" value={`${money(s.remain)} ${s.currency}`} tone={s.remain > 0 ? 'ok' : 'bad'} />
        </div>
        {!v.can_plan && <Banner tone="bad">{v.live_plan ? `Already planned in ${v.live_plan.ref}` : s.eligible_reason}</Banner>}
        {Number(reserve) === 1 && <Banner>{v.stock_reserved ? 'This invoice was validated with its stock held as a layby reservation — the plan takes over that reservation.' : 'Stock was already deducted when this invoice was validated — no stock is reserved for it.'}</Banner>}
      </div>
    </div>
  )
}

function Kpi({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'ok' | 'bad' }) {
  return (
    <div className="rounded-lg border border-border p-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-faint">{label}</p>
      <p className={`text-base font-bold ${tone === 'ok' ? 'text-success' : tone === 'bad' ? 'text-danger' : 'text-text'}`}>{value}</p>
      {note && <p className="text-xs text-text-muted">{note}</p>}
    </div>
  )
}
