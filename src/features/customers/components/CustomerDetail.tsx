import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronLeft, ClipboardCheck, FileText, LoaderCircle, Pencil, Phone, RefreshCw, Trash2, TriangleAlert, Users, X } from 'lucide-react'
import { Card, StatusPill } from '../../../shared/components/dashboard/DashboardKit'
import { useConfirm } from '../../../shared/components/ConfirmDialog'
import { deleteThirdParty } from '../../../api/customers'
import { ROUTES } from '../../../routes'
import { useTheme } from '../../../context/ThemeContext'
import { formatMoney } from '../../../utils/format'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { useCustomerDetail, useQuickUpdateCustomer, useThirdPartyActions, useThirdPartyExtra, type CustomerProfile, type CustomerEditableFields, type QuickEditSelects } from '../customerDetail.queries'
import { useCustomerAgenda } from '../customerDetailTabs.queries'
import { useCustomerAlerts, useSyncThirdPartyZra } from '../customerMoney.data'
import { AccountStatusDialog } from './customerDetail/accountStatusDialog'
import { type QuickSelectValues, natureBadgeLabel } from './customerDetail/CustomerDetailShared'
import { GeneralLedgerTab, PaymentModesTab } from './customerDetail/accountingTabs'
import { ActivitiesTab, AgendaTab } from './customerDetail/activitiesAgendaTabs'
import { ConsumptionTab } from './customerDetail/consumptionTab'
import { ContractsTab } from './customerDetail/contractsTab'
import { CustomerTab, VendorTab } from './customerDetail/customerVendorTabs'
import { ContactsTab, DocumentsTab, NotesTab, NotificationsTab, PricingGroupsTab } from './customerDetail/recordTabs'
import { ExpensesTab, ProjectsTab, TicketsTab } from './customerDetail/supportTabs'
import { ThirdPartyTab } from './customerDetail/thirdPartyTab'
import { TransactionsTab } from './customerDetail/transactionsTab'
export { TransactionsTab } from './customerDetail/transactionsTab'

// Native rebuild of the legacy Third-Party detail page
// (societe/card.php?socid=X) — the page a real "New Third Party" creation
// lands on, matching this app's standing rule: build the same scenario
// natively with real data instead of routing back to the legacy page. Data
// source: societe/api/societe.php?id=X (see customerDetail.queries.ts's own
// header comment for how that endpoint was found and verified).
//
// The legacy page exposes 20 distinct tabs (deduped from its own `tabs`
// array — a few, like "note"/"notes" and "document"/"documents", are just
// aliases of each other). Third-party, Notes, Transactions, Activities,
// Contacts/Addresses, Contract-Follow, Customer, and Events/Agenda all have
// real backing data (see customerDetailTabs.queries.ts for how the six
// non-profile tabs' own societe/api/{transactions,activities,contacts,
// contracts,customer,agenda}.php endpoints were found — by watching this
// exact page's own network traffic while switching tabs, not guessed). The
// remaining tabs render an honest "not built yet" card rather than
// fabricated content, same convention as the Dictionary Setup page.

// The live tab bar (societe/card.php, checked on newecuenta 26 Dec 2026): upper-case labels without icons, the open tab underlined, and the
// tabs that do not fit the width moved into a "More" menu at the end, as live's fitNavTabs does. Badges as live: Events/Agenda = its number of
// events, Notes = how many of the two notes are filled in.
type TabItem = { key: TabKey; label: string; badge: number }
const tabCls = 'flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 -mb-px px-2.5 py-2 text-xs font-semibold uppercase tracking-wide transition-colors'

function TabBadge({ n }: { n: number }) {
  return <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-brand/25 bg-brand/10 px-1.5 text-[11px] font-semibold text-brand">{n}</span>
}

function TabBar({ tabs, active, onSelect }: { tabs: TabItem[]; active: TabKey; onSelect: (k: TabKey) => void }) {
  const rowRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(tabs.length)
  const [menuAt, setMenuAt] = useState<{ top: number; right: number } | null>(null)
  const signature = tabs.map((t) => `${t.key}:${t.label}:${t.badge}`).join('|')
  // How many tabs fit: the labels are laid out once off-screen (same classes), then added up against the row's width.
  const fit = useCallback(() => {
    const row = rowRef.current
    const measure = measureRef.current
    if (!row || !measure) return
    const widths = Array.from(measure.children, (el) => el.getBoundingClientRect().width)
    const moreWidth = widths.pop() ?? 0
    const room = row.clientWidth
    if (widths.reduce((s, w) => s + w, 0) <= room) {
      setShown(widths.length)
      return
    }
    let used = 0
    let n = 0
    while (n < widths.length && used + widths[n] + moreWidth <= room) used += widths[n++]
    setShown(n)
  }, [])
  useLayoutEffect(fit, [fit, signature])
  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', fit)
      return () => window.removeEventListener('resize', fit)
    }
    const observer = new ResizeObserver(() => fit())
    observer.observe(row)
    void document.fonts?.ready.then(fit)
    return () => observer.disconnect()
  }, [fit])
  // The menu is drawn on the page body (the heading card clips what overflows it) and closes on a click elsewhere, Escape, scrolling or resizing.
  useEffect(() => {
    if (!menuAt) return
    const close = () => setMenuAt(null)
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (!menuRef.current?.contains(target) && !moreRef.current?.contains(target)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [menuAt])
  const toggleMenu = () => {
    if (menuAt) return setMenuAt(null)
    const box = moreRef.current?.getBoundingClientRect()
    if (box) setMenuAt({ top: box.bottom + 4, right: Math.max(8, window.innerWidth - box.right) })
  }
  const visible = tabs.slice(0, shown)
  const overflow = tabs.slice(shown)
  const moreActive = overflow.some((t) => t.key === active)
  const look = (on: boolean) => (on ? 'border-brand text-text!' : 'border-transparent text-text hover:border-border')
  const content = (t: TabItem) => (
    <>
      {t.label}
      {t.badge > 0 && <TabBadge n={t.badge} />}
    </>
  )
  return (
    <div className="relative border-t border-b border-border">
      {/* The off-screen copy is made of buttons like the real tabs: the theme styles buttons on their own, and the page banner hides any
          span in the heading that repeats its title ("Third-party"), which took this whole copy away while it was made of spans. */}
      <div ref={measureRef} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex">
        {tabs.map((t) => (
          <button key={t.key} type="button" tabIndex={-1} className={`${tabCls} border-transparent`}>
            {content(t)}
          </button>
        ))}
        <button type="button" tabIndex={-1} className={`${tabCls} border-transparent`}>
          More <ChevronDown size={12} />
        </button>
      </div>
      <div ref={rowRef} className="flex w-full min-w-0 items-center">
        {visible.map((t) => (
          <button key={t.key} type="button" aria-current={active === t.key ? 'page' : undefined} onClick={() => onSelect(t.key)} className={`${tabCls} ${look(active === t.key)}`}>
            {content(t)}
          </button>
        ))}
        {overflow.length > 0 && (
          <button ref={moreRef} type="button" aria-haspopup="menu" aria-expanded={!!menuAt} onClick={toggleMenu} className={`${tabCls} ${look(moreActive)}`}>
            More <ChevronDown size={12} />
          </button>
        )}
      </div>
      {menuAt &&
        overflow.length > 0 &&
        createPortal(
          <div ref={menuRef} role="menu" style={{ position: 'fixed', top: menuAt.top, right: menuAt.right }} className="z-[1000] min-w-48 rounded-lg border border-border bg-surface py-1 shadow-lg">
            {overflow.map((t) => (
              <button
                key={t.key}
                type="button"
                role="menuitem"
                aria-current={active === t.key ? 'page' : undefined}
                onClick={() => {
                  onSelect(t.key)
                  setMenuAt(null)
                }}
                className={`flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-sm hover:bg-surface-hover ${active === t.key ? 'font-semibold text-brand' : 'text-text'}`}
              >
                {content(t)}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  )
}

const EMPTY_SELECTS: QuickSelectValues = { prospectCustomer: 'customer', vendor: 'no', forme: '', effectif: '', country: '', custcats: [], suppcats: [] }

// The live card draws a third party without a logo as its initials on a colour picked by its id (id mod 10) from this palette: ids ending
// in 0-4, 8 and 9 were seen on newecuenta (26 Dec 2026); 5-7 are the same palette's remaining colours (no third party has such an id yet).
const LOGO_COLOURS = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9']
const logoInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join('')
    .toUpperCase()

function InitialsLogo({ id, name }: { id: number; name: string }) {
  return (
    <div aria-hidden className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[10px] text-lg font-semibold text-white" style={{ backgroundColor: LOGO_COLOURS[Math.abs(id) % LOGO_COLOURS.length] }}>
      {logoInitials(name)}
    </div>
  )
}

// ZRA status in the heading, as live draws it (societe-card.js mountZraStatus, read on newecuenta 26 Dec 2026): "ZRA status: Succeeded" in
// green once ZRA accepted the third party ("It is succeeded"), otherwise "ZRA status: Queued" in amber with the stored status ("Queued for
// offline sync") as its tooltip, followed by "Sync to ZRA" for a user allowed to sync. Round 20: get.php's actions.can_zra says who may sync,
// and the button posts societe/fapi/zra_sync.php {socid} after live's "Are you sure? / Sync this third party with ZRA?" question. That post is
// a real ZRA upload, so it was not run while testing.
function ZraBadge({ socid, status }: { socid: string; status: string }) {
  const canZra = !!useThirdPartyActions(socid).data?.can_zra
  const sync = useSyncThirdPartyZra(socid)
  const confirm = useConfirm()
  const [note, setNote] = useState('')
  if (!status) return null
  const ok = /succeed|success/i.test(status)
  if (ok)
    return (
      <span title={status} className="inline-flex items-center rounded-full border border-success-fg/30 bg-success-bg px-2 py-0.5 text-xs font-semibold text-success-fg">
        ZRA status: {status.replace(/^it is succeeded$/i, 'Succeeded')}
      </span>
    )
  return (
    <>
      <span title={status} className="inline-flex items-center rounded-full border border-warning-fg/30 bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-fg">
        ZRA status: Queued
      </span>
      {canZra && (
        <button
          type="button"
          disabled={sync.isPending}
          aria-label="Sync to ZRA"
          onClick={async () => {
            const ok = await confirm({ title: 'Are you sure?', message: 'Sync this third party with ZRA?', variant: 'default', warningTitle: '', confirmLabel: 'Yes, I am sure!', cancelLabel: 'No, cancel it!' })
            if (!ok) return
            setNote('')
            sync.mutate(undefined, {
              onSuccess: (r) => setNote(r.results?.[0]?.message || (r.synced ? 'ZRA sync updated' : 'ZRA sync failed')),
              onError: (e) => setNote(e instanceof Error ? e.message : 'ZRA sync failed'),
            })
          }}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-xs font-medium text-text hover:bg-surface-hover disabled:opacity-60"
        >
          {sync.isPending ? <LoaderCircle size={11} className="animate-spin" aria-hidden /> : <RefreshCw size={11} aria-hidden />} Sync to ZRA
        </button>
      )}
      {note && (
        <span role="status" className="text-xs text-text-muted">
          {note}
        </span>
      )}
    </>
  )
}

// The heading's codes line (societe/assets/js/app.js updateHeaderCodes): customer and / or supplier code and accounting code, then country and
// currency; "—" for anything empty.
function HeaderCodes({ data }: { data: CustomerProfile }) {
  const isCustomer = data.client > 0 || data.isCustomer
  const both = isCustomer && data.isVendor
  const dash = (v: string | null | undefined) => String(v ?? '').trim() || '—'
  const parts: Array<[string, string, boolean]> = []
  if (isCustomer) {
    parts.push(['Customer code', dash(data.codeClient), true])
    parts.push([both ? 'Customer accounting' : 'Accounting code', dash(data.codeCompta), true])
  }
  if (data.isVendor) {
    parts.push(['Supplier code', dash(data.codeFournisseur), false])
    parts.push([both ? 'Supplier accounting' : 'Accounting code', dash(data.codeComptaFournisseur), true])
  }
  parts.push(['Country', dash(data.countryLabel), true])
  parts.push(['Currency', dash(data.currencyCode), true])
  return (
    <p className="text-xs text-text-muted">
      {parts.map(([label, value, bold], i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {label}: <span className={bold ? 'font-bold text-text!' : 'text-text!'}>{value}</span>
        </span>
      ))}
    </p>
  )
}

// The six figures under the live heading (.sc-header-kpis): a label, the amount and the number of records in a ring. Invoices opens the
// invoice list (live shows the invoices in a dialog); Outstanding turns red with a warning once it passes the customer's limit, as live does.
// Activities: tasks, meetings and calls with the open total in the ring and "Today · Upcoming · Overdue" as tooltip. Live reads these from
// societe/api/activities.php?action=alerts; the app now reads the same answer from societe/fapi/activities.php?action=alerts (round 20):
// counts {today, upcoming, overdue, open} and by_type {task, meeting, calls}.
const kpiRing = 'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-text-muted/40 bg-surface-alt px-1.5 text-[11px] font-semibold text-text-muted'

function HeaderKpis({ data }: { data: CustomerProfile }) {
  const socid = String(data.id)
  const alerts = useCustomerAlerts(socid).data
  const sum = (k: 'open' | 'today' | 'upcoming' | 'overdue') => alerts?.counts[k] ?? 0
  const open = sum('open')
  const overLimit = data.maxOutstanding > 0 && data.kpiOutstanding > data.maxOutstanding
  const invoicesTo = data.isVendor && data.client <= 0 ? `${ROUTES.vendorInvoiceList}?customerId=${data.id}` : `${ROUTES.invoiceList}?customerId=${data.id}`
  const cell = 'flex min-w-0 flex-col gap-1 border-border px-4 py-1.5 lg:[&:not(:last-child)]:border-r'
  const label = (text: string) => <span className="text-xs uppercase tracking-wider text-text-muted">{text}</span>
  const figure = (amount: number, tone: string, count: number) => (
    <span className="flex items-center gap-1.5">
      <span className={`text-[16px] font-bold ${tone}`}>{formatMoney(amount)}</span>
      <span className={kpiRing} title={`${count} records`}>
        {count}
      </span>
    </span>
  )
  return (
    <div className="grid grid-cols-2 border-b border-border py-1 sm:grid-cols-3 lg:grid-cols-6">
      <div className={cell}>
        {label('Quotations')}
        {figure(data.kpiQuotation, 'text-text!', data.kpiQuotationCount)}
      </div>
      <div className={cell}>
        {label('Orders')}
        {figure(data.kpiOrder, 'text-text!', data.kpiOrderCount)}
      </div>
      <Link to={invoicesTo} aria-label="Open invoices" className={`${cell} hover:bg-surface-hover`}>
        {label('Invoices')}
        {figure(data.kpiInvoice, 'text-[#5b6fe0] dark:text-[#7c95ff]', data.kpiInvoiceCount)}
      </Link>
      <div className={cell}>
        {label('Outstanding')}
        <span className="flex items-center gap-1.5">
          <span className={`flex items-center gap-1 text-[16px] font-bold ${overLimit ? 'text-danger' : 'text-amber-600 dark:text-amber-400'}`}>
            {overLimit && (
              <span title="Outstanding limit reached">
                <TriangleAlert size={14} />
              </span>
            )}
            {formatMoney(data.kpiOutstanding)}
          </span>
          <span className={kpiRing} title={`${data.kpiOutstandingCount} records`}>
            {data.kpiOutstandingCount}
          </span>
        </span>
      </div>
      <div className={cell}>
        {label('Advance')}
        {figure(data.advance, 'text-emerald-600 dark:text-emerald-400', data.kpiAdvanceCount)}
      </div>
      <div className={cell} title={`Today ${sum('today')} · Upcoming ${sum('upcoming')} · Overdue ${sum('overdue')}`}>
        {label('Activities')}
        <span className="flex flex-wrap items-center gap-2 text-[16px] font-bold">
          <span title="Tasks" className="flex items-center gap-1 text-[#2e7d32]">
            <ClipboardCheck size={14} />
            {alerts?.by_type.task ?? 0}
          </span>
          <span title="Meetings" className="flex items-center gap-1 text-[#1565c0]">
            <Users size={14} />
            {alerts?.by_type.meeting ?? 0}
          </span>
          <span title="Calls" className="flex items-center gap-1 text-[#e65100]">
            <Phone size={14} />
            {alerts?.by_type.calls ?? 0}
          </span>
          <span className={kpiRing} title={`${open} open activit${open === 1 ? 'y' : 'ies'}`}>
            {open}
          </span>
        </span>
      </div>
    </div>
  )
}

function NotBuiltCard({ label }: { label: string }) {
  return (
    <Card className="!h-auto">
      <p className="text-sm text-text-faint italic py-8 text-center">{label} — not built yet. No real data source exists on this backend for this tab.</p>
    </Card>
  )
}

// The tabs of the live Third-party card, in its order and with its wording (societe/card.php on newecuenta, 26 Dec 2026; shown upper-case).
// The page's own config decides which exist: a customer or prospect has Contract-Follow, Customer and Pricing groups, a vendor has Vendor
// (placed after Events/Agenda); neither has the Accounts receivable / payable tabs, so the app does not show them either.
// 'rib' and 'paymentmodes' are one tab (route 'paymentmodes', live alias rib: 'paymentmodes'). The Customer tab's label is the record's own
// client_label ("Customer", "Prospect", ...), and the tab is hidden when that is empty.
const TABS = [
  { key: 'societe', label: 'Third-party' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'activities', label: 'Tasks/activities' },
  { key: 'contacts', label: 'Contacts/Addresses' },
  { key: 'contracts', label: 'Contract-Follow' },
  { key: 'customer', label: '' },
  { key: 'agenda', label: 'Events/Agenda' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'projects', label: 'Projects' },
  { key: 'tickets', label: 'Tickets' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'consumption', label: 'Related items' },
  { key: 'paymentmodes', label: 'Payment information' },
  { key: 'notify', label: 'Notifications' },
  { key: 'notes', label: 'Notes' },
  { key: 'documents', label: 'Linked files' },
  { key: 'pricing_groups', label: 'Pricing groups' },
  { key: 'general_ledger', label: 'General ledger' },
] as const

type TabKey = (typeof TABS)[number]['key']

// The Customer tab's label is the record's client_label ("Customer", "Prospect", ...). A third party that is neither (client 0) has no
// Customer, Contract-Follow or Pricing groups tab on live; its client_label is then the word "None" (vendor 38), so client decides.
function customerTabLabel(data: CustomerProfile): string {
  return Number(data.client) > 0 ? data.clientLabel : ''
}

// Valid TABS keys, for sanitizing an externally-supplied ?tab= query param
// (e.g. the Vendor List's "Nature Of Third Party" column linking straight
// to the Vendor tab) — an unknown/stale value silently falls back to the
// default 'societe' tab rather than rendering a broken NotBuiltCard.
const TAB_KEYS = new Set(TABS.map((t) => t.key))

export function CustomerDetail() {
  const { theme } = useTheme()
  const isBlueMetal = theme === 'blue-metal'
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data, isLoading, isError, error, refetch } = useCustomerDetail(id)
  const requestedTab = searchParams.get('tab')
  const [tab, setTab] = useState<TabKey>(requestedTab && TAB_KEYS.has(requestedTab as TabKey) ? (requestedTab as TabKey) : 'societe')
  const [isEditing, setIsEditing] = useState(false)
  const [showStatement, setShowStatement] = useState(false)
  const [formValues, setFormValues] = useState<CustomerEditableFields>({})
  const updateCustomer = useQuickUpdateCustomer(Number(id))
  const { data: extra } = useThirdPartyExtra(id)
  // the Events/Agenda badge: agenda.php's count is the live badge (13 / 1 / 1 for customers 39 / 44 / 43); same filters as the tab, so one fetch
  const agendaCount = useCustomerAgenda(id, { type: '', status: '', user: '', search: '', from: '', to: '' }).data?.count ?? 0
  const [selectValues, setSelectValues] = useState<QuickSelectValues>(EMPTY_SELECTS)
  const confirm = useConfirm()
  const queryClient = useQueryClient()
  // societe/fapi/delete.php refuses a third party that still has documents, and says so.
  const removeCustomer = useMutation({
    mutationFn: () => deleteThirdParty(Number(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      navigate(ROUTES.customerList)
    },
  })

  if (isLoading) {
    return (
      <div className="-m-6 flex-1 flex flex-col min-h-0 p-6">
        <LegacyLoadingCard label="Loading third party…" />
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="-m-6 flex-1 flex flex-col min-h-0 p-6">
        <LegacyErrorCard title="Couldn't load third party" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
      </div>
    )
  }

  const natureBadge = natureBadgeLabel(data)
  const isClient = !!customerTabLabel(data)
  const visibleTabs = TABS.filter((t) => (t.key !== 'customer' && t.key !== 'contracts' && t.key !== 'pricing_groups') || isClient).filter((t) => t.key !== 'vendor' || data.isVendor)
  const shownTab: TabKey = visibleTabs.some((t) => t.key === tab) ? tab : 'societe'
  const displayName = [data.nameTitle, data.name, data.lastname].filter(Boolean).join(' ').trim() || data.name

  function startEditing() {
    updateCustomer.reset()
    setFormValues({
      name: data!.name,
      lastname: data!.lastname,
      phone: data!.phone,
      email: data!.email,
      fax: data!.fax,
      web: data!.web,
      address: data!.address,
      zip: data!.zip,
      town: data!.town,
      tpin: data!.tpin,
      trackingId: data!.trackingId,
      vatId: data!.vatId,
      employerName: data!.employerName,
      employeeNum: data!.employeeNum,
      supervisorDetails: data!.supervisorDetails,
      branchCode: data!.branchCode,
      nrcNum: data!.nrcNum,
      capital: data!.capital,
      barcode: data!.barcode,
    })
    setSelectValues({
      prospectCustomer: data!.client === 2 ? 'prospect' : data!.isCustomer ? 'customer' : 'none',
      vendor: data!.isVendor ? 'yes' : 'no',
      forme: String(data!.formeJuridiqueCode || ''),
      effectif: String(data!.effectifId || ''),
      country: String(data!.countryId || ''),
      custcats: extra?.extended.custcats ?? [],
      suppcats: extra?.extended.suppcats ?? [],
    })
    setIsEditing(true)
  }
  // Only what differs from the saved record is sent: the changed text fields and the changed dropdowns / tags.
  function saveQuickEdit() {
    const record = data as unknown as Record<string, string>
    const text = Object.fromEntries(Object.entries(formValues).filter(([k, v]) => (v ?? '') !== (record[k] ?? ''))) as CustomerEditableFields
    const was = extra?.extended
    const selects: QuickEditSelects = {}
    const initialType = data!.client === 2 ? 'prospect' : data!.isCustomer ? 'customer' : 'none'
    if (selectValues.prospectCustomer !== initialType || selectValues.vendor !== (data!.isVendor ? 'yes' : 'no')) {
      selects.type = selectValues.vendor === 'yes' ? 'vendor' : selectValues.prospectCustomer === 'prospect' ? 'prospect' : selectValues.prospectCustomer === 'customer' ? 'customer' : 'all'
      if (selects.type === 'vendor' && !data!.codeFournisseur) selects.supplierCode = 'auto'
    }
    if (selectValues.forme && selectValues.forme !== String(data!.formeJuridiqueCode || '')) selects.formeJuridiqueCode = Number(selectValues.forme)
    if (selectValues.effectif && selectValues.effectif !== String(data!.effectifId || '')) selects.effectifId = Number(selectValues.effectif)
    if (selectValues.country && selectValues.country !== String(data!.countryId || '')) selects.countryId = Number(selectValues.country)
    const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x))
    if (was && !sameIds(selectValues.custcats, was.custcats)) selects.custcats = selectValues.custcats
    if (was && !sameIds(selectValues.suppcats, was.suppcats)) selects.suppcats = selectValues.suppcats
    updateCustomer.mutate({ text, selects }, { onSuccess: () => setIsEditing(false) })
  }
  async function handleDelete() {
    removeCustomer.reset()
    const ok = await confirm({
      title: 'Delete third party?',
      message: `Delete "${displayName}" (#${data!.id})?`,
      warningTitle: 'This cannot be undone.',
      warningMessage: 'A third party that still has invoices, orders or other documents cannot be deleted.',
    })
    if (ok) removeCustomer.mutate()
  }
  function cancelEditing() {
    setIsEditing(false)
    updateCustomer.reset()
  }
  function setField(key: keyof CustomerEditableFields) {
    return (value: string) => setFormValues((prev) => ({ ...prev, [key]: value }))
  }

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0 overflow-x-hidden">
      <div className="sticky -top-6 z-10 -mx-6 flex items-center justify-between gap-3 border-b border-border bg-white px-6 py-3 dark:bg-gray-950">
        <Link to={ROUTES.customerList} className="flex items-center gap-1.5 text-sm text-text-faint hover:text-text" title="Back to list">
          <ChevronLeft size={18} /> Customers
        </Link>
        <Link to={ROUTES.customerList} className="p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text" title="Close">
          <X size={18} />
        </Link>
      </div>

      <div className={`sticky top-0 z-10 -mx-6 overflow-hidden ${isBlueMetal ? 'rounded-xl border border-[#2879ad]' : 'bg-white dark:bg-gray-950'}`}>
        <div className="relative z-10">
          {/* One card for hero + metrics + tabs, like the product detail header: no separate page title row
              (the banner already names the page) and no outer padding. */}
          <Card className="!h-auto !p-0 overflow-hidden !border-0 !rounded-none">
            <div className={`flex flex-wrap items-start justify-between gap-4 p-3 border-b ${isBlueMetal ? 'border-white/20' : 'border-border'}`}>
              <div className="flex items-start gap-3 min-w-[240px] flex-1">
                <InitialsLogo id={data.id} name={data.name} />
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={formValues.name ?? ''}
                          onChange={(e) => setField('name')(e.target.value)}
                          placeholder="First name"
                          className="text-lg font-bold text-text! bg-brand/5 border border-brand/40 rounded-md px-2 py-0.5 w-44 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                        />
                        <input
                          type="text"
                          value={formValues.lastname ?? ''}
                          onChange={(e) => setField('lastname')(e.target.value)}
                          placeholder="Last name"
                          className="text-lg font-bold text-text! bg-brand/5 border border-brand/40 rounded-md px-2 py-0.5 w-44 focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand"
                        />
                      </div>
                    ) : (
                      <h2 className="text-lg font-bold tracking-tight text-text!">{data.name}</h2>
                    )}
                    {isBlueMetal ? (
                      <StatusPill tone="brand">{natureBadge}</StatusPill>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-brand/10 text-brand text-xs font-medium">{natureBadge}</span>
                    )}
                    {/* live shows no status badge for an open third party; a closed one is still flagged here */}
                    {data.status !== 1 && <span className="inline-flex items-center rounded-full bg-surface-hover px-2 py-0.5 text-xs font-medium text-text-muted">Closed</span>}
                    <ZraBadge socid={String(data.id)} status={data.zraStatus} />
                  </div>
                  {/* "#44 · e-mail · phone", "—" for a missing one, as on live */}
                  <p className="text-xs text-text-muted">
                    #{data.id} ·{' '}
                    {data.email ? (
                      <a href={`mailto:${data.email}`} className="text-brand hover:underline">
                        {data.email}
                      </a>
                    ) : (
                      '—'
                    )}{' '}
                    ·{' '}
                    {data.phone ? (
                      <a href={`tel:${data.phone.replace(/[^0-9+]/g, '')}`} className="text-brand hover:underline">
                        {data.phone}
                      </a>
                    ) : (
                      '—'
                    )}
                  </p>
                  <HeaderCodes data={data} />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {/* The live card's four buttons: delete, generate the account statement, the full edit form (create.php?edit=1) and back to the list. */}
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={removeCustomer.isPending}
                  title="Delete"
                  aria-label="Delete third party"
                  className="inline-flex items-center justify-center rounded-md border border-border bg-surface px-2.5 py-1 text-danger transition-colors hover:bg-danger-bg disabled:opacity-60"
                >
                  {removeCustomer.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <Trash2 size={14} />}
                </button>
                {/* Live opens the "Generation of the account status" dialog; it now runs on societe/fapi/account_statement.php (API #679). */}
                <button
                  type="button"
                  onClick={() => setShowStatement(true)}
                  title="Generation of the account status"
                  aria-label="Generation of the account status"
                  className="inline-flex items-center justify-center rounded-md border border-border bg-surface px-2.5 py-1 text-text transition-colors hover:bg-surface-hover"
                >
                  <FileText size={14} />
                </button>
                {showStatement && <AccountStatusDialog socid={String(data.id)} onClose={() => setShowStatement(false)} />}
                <button
                  type="button"
                  onClick={() => navigate(ROUTES.customerEdit.replace(':id', String(data.id)))}
                  title="Modify"
                  aria-label="Modify"
                  className="inline-flex items-center justify-center rounded-md border border-border bg-surface px-2.5 py-1 text-brand transition-colors hover:bg-surface-hover"
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => navigate(ROUTES.customerList)}
                  title="Back to list"
                  aria-label="Back to list"
                  className="inline-flex items-center justify-center rounded-md border border-border bg-surface px-2.5 py-1 text-brand transition-colors hover:bg-surface-hover"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* societe/api/societes.php?action=update is confirmed working
                live (2026-09-11 re-test, customer id 1990: {"ok":true,
                "message":"Third party updated",...}) — an earlier audit had
                found every verb rejected and this banner used to assert that
                as a blanket "editing isn't supported" claim, which would now
                be actively wrong. Kept surfacing the real backend error
                message on failure (same "attempt the real action, surface
                the real error" pattern as Duplicate elsewhere in this app)
                without that blanket claim, since a future failure here is
                more likely a specific field rejection than the action itself
                being unsupported. */}
            {removeCustomer.isError && (
              <div className="flex items-start gap-2 px-4 py-2.5 border-b border-border bg-danger-bg text-danger-fg text-xs">
                <TriangleAlert size={14} className="shrink-0 mt-0.5" />
                <span>Couldn't delete: {removeCustomer.error instanceof Error ? removeCustomer.error.message : 'Unknown error.'}</span>
              </div>
            )}
            {updateCustomer.isError && (
              <div className="flex items-start gap-2 px-4 py-2.5 border-b border-border bg-danger-bg text-danger-fg text-xs">
                <TriangleAlert size={14} className="shrink-0 mt-0.5" />
                <span>Couldn't save: {updateCustomer.error instanceof Error ? updateCustomer.error.message : 'Unknown error.'}</span>
              </div>
            )}

            <HeaderKpis data={data} />

            <TabBar
              active={shownTab}
              onSelect={setTab}
              tabs={visibleTabs.map(({ key, label }) => ({
                key,
                label: key === 'customer' ? customerTabLabel(data) : label,
                badge: key === 'agenda' ? agendaCount : key === 'notes' ? (data.notePublic ? 1 : 0) + (data.notePrivate ? 1 : 0) : 0,
              }))}
            />
          </Card>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden -mx-6 p-0 space-y-1 no-scrollbar">
        {shownTab === 'societe' && <ThirdPartyTab data={data} extra={extra} selectValues={selectValues} setSelectValues={setSelectValues} isEditing={isEditing} formValues={formValues} setField={setField} onEdit={startEditing} onSave={saveQuickEdit} onCancel={cancelEditing} saving={updateCustomer.isPending} />}
        {shownTab === 'notes' && <NotesTab data={data} socid={id} />}
        {shownTab === 'transactions' && <TransactionsTab socid={id} />}
        {shownTab === 'activities' && <ActivitiesTab socid={id} />}
        {shownTab === 'contacts' && <ContactsTab socid={id} />}
        {shownTab === 'contracts' && <ContractsTab socid={id} />}
        {shownTab === 'customer' && <CustomerTab socid={id} />}
        {shownTab === 'vendor' && <VendorTab socid={id} />}
        {shownTab === 'agenda' && <AgendaTab socid={id} name={displayName} />}
        {shownTab === 'pricing_groups' && <PricingGroupsTab socid={id} />}
        {shownTab === 'documents' && <DocumentsTab socid={id} />}
        {shownTab === 'notify' && <NotificationsTab socid={id} />}
        {shownTab === 'consumption' && <ConsumptionTab socid={id} />}
        {shownTab === 'tickets' && <TicketsTab socid={id} />}
        {shownTab === 'projects' && <ProjectsTab socid={id} />}
        {shownTab === 'expenses' && <ExpensesTab socid={id} />}
        {shownTab === 'paymentmodes' && <PaymentModesTab socid={id} />}
        {shownTab === 'general_ledger' && <GeneralLedgerTab socid={id} />}
        {![
          'societe',
          'notes',
          'transactions',
          'activities',
          'contacts',
          'contracts',
          'customer',
          'vendor',
          'agenda',
          'pricing_groups',
          'documents',
          'notify',
          'consumption',
          'tickets',
          'projects',
          'expenses',
          'paymentmodes',
          'general_ledger',
        ].includes(shownTab) && <NotBuiltCard label={TABS.find((t) => t.key === shownTab)!.label} />}
      </div>
    </div>
  )
}
