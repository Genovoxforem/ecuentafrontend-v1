import { useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentType, type RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Plus, Search, CalendarRange, X } from 'lucide-react'
import { Card, ICON_STYLES, type IconColor } from '../dashboard/DashboardKit'
import { ListPagination } from '../ListPagination'
import { TableExportButtons } from '../TableExportButtons'
import { Avatar } from '../Avatar'
import { Th, TheadRow, useSortableRows } from '../table/SortableTh'
import { formatMoney, formatDateTimeAmPm } from '../../../utils/format'
import { ROUTES } from '../../../routes'
import { useUserIdByName } from '../../../features/users/users.queries'
import { useTheme, usesBlueLayout } from '../../../context/ThemeContext'
import { isBannerListPage } from '../layout/PageBanner'
import { matchesPhoneDigits } from './phoneSearch'

type SortKey = 'name' | 'country' | 'balance' | 'tpin' | 'salesRep' | 'contact' | 'type' | 'creation' | 'status'

const COLUMNS: { label: string; key: SortKey }[] = [
  { label: 'Third-party name', key: 'name' },
  { label: 'Country', key: 'country' },
  { label: 'Balance', key: 'balance' },
  { label: 'Tpin', key: 'tpin' },
  { label: 'Sales Rep', key: 'salesRep' },
  { label: 'Contact', key: 'contact' },
  { label: 'Type', key: 'type' },
  { label: 'Created', key: 'creation' },
  { label: 'Status', key: 'status' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)

function sortValue(row: ThirdPartyRow, key: SortKey): string | number {
  switch (key) {
    case 'balance':
      return row.outstandingBalance
    case 'contact':
      return row.email || row.phone
    case 'creation':
      return row.creationDate ? new Date(row.creationDate).getTime() : 0
    case 'name':
      return row.name
    case 'country':
      return row.country
    case 'tpin':
      return row.tpin
    case 'salesRep':
      return row.salesRep
    case 'type':
      return row.nature
    case 'status':
      return row.status
  }
}
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100]

function matchesSearch(row: ThirdPartyRow, query: string, normalizePhoneDigits = false) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if (normalizePhoneDigits && matchesPhoneDigits(row.phone, q)) return true
  return [
    row.name,
    row.partyCode,
    row.country,
    row.currency ?? '',
    row.outstandingCurrency ?? '',
    row.tpin,
    row.email,
    row.phone,
    row.nature,
    row.trackingId,
    row.businessEntityType ?? '',
    row.salesRep,
  ].some((field) => field?.toLowerCase().includes(q) ?? false)
}

export interface ThirdPartyRow {
  // societe.rowid from the list row; null renders the name as plain text instead of a dead link.
  id: number | null
  name: string
  partyCode?: string
  country: string
  currency?: string
  outstandingCurrency?: string
  outstandingOtherCurrencies?: unknown[]
  // ISO 3166-1 alpha-2 (e.g. "ZM"), when the source row has one — only the
  // real /api/customers/index.php rows do (see toThirdPartyRow); optional
  // because other producers of this row type have only the display name.
  countryCode?: string
  outstandingBalance: number
  tpin: string
  salesRep: string
  email: string
  phone: string
  nature: string
  trackingId: string
  // The classic list's Business Entity Type (the legal form), when the source row has one.
  businessEntityType?: string
  // Raw, parseable timestamp (MySQL datetime string) — formatted for
  // display via formatDateTimeAmPm at render time, and parsed directly for
  // the date-range filter below. Keeping it raw here (not pre-formatted by
  // the caller) is what lets both uses work off the same value.
  creationDate: string
  creatorName: string
  status: 'Active' | 'Inactive'
}

export interface ThirdPartyStatSpec {
  label: string
  value: string | number
  caption: string
  icon: ComponentType<{ size?: number }>
  color: IconColor
  filterKey?: 'default' | 'other'
}

function StatCard({
  stat,
  isLoading,
  activeFilter,
  onFilterChange,
}: {
  stat: ThirdPartyStatSpec
  isLoading: boolean
  activeFilter?: 'default' | 'other' | null
  onFilterChange?: (filter: 'default' | 'other' | null) => void
}) {
  const { theme } = useTheme()
  const compact = usesBlueLayout(theme)
  const Icon = stat.icon
  const filterKey = stat.filterKey
  const card = (
    <Card className={`${compact ? 'blue-compact-card gap-2' : '!p-3 gap-3'} !flex-row items-center justify-between`}>
      <div className="min-w-0">
        <p className={`${compact ? 'text-[10px] leading-3' : 'text-xs'} font-semibold text-text-muted uppercase tracking-wide`}>{stat.label}</p>
        <p className={`${compact ? 'text-lg leading-5' : 'text-xl mt-1'} font-bold text-text!`}>
          {isLoading ? <span className="block h-5 w-20 animate-pulse rounded bg-surface-hover" /> : stat.value}
        </p>
        <p className={`${compact ? 'text-[10px] leading-3' : 'text-xs mt-0.5'} text-text-faint`}>{stat.caption}</p>
      </div>
      <span className={`shrink-0 ${compact ? 'w-6 h-6 rounded-md' : 'w-10 h-10 rounded-lg'} flex items-center justify-center ${ICON_STYLES[stat.color]}`}>
        <Icon size={compact ? 14 : 20} />
      </span>
    </Card>
  )
  if (!filterKey || !onFilterChange) return card
  return (
    <button
      type="button"
      aria-pressed={activeFilter === filterKey}
      onClick={() => onFilterChange(activeFilter === filterKey ? null : filterKey)}
      className={`w-full rounded-lg text-left ${activeFilter === filterKey ? 'ring-2 ring-brand ring-offset-2' : ''}`}
    >
      {card}
    </button>
  )
}

// "Creation Date" column's creator name — resolved to a real user id
// on a best-effort basis (see useUserIdByName's own doc comment) and only
// rendered as a link to that user's detail page when the match is
// unambiguous; otherwise falls back to plain text so it never links to the
// wrong profile. Split into its own component (not inlined in the row map)
// because useUserIdByName is a hook and can't be called from inside .map().
//
// `name` comes back empty for every row created via api/customer/
// (?action=create) — that endpoint doesn't authenticate through this app's
// X-API-Key, so it always saves fk_user_creat as NULL — while `date` (datec)
// is still real and correctly saved. Only bailing out on a missing name used
// to blank the whole cell, hiding a perfectly valid date along with it; now
// the date renders on its own whenever it's the only thing available.
function CreatorCell({ id, name, date }: { id: number | null; name: string; date: string }) {
  const userId = useUserIdByName(name)
  if (!name && !date) return null
  if (!name) {
    const formattedDate = formatDateTimeAmPm(date)
    if (!formattedDate) return null
    return (
      <div className="whitespace-nowrap text-xs text-text-faint">
        On : {id ? <Link to={ROUTES.customerDetail.replace(':id', String(id))} className="text-brand hover:underline">{formattedDate}</Link> : formattedDate}
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <Avatar name={name} size={28} color="bg-teal-500" className="text-xs" />
      <div className="min-w-0">
        {userId !== undefined ? (
          <Link to={ROUTES.userDetail.replace(':id', String(userId))} className="block truncate text-brand hover:underline">
            {name}
          </Link>
        ) : (
          <div className="truncate text-brand">{name}</div>
        )}
        {formatDateTimeAmPm(date) && (
          <div className="whitespace-nowrap text-xs text-text-faint">
            On : {id ? <Link to={ROUTES.customerDetail.replace(':id', String(id))} className="text-brand hover:underline">{formatDateTimeAmPm(date)}</Link> : formatDateTimeAmPm(date)}
          </div>
        )}
      </div>
    </div>
  )
}

function useClickOutside(ref: RefObject<HTMLElement | null>, onOutside: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside()
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [active, onOutside, ref])
}

type RangeKey = 'today' | 'yesterday' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear' | 'custom'

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 Days' },
  { key: 'last30', label: 'Last 30 Days' },
  { key: 'thisMonth', label: 'This Month' },
  { key: 'lastMonth', label: 'Last Month' },
  { key: 'thisYear', label: 'This Year' },
  { key: 'lastYear', label: 'Last Year' },
  { key: 'custom', label: 'Custom Range' },
]

function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
function endOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

function computeRange(key: RangeKey, customFrom: string, customTo: string): { from: Date; to: Date } | null {
  const now = new Date()
  switch (key) {
    case 'today':
      return { from: startOfDay(now), to: endOfDay(now) }
    case 'yesterday': {
      const y = new Date(now)
      y.setDate(y.getDate() - 1)
      return { from: startOfDay(y), to: endOfDay(y) }
    }
    case 'last7': {
      const from = new Date(now)
      from.setDate(from.getDate() - 6)
      return { from: startOfDay(from), to: endOfDay(now) }
    }
    case 'last30': {
      const from = new Date(now)
      from.setDate(from.getDate() - 29)
      return { from: startOfDay(from), to: endOfDay(now) }
    }
    case 'thisMonth':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: endOfDay(now) }
    case 'lastMonth': {
      const from = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const to = new Date(now.getFullYear(), now.getMonth(), 0)
      return { from: startOfDay(from), to: endOfDay(to) }
    }
    case 'thisYear':
      return { from: new Date(now.getFullYear(), 0, 1), to: endOfDay(now) }
    case 'lastYear':
      return { from: new Date(now.getFullYear() - 1, 0, 1), to: new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999) }
    case 'custom':
      if (!customFrom || !customTo) return null
      return { from: startOfDay(new Date(customFrom)), to: endOfDay(new Date(customTo)) }
  }
}

export function ThirdPartyList({
  icon: HeaderIcon,
  title,
  description,
  bannerImage,
  newPath,
  newLabel,
  stats,
  rows,
  isLoading = false,
  statusMessage,
  emptyMessage = 'No Data Available In Table',
  showStatusFilters = false,
  activeStatFilter = null,
  onStatFilterChange,
  normalizePhoneSearch = false,
}: {
  icon: ComponentType<{ size?: number; className?: string }>
  title: string
  description?: string
  bannerImage?: string
  newPath: string
  newLabel: string
  stats: ThirdPartyStatSpec[]
  rows: ThirdPartyRow[]
  isLoading?: boolean
  statusMessage?: string
  emptyMessage?: string
  showStatusFilters?: boolean
  activeStatFilter?: 'default' | 'other' | null
  onStatFilterChange?: (filter: 'default' | 'other' | null) => void
  normalizePhoneSearch?: boolean
}) {
  const { theme } = useTheme()
  const location = useLocation()
  const shellBannerActive = isBannerListPage(location.pathname, theme)
  const showBanner = theme === 'blue-metal' && Boolean(bannerImage)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')
  // Defers the search filter's effect on the list render — typing stays
  // responsive even with thousands of rows because the expensive filter
  // + sort + re-render only runs after the input settles, not on every
  // keystroke. The input itself updates immediately (controlled by `search`
  // state above), only the derived `filteredRows` computation is deferred.
  const deferredSearch = useDeferredValue(search)
  const [statusFilter, setStatusFilter] = useState<'all' | 'Active' | 'Inactive'>('all')

  const [dateMenuOpen, setDateMenuOpen] = useState(false)
  const [dateRangeKey, setDateRangeKey] = useState<RangeKey | null>(null)
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const dateMenuRef = useRef<HTMLDivElement>(null)
  useClickOutside(dateMenuRef, () => setDateMenuOpen(false), dateMenuOpen)

  const filteredRows = useMemo(() => {
    const range = dateRangeKey ? computeRange(dateRangeKey, customFrom, customTo) : null
    return rows.filter((r) => {
      if (showStatusFilters && statusFilter !== 'all' && r.status !== statusFilter) return false
      if (!matchesSearch(r, deferredSearch, normalizePhoneSearch)) return false
      if (!range) return true
      if (!r.creationDate) return false
      const d = new Date(r.creationDate)
      return !Number.isNaN(d.getTime()) && d >= range.from && d <= range.to
    })
  }, [rows, dateRangeKey, customFrom, customTo, deferredSearch, showStatusFilters, statusFilter, normalizePhoneSearch])

  useEffect(() => {
    setPage(1)
  }, [dateRangeKey, customFrom, customTo, deferredSearch, perPage, statusFilter])
  useEffect(() => {
    setPage(1)
  }, [activeStatFilter])

  const { sorted: sortedRows, sort, toggleSort } = useSortableRows<ThirdPartyRow, SortKey>(filteredRows, sortValue)
  const pageRows = sortedRows.slice((page - 1) * perPage, page * perPage)
  const activeRangeLabel = RANGE_OPTIONS.find((o) => o.key === dateRangeKey)?.label ?? 'Select Date Range'
  const hasClearableFilters = Boolean(search.trim() || dateRangeKey || (showStatusFilters && statusFilter !== 'all') || activeStatFilter)

  function clearFilters() {
    setSearch('')
    setDateRangeKey(null)
    setCustomFrom('')
    setCustomTo('')
    setStatusFilter('all')
    onStatFilterChange?.(null)
    setPage(1)
  }

  function getExportData() {
    const rows = sortedRows.map((r) => [
      r.partyCode ? `${r.name} (${r.partyCode})` : r.name,
      [r.country, r.currency].filter(Boolean).join(' '),
      `${formatMoney(r.outstandingBalance)} ${r.outstandingCurrency || r.currency || 'ZMW'}`,
      r.tpin,
      [r.salesRep, r.trackingId].filter(Boolean).join(' '),
      [r.email, r.phone].filter(Boolean).join(' '),
      r.nature,
      r.creationDate ? formatDateTimeAmPm(r.creationDate) : '',
      r.status,
    ])
    return { headers: COLUMN_LABELS, rows }
  }

  return (
    // -m-6 + flex-1 flex-col: same pattern as StickyFormShell.tsx — lets the table Card
    // stretch to fill leftover height so ListPagination below sits flush against main's true
    // bottom even when there are only a few rows, instead of floating right under the table
    // with dead space below it.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      {isLoading && <span className="sr-only" role="status">Loading {title.toLowerCase()} data</span>}
      {/* sticky -top-6 (not top-0): position:sticky's offset is always measured from main's
          own padding edge (24px inset), not its true edge — -24px shifts the stick point to
          clamp flush against main's true top instead. See StickyFormShell.tsx for the full
          writeup. -mx-6 bleeds it edge-to-edge horizontally the same way. */}
      {!shellBannerActive && (
        <div className={`blue-density-page-header sticky -top-6 z-10 -mx-6 border-b border-border ${showBanner ? 'bg-surface' : 'flex flex-wrap items-center justify-between gap-3 bg-white px-6 py-3 dark:bg-gray-950'}`}>
          {showBanner ? (
          <div className="blue-theme-banner relative flex min-h-[58px] flex-wrap items-center justify-between gap-2 overflow-hidden border-b border-border bg-[#10283a] px-6 py-1.5 sm:min-h-[58px] sm:px-8">
            <div className="absolute inset-0 bg-[#10283a]" />
            <div className="relative z-10 flex min-w-0 items-center gap-3 text-white">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-300/35 bg-sky-500/10 text-sky-200">
                <HeaderIcon size={20} />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-white">{title}</h2>
                {description && <p className="text-xs text-slate-300">{description}</p>}
              </div>
            </div>
            <Link to={newPath} className="blue-theme-primary relative z-10 inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md border border-white/15 bg-[#315f7a] px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-[#3b718f]">
              <Plus size={14} /> {newLabel}
            </Link>
          </div>
          ) : (
            <>
              <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
                <HeaderIcon size={20} className="text-brand" /> {title}
              </h2>
              <Link to={newPath} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
                <Plus size={14} /> {newLabel}
              </Link>
            </>
          )}
        </div>
      )}

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {stats.map((s) => (
            <StatCard key={s.label} stat={s} isLoading={isLoading} activeFilter={activeStatFilter} onFilterChange={onStatFilterChange} />
          ))}
        </div>

        {statusMessage && (
          <p role="alert" className="rounded-lg border border-border bg-surface-alt px-4 py-3 text-sm text-text-muted">
            {statusMessage}
          </p>
        )}

        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          {showStatusFilters && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2" role="group" aria-label="Customer status filters">
              {(['all', 'Active', 'Inactive'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                  className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
                    statusFilter === status ? 'border-brand bg-brand text-white' : 'border-transparent text-text-muted hover:bg-surface-hover'
                  }`}
                >
                  {status === 'all' ? 'All' : status}
                </button>
              ))}
            </div>
          )}
          <div className="blue-density-toolbar flex flex-wrap items-center gap-3 p-4 border-b border-border">
            <select
              value={perPage}
              onChange={(e) => setPerPage(Number(e.target.value))}
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <div className="blue-density-search relative w-48">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, TPIN, email…"
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text pl-8 pr-3 py-1.5"
              />
            </div>
            <TableExportButtons title={title} getExportData={getExportData} />
            {showStatusFilters && (
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasClearableFilters}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover disabled:opacity-50"
              >
                <X size={14} /> Clear
              </button>
            )}
            <div className="blue-density-date relative ml-auto" ref={dateMenuRef}>
              <button
                type="button"
                onClick={() => setDateMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm text-text-muted hover:bg-surface-hover"
              >
                <CalendarRange size={14} /> {activeRangeLabel}
              </button>
              {dateMenuOpen && (
                <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-border bg-white py-1 shadow-lg dark:bg-gray-900">
                  {RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setDateRangeKey(opt.key)
                        if (opt.key !== 'custom') setDateMenuOpen(false)
                      }}
                      className={`block w-full text-left px-3 py-2 text-sm ${dateRangeKey === opt.key ? 'bg-brand text-white' : 'text-text hover:bg-surface-hover'}`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  {dateRangeKey === 'custom' && (
                    <div className="space-y-2 border-t border-border px-3 py-2">
                      <input
                        type="date"
                        value={customFrom}
                        onChange={(e) => setCustomFrom(e.target.value)}
                        className="w-full rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text"
                      />
                      <input
                        type="date"
                        value={customTo}
                        onChange={(e) => setCustomTo(e.target.value)}
                        className="w-full rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text"
                      />
                      <button type="button" onClick={() => setDateMenuOpen(false)} className="w-full rounded-md bg-brand py-1.5 text-sm text-white hover:bg-brand-hover">
                        Apply
                      </button>
                    </div>
                  )}
                  {dateRangeKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateRangeKey(null)
                        setCustomFrom('')
                        setCustomTo('')
                        setDateMenuOpen(false)
                      }}
                      className="block w-full border-t border-border px-3 py-2 text-left text-sm text-danger hover:bg-surface-hover"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          {/* flex-1 + min-h-0 (not a fixed max-h-[60vh]): lets this scroll area size itself
              to whatever room the flex-stretched Card actually has, rather than a hard-coded
              viewport fraction that leaves dead space in a short list or is arbitrary in a
              tall one. min-h-0 is what lets overflow-auto actually engage inside a flex
              column instead of growing to fit all rows unclipped (the usual nested-flexbox-
              scroll gotcha). */}
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-sm">
            <thead className="sticky top-0 z-10">
              <TheadRow>
                {COLUMNS.map((col) => (
                  <Th key={col.key} sortKey={col.key} sort={sort} onSort={toggleSort}>
                    {col.label}
                  </Th>
                ))}
              </TheadRow>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }, (_, row) => (
                  <tr key={row} aria-hidden="true" className="border-b border-border">
                    {COLUMNS.map((column, columnIndex) => (
                      <td key={column.key} className="px-4 py-3">
                        <span className={`block h-4 animate-pulse rounded bg-surface-hover ${columnIndex === 0 ? 'w-3/4' : 'w-1/2'}`} />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length}>
                    {emptyMessage}
                  </td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length}>
                    No records match your search or filter.
                  </td>
                </tr>
              ) : (
                pageRows.map((r, i) => (
                  // r.name isn't guaranteed unique (backend data can have two
                  // rows with the same display name, e.g. duplicate
                  // "customer5" entries) — index within this read-only,
                  // paginated slice is stable and always unique for the key,
                  // independent of r.id (used below only for the row link).
                  <tr key={i} className="border-b border-border">
                    <td className="px-4 py-3 text-brand">
                      {r.id ? <Link to={ROUTES.customerDetail.replace(':id', String(r.id))} className="hover:underline">{r.name}</Link> : r.name}
                      {r.partyCode && <div className="text-xs text-text-faint">{r.partyCode}</div>}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {r.country}
                      {r.currency && <div className="text-xs text-text-faint">{r.currency}</div>}
                    </td>
                    <td className="px-4 py-3 text-text! tabular-nums">
                      {formatMoney(r.outstandingBalance)} {r.outstandingCurrency || r.currency || 'ZMW'}
                    </td>
                    <td className="px-4 py-3 text-text-muted">{r.tpin}</td>
                    <td className="px-4 py-3 text-text-muted">
                      {r.salesRep}
                      {r.trackingId && <div className="text-xs text-text-faint">{r.trackingId}</div>}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {r.email}
                      <br />
                      {r.phone}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {r.id ? (
                        <Link
                          to={`${ROUTES.customerDetail.replace(':id', String(r.id))}?tab=${r.nature.includes('Vendor') ? 'vendor' : 'customer'}`}
                          className="text-brand hover:underline"
                        >
                          {r.nature}
                        </Link>
                      ) : (
                        r.nature
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <CreatorCell id={r.id} name={r.creatorName} date={r.creationDate} />
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${r.status === 'Active' ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </Card>
      </div>
      <ListPagination page={page} perPage={perPage} total={filteredRows.length} onPageChange={setPage} edgeToEdge />
    </div>
  )
}
