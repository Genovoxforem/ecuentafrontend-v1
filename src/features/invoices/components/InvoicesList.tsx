import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { LoaderCircle, QrCode, RefreshCcw, TriangleAlert, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { fmtZMW } from '../../../shared/components/dashboard/DashboardKit'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { StatusTabs, type StatusTab } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn } from '../../../shared/components/table/DataTable'
import { formatMoney, formatNumber } from '../../../utils/format'
import { useInvoicesSummary, type InvoiceRow } from '../invoices.queries'
import { invoiceCards, isOverdue, matchesChoice, matchesView, type InvoiceDueFilter, type InvoiceZraFilter } from '../invoiceListFilters'
import { syncInvoiceZra } from '../salesInvoice.queries'
import { ZraQrDialog } from './ZraQrDialog'

const TABS: StatusTab[] = [
  { key: '', label: 'All' },
  { key: '0', label: 'Draft' },
  { key: '1', label: 'Validated' },
  { key: '8', label: 'Paid' },
  { key: '9', label: 'Unpaid' },
  { key: '3', label: 'Abandoned' },
]

// ?invoiceTab=name (set by the tabs) and ?status=N (the dashboard's links, as the classic list.php?search_status=N: 0 draft, 1 validated, 2 paid, 3 closed).
const TAB_NAMES: Record<string, string> = { '0': 'draft', '1': 'validated', '8': 'paid', '9': 'unpaid', '3': 'abandoned' }
const URL_STATUS: Record<string, string> = { '0': '0', '1': '1', '2': '8', '3': '3' }

const CHIP = 'inline-block whitespace-nowrap rounded-full border border-warning-fg/40 bg-warning-bg px-2 py-px text-[0.72rem] font-bold text-warning-fg hover:underline'

const CONTROL ='rounded-md border border-input-border bg-input-bg px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-brand/30'

// The status pill colours of the classic list (badge-status0/1/6, read on newecuenta 28 Dec 2026): Draft grey with an outline, Not paid amber,
// Paid blue on grey. Started keeps its green; any other wording keeps the plain grey pill (not seen on live yet).
function statusPill(r: InvoiceRow): string {
  if (r.statusLabel === 'Started') return 'border-transparent bg-success-bg text-success-fg'
  if (r.rawStatut === 0) return 'border-text-muted/70 bg-surface-hover text-text-muted'
  if (r.rawStatut === 1) return 'border-transparent bg-warning-bg text-warning-fg'
  if (r.rawStatut === 2 && r.paid) return 'border-border bg-surface-hover text-brand'
  return 'border-transparent bg-surface-hover text-text-muted'
}

function daysLate(dueDate: string): number {
  const [m, d, y] = dueDate.split('/').map(Number)
  const now = new Date()
  return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000)
}


// `defaultTab` is the tab the page opens on: the classic "Abandoned (Customers only)" menu entry opens this same Sales Invoices list
// (list.php?search_status=3) with the tabs, the Abandoned one selected (newecuenta, 10 Dec 2026).
export function InvoicesList({ defaultTab = '' }: { defaultTab?: string }) {
  const queryClient = useQueryClient()
  const { data, isLoading, isFetching, error, refetch } = useInvoicesSummary()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [zra, setZra] = useState<InvoiceZraFilter>('')
  const [due, setDue] = useState<InvoiceDueFilter>('')
  const [qrRow, setQrRow] = useState<InvoiceRow | null>(null)

  const customerParam = searchParams.get('customerId')
  const customerId = customerParam ? Number(customerParam) : null
  const named = searchParams.get('invoiceTab')
  const tab = named === 'all' ? '' : (Object.keys(TAB_NAMES).find((key) => TAB_NAMES[key] === named) ?? URL_STATUS[searchParams.get('status') ?? ''] ?? defaultTab)

  // The ZRA refresh button: the classic row's fnupdatezrainvoice(), then the list is read again.
  const retry = useMutation({
    mutationFn: (id: number) => syncInvoiceZra(String(id)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['invoices'] }),
  })

  const all = useMemo(() => data?.rows ?? [], [data])
  const inView = useMemo(() => (search: string) => all.filter((r) => matchesView(r, { search, dateFrom, dateTo, customerId })), [all, dateFrom, dateTo, customerId])
  const rows = useMemo(() => (data ? inView('').filter((r) => matchesChoice(r, tab, zra, due)) : undefined), [data, inView, tab, zra, due])
  // like the classic cards, these count what the table holds: every filter, the search included
  const cards = invoiceCards(inView(search).filter((r) => matchesChoice(r, tab, zra, due)))
  const customerName = customerId ? all.find((r) => r.socid === customerId)?.thirdParty : null

  function selectTab(key: string) {
    const next = new URLSearchParams(searchParams)
    next.delete('status')
    if (key) next.set('invoiceTab', TAB_NAMES[key])
    // "All" has to be said in the URL when the page opens on another tab
    else if (defaultTab) next.set('invoiceTab', 'all')
    else next.delete('invoiceTab')
    setSearchParams(next)
    // as on the classic list, a ZRA choice takes the tabs' place and a tab drops it
    setZra('')
  }

  function clearFilters() {
    setZra('')
    setDue('')
    setDateFrom('')
    setDateTo('')
    const next = new URLSearchParams(searchParams)
    next.delete('status')
    if (defaultTab) next.set('invoiceTab', 'all')
    else next.delete('invoiceTab')
    setSearchParams(next)
  }

  const columns = useMemo<DataColumn<InvoiceRow>[]>(
    () => [
      {
        key: 'ref',
        header: 'Ref',
        sort: true,
        fit: true,
        cell: (r) => (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Link to={ROUTES.invoiceDetail.replace(':id', String(r.id))} className="text-brand hover:underline">
                {r.ref}
              </Link>
              {isOverdue(r) && (
                <span title={`Overdue by ${daysLate(r.dueDate)} days`} aria-label="Late">
                  <TriangleAlert size={14} className="text-danger" />
                </span>
              )}
            </span>
            {/* The live list's chips (badge-subtle theme-warning): the invoice a credit note corrects, and the credit notes booked on an invoice. */}
            {r.creditOf && (
              <div className="mt-0.5">
                <Link to={ROUTES.invoiceDetail.replace(':id', String(r.creditOf.id))} title={`Credit note issued against ${r.creditOf.ref}`} className={CHIP}>
                  ↩ {r.creditOf.ref}
                </Link>
              </div>
            )}
            {r.creditNotes.length > 0 && (
              <div className="mt-0.5 flex flex-wrap gap-1">
                {r.creditNotes.map((c) => (
                  <Link key={c.id} to={ROUTES.invoiceDetail.replace(':id', String(c.id))} title={`${r.creditNotes.length} credit note${r.creditNotes.length === 1 ? '' : 's'} booked on this invoice`} className={CHIP}>
                    CN {c.ref}
                  </Link>
                ))}
              </div>
            )}
          </>
        ),
      },
      { key: 'invoiceNo', header: 'Invoice No', sort: true, value: (r) => r.invoiceNo, cell: (r) => r.invoiceNo || '-' },
      {
        key: 'invoiceDate',
        header: 'Invoice Date',
        sort: true,
        fit: true,
        value: (r) => `${r.invoiceDate} ${String(r.id).padStart(9, '0')}`,
        cell: (r) => (
          <>
            <div>{r.invoiceDateLabel}</div>
            {r.dueDate && <div className="text-xs text-text-faint">Due: {r.dueDate}</div>}
          </>
        ),
      },
      {
        key: 'thirdParty',
        header: 'Third-Party',
        sort: true,
        cell: (r) =>
          r.socid ? (
            <Link to={ROUTES.customerDetail.replace(':id', String(r.socid))} className="text-brand hover:underline">
              {r.thirdParty}
            </Link>
          ) : (
            r.thirdParty
          ),
      },
      {
        key: 'paymentType',
        header: 'Payment Type',
        sort: true,
        cell: (r) => (
          <>
            <div>{r.paymentType || '-'}</div>
            {r.paymentTerms && <div className="text-xs text-text-faint">{r.paymentTerms}</div>}
          </>
        ),
      },
      {
        key: 'amountInclTax',
        header: 'Amount (Incl. Tax)',
        sort: true,
        num: true,
        cell: (r) => (
          <>
            <div className="font-semibold">{formatMoney(r.amountInclTax)}</div>
            <div className="whitespace-nowrap text-xs text-text-faint">
              HT: {r.amountHt} | VAT: {r.vatAmount}
            </div>
          </>
        ),
      },
      { key: 'balanceDue', header: 'Balance Due', sort: true, num: true, cell: (r) => <span className="font-bold">{formatMoney(r.balanceDue)}</span> },
      {
        key: 'author',
        header: 'Author',
        sort: true,
        cell: (r) =>
          r.authorId ? (
            <Link to={ROUTES.userDetail.replace(':id', String(r.authorId))} className="text-brand hover:underline">
              {r.author}
            </Link>
          ) : (
            r.author
          ),
      },
      {
        key: 'status',
        header: 'Status',
        sort: true,
        fit: true,
        value: (r) => r.statusLabel,
        cell: (r) => (
          <>
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusPill(r)}`}>{r.statusLabel}</span>
            {r.currency && <div className="mt-0.5 text-xs text-text-faint">Currency: {r.currency}</div>}
          </>
        ),
      },
      {
        key: 'zraStatus',
        header: 'ZRA Status',
        sort: true,
        fit: true,
        cell: (r) => (
          <span className="inline-flex items-center gap-2">
            <span title={r.zraMessage || undefined} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${r.zraStatus === 'Succeeded' ? 'border-transparent bg-success-bg text-success-fg' : 'border-warning/40 text-warning-fg'}`}>
              {r.zraStatus}
            </span>
            {r.zraQrUrl && (
              <button type="button" onClick={() => setQrRow(r)} title="View QR Code" aria-label={`View QR code of ${r.ref}`} className="text-brand hover:opacity-70">
                <QrCode size={15} />
              </button>
            )}
            {r.zraCanRetry && (
              <button
                type="button"
                disabled={retry.isPending}
                onClick={() => retry.mutate(r.id)}
                title="Re-fetch ZRA response"
                aria-label={`Re-fetch ZRA response for ${r.ref}`}
                className="rounded-md bg-success-bg p-1 text-success-fg hover:opacity-80 disabled:opacity-50"
              >
                {retry.isPending && retry.variables === r.id ? <LoaderCircle size={14} className="animate-spin" /> : <RefreshCcw size={14} />}
              </button>
            )}
          </span>
        ),
      },
    ],
    [retry],
  )

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <BannerNote>Customer invoices with balances, payment state and ZRA sync status.</BannerNote>
      {/* In the blue-metal theme the page banner carries this title and the New … buttons (PageBanner's BANNER_ACTIONS). */}
      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-[16px] py-4">
        {customerId && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2 text-sm">
            <span className="text-text!">
              Showing only invoices for <span className="font-semibold">{customerName ?? `customer #${customerId}`}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams)
                next.delete('customerId')
                setSearchParams(next)
              }}
              className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <X size={12} /> Clear filter
            </button>
          </div>
        )}
        <ListKpiRow count={4}>
          <ListKpiCard label="Clients" value={data ? formatNumber(cards.clients) : '-'} caption="customers in this view" />
          <ListKpiCard label="Invoices" value={data ? formatNumber(cards.count) : '-'} caption={`Draft: ${cards.draft} · Validated: ${cards.validated}`} />
          <ListKpiCard label="Paid" value={data ? fmtZMW(cards.paidAmount) : '-'} caption={`Paid: ${cards.paidCount} invoices`} tone="ok" />
          <ListKpiCard label="Unpaid" value={data ? fmtZMW(cards.unpaidAmount) : '-'} caption={`Unpaid: ${cards.unpaidCount} invoices`} tone={cards.unpaidAmount ? 'warn' : 'ok'} />
        </ListKpiRow>

        {retry.isError && <p className="text-sm text-danger">{retry.error instanceof Error ? retry.error.message : 'Could not re-fetch the ZRA response.'}</p>}

        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          loading={isLoading}
          fetching={isFetching}
          error={error}
          onRetry={() => void refetch()}
          getRowId={(r) => String(r.id)}
          initialQuery={{ sort: 'invoiceDate', dir: 'desc' }}
          // live compta/facture/list.php (28 Dec 2026, the Abandoned tab with no rows)
          emptyTitle="No invoice"
          emptyText="Adjust the filters or create a new invoice."
          resetKey={`${tab}|${zra}|${due}|${dateFrom}|${dateTo}|${customerId ?? ''}`}
          searchPlaceholder="Search ref, customer, invoice no, amount…"
          searchMatch={(r, q) => matchesView(r, { search: q, dateFrom: '', dateTo: '', customerId: null })}
          onSearch={setSearch}
          leading={<StatusTabs tabs={TABS} value={zra ? 'zra' : tab} onChange={selectTab} />}
          filters={
            <>
              <select
                aria-label="ZRA status filter"
                value={zra}
                onChange={(e) => {
                  const value = e.target.value as InvoiceZraFilter
                  if (value) selectTab('')
                  setZra(value)
                }}
                className={CONTROL}
              >
                <option value="">ZRA: all</option>
                <option value="succeeded">Succeeded</option>
                <option value="not_succeeded">Not succeeded</option>
              </select>
              <select aria-label="Due date filter" value={due} onChange={(e) => setDue(e.target.value as InvoiceDueFilter)} className={CONTROL}>
                <option value="">All due dates</option>
                <option value="overdue">Overdue</option>
                <option value="notdue">Not yet due</option>
              </select>
              {/* live: "Invoice date from" / "Invoice date to" over the boxes */}
              <label className="flex flex-col gap-0.5 text-xs text-text-muted">
                Invoice date from
                <input type="date" aria-label="Invoice date from" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={CONTROL} />
              </label>
              <label className="flex flex-col gap-0.5 text-xs text-text-muted">
                Invoice date to
                <input type="date" aria-label="Invoice date to" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={CONTROL} />
              </label>
            </>
          }
          canClear={Boolean(tab || zra || due || dateFrom || dateTo)}
          onClear={clearFilters}
          exportTitle="Sales Invoices"
          exportData={(shown) => ({
            headers: ['Ref', 'Invoice No', 'Invoice Date', 'Due Date', 'Third-Party', 'Payment Type', 'Amount (Incl. Tax)', 'Balance Due', 'Author', 'Status', 'ZRA Status'],
            rows: shown.map((r) => [r.ref, r.invoiceNo, r.invoiceDateLabel, r.dueDate, r.thirdParty, r.paymentType, `${formatMoney(r.amountInclTax)} ZMW`, `${formatMoney(r.balanceDue)} ZMW`, r.author, r.statusLabel, r.zraStatus]),
          })}
          footerRow={(shown) => (
            <tr className="border-t border-border bg-surface font-bold text-text!">
              <th colSpan={5} className="px-4 py-3 text-right">
                Filtered totals ({formatNumber(shown.length)} invoices)
              </th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(shown.reduce((sum, r) => sum + r.amountInclTax, 0))}</th>
              <th className="px-4 py-3 text-right tabular-nums">{formatMoney(shown.reduce((sum, r) => sum + r.balanceDue, 0))}</th>
              <th colSpan={3} />
            </tr>
          )}
        />
      </div>
      {qrRow && <ZraQrDialog url={qrRow.zraQrUrl} invoiceRef={qrRow.ref} onClose={() => setQrRow(null)} />}
    </div>
  )
}
