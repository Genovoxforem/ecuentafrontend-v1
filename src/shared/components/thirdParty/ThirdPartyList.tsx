import { useMemo, type ComponentType, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Building2, CircleX, Flag, IdCard, LogIn, Mail, Percent, Phone, Plus, User, UserSquare2 } from 'lucide-react'
import { Card } from '../dashboard/DashboardKit'
import { Avatar } from '../Avatar'
import { DataTable, type DataColumn } from '../table/DataTable'
import { formatMoney, formatUtcDateTimeAmPm } from '../../../utils/format'
import { ROUTES } from '../../../routes'
import { useUserByName } from '../../../features/users/users.queries'
import { useTheme, usesBlueLayout } from '../../../context/ThemeContext'
import { isBannerListPage } from '../layout/PageBanner'
import { matchesPhoneDigits } from './phoneSearch'
import { Tooltip } from '../Tooltip'
import { BannerNote } from '../layout/bannerSlot'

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
  // display via formatUtcDateTimeAmPm (the server stores it in UTC) at render time, and parsed directly for
  // the date-range filter below. Keeping it raw here (not pre-formatted by
  // the caller) is what lets both uses work off the same value.
  creationDate: string
  creatorName: string
  status: 'Active' | 'Inactive'
  /** VAT ID, for the hover card */
  vatNumber?: string
  /** ZRA sync status as the API words it ("Queued for offline sync"), for the hover card */
  zraStatus?: string
}

export interface ThirdPartyStatSpec {
  label: string
  value: string | number
  caption: string
  filterKey?: 'default' | 'other'
  /** tooltip text */
  tip?: string
}

/** One server status tab: the value sent as search_status, its label and its tooltip. */
export interface ThirdPartySegment {
  value: string
  label: string
  tip: string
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
  const filterKey = stat.filterKey
  // The live acws-list cards (societe/list.php, Dec 2026) are text only: label, figure and caption, left-aligned, no icon.
  const card = (
    <Card className={`${compact ? 'blue-compact-card' : '!p-3'} !flex-col !items-start !justify-start`}>
      <div className="min-w-0">
        <p className={`${compact ? 'text-xs leading-3' : 'text-xs'} font-semibold text-text-muted uppercase tracking-wide`}>{stat.label}</p>
        <p className={`${compact ? 'text-lg leading-5' : 'text-xl mt-1'} font-bold text-text!`}>
          {isLoading ? <span className="block h-5 w-20 animate-pulse rounded bg-surface-hover" /> : stat.value}
        </p>
        <p className={`${compact ? 'text-xs leading-3' : 'text-xs mt-0.5'} text-text-faint`}>{stat.caption}</p>
      </div>
    </Card>
  )
  if (!filterKey || !onFilterChange) {
    return (
      <Tooltip content={stat.tip} className="block min-w-0">
        {card}
      </Tooltip>
    )
  }
  const on = activeFilter === filterKey
  return (
    <Tooltip content={on ? `${stat.tip ?? stat.label} (click again to show all)` : stat.tip} className="block min-w-0">
      <button
        type="button"
        aria-pressed={on}
        onClick={() => onFilterChange(on ? null : filterKey)}
        className={`block h-full w-full !min-h-0 !p-0 !m-0 rounded-lg text-left ${on ? 'ring-2 ring-brand ring-offset-2' : ''}`}
      >
        {card}
      </button>
    </Tooltip>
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
function CreatorCell({ name, date }: { name: string; date: string }) {
  const user = useUserByName(name)
  const userId = user?.id
  if (!name && !date) return null
  if (!name) {
    const formattedDate = formatUtcDateTimeAmPm(date)
    if (!formattedDate) return null
    return (
      <div className="whitespace-nowrap text-xs text-text-faint">
        On : {formattedDate}
      </div>
    )
  }
  const when = formatUtcDateTimeAmPm(date)
  // as the live list draws it: the creator's avatar, then the name (a link) with "On : date time" as plain small text on the line below
  return (
    <div className="flex items-center gap-2">
      <Tooltip content={<UserCard name={name} user={user} />}>
        {/* the live avatar is a link to the user's page, like the name beside it */}
        {userId !== undefined ? (
          <Link to={ROUTES.userDetail.replace(':id', String(userId))} aria-label={name}>
            <Avatar name={name} size={26} color="bg-teal-700" className="text-xs" />
          </Link>
        ) : (
          <Avatar name={name} size={26} color="bg-teal-700" className="text-xs" />
        )}
      </Tooltip>
      <div className="min-w-0 leading-snug">
        {userId !== undefined ? (
          <Tooltip content={<UserCard name={name} user={user} />} className="block min-w-0">
            <Link to={ROUTES.userDetail.replace(':id', String(userId))} className="block truncate text-brand hover:underline">
              {name}
            </Link>
          </Tooltip>
        ) : (
          <div className="truncate text-brand">{name}</div>
        )}
        {when && <div className="whitespace-nowrap text-xs text-text-faint">On : {when}</div>}
      </div>
    </div>
  )
}


// ---- Hover cards, laid out like the server's (data-geo tooltips: header with avatar, name and badges, then an icon list) ----
function CardLine({ icon: Icon, children }: { icon: ComponentType<{ size?: number; className?: string }>; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2">
      <Icon size={13} className="shrink-0 text-gray-500" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  )
}

// The server's third-party card also lists "Customer accounting code" (e.g. 411WALKI); societe/fapi/list.php does not send it, so it is not shown.
function ThirdPartyCard({ row }: { row: ThirdPartyRow }) {
  const zraSynced = /^(synced|success|uploaded)/i.test(row.zraStatus ?? '')
  return (
    <div className="w-64 py-0.5">
      <div className="flex items-center gap-2.5 border-b border-gray-200 pb-2">
        <Avatar name={row.name} size={36} color={avatarColor(row)} className="text-sm" />
        <div className="min-w-0">
          <div className="truncate text-sm font-bold">{row.name}</div>
          <div className="mt-0.5 flex items-center gap-1">
            <span className={`rounded-full px-2 py-0.5 text-sm font-semibold ${row.status === 'Active' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-700'}`}>{statusLabel(row.status)}</span>
            {row.zraStatus && !zraSynced && (
              <span aria-label={`ZRA: ${row.zraStatus}`} className="inline-flex items-center rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-700">
                <CircleX size={12} className="animate-pulse" />
              </span>
            )}
          </div>
        </div>
      </div>
      <ul className="mt-2 space-y-1 text-base text-gray-800">
        <CardLine icon={UserSquare2}>
          <u>Third-party</u>
        </CardLine>
        <li className="text-sm font-semibold text-gray-600">{row.nature}</li>
        {row.tpin && <CardLine icon={IdCard}>Tpin: {row.tpin}</CardLine>}
        {row.email && <CardLine icon={Mail}>{row.email}</CardLine>}
        {row.phone && <CardLine icon={Phone}>{row.phone}</CardLine>}
        {(row.countryCode || row.country) && <CardLine icon={Flag}>Country: {row.countryCode || row.country}</CardLine>}
        {row.vatNumber && <CardLine icon={Percent}>VAT ID: {row.vatNumber}</CardLine>}
        {row.zraStatus && <li className="pt-1 text-sm text-gray-500">ZRA: {row.zraStatus}</li>}
      </ul>
    </div>
  )
}

// The server's user card also has "Type: Internal user"; the users list the app reads (core/fapi/users.php) does not say it, so it is not shown.
function UserCard({ name, user }: { name: string; user?: { login: string; email: string; status: 'Enabled' | 'Disabled' } }) {
  return (
    <div className="w-56 py-0.5">
      <div className="border-b border-gray-200 pb-2">
        <div className="text-sm font-bold">{name}</div>
        {user && (
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-sm font-semibold ${user.status === 'Enabled' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-700'}`}>{user.status}</span>
        )}
      </div>
      <ul className="mt-2 space-y-1 text-base text-gray-800">
        <CardLine icon={User}>
          <u>User</u>
        </CardLine>
        {user?.login && <CardLine icon={LogIn}>{user.login}</CardLine>}
        {user && <CardLine icon={Mail}>{user.email}</CardLine>}
      </ul>
    </div>
  )
}

// The server prints status 1 as "Open" (badge-status4, checked 4 Dec 2026 on newecuenta). Status 0 is Dolibarr's standard "Closed";
// no closed third party exists on newecuenta, so that label is not seen there.
const statusLabel = (status: ThirdPartyRow['status']) => (status === 'Active' ? 'Open' : 'Closed')

const AVATAR_COLORS = ['bg-rose-600', 'bg-sky-700', 'bg-emerald-700', 'bg-amber-700', 'bg-violet-600', 'bg-teal-700', 'bg-indigo-600', 'bg-pink-600']
const avatarColor = (row: ThirdPartyRow) => AVATAR_COLORS[Math.abs(row.id ?? row.name.length) % AVATAR_COLORS.length]

// The server's Type cell: a P (prospect) and a C (customer) letter, the one that does not apply dimmed. Other natures (vendor lists) keep their text.
// The live list's Type cell (societe/api/list.php cust_type, read on newecuenta 10 Dec 2026): customers get "P" (dimmed) + "C", vendors a "V"
// badge linking to the vendor card. Both P and C open the customer information card (live: comm/card.php?socid=N, checked 26 Dec 2026).
function TypeCell({ row }: { row: ThirdPartyRow }) {
  const href = row.id ? ROUTES.customerCard.replace(':id', String(row.id)) : null
  const vendorHref = row.id ? `${ROUTES.customerDetail.replace(':id', String(row.id))}?tab=vendor` : null
  const isParty = /customer|prospect/i.test(row.nature)
  const isVendor = /vendor/i.test(row.nature)
  if (!isParty && !isVendor) return <>{row.nature}</>
  const letter = (l: 'P' | 'C' | 'V', label: string, on: boolean) => {
    const to = l === 'V' ? vendorHref : href
    // 24px pills like the live list's 22px ones: a solid background, the letter in the brand blue when the party is of that kind and in muted grey when it is not
    // (both stay readable), and no link underline.
    const cls = `inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold !no-underline ${on ? (l === 'V' ? 'bg-surface-hover text-text ring-1 ring-border' : 'bg-brand/25 text-brand ring-1 ring-brand/50') : 'bg-surface-hover text-text-muted ring-1 ring-border/60'}`
    return (
      <Tooltip content={label}>
        {to ? (
          <Link to={to} aria-label={label} className={cls}>
            {l}
          </Link>
        ) : (
          <span aria-label={label} className={cls}>
            {l}
          </span>
        )}
      </Tooltip>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      {isParty && letter('P', 'Prospect', /prospect/i.test(row.nature))}
      {isParty && letter('C', 'Customer', /customer/i.test(row.nature))}
      {isVendor && letter('V', 'Vendor', true)}
    </span>
  )
}


// The third-party list, laid out like the server's (societe/list.php -> societe/js/thirdparties-list.js on the shared acws-list.js) and built on the shared
// DataTable (browser mode: every row is loaded; search, sort and paging run here): KPI cards (the two country cards filter), then one card with the
// status tabs on the left and "N / page", PDF, CSV on the right, a full-width search with Clear, the table, and the pager inside the card.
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
  emptyMessage,
  activeStatFilter = null,
  onStatFilterChange,
  normalizePhoneSearch = false,
  segments,
  segment = '',
  onSegmentChange,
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
  activeStatFilter?: 'default' | 'other' | null
  onStatFilterChange?: (filter: 'default' | 'other' | null) => void
  normalizePhoneSearch?: boolean
  /** the server page's status tabs (sent to the server as search_status); the page loads the rows for the chosen one */
  segments?: ThirdPartySegment[]
  segment?: string
  onSegmentChange?: (value: string) => void
}) {
  const { theme } = useTheme()
  const location = useLocation()
  const shellBannerActive = isBannerListPage(location.pathname, theme)
  const showBanner = theme === 'blue-metal' && Boolean(bannerImage)
  // Same columns as the server list (societe/js/thirdparties-list.js); only name, country, TPIN and created sort there.
  const columns = useMemo<DataColumn<ThirdPartyRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Third-party name',
        sort: true,
        value: (r) => r.name,
        cell: (r) => (
          <div className="leading-snug">
            <div className="flex items-center gap-2">
              <Tooltip content={<ThirdPartyCard row={r} />}>
                <Avatar name={r.name} size={26} color={avatarColor(r)} className="text-xs" />
              </Tooltip>
              {r.id ? (
                <Tooltip content={<ThirdPartyCard row={r} />}>
                  <Link to={ROUTES.customerDetail.replace(':id', String(r.id))} className="text-brand hover:underline">
                    {r.name}
                  </Link>
                </Tooltip>
              ) : (
                <span className="text-brand">{r.name}</span>
              )}
            </div>
            {/* the live list puts the code on its own line under the name, indented past the avatar */}
            {r.partyCode && <div className="whitespace-nowrap pl-9 text-xs text-text-muted">Code: {r.partyCode}</div>}
          </div>
        ),
      },
      {
        key: 'country',
        header: 'Country',
        sort: true,
        value: (r) => r.country,
        cell: (r) => (
          <span className="flex flex-col items-start">
            {r.country}
            {/* the live list shows the pill on every row, "ZMW" when the third party has no currency of its own (vendor 38, 10 Dec 2026) */}
            <Tooltip content="Currency">
              <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-text-muted">{(r.currency || r.outstandingCurrency || 'ZMW') === 'USD' ? 'USD $' : r.currency || r.outstandingCurrency || 'ZMW'}</span>
            </Tooltip>
          </span>
        ),
      },
      {
        key: 'balance',
        header: 'Balance',
        num: true,
        value: (r) => r.outstandingBalance,
        cell: (r) => (
          <span className="whitespace-nowrap font-semibold">
            <Tooltip content="Outstanding balance (unpaid invoices)">
              {/* the live list prints a US-dollar balance as "$0.00" and every other currency as "0.00 ZMW" (seen on the one USD customer, 26 Dec 2026) */}
              {(r.outstandingCurrency || r.currency) === 'USD' ? `$${formatMoney(r.outstandingBalance)}` : `${formatMoney(r.outstandingBalance)} ${r.outstandingCurrency || r.currency || 'ZMW'}`}
            </Tooltip>
          </span>
        ),
      },
      { key: 'tpin', header: 'Tpin', sort: true, value: (r) => r.tpin, cell: (r) => (r.tpin ? <Tooltip content="Taxpayer identification number (TPIN)">{r.tpin}</Tooltip> : null) },
      {
        key: 'salesRep',
        header: 'Sales Rep',
        value: (r) => r.salesRep,
        cell: (r) => (
          <span className="flex flex-wrap items-baseline gap-x-2 text-text-muted">
            {r.salesRep ? r.salesRep : <span className="text-text-faint">-</span>}
            {r.trackingId && <span className="text-xs text-text-faint">{r.trackingId}</span>}
          </span>
        ),
      },
      {
        key: 'contact',
        header: 'Contact',
        value: (r) => r.email || r.phone,
        cell: (r) => (
          <span className="flex flex-col gap-y-0.5 leading-snug">
            {r.email && (
              <Tooltip content="Email" className="flex items-center gap-1.5">
                <Mail size={13} className="shrink-0 text-text-faint" />
                {r.email}
              </Tooltip>
            )}
            {r.phone && (
              <Tooltip content="Phone" className="flex items-center gap-1.5">
                <Phone size={13} className="shrink-0 text-text-faint" />
                {r.phone}
              </Tooltip>
            )}
          </span>
        ),
      },
      { key: 'type', header: 'Type', value: (r) => r.nature, cell: (r) => <TypeCell row={r} /> },
      { key: 'creation', header: 'Created', sort: true, value: (r) => r.creationDate, cell: (r) => <CreatorCell name={r.creatorName} date={r.creationDate} /> },
      {
        key: 'status',
        header: 'Status',
        value: (r) => statusLabel(r.status),
        cell: (r) => (
          <Tooltip content={r.status === 'Active' ? 'Open: the third party is in activity' : 'Closed: the third party is no longer in activity'}>
            <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${r.status === 'Active' ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{statusLabel(r.status)}</span>
          </Tooltip>
        ),
      },
    ],
    [],
  )

  const exportData = (list: ThirdPartyRow[]) => ({
    headers: columns.map((c) => String(c.header)),
    rows: list.map((r) => [
      r.partyCode ? `${r.name} (${r.partyCode})` : r.name,
      [r.country, r.currency || r.outstandingCurrency].filter(Boolean).join(' '),
      `${formatMoney(r.outstandingBalance)} ${r.outstandingCurrency || r.currency || 'ZMW'}`,
      r.tpin,
      [r.salesRep, r.trackingId].filter(Boolean).join(' '),
      [r.email, r.phone].filter(Boolean).join(' '),
      r.nature,
      [r.creatorName, r.creationDate ? formatUtcDateTimeAmPm(r.creationDate) : ''].filter(Boolean).join(' '),
      statusLabel(r.status),
    ]),
  })

  return (
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      {isLoading && <span className="sr-only" role="status">Loading {title.toLowerCase()} data</span>}
      {shellBannerActive && description && <BannerNote>{description}</BannerNote>}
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
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
                  <HeaderIcon size={20} className="text-brand" /> {title}
                </h2>
                {description && <p className="text-sm text-text-muted">{description}</p>}
              </div>
              <Link to={newPath} className="flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
                <Plus size={14} /> {newLabel}
              </Link>
            </>
          )}
        </div>
      )}

      <div className="flex-1 flex flex-col min-h-0 space-y-4 px-6 py-4">
        <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {stats.map((s) => (
            <StatCard key={s.label} stat={s} isLoading={isLoading} activeFilter={activeStatFilter} onFilterChange={onStatFilterChange} />
          ))}
        </div>

        {statusMessage && (
          <p role="alert" className="rounded-lg border border-border bg-surface-alt px-4 py-3 text-sm text-text-muted">
            {statusMessage}
          </p>
        )}

        <DataTable
          mode="client"
          columns={columns}
          rows={isLoading ? undefined : rows}
          loading={isLoading}
          initialQuery={{ per: PAGE_SIZE_OPTIONS[0], sort: 'creation', dir: 'desc' }}
          perPageOptions={PAGE_SIZE_OPTIONS}
          searchPlaceholder="Search name, TPIN, email…"
          searchMatch={(r, q) => matchesSearch(r, q, normalizePhoneSearch)}
          canClear={Boolean(activeStatFilter || segment)}
          onClear={() => {
            onStatFilterChange?.(null)
            onSegmentChange?.('')
          }}
          emptyTitle={emptyMessage}
          emptyView={emptyMessage && rows.length === 0 ? undefined : <EmptyThirdParties />}
          leading={
            segments && onSegmentChange ? (
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-surface p-1" role="group" aria-label="Status tabs">
                {segments.map((seg) => (
                  <Tooltip key={seg.value || 'all'} content={seg.tip}>
                    <button
                      type="button"
                      aria-pressed={segment === seg.value}
                      onClick={() => onSegmentChange(seg.value)}
                      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${segment === seg.value ? 'bg-brand text-white shadow-sm' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`}
                    >
                      {seg.label}
                    </button>
                  </Tooltip>
                ))}
              </div>
            ) : undefined
          }
          exportTitle={title}
          exportData={exportData}
        />
      </div>
    </div>
  )
}

// The server list's empty state (thirdparties-list.js `empty`): no table and no pager when no row matches.
function EmptyThirdParties(): ReactNode {
  return (
    <div className="px-4 py-10 text-center">
      <Building2 size={30} className="mx-auto text-brand" aria-hidden="true" />
      <p className="mt-2 text-base font-semibold text-text">No third parties</p>
      <p className="mt-1 text-sm text-text-muted">Adjust the filters or create a new third party.</p>
    </div>
  )
}
