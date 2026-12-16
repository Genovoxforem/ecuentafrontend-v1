import { useMemo, useState, type ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { Plus, List, LayoutGrid, Briefcase, Mail, Phone, Clock, Users, Crown, UserCheck, UserCog, User, Utensils, ShoppingCart, CalendarCheck, Search, Eye, Pencil, X } from 'lucide-react'
import { ROUTES } from '../../../routes'
import { Card, ICON_STYLES, type IconColor } from '../../../shared/components/dashboard/DashboardKit'
import { ListPagination } from '../../../shared/components/ListPagination'
import { TableExportButtons } from '../../../shared/components/TableExportButtons'
import { Avatar } from '../../../shared/components/Avatar'
import { BannerNote, InBanner } from '../../../shared/components/layout/bannerSlot'
import { Th, TheadRow, useSortableRows } from '../../../shared/components/table/SortableTh'
import { useUserMobiles, useUserWizardOptions, type UserRow, type UsersSummary } from '../users.queries'

type SortKey = 'login' | 'name' | 'employee' | 'email' | 'gender' | 'designation' | 'lastLogin' | 'status' | 'type'

// The classic list (userprofile/list.php, users-list.js) sorts on Login, Name, Email and Last login only.
const COLUMNS: { label: string; key?: SortKey }[] = [
  { label: 'Login', key: 'login' },
  { label: 'Name', key: 'name' },
  { label: 'Employee' },
  { label: 'Phone' },
  { label: 'Email', key: 'email' },
  { label: 'Gender' },
  { label: 'Designation' },
  { label: 'Last Login', key: 'lastLogin' },
  { label: 'Status' },
  { label: 'Type' },
]
const COLUMN_LABELS = COLUMNS.map((c) => c.label)
const PAGE_SIZE_OPTIONS = [15, 25, 50, 100, 250]

type View = 'list' | 'kanban'
const VIEW_KEY = 'users-dashboard-view'
const VIEWS: { value: View; label: string; icon: ComponentType<{ size?: number }> }[] = [
  { value: 'list', label: 'List', icon: List },
  { value: 'kanban', label: 'Kanban', icon: LayoutGrid },
]

function sortValue(u: UserRow, key: SortKey): string | number {
  switch (key) {
    case 'login':
      return u.login
    case 'name':
      return u.name
    case 'employee':
      return u.employee ? 1 : 0
    case 'email':
      return u.email
    case 'gender':
      return u.gender
    case 'designation':
      return u.designation
    case 'lastLogin':
      return u.lastLoginRaw ?? ''
    case 'status':
      return u.status
    case 'type':
      return u.isSuperAdmin ? 2 : u.isAdmin ? 1 : 0
  }
}

type FilterValue = 'All' | 'Enabled' | 'Disabled' | 'Admins' | 'SuperAdmins'
const FILTER_OPTIONS: { value: FilterValue; label: string }[] = [
  { value: 'All', label: 'All' },
  { value: 'Enabled', label: 'Enabled' },
  { value: 'Disabled', label: 'Disabled' },
  { value: 'Admins', label: 'Admins' },
  { value: 'SuperAdmins', label: 'Super admins' },
]

function matchesFilter(user: UserRow, filter: FilterValue) {
  switch (filter) {
    case 'All':
      return true
    case 'Enabled':
      return user.status === 'Enabled'
    case 'Disabled':
      return user.status === 'Disabled'
    case 'Admins':
      return user.isAdmin
    case 'SuperAdmins':
      return user.isSuperAdmin
  }
}

// Deterministic (hash of login, not random) so the same user always gets the
// same color across renders/reloads, cycling through a fixed palette rather
// than every avatar being the same flat teal.
const AVATAR_COLORS = ['bg-purple-500', 'bg-teal-500', 'bg-rose-500', 'bg-blue-500', 'bg-amber-500', 'bg-emerald-500', 'bg-indigo-500', 'bg-pink-500']
function avatarColorFor(login: string) {
  let hash = 0
  for (let i = 0; i < login.length; i++) hash = (hash * 31 + login.charCodeAt(i)) | 0
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

function matchesSearch(user: UserRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [user.login, user.name, user.email, user.phone, user.designation].some((field) => field.toLowerCase().includes(q))
}

function StatCard({ label, value, caption, icon: Icon, color, highlighted }: { label: string; value: string | number; caption: string; icon: ComponentType<{ size?: number }>; color: IconColor; highlighted?: boolean }) {
  return (
    <Card className={`blue-compact-card !flex-row items-center justify-between gap-2 !p-2 ${highlighted ? 'border-success/40 bg-success/5' : ''}`}>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-text-muted uppercase tracking-wide">{label}</p>
        <p className={`text-lg font-bold mt-1 truncate ${highlighted ? 'text-success' : 'text-text!'}`}>{value}</p>
        <p className="text-xs text-text-faint mt-0.5 truncate">{caption}</p>
      </div>
      <span className={`shrink-0 w-8 h-8 rounded-md flex items-center justify-center ${ICON_STYLES[color]}`}>
        <Icon size={16} />
      </span>
    </Card>
  )
}

// The Type column of the classic list: a crown for the super admin, an admin icon for the other admins, a plain person for a standard user, and the POS (cart)
// or KOT (fork and knife) badge after it when the account has that role.
function TypeIcons({ u }: { u: UserRow }) {
  return (
    <div className="flex items-center gap-1.5">
      {u.isSuperAdmin ? (
        <span title="Super Admin" className="text-danger">
          <Crown size={16} />
        </span>
      ) : u.isAdmin ? (
        <span title="Admin" className="text-warning">
          <UserCog size={16} />
        </span>
      ) : (
        <span title="Standard user" className="text-text-muted">
          <User size={16} />
        </span>
      )}
      {u.posRole === 'pos' && (
        <span title="POS user" className="text-success">
          <ShoppingCart size={16} />
        </span>
      )}
      {u.posRole === 'kot' && (
        <span title="KOT user" className="text-info">
          <Utensils size={16} />
        </span>
      )}
    </div>
  )
}

const viewPath = (u: UserRow) => ROUTES.userDetail.replace(':id', String(u.id))

function StatusBadge({ status }: { status: UserRow['status'] }) {
  return <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${status === 'Enabled' ? 'bg-success-bg text-success-fg' : 'bg-neutral-bg text-neutral-fg'}`}>{status}</span>
}

const ACTION_CLS = 'p-1.5 rounded-md text-text-faint hover:bg-surface-hover hover:text-text'

// View and, for those who may change users, Edit (the classic eye and pencil).
function RowActions({ u, canEdit }: { u: UserRow; canEdit: boolean }) {
  return (
    <span className="flex items-center gap-1">
      <Link to={viewPath(u)} title="View" aria-label={`View ${u.login}`} className={ACTION_CLS}>
        <Eye size={15} />
      </Link>
      {canEdit && (
        <Link to={ROUTES.userEdit.replace(':id', String(u.id))} title="Edit" aria-label={`Edit ${u.login}`} className={ACTION_CLS}>
          <Pencil size={15} />
        </Link>
      )}
    </span>
  )
}

// One card of the classic Kanban view (userprofile/js/users-list.js): the same rows as the list, one card each.
function KanbanCard({ u, mobile, canEdit }: { u: UserRow; mobile: string; canEdit: boolean }) {
  return (
    <article aria-label={u.name || u.login} className="flex flex-col rounded-lg border border-border bg-surface-alt p-3">
      <div className="flex items-center gap-3">
        <Avatar name={u.name || u.login} color={avatarColorFor(u.login)} size={40} className="text-sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text!" title={u.name}>{u.name}</p>
          <p className="flex items-center gap-1 text-xs text-text-muted">
            <User size={12} /> {u.login}
          </p>
        </div>
      </div>
      <ul className="mt-3 space-y-1.5 text-xs text-text-muted">
        <li className="flex items-center gap-2">
          <Briefcase size={12} className="shrink-0" /> <span className="truncate capitalize">{u.designation}</span>
        </li>
        <li className="flex items-center gap-2">
          <Mail size={12} className="shrink-0" />
          {u.email ? <a href={`mailto:${u.email}`} className="truncate text-brand hover:underline">{u.email}</a> : <span>—</span>}
        </li>
        <li className="flex items-center gap-2">
          <Phone size={12} className="shrink-0" />
          {mobile ? <a href={`tel:${mobile.replace(/[^0-9+]/g, '')}`} className="truncate text-brand hover:underline">{mobile}</a> : <span>—</span>}
        </li>
        <li className="flex items-center gap-2">
          <Clock size={12} className="shrink-0" /> <span>{u.lastLogin}</span>
        </li>
      </ul>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2">
        <span className="flex items-center gap-2">
          <TypeIcons u={u} />
          <StatusBadge status={u.status} />
        </span>
        <RowActions u={u} canEdit={canEdit} />
      </div>
    </article>
  )
}

export function UsersOverview({ summary }: { summary: UsersSummary }) {
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(15)
  const [search, setSearch] = useState('')

  const [filterValue, setFilterValue] = useState<FilterValue>('All')
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'kanban' ? 'kanban' : 'list'))

  // The API answers by last name A to Z; the classic list opens the other way round (Z to A).
  const filteredUsers = useMemo(
    () => summary.users.filter((u) => matchesSearch(u, search) && matchesFilter(u, filterValue)).reverse(),
    [summary.users, search, filterValue],
  )
  const { sorted: sortedUsers, sort, toggleSort } = useSortableRows<UserRow, SortKey>(filteredUsers, sortValue)
  const pageUsers = sortedUsers.slice((page - 1) * perPage, page * perPage)
  // The classic Phone column is the user's mobile; the list read has only the office phone (the classic "Tpin/Aadhar"), so the cards are read.
  const { mobiles, loadMobiles } = useUserMobiles(pageUsers.map((u) => u.id))
  const canEdit = useUserWizardOptions().data?.canCreate ?? false

  function handleSearchChange(value: string) {
    setSearch(value)
    setPage(1)
  }

  function handlePerPageChange(value: number) {
    setPerPage(value)
    setPage(1)
  }

  function handleFilterChange(value: FilterValue) {
    setFilterValue(value)
    setPage(1)
  }

  function handleViewChange(value: View) {
    setView(value)
    localStorage.setItem(VIEW_KEY, value)
  }

  const emptyText = summary.users.length === 0 ? 'No users found.' : filteredUsers.length > 0 ? '' : search ? `No users match "${search}".` : 'No users match the selected filters.'

  async function getExportData() {
    const all = await loadMobiles(sortedUsers.map((u) => u.id))
    const rows = sortedUsers.map((u) => [
      u.login,
      u.name,
      u.employee ? 'Yes' : 'No',
      all.get(u.id) ?? '',
      u.email,
      u.gender,
      u.designation,
      u.lastLogin,
      u.status,
      u.isSuperAdmin ? 'Super Admin' : u.isAdmin ? 'Admin' : 'Standard',
    ])
    return { headers: COLUMN_LABELS, rows }
  }

  return (
    // -m-6 + flex-1 flex-col: same pattern as ThirdPartyList.tsx / StickyFormShell.tsx.
    <div className="-m-6 flex-1 flex flex-col min-h-0">
      <InBanner>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link to={ROUTES.usersDashboard} className="flex items-center gap-1.5 rounded-md border border-border px-3 py-1 text-xs font-semibold text-text-muted hover:text-brand">
            <List size={14} /> Users list
          </Link>
          <Link to={ROUTES.userCreate} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1 text-xs font-semibold text-white hover:opacity-90">
            <Plus size={14} /> Create user
          </Link>
        </div>
      </InBanner>
      <BannerNote>User accounts, roles and sign-in activity for this entity.</BannerNote>

      <div className="flex-1 flex flex-col min-h-0 space-y-3 px-6 py-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          <StatCard label="Total users" value={summary.totalUsers} caption="All user records" icon={Users} color="blue" />
          <StatCard
            label="Admins"
            value={summary.admins}
            caption={summary.posUsers === undefined || summary.kotUsers === undefined ? 'Admin users' : `POS: ${summary.posUsers} · KOT: ${summary.kotUsers}`}
            icon={Crown}
            color="indigo"
          />
          <StatCard label="Super admin" value={summary.superAdmins} caption="Top-level admins" icon={Crown} color="amber" />
          <StatCard label="Active users" value={summary.activeUsers} caption="Enabled accounts" icon={UserCheck} color="green" highlighted />
          <StatCard label="Today login" value={summary.todayLoginUsers} caption="Logged in today" icon={CalendarCheck} color="cyan" />
        </div>

        <Card className="!p-0 overflow-hidden flex-1 min-h-0">
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-border">
            <div className="flex items-center gap-1 rounded-lg bg-surface p-1" role="tablist">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={filterValue === opt.value}
                  onClick={() => handleFilterChange(opt.value)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium ${filterValue === opt.value ? 'bg-brand/10 text-brand shadow-sm' : 'text-text-muted hover:text-text!'}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <select
              value={perPage}
              onChange={(e) => handlePerPageChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="text-sm rounded-md border border-input-border bg-input-bg text-text px-2 py-1.5"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>
            <div className="relative min-w-64 flex-1 max-w-xl">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search login, name, email, phone..."
                className="w-full text-sm rounded-md border border-input-border bg-input-bg text-text !pl-9 pr-3 py-1.5"
              />
            </div>
            <button
              type="button"
              title="Clear all filters"
              onClick={() => {
                handleSearchChange('')
                handleFilterChange('All')
              }}
              className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover"
            >
              <X size={14} /> Clear
            </button>
            <div className="flex items-center gap-1 rounded-lg bg-surface p-1" role="group" aria-label="View">
              {VIEWS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => handleViewChange(value)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${view === value ? 'bg-brand text-white shadow-sm' : 'text-text-muted hover:text-text!'}`}
                >
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>
            <TableExportButtons title="List Of Users" getExportData={getExportData} formats={['csv']} />
          </div>
          <div className="flex-1 min-h-0 overflow-auto">
            {view === 'kanban' ? (
              emptyText ? (
                <p className="px-4 py-4 text-sm italic text-text-faint">{emptyText}</p>
              ) : (
                <div data-no-stat-shrink className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {pageUsers.map((u) => (
                    <KanbanCard key={u.id} u={u} mobile={mobiles.get(u.id) ?? ''} canEdit={canEdit} />
                  ))}
                </div>
              )
            ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <TheadRow>
                  {COLUMNS.map((col) => (
                    <Th key={col.label} sortKey={col.key} sort={sort} onSort={toggleSort}>
                      {col.label}
                    </Th>
                  ))}
                  <Th align="right">
                    {/* the classic header of this column is blank */}
                    <span className="sr-only">Actions</span>
                  </Th>
                </TheadRow>
              </thead>
              <tbody>
                {emptyText ? (
                  <tr>
                    <td className="px-4 py-4 text-text-faint italic" colSpan={COLUMN_LABELS.length + 1}>
                      {emptyText}
                    </td>
                  </tr>
                ) : (
                  pageUsers.map((u) => (
                    <tr key={u.id} className="border-b border-border hover:bg-surface-hover/60">
                      <td className="px-4 py-3">
                        <Link to={viewPath(u)} className="flex items-center gap-2">
                          <Avatar name={u.name || u.login} color={avatarColorFor(u.login)} size={28} className="text-xs" />
                          <span className="text-brand hover:underline capitalize">{u.login}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-text!">{u.name}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${u.employee ? 'bg-info-bg text-info-fg' : 'bg-neutral-bg text-neutral-fg'}`}>
                          {u.employee ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{mobiles.get(u.id) || '—'}</td>
                      <td className="px-4 py-3 text-brand capitalize">{u.email}</td>
                      <td className="px-4 py-3 text-text-muted">{u.gender}</td>
                      <td className="px-4 py-3 text-text-muted capitalize">{u.designation}</td>
                      <td className="px-4 py-3 text-text-muted whitespace-nowrap">{u.lastLogin || '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="px-4 py-3">
                        <TypeIcons u={u} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end">
                          <RowActions u={u} canEdit={canEdit} />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            )}
          </div>
        </Card>
      </div>
      <ListPagination page={page} perPage={perPage} total={filteredUsers.length} onPageChange={setPage} edgeToEdge />
    </div>
  )
}
