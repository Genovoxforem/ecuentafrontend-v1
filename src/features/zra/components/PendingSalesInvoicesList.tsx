import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, CloudUpload, List, Loader2, Plus, RefreshCw, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { usePendingSalesList } from '../zraLists.queries'
import { DUE_OPTIONS, INVOICE_STATUS_TABS } from '../invoiceListFilters'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { useRefreshZraInvoiceResponse, useSyncPendingSalesToZra, type PendingSalesSyncResult } from '../zraActions.queries'
import { formatMoney } from '../../../utils/format'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { ListPagination, EmptyRow, ZraKpi, ZraStatusBadge } from './ZraListChrome'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { LegacyTooltipCard } from '../../../shared/components/LegacyTooltipCard'
import { resolveLegacyRoute } from '../../../shared/legacyRoute'
import type { LegacyTooltip } from '../../../shared/legacyTooltip'

// A linked cell as the classic list draws it: the backend's link mapped to the React page (plain text when there is
// none), with its hover card.
function CellLink({ href, tip, className, children }: { href: string | null; tip: LegacyTooltip | null; className?: string; children: ReactNode }) {
  const to = resolveLegacyRoute(href)
  return (
    <LegacyTooltipCard tip={tip}>
      {to ? (
        <Link to={to} className={`hover:underline ${className ?? ''}`}>
          {children}
        </Link>
      ) : (
        <span className={className}>{children}</span>
      )}
    </LegacyTooltipCard>
  )
}

const Initials = ({ text }: { text: string }) =>
  text ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/15 text-sm font-semibold text-brand">{text}</span> : null

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

type SortKey = 'ref' | 'date' | 'amount'

// The classic columns (compta/facture/js/pending-sales.js on newecuenta, 12 Dec 2026) in their order; the classic draws the due date under the invoice
// date, the payment terms under the payment type and the currency under the status.
const COLUMNS: { label: string; sort?: SortKey; right?: boolean }[] = [
  { label: 'Ref', sort: 'ref' },
  { label: 'Invoice No' },
  { label: 'Invoice Date', sort: 'date' },
  { label: 'Third-party' },
  { label: 'Payment Type' },
  { label: 'Amount (incl. tax)', sort: 'amount', right: true },
  { label: 'Balance due', right: true },
  { label: 'Author' },
  { label: 'Status' },
  { label: 'ZRA Status' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)

const CONTROL = 'h-9 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const LINK_BUTTON = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover'


// "Pending Sales" (classic compta/facture/pendingsales.php) on custom/zra/fapi/sales_list.php: the description, the title buttons (All invoices, New Invoice,
// New Detailed Invoice), the Pending / Clients / Total TTC cards, the status tabs with the due-date choice, rows per page, Sync to ZRA and the exports, the
// search and invoice date range with Clear, then the rows and the "Filtered totals" footer.
export function PendingSalesInvoicesList() {
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(PAGE_SIZE_OPTIONS[0])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [due, setDue] = useState('')
  const [dates, setDates] = useState({ from: '', to: '' })
  const [sort, setSort] = useState<{ key: SortKey | ''; dir: 'asc' | 'desc' }>({ key: '', dir: 'desc' })
  const rangeBad = !!(dates.from && dates.to && dates.from > dates.to)

  // the search box asks the server once typing pauses, as on the classic page
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch((cur) => {
        const next = searchInput.trim()
        if (cur !== next) setPage(1)
        return next
      })
    }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const { data, isLoading, isError, error } = usePendingSalesList({
    page,
    perPage,
    search,
    status,
    due,
    from: rangeBad ? '' : dates.from,
    to: rangeBad ? '' : dates.to,
    sort: sort.key || undefined,
    dir: sort.dir,
  })
  const rows = data?.items ?? []
  const total = data?.total ?? 0
  const kpis = data?.kpis

  // The classic page's multi-sync: tick rows, "Sync to ZRA" sends them to the gateway.
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [syncResult, setSyncResult] = useState<PendingSalesSyncResult | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const sync = useSyncPendingSalesToZra()
  const refresh = useRefreshZraInvoiceResponse()
  const pageIds = rows.map((r) => r.id).filter((id): id is number => id != null && id > 0)
  const allChecked = pageIds.length > 0 && pageIds.every((id) => selected.has(id))
  const toggleRow = (id: number) =>
    setSelected((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(pageIds))
  const runSync = () => {
    setSyncResult(null)
    setSyncError(null)
    // the classic message when nothing is ticked
    if (selected.size === 0) return setSyncError('Select at least one invoice to sync')
    sync.mutate([...selected], {
      onSuccess: (r) => {
        setSyncResult(r)
        setSelected(new Set())
      },
      onError: (e) => setSyncError(e instanceof Error ? e.message : 'ZRA sync failed'),
    })
  }

  const sortBy = (key: SortKey) => {
    const current = sort.key || 'date'
    setSort({ key, dir: current === key && sort.dir === 'desc' ? 'asc' : 'desc' })
    setPage(1)
  }
  const clear = () => {
    setSearchInput('')
    setSearch('')
    setStatus('')
    setDue('')
    setDates({ from: '', to: '' })
    setPage(1)
  }

  function getExportData() {
    return {
      headers: COLUMN_LABELS,
      rows: rows.map((row) => [row.ref, row.invoiceNo || '-', row.invoiceDate, row.thirdParty, row.paymentType ?? '', formatMoney(row.amountInclTax), formatMoney(row.balanceDue), row.author, row.status, row.zraSucceeded ? row.zraStatusMessage : 'Error']),
    }
  }

  const shownSort = sort.key || 'date'
  return (
    <div data-no-stat-shrink className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <BannerNote>Sales invoices not yet synced to ZRA — select rows and sync in bulk.</BannerNote>
      <InBanner>
        <Link to={ROUTES.invoiceList} className={LINK_BUTTON}>
          <List size={14} /> All invoices
        </Link>
        <Link to={ROUTES.invoiceCreateQuick} className={LINK_BUTTON}>
          <Plus size={14} /> New Invoice
        </Link>
        <Link to={ROUTES.invoiceCreate} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New Detailed Invoice
        </Link>
      </InBanner>

      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ZraKpi label="Pending" value={kpis ? kpis.count.toLocaleString('en-US') : '–'} note="invoices not yet synced to ZRA" />
          <ZraKpi label="Clients" value={kpis ? kpis.clients.toLocaleString('en-US') : '–'} note="customers in this view" />
          <ZraKpi label="Total TTC" value={kpis ? `${formatMoney(kpis.totalTtc)} ZMW` : '–'} note="filtered set" />
          <ZraKpi label="Balance due" value={kpis ? `${formatMoney(kpis.balanceDue)} ZMW` : '–'} note="unpaid remainder" warn={!!kpis?.balanceDue} />
        </div>
      </div>

      {(sync.isPending || syncError || syncResult) && (
        <div className="flex flex-wrap items-center gap-3">
          {sync.isPending && <span className="text-sm text-text-muted">Syncing {selected.size}…</span>}
          {syncError && (
            <span role="alert" className="text-sm text-danger">
              {syncError}
            </span>
          )}
          {syncResult &&
            (syncResult.ok ? (
              <span className="text-sm text-success-fg">
                Synced {syncResult.success} / {syncResult.total} invoices to ZRA
              </span>
            ) : (
              <div role="alert" className="text-sm text-danger">
                Synced {syncResult.success} / {syncResult.total} invoices to ZRA — {syncResult.failed} failed
                <ul className="mt-1 list-disc pl-5 text-xs">
                  {syncResult.results
                    .filter((r) => !r.ok)
                    .map((r) => (
                      <li key={r.id}>
                        <strong>{r.ref || `#${r.id}`}</strong>: {r.msg || 'Failed'}
                      </li>
                    ))}
                </ul>
              </div>
            ))}
        </div>
      )}

      <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-border bg-surface-alt">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <StatusTabs
            tabs={INVOICE_STATUS_TABS}
            value={status}
            onChange={(v) => {
              setStatus(v)
              setPage(1)
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="All due dates"
              value={due}
              onChange={(e) => {
                setDue(e.target.value)
                setPage(1)
              }}
              className={CONTROL}
            >
              <option value="">All due dates</option>
              {DUE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Rows per page"
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value))
                setPage(1)
              }}
              className={CONTROL}
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
            <button type="button" onClick={runSync} disabled={sync.isPending} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover disabled:opacity-60">
              {sync.isPending ? <Loader2 size={14} className="animate-spin" /> : <CloudUpload size={14} />} {sync.isPending ? `Syncing ${selected.size}…` : 'Sync to ZRA'}
            </button>
            <TableExportButtons title="Pending Sales" getExportData={getExportData} formats={['pdf', 'csv']} />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3">
          <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search ref, customer, invoice no, amount…" aria-label="Search" className={`${CONTROL} min-w-0 flex-1`} />
          <label className="text-xs font-medium text-text-muted">
            <span className="mb-0.5 block">Invoice date from</span>
            <input
              type="date"
              value={dates.from}
              onChange={(e) => {
                setDates((d) => ({ ...d, from: e.target.value }))
                setPage(1)
              }}
              className={CONTROL}
            />
          </label>
          <label className="text-xs font-medium text-text-muted">
            <span className="mb-0.5 block">Invoice date to</span>
            <input
              type="date"
              value={dates.to}
              onChange={(e) => {
                setDates((d) => ({ ...d, to: e.target.value }))
                setPage(1)
              }}
              className={CONTROL}
            />
          </label>
          <button type="button" onClick={clear} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover">
            <X size={13} /> Clear
          </button>
          {rangeBad && <p className="basis-full text-xs text-danger-fg">Invoice date from cannot be later than Invoice date to.</p>}
        </div>

        <div className="min-h-0 min-w-0 flex-1 overflow-auto soft-scrollbar">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-border bg-surface-alt text-xs font-bold uppercase tracking-wide text-text-muted">
                <th className="w-8 px-3 py-3 text-left">
                  <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Select all" />
                </th>
                {COLUMNS.map((col) => (
                  <th key={col.label} className={`px-3 py-3 ${col.right ? 'text-right' : 'text-left'}`} aria-sort={col.sort && shownSort === col.sort ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                    {col.sort ? (
                      <button type="button" onClick={() => sortBy(col.sort!)} className="inline-flex items-center gap-1 font-bold uppercase tracking-wide hover:text-text">
                        {col.label}
                        {shownSort === col.sort && (sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <EmptyRow
                colSpan={COLUMN_LABELS.length + 1}
                isLoading={isLoading}
                isError={isError}
                error={error}
                isEmpty={rows.length === 0}
                emptyLabel="No pending invoices — all sales invoices are synced to ZRA, or adjust the filters."
                feature="ZRA Pending Sales Invoices"
              />
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border hover:bg-surface-hover">
                  <td className="px-3 py-3">
                    {row.id != null && <input type="checkbox" checked={selected.has(row.id)} onChange={() => toggleRow(row.id!)} aria-label={`Select ${row.ref}`} />}
                  </td>
                  <td className="px-3 py-3">
                    <CellLink href={row.refHref} tip={row.refTip} className="text-brand font-medium">
                      {row.ref}
                    </CellLink>
                    {row.refNote && <div className="text-text-faint text-xs">{row.refNote}</div>}
                  </td>
                  <td className="px-3 py-3 text-text">{row.invoiceNo || '-'}</td>
                  <td className="px-3 py-3 text-text whitespace-nowrap">
                    {row.invoiceDate}
                    {row.dueDate && <div className="text-text-faint text-xs">Due: {row.dueDate}</div>}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Initials text={row.thirdPartyInitials} />
                      <div className="min-w-0">
                        <CellLink href={row.thirdPartyHref} tip={row.thirdPartyTip} className="text-brand">
                          {row.thirdParty}
                        </CellLink>
                        {row.thirdPartyCode && <div className="text-text-faint text-xs">{row.thirdPartyCode}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-text">
                    {row.paymentType || '-'}
                    {row.paymentTerms && <div className="text-text-faint text-xs">{row.paymentTerms}</div>}
                  </td>
                  <td className="px-3 py-3 text-right text-text whitespace-nowrap tabular-nums">
                    {formatMoney(row.amountInclTax)}
                    <div className="text-text-faint text-xs">
                      HT: {formatMoney(row.amountExclTax)} | VAT: {formatMoney(row.vat)}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-bold text-text whitespace-nowrap tabular-nums">{formatMoney(row.balanceDue)}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Initials text={row.authorInitials} />
                      <CellLink href={row.authorHref} tip={row.authorTip} className="text-text">
                        {row.author}
                      </CellLink>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-text">
                    {row.status}
                    {row.currency && <div className="text-text-faint text-xs">Currency: {row.currency}</div>}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      {/* the classic list labels every invoice not yet accepted "Error" (never sent or refused alike, 94 of 94 on newecuenta, 11 Dec 2026)
                          and shows the gateway message on hover */}
                      {row.zraSucceeded ? (
                        <ZraStatusBadge synced label={row.zraStatusMessage} />
                      ) : (
                        <span title={row.zraDetail || undefined} className="inline-block rounded px-2 py-0.5 text-xs font-medium bg-warning-bg text-warning-fg">
                          Error
                        </span>
                      )}
                      {row.zraRefreshRef && (
                        <button
                          type="button"
                          onClick={() => refresh.mutate(row.zraRefreshRef!)}
                          disabled={refresh.isPending}
                          title="Refresh the ZRA response"
                          aria-label={`Refresh the ZRA response of ${row.ref}`}
                          className="grid h-7 w-7 place-items-center rounded-md bg-success text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <RefreshCw size={13} className={refresh.isPending && refresh.variables === row.zraRefreshRef ? 'animate-spin' : ''} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            {kpis && rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-border font-semibold text-text">
                  <th colSpan={6} className="px-3 py-3 text-right">
                    Filtered totals ({kpis.count.toLocaleString('en-US')} invoices)
                  </th>
                  <th className="px-3 py-3 text-right tabular-nums">{formatMoney(kpis.totalTtc)}</th>
                  <th className="px-3 py-3 text-right tabular-nums">{formatMoney(kpis.balanceDue)}</th>
                  <th colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      <div className="-mx-6 -mb-6">
        <ListPagination page={page} perPage={perPage} total={total} onPageChange={setPage} />
      </div>
    </div>
  )
}
