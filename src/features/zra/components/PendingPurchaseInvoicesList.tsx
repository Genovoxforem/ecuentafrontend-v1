import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, List, Plus, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { usePendingPurchasesList } from '../zraLists.queries'
import { DUE_OPTIONS, INVOICE_STATUS_TABS } from '../invoiceListFilters'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { formatMoney } from '../../../utils/format'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { ListPagination, EmptyRow, ZraKpi, ZraStatusBadge } from './ZraListChrome'

const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

type SortKey = 'ref' | 'date' | 'amount'

// The classic columns (fourn/facture/js/pending-list.js on newecuenta, 11 Dec 2026); sortable: Ref, Invoice Date, Amount.
const COLUMNS: { label: string; sort?: SortKey; right?: boolean }[] = [
  { label: 'Ref', sort: 'ref' },
  { label: 'Ref. vendor' },
  { label: 'Invoice Date', sort: 'date' },
  { label: 'Due Date' },
  { label: 'Third-party' },
  { label: 'Payment Type' },
  { label: 'Amount (incl. tax)', sort: 'amount', right: true },
  { label: 'Status' },
  { label: 'ZRA Status' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)

// the classic "ZRA: all" choice
const ZRA_OPTIONS = [
  { value: '6', label: 'Succeeded' },
  { value: '7', label: 'Not succeeded' },
]

const CONTROL = 'h-9 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text outline-none focus:ring-2 focus:ring-brand/30'
const LINK_BUTTON = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover'

// "Pending Purchase" (classic fourn/facture/pendingpurchase.php) on fourn/facture/fapi/list.php: the description, the title buttons (All invoices, New Quick
// Invoice, New Detailed Invoice), the Pending / Suppliers / Total TTC / Draft-Validated cards, the status tabs with the ZRA and due-date choices, rows per page and
// the exports, the search and invoice date range with Clear, then the rows. The classic page has no tick boxes or sync button here.
export function PendingPurchaseInvoicesList() {
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(PAGE_SIZE_OPTIONS[0])
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [zra, setZra] = useState('')
  const [due, setDue] = useState('')
  const [dates, setDates] = useState({ from: '', to: '' })
  const [sort, setSort] = useState<{ key: SortKey | ''; dir: 'asc' | 'desc' }>({ key: '', dir: 'desc' })
  const rangeBad = !!(dates.from && dates.to && dates.from > dates.to)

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

  const { data, isLoading, isError, error } = usePendingPurchasesList({
    page,
    perPage,
    search,
    status,
    zra,
    due,
    from: rangeBad ? '' : dates.from,
    to: rangeBad ? '' : dates.to,
    sort: sort.key || undefined,
    dir: sort.dir,
  })
  const rows = data?.items ?? []
  const total = data?.total ?? 0
  const kpis = data?.kpis

  const sortBy = (key: SortKey) => {
    const current = sort.key || 'date'
    setSort({ key, dir: current === key && sort.dir === 'desc' ? 'asc' : 'desc' })
    setPage(1)
  }
  const clear = () => {
    setSearchInput('')
    setSearch('')
    setStatus('')
    setZra('')
    setDue('')
    setDates({ from: '', to: '' })
    setPage(1)
  }
  const pick = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value)
    setPage(1)
  }

  function getExportData() {
    return {
      headers: COLUMN_LABELS,
      rows: rows.map((row) => [row.ref, row.refVendor ?? '', row.invoiceDate, row.dueDate ?? '', row.thirdParty, row.paymentType ?? '', formatMoney(row.amountInclTax), row.status, row.zraStatusMessage]),
    }
  }

  const shownSort = sort.key || 'date'
  return (
    <div data-no-stat-shrink className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <BannerNote>Supplier invoices not yet synced to ZRA.</BannerNote>
      <InBanner>
        <Link to={ROUTES.vendorInvoiceList} className={LINK_BUTTON}>
          <List size={14} /> All invoices
        </Link>
        <Link to={ROUTES.vendorInvoiceCreateQuick} className={LINK_BUTTON}>
          <Plus size={14} /> New Quick Invoice
        </Link>
        <Link to={ROUTES.vendorInvoiceCreate} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
          <Plus size={14} /> New Detailed Invoice
        </Link>
      </InBanner>

      {/* plain wrapper: a coloured first block would be merged into the page banner */}
      <div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <ZraKpi label="Pending" value={kpis ? kpis.count.toLocaleString('en-US') : '–'} note="invoices not yet synced to ZRA" />
          <ZraKpi label="Suppliers" value={kpis ? kpis.suppliers.toLocaleString('en-US') : '–'} note="vendors in this view" />
          <ZraKpi label="Total TTC" value={kpis ? `${formatMoney(kpis.totalTtc)} ZMW` : '–'} note="filtered set" />
          <ZraKpi label="Draft / Validated" value={kpis ? `${kpis.draft} / ${kpis.validated}` : '–'} note="status split" />
        </div>
      </div>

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
            <select aria-label="ZRA: all" value={zra} onChange={pick(setZra)} className={CONTROL}>
              <option value="">ZRA: all</option>
              {ZRA_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select aria-label="All due dates" value={due} onChange={pick(setDue)} className={CONTROL}>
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
            <TableExportButtons title="Pending Purchase" getExportData={getExportData} formats={['pdf', 'csv']} />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3 border-b border-border px-4 py-3">
          <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search ref, vendor…" aria-label="Search" className={`${CONTROL} min-w-0 flex-1`} />
          <label className="text-xs font-medium text-text-muted">
            <span className="mb-0.5 block">Invoice date from</span>
            <input type="date" value={dates.from} onChange={(e) => {
                setDates((d) => ({ ...d, from: e.target.value }))
                setPage(1)
              }} className={CONTROL} />
          </label>
          <label className="text-xs font-medium text-text-muted">
            <span className="mb-0.5 block">Invoice date to</span>
            <input type="date" value={dates.to} onChange={(e) => {
                setDates((d) => ({ ...d, to: e.target.value }))
                setPage(1)
              }} className={CONTROL} />
          </label>
          <button type="button" onClick={clear} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-sm font-medium text-text hover:bg-surface-hover">
            <X size={13} /> Clear
          </button>
          {rangeBad && <p className="basis-full text-xs text-danger-fg">Invoice date from cannot be later than Invoice date to.</p>}
        </div>

        {!isLoading && !isError && rows.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="font-semibold text-text">No pending purchases</p>
            <p className="mt-1 text-sm text-text-muted">All supplier invoices are synced to ZRA, or adjust the filters.</p>
          </div>
        ) : (
          <div className="min-h-0 min-w-0 flex-1 overflow-auto soft-scrollbar">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-border bg-surface-alt text-xs font-bold uppercase tracking-wide text-text-muted">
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
                <EmptyRow colSpan={COLUMN_LABELS.length} isLoading={isLoading} isError={isError} error={error} isEmpty={false} emptyLabel="" feature="ZRA Pending Purchase Invoices" />
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-border hover:bg-surface-hover">
                    <td className="px-3 py-3 text-brand font-medium whitespace-nowrap">{row.ref}</td>
                    <td className="px-3 py-3 text-text">{row.refVendor || ''}</td>
                    <td className="px-3 py-3 text-text whitespace-nowrap">{row.invoiceDate}</td>
                    <td className="px-3 py-3 text-text whitespace-nowrap">{row.dueDate || ''}</td>
                    <td className="px-3 py-3 text-text">
                      {row.thirdParty}
                      {row.thirdPartyAlias && <p className="text-text-faint text-xs">{row.thirdPartyAlias}</p>}
                    </td>
                    <td className="px-3 py-3 text-text whitespace-nowrap">{row.paymentType || ''}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-text whitespace-nowrap">
                      {formatMoney(row.amountInclTax)}
                      <div className="text-text-faint text-xs">
                        HT: {formatMoney(row.amountExclTax)} | VAT: {formatMoney(row.vat)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-text">{row.status}</td>
                    <td className="px-3 py-3">
                      <ZraStatusBadge synced={row.zraSucceeded} label={row.zraStatusMessage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="-mx-6 -mb-6">
        <ListPagination page={page} perPage={perPage} total={total} onPageChange={setPage} />
      </div>
    </div>
  )
}
