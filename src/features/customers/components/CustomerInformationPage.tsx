import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Banknote, BarChart3, Building2, ChevronDown, CircleDollarSign, Clock, CreditCard, FileText, Landmark, ListChecks, MapPin, Pencil, Phone, Receipt, ShoppingCart, Ticket, Truck, Users, Wallet, type LucideIcon } from 'lucide-react'
import { Avatar } from '../../../shared/components/Avatar'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { ROUTES } from '../../../routes'
import { formatServerDateTime } from '../../../utils/format'
import { usDateToIso } from '../../../utils/dates'
import { loadPaymentTypeOptions } from '../../../api/paymentLists'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useEntities } from '../../settings/settings.queries'
import { useCustomerDetail, useThirdPartyHead, useUpdateCustomerField, type CustomerProfile } from '../customerDetail.queries'
import {
  useCustomerAccountsReceivable,
  useCustomerActivities,
  useCustomerAgenda,
  useCustomerInvoiceRefs,
  useCustomerLinkedMember,
  useCustomerPaymentModes,
  useCustomerShipments,
  useCustomerTab,
  useCustomerTickets,
  type CustomerTabDocRow,
  type CustomerTabResponse,
} from '../customerDetailTabs.queries'
import { useCustomerLookups } from '../thirdPartyOptions.queries'
import { CustomerDiscountsModal } from './CustomerDiscountsModal'
import { CustomerActionButton } from './customerDetail/customerVendorTabs'

// "Customers Information Details" — the live comm/card.php?socid=N, the page the P and C pills of the live customer list open (checked on
// newecuenta 26 Dec 2026). A left card (logo, name, country, entity, status, six counts, details), the tab row of the third-party card, the
// customer fields with their edit pencils, the figures, the latest orders / shipments / invoices, and the action bar.

// Amounts as this page prints them: up to 4 decimals, never fewer than 2 ("17.2414", "46.80").
const amount = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
// The customer's own currency: "$10.00" for USD, "0.00 ZMW", or the bare number when the customer has none (Capital of customer 44 on live).
const inCurrency = (code: string, n: number) => (code === 'USD' ? `$${amount(n)}` : code ? `${amount(n)} ${code}` : amount(n))
const usDate = (d?: string | null) => {
  const iso = usDateToIso(d ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : (d ?? '')
}
const todayIso = () => new Date().toLocaleDateString('en-CA')
const cleanStatus = (s?: string) => (s ?? '').replace(/\s*\(.*\)\s*$/, '')

export function CustomerInformationPage() {
  const { id } = useParams<{ id: string }>()
  const profileQuery = useCustomerDetail(id)
  const tabQuery = useCustomerTab(id)
  if (profileQuery.isLoading || tabQuery.isLoading) return <LegacyLoadingCard label="Loading customer information…" />
  const profile = profileQuery.data
  const data = tabQuery.data
  if (!profile || !data) {
    const err = profileQuery.error ?? tabQuery.error
    return (
      <LegacyErrorCard
        title="Couldn't load the customer information"
        message={err instanceof Error ? err.message : 'Unknown error.'}
        onRetry={() => {
          void profileQuery.refetch()
          void tabQuery.refetch()
        }}
      />
    )
  }
  return <InformationBody socid={id ?? ''} profile={profile} data={data} />
}

function InformationBody({ socid, profile, data }: { socid: string; profile: CustomerProfile; data: CustomerTabResponse }) {
  return (
    <div className="flex min-h-full flex-col gap-4">
      <div className="grid flex-1 grid-cols-1 items-stretch gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <IdentityCard socid={socid} profile={profile} invoices={data.invoices.count} />
        <div className="flex min-w-0 flex-col gap-3">
          <TabRow socid={socid} />
          <Card className="!h-auto flex-1">
            <div className="flex min-w-0 flex-col gap-6">
              <section>
                <SectionTitle>Financial overview</SectionTitle>
                <Figures socid={socid} profile={profile} data={data} />
              </section>
              <section>
                <SectionTitle>Customer details</SectionTitle>
                <FieldList socid={socid} profile={profile} data={data} />
              </section>
              <LatestBlocks socid={socid} data={data} />
            </div>
          </Card>
        </div>
      </div>
      <div className="blue-density-footer sticky -bottom-4 z-10 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-white dark:bg-gray-950">
        {data.buttons
          .filter((b) => b.visible)
          .map((b) => (
            <CustomerActionButton key={b.key} button={b} socid={socid} />
          ))}
      </div>
    </div>
  )
}

// --- Left card --------------------------------------------------------------

export function IdentityCard({ socid, profile, invoices }: { socid: string; profile: CustomerProfile; invoices: number }) {
  const head = useThirdPartyHead(socid).data
  const entities = useEntities().data
  const entity = head?.entity != null ? entities?.find((e) => e.id === head.entity)?.label : undefined
  const tasks = useCustomerActivities(socid, 'tasks').data?.counts
  const calls = useCustomerActivities(socid, 'calls').data?.counts
  const meetings = useCustomerActivities(socid, 'meetings').data?.counts
  const payments = useCustomerPaymentModes(socid).data?.paymentmodes.length
  // the payment-method rows (llx_societe_rib) carry no date, so a "Today" count is only certain when there are none
  const paymentsToday = payments === 0 ? 0 : undefined
  const ticketsData = useCustomerTickets(socid, {}).data
  const ticketsToday = ticketsData ? ticketsData.rows.filter((t) => usDateToIso(t.date_created ?? '') === todayIso()).length : undefined
  const tab = (key: string) => `${ROUTES.customerDetail.replace(':id', socid)}?tab=${key}`
  const detail = (label: string, value: ReactNode) => (
    <div className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1.5 text-sm last:border-b-0">
      <span className="shrink-0 text-xs font-medium text-text-muted">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-text!">{value === '' || value == null ? <span className="text-text-faint">—</span> : value}</span>
    </div>
  )
  return (
    <Card className="!h-auto self-stretch !p-0 overflow-hidden">
      <div className="h-16 bg-gradient-to-r from-sky-500/30 via-brand/20 to-transparent" />
      <div className="-mt-10 flex flex-col items-center gap-2 px-4 text-center">
        <span className="inline-flex rounded-xl p-1 ring-4 ring-surface shadow-md">
          <Avatar name={profile.name} size={72} rounded="lg" color="bg-sky-400" />
        </span>
        <h2 className="text-lg font-semibold leading-tight text-text!">{profile.name}</h2>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${profile.status === 1 ? 'bg-success-bg text-success-fg' : 'bg-surface-hover text-text-muted'}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {profile.status === 1 ? 'Open' : 'Closed'}
          </span>
          {entity && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-hover px-2.5 py-0.5 text-xs font-medium text-text!">
              <Building2 size={12} /> {entity}
            </span>
          )}
        </div>
        {profile.countryLabel && (
          <span className="flex items-center gap-1 text-xs text-text-muted">
            <MapPin size={12} className="text-brand" /> {profile.countryLabel}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 px-4">
        <CountTile icon={Receipt} label="Invoices" value={invoices} to={`${ROUTES.invoiceList}?customerId=${socid}`} />
        <CountTile icon={ListChecks} label="Tasks" value={tasks?.total} today={tasks?.today} to={tab('activities')} />
        <CountTile icon={Phone} label="Calls" value={calls?.total} today={calls?.today} to={tab('activities')} />
        <CountTile icon={Users} label="Meetings" value={meetings?.total} today={meetings?.today} to={tab('activities')} />
        <CountTile icon={CreditCard} label="Payment Info" value={payments} today={paymentsToday} to={tab('paymentmodes')} />
        <CountTile icon={Ticket} label="Tickets" value={ticketsData?.count} today={ticketsToday} to={tab('tickets')} />
      </div>

      <div className="mt-5 px-4 pb-4">
        <h3 className="mb-1 border-b border-border pb-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">Details</h3>
        {detail('Customer Code', profile.codeClient)}
        {profile.phone && detail('Phone', profile.phone)}
        {profile.email && (
          <div className="flex items-baseline justify-between gap-3 border-b border-border/60 py-1.5 text-sm">
            <span className="shrink-0 text-xs font-medium text-text-muted">Email</span>
            <a href={`mailto:${profile.email}`} className="min-w-0 break-all text-right font-medium text-brand hover:underline">
              @ {profile.email}
            </a>
          </div>
        )}
        {detail('TPIN', profile.tpin)}
        {detail('Branch Code', profile.branchCode)}
        {detail('Currency', profile.currencyCode || 'ZMW')}
        {detail('Country', profile.countryLabel || '-')}
        <h3 className="mb-1 mt-4 border-b border-border pb-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">Record</h3>
        {detail('Created on', profile.dateCreation ? formatServerDateTime(profile.dateCreation) : '')}
        {detail('Created by', profile.createdBy)}
      </div>
    </Card>
  )
}

function CountTile({ icon: Icon, label, value, today, to }: { icon: LucideIcon; label: string; value: number | undefined; today?: number; to: string }) {
  return (
    <Link to={to} className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-surface-alt px-2 py-2 transition-colors hover:border-brand/50 hover:bg-surface-hover">
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
        <Icon size={14} />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate text-sm font-semibold text-text!">
          {value ?? '–'}
          {today !== undefined && <span className="ml-1 text-xs font-medium text-brand">(Today {today})</span>}
        </span>
        <span className="truncate text-[11px] text-text-muted">{label}</span>
      </span>
    </Link>
  )
}

// --- Tab row (the third-party card's tabs, as on live) --------------------------

const TABS: Array<[string, string]> = [
  ['societe', 'Third-party'],
  ['transactions', 'Transactions'],
  ['activities', 'Tasks/activities'],
  ['contacts', 'Contacts/Addresses'],
  ['contracts', 'Contract-Follow'],
  ['customer', 'Customer'],
  ['projects', 'Projects'],
]
// The live "More..." list, all 10 entries in its order. Its second "Tickets" (the ticket list filtered on the customer) shows the same rows as the
// Tickets tab, so both open that tab; Margins (margin/tabs/thirdpartyMargins.php) opens the app's Margins page (societe/fapi/margins.php, round 20).
const MORE: Array<[string | null, string]> = [
  ['tickets', 'Tickets'],
  ['expenses', 'Expenses'],
  ['consumption', 'Related items'],
  ['paymentmodes', 'Payment information'],
  ['margins', 'Margins'],
  ['tickets', 'Tickets'],
  ['notify', 'Notifications'],
  ['notes', 'Notes'],
  ['documents', 'Linked files'],
  ['agenda', 'Events / Agenda'],
]

// current: the page this row sits on ('customer' = comm/card.php, 'margins' = the Margins page, which marks no main tab).
export function TabRow({ socid, current = 'customer' }: { socid: string; current?: 'customer' | 'margins' }) {
  const [open, setOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement>(null)
  const agendaCount = useCustomerAgenda(socid, {}).data?.count
  // the menu closes on a click outside it and on Escape
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const to = (key: string) => (key === 'margins' ? ROUTES.customerMargins.replace(':id', socid) : `${ROUTES.customerDetail.replace(':id', socid)}?tab=${key}`)
  const tabCls = 'whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-xs font-semibold uppercase tracking-wide text-text! hover:border-brand hover:text-brand'
  return (
    <nav className="relative flex flex-wrap items-center border-b border-border">
      {TABS.map(([key, label]) =>
        // This page is the live CUSTOMER tab (comm/card.php): that tab stays on the page and shows as the current one.
        key === 'customer' ? (
          <Link key={key} to={ROUTES.customerCard.replace(':id', socid)} aria-current={current === 'customer' ? 'page' : undefined} className={current === 'customer' ? `${tabCls} !border-brand !text-brand` : tabCls}>
            {label}
          </Link>
        ) : (
          <Link key={key} to={to(key)} className={tabCls}>
            {label}
          </Link>
        ),
      )}
      <div ref={moreRef} className="relative">
        <button type="button" onClick={() => setOpen((v) => !v)} className={`${tabCls} flex items-center gap-1`} aria-expanded={open}>
          More... ({MORE.length}) <ChevronDown size={12} />
        </button>
        {open && (
          <div className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-border bg-surface py-1 shadow-lg">
            {MORE.map(([key, label], i) =>
              key ? (
                <Link key={i} to={to(key)} onClick={() => setOpen(false)} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm text-text! hover:bg-surface-hover">
                  {label}
                  {key === 'agenda' && !!agendaCount && (
                    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-surface-hover px-1 text-[11px] text-text-muted">{agendaCount}</span>
                  )}
                </Link>
              ) : (
                <span key={i} title="No page in the app yet" className="block cursor-not-allowed px-3 py-1.5 text-sm text-text-faint">
                  {label}
                </span>
              ),
            )}
          </div>
        )}
      </div>
    </nav>
  )
}

// --- Customer fields with their pencils ------------------------------------------

// Round 20: societe/fapi/update.php also takes code_compta, fk_account and shipping_method_id, so every pencil of the live page now saves.
type EditKey = 'terms' | 'mode' | 'limit' | 'tracking' | 'compta' | 'bank' | 'shipping'

function FieldList({ socid, profile, data }: { socid: string; profile: CustomerProfile; data: CustomerTabResponse }) {
  const [editing, setEditing] = useState<EditKey | null>(null)
  const [draft, setDraft] = useState('')
  const [showDiscounts, setShowDiscounts] = useState(false)
  const update = useUpdateCustomerField(socid)
  const lookups = useCustomerLookups().data
  const paymentTypes = useQuery({ queryKey: ['payment-type-options'], queryFn: loadPaymentTypeOptions, staleTime: 1000 * 60 * 10, enabled: editing === 'mode' }).data
  const linkedMember = useCustomerLinkedMember(socid).data
  const head = useThirdPartyHead(socid).data
  const limit = data.outstanding_limit ?? (profile.maxOutstanding || null)

  const start = (key: EditKey, value: string) => {
    update.reset()
    setDraft(value)
    setEditing(key)
  }
  const save = (fields: Record<string, string | number>) => update.mutate(fields, { onSuccess: () => setEditing(null) })

  const pencil = (key: EditKey, value: string) => (
    <button type="button" onClick={() => start(key, value)} className="text-brand hover:opacity-80" aria-label="Edit">
      <Pencil size={13} />
    </button>
  )
  const editor = (control: ReactNode, onSave: () => void) => (
    <div className="flex flex-wrap items-center gap-2">
      {control}
      <button type="button" onClick={onSave} disabled={update.isPending} className="rounded-md bg-brand px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-hover disabled:opacity-60">
        {update.isPending ? 'Saving…' : 'Save'}
      </button>
      <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-border px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-hover">
        Cancel
      </button>
      {update.isError && <span className="w-full text-xs text-danger">{update.error instanceof Error ? update.error.message : 'Save failed'}</span>}
    </div>
  )
  const inputCls = 'rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'

  return (
    <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-1 rounded-lg border border-border p-2 xl:grid-cols-2">
      <FieldRow label="Prospect / Customer" value={data.client_label} />
      <FieldRow label="Customer Code" value={data.code_client} />
      <FieldRow
        label="Customer Accounting Code"
        pencil={pencil('compta', data.code_compta ?? '')}
        value={editing === 'compta' ? editor(<input type="text" maxLength={24} value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls} />, () => save({ code_compta: draft.trim() })) : data.code_compta}
      />
      <FieldRow label="VAT ID" value={profile.vatId} />
      <FieldRow
        label="Payment Terms"
        pencil={pencil('terms', String(head?.paymentTermId ?? 0))}
        value={
          editing === 'terms'
            ? editor(
                <select value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls}>
                  <option value="0">—</option>
                  {(lookups?.paymentTerms ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>,
                () => save({ payment_term_id: Number(draft) }),
              )
            : data.cond_reglement_label
        }
      />
      <FieldRow
        label="Payment Type"
        pencil={pencil('mode', String(head?.paymentModeId ?? 0))}
        value={
          editing === 'mode'
            ? editor(
                <select value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls}>
                  <option value="0">—</option>
                  {(paymentTypes ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.text}
                    </option>
                  ))}
                </select>,
                () => save({ payment_mode_id: Number(draft) }),
              )
            : data.mode_reglement_label
        }
      />
      <FieldRow
        label="Payment Bank Account"
        pencil={pencil('bank', String(head?.bankAccountId ?? 0))}
        value={
          editing === 'bank'
            ? editor(
                <select value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls}>
                  <option value="0">—</option>
                  {(lookups?.bankAccounts ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>,
                () => save({ fk_account: Number(draft) }),
              )
            : profile.bankAccountLabel
        }
      />
      <FieldRow
        label="Relative Discount"
        value={data.remise_percent ? `${data.remise_percent}%` : ''}
        pencil={
          <button type="button" onClick={() => setShowDiscounts(true)} className="text-brand hover:opacity-80" aria-label="Edit discounts">
            <Pencil size={13} />
          </button>
        }
      />
      <FieldRow
        label="Absolute Discount"
        value={data.remise_client ? amount(data.remise_client) : ''}
        pencil={
          <button type="button" onClick={() => setShowDiscounts(true)} className="text-brand hover:opacity-80" aria-label="Edit discounts">
            <Pencil size={13} />
          </button>
        }
      />
      <FieldRow
        label="Max. For Outstanding Bill"
        pencil={pencil('limit', limit != null ? String(limit) : '')}
        value={
          editing === 'limit'
            ? editor(<input type="number" min={0} step="0.01" value={draft} onChange={(e) => setDraft(e.target.value)} className={`${inputCls} w-32`} />, () => save({ outstanding_limit: draft === '' ? '' : Number(draft) }))
            : limit != null
              ? amount(limit)
              : ''
        }
      />
      <FieldRow
        label="Shipping Method"
        pencil={pencil('shipping', String(head?.shippingMethodId ?? 0))}
        value={
          editing === 'shipping'
            ? editor(
                <select value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls}>
                  <option value="0">—</option>
                  {(lookups?.shippingMethods ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>,
                () => save({ shipping_method_id: Number(draft) }),
              )
            : profile.shippingMethodLabel
        }
      />
      <FieldRow label="Customers Tags/Categories" value={data.categories.join(', ')} />
      <FieldRow
        label="Lead Tracking ID"
        pencil={pencil('tracking', profile.trackingId ?? '')}
        value={editing === 'tracking' ? editor(<input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls} />, () => save({ tracking: draft })) : profile.trackingId}
      />
      {linkedMember !== undefined && <FieldRow label="Link To Member" value={linkedMember ? `${linkedMember.name} (${linkedMember.ref})` : 'Third Party Not Linked To A Member'} />}
      {showDiscounts && <CustomerDiscountsModal socid={socid} relativePercent={data.remise_percent} onClose={() => setShowDiscounts(false)} />}
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <h2 className="whitespace-nowrap text-xs font-bold uppercase tracking-wider text-text-muted">{children}</h2>
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

function FieldRow({ label, value, pencil }: { label: string; value: ReactNode; pencil?: ReactNode }) {
  const empty = value === '' || value === null || value === undefined || value === false
  return (
    <div className="flex min-h-[3.25rem] items-start justify-between gap-3 rounded-lg px-3 py-2 hover:bg-surface-hover/50">
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-text-muted">{label}</span>
        <div className="mt-0.5 min-w-0 break-words text-sm font-medium text-text!">{empty ? <span className="text-text-faint">—</span> : value}</div>
      </div>
      {pencil && <span className="mt-0.5 shrink-0">{pencil}</span>}
    </div>
  )
}

// --- Figures -------------------------------------------------------------------

function Figures({ socid, profile, data }: { socid: string; profile: CustomerProfile; data: CustomerTabResponse }) {
  const ar = useCustomerAccountsReceivable(socid).data?.summary
  // The live Orders figure is the exact sum of the orders ("17.2414"); the feed's total is rounded to 2 decimals, so the rows are added up when
  // they are all there.
  const ordersTotal = data.orders.rows.length === data.orders.count ? data.orders.rows.reduce((s, r) => s + (r.total_ht ?? 0), 0) : data.orders_kpi.total_ht
  const late = ar?.total_overdue
  const current = ar ? Math.max(0, ar.total_open - (ar.total_overdue ?? 0)) : undefined
  const statement = `${ROUTES.customerDetail.replace(':id', socid)}?tab=transactions`
  const capital = data.capital ?? 0
  const capitalPaid = data.capital_paid ?? 0
  const advanceUsed = data.advance_used ?? 0
  const capitalCur = profile.currencyCode
  const advanceCur = profile.currencyCode || 'ZMW'
  const advanceBase = data.advance_detail && data.advance_detail.currency && data.advance_detail.base_currency && data.advance_detail.currency !== data.advance_detail.base_currency ? data.advance_detail : null
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Figure icon={FileText} label="Proposals" to={`${ROUTES.quotationList}?customerId=${socid}`} value={`${amount(data.proposals_kpi.total_ht)} ZMW`} />
      <Figure icon={ShoppingCart} label="Orders" to={`${ROUTES.orderList}?customerId=${socid}`} value={`${amount(ordersTotal)} ZMW`} />
      <Figure icon={Receipt} label="Invoices" to={`${ROUTES.invoiceList}?customerId=${socid}`} value={`${amount(data.outstanding.total_ht)} ZMW`} />
      <Figure icon={Wallet} label="Total Outstanding" to={statement} value={`${amount(data.outstanding.opened)} ZMW`} />
      <Figure icon={Clock} label="Outstanding Late" to={statement} value={late !== undefined ? `${amount(late)} ZMW` : '–'} danger={!!late && late > 0} />
      <Figure icon={CircleDollarSign} label="Current Outstanding" to={statement} value={current !== undefined ? `${amount(current)} ZMW` : '–'} />
      <Figure
        icon={Landmark}
        label="Capital"
        to={ROUTES.ledgerCreate}
        value={inCurrency(capitalCur, capital)}
        sub={`Paid: ${inCurrency(capitalCur, capitalPaid)} | Pending: ${inCurrency(capitalCur, Math.max(0, capital - capitalPaid))}`}
      />
      <Figure
        icon={Banknote}
        label="Advance Payment"
        to={ROUTES.ledgerCreate}
        value={inCurrency(advanceCur, data.advance)}
        // live: "= 10.00 ZMW" under "$10.00" when the advance is in another currency than the company's
        note={advanceBase ? `= ${amount(advanceBase.base_amount)} ${advanceBase.base_currency}` : undefined}
        sub={`Used: ${inCurrency(advanceCur, advanceUsed)} | Pending: ${inCurrency(advanceCur, Math.max(0, data.advance - advanceUsed))}`}
      />
    </div>
  )
}

function Figure({ icon: Icon, label, value, to, sub, note, danger }: { icon: LucideIcon; label: string; value: string; to: string; sub?: string; note?: string; danger?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border border-border bg-surface-alt/50 p-3 transition-colors hover:border-brand/50">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
          <Icon size={15} />
        </span>
        <Link to={to} className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-text-muted hover:text-brand hover:underline" title={label}>
          {label}
        </Link>
      </div>
      <p className={`mt-2 break-words text-lg font-semibold leading-tight ${danger ? 'text-danger' : 'text-text!'}`}>{value}</p>
      {note && <p className="text-xs text-text-muted">{note}</p>}
      <p className="mt-0.5 min-h-[1rem] text-[11px] text-text-faint">{sub ?? ''}</p>
    </div>
  )
}

// --- Latest orders / shipments / invoices --------------------------------------------

// The blocks list at most 3 rows; the title says "Latest 3 ..." only when there are more than that ("Latest Sales Orders" for 2, "Latest 3 Customer
// Invoices" for 5 on live). A block with nothing in it is not drawn.
const MAX_ROWS = 3
const blockTitle = (noun: string, count: number) => (count > MAX_ROWS ? `Latest ${MAX_ROWS} ${noun}` : `Latest ${noun}`)
const byDateThenId = (dir: 1 | -1) => (a: CustomerTabDocRow, b: CustomerTabDocRow) => usDateToIso(b.date ?? '').localeCompare(usDateToIso(a.date ?? '')) || dir * ((a.id ?? 0) - (b.id ?? 0))

function LatestBlocks({ socid, data }: { socid: string; data: CustomerTabResponse }) {
  const shipments = useCustomerShipments(socid).data
  const refs = useCustomerInvoiceRefs(socid).data
  // The live order block lists the same day's orders by id upwards, the invoice block by id downwards (order date only, vs invoice date then creation).
  const proposals = [...data.proposals.rows].sort(byDateThenId(-1)).slice(0, MAX_ROWS)
  const orders = [...data.orders.rows].sort(byDateThenId(1)).slice(0, MAX_ROWS)
  const invoices = [...data.invoices.rows].sort(byDateThenId(-1)).slice(0, MAX_ROWS)
  const shipRows = [...(shipments?.rows ?? [])].sort((a, b) => String(b.date_creation ?? '').localeCompare(String(a.date_creation ?? ''))).slice(0, MAX_ROWS)
  return (
    <div className="space-y-3">
      {data.proposals.count > 0 && (
        <Block title={blockTitle('Proposals', data.proposals.count)} allLabel="All Proposals" count={data.proposals.count} allTo={`${ROUTES.quotationList}?customerId=${socid}`}>
          <DocRows rows={proposals} detailRoute={ROUTES.quotationDetail} />
        </Block>
      )}
      {data.orders.count > 0 && (
        <Block title={blockTitle('Sales Orders', data.orders.count)} allLabel="All Orders" count={data.orders.count} allTo={`${ROUTES.orderList}?customerId=${socid}`}>
          <DocRows rows={orders} detailRoute={ROUTES.orderDetail} withHeader />
        </Block>
      )}
      {(shipments?.total ?? 0) > 0 && (
        // the shipment list has no customer filter in the app yet, so "All Shipments" opens the whole list
        <Block title={blockTitle('Shipments', shipments?.total ?? 0)} allLabel="All Shipments" count={shipments?.total ?? 0} allTo={ROUTES.shipmentList}>
          <table className="w-full text-sm" data-no-sort>
            <tbody>
              {shipRows.map((s) => (
                <tr key={s.id} className="border-t border-border first:border-t-0">
                  <td className="py-2 pr-2 text-brand">
                    <span className="inline-flex items-center gap-1">
                      <Truck size={12} /> {s.ref}
                    </span>
                  </td>
                  <td className="py-2 pr-2 text-text!">{usDate(s.date_creation)}</td>
                  <td className="py-2 text-right">
                    <StatusPill label={s.status_label} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
      )}
      {data.invoices.count > 0 && (
        <Block title={blockTitle('Customer Invoices', data.invoices.count)} allLabel="All Invoices" count={data.invoices.count} allTo={`${ROUTES.invoiceList}?customerId=${socid}`}>
          <DocRows rows={invoices} detailRoute={ROUTES.invoiceDetail} refSuffix={(r) => (r.id ? refs?.get(r.id) : '') || ''} />
        </Block>
      )}
    </div>
  )
}

function Block({ title, allLabel, count, allTo, children }: { title: string; allLabel: string; count: number; allTo: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface-alt/40 px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-text!">{title}</h3>
        <Link to={allTo} className="flex items-center gap-1.5 text-xs text-brand hover:underline">
          {allLabel}
          <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-surface-hover px-1 text-[11px] text-text-muted">{count}</span>
          <BarChart3 size={13} className="ml-2" />
        </Link>
      </div>
      {children}
    </div>
  )
}

function DocRows({ rows, detailRoute, withHeader = false, refSuffix }: { rows: CustomerTabDocRow[]; detailRoute: string; withHeader?: boolean; refSuffix?: (r: CustomerTabDocRow) => string }) {
  return (
    <table className="w-full text-sm" data-no-sort>
      {withHeader && (
        <thead>
          <tr className="text-left text-xs font-semibold text-text!">
            <th className="pb-1 font-semibold">Ref.</th>
            <th className="pb-1 font-semibold">Date</th>
            <th className="pb-1 text-right font-semibold">Amount (Excl. Tax)</th>
            <th className="pb-1 text-right font-semibold">Status</th>
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((r, i) => {
          const suffix = refSuffix?.(r)
          return (
            <tr key={r.id ?? r.ref ?? i} className="border-t border-border first:border-t-0">
              <td className="py-2 pr-2">
                {r.id ? (
                  <Link to={detailRoute.replace(':id', String(r.id))} className="inline-flex items-center gap-1 text-brand hover:underline">
                    <FileText size={12} className="shrink-0" /> {r.ref}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 text-brand">
                    <FileText size={12} className="shrink-0" /> {r.ref}
                  </span>
                )}
                {suffix && <span className="ml-1 font-semibold text-text!">({suffix})</span>}
              </td>
              <td className="py-2 pr-2 text-text!">{usDate(r.date)}</td>
              <td className="py-2 pr-2 text-right text-text!">{r.total_ht !== undefined ? amount(r.total_ht) : ''}</td>
              <td className="py-2 text-right">
                <StatusPill label={cleanStatus(r.status_label)} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// The live status pills: yellow for validated / not paid, blue for paid, grey for draft.
export function StatusPill({ label }: { label: string }) {
  const l = label.toLowerCase()
  const cls = l === 'paid' ? 'border border-info-fg/40 bg-info-bg text-info-fg' : l.includes('draft') ? 'bg-surface-hover text-text-muted' : l.includes('validated') || l.includes('not paid') || l.includes('unpaid') ? 'bg-warning-bg text-warning-fg' : 'bg-surface-hover text-text!'
  return <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${cls}`}>{label}</span>
}
