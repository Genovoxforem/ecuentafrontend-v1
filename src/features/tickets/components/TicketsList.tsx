import { useMemo, useState, type ComponentType } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ClipboardList,
  CalendarDays,
  PencilLine,
  UserCheck,
  Lock,
  ChevronDown,
  PlayCircle,
  Plus,
  List,
  Mail,
  MailOpen,
  Loader2,
  HelpCircle,
  PauseCircle,
  CheckCircle2,
  XCircle,
  Filter,
  Truck,
  Ticket as TicketIcon,
} from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { Avatar } from '../../../shared/components/Avatar'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { useDateRange } from '../../../shared/components/DateRangeFilter'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { useChangeTicketStatus, useTicketFormOptions, useTicketsList, useTicketStats, type TicketListFilters, type TicketRow } from '../tickets.queries'
import { TicketFiltersDialog } from './TicketFiltersDialog'
import { DEFAULT_TICKET_FILTERS, ticketFilterCount, type TicketFilterFields } from '../ticketFilters'
import { ROUTES } from '../../../routes'

// The classic list's "Show entries" choices (-1 = All).
const PAGE_SIZES = [15, 25, 50, 100, 250, 500, -1]
// The server's sort field of each sortable column (the classic table sorts on Ref, Subject and Creation Date only).
const SORT_FIELDS = ['ticket_ref', 'subject', 'datec'] as const
const HEADERS = ['Ref', 'Author', 'Subject', 'Request Type', 'Third-Party', 'Jobcards', 'Creation Date', 'Close Date', 'Assigned To', 'Status']

// Reference's own status colors, straight from ticket_stats_ajax.php's real
// $statusDefs array — reused per-row here (the list endpoint's own `status`
// field is a pre-rendered <span class="badge..."> with no color attribute,
// but its fk_statut code matches this same map 1:1).
const STATUS_COLOR: Record<number, string> = {
  0: '#6c757d',
  1: '#17a2b8',
  2: '#fd7e14',
  3: '#007bff',
  5: '#ffc107',
  7: '#e83e8c',
  8: '#28a745',
  9: '#dc3545',
}

// Same real $statusDefs array also carries a Font Awesome icon per status —
// mapped to its closest lucide equivalent for the pill row below.
const STATUS_ICON: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  'fa-list': List,
  'fa-envelope': Mail,
  'fa-envelope-open': MailOpen,
  'fa-user-check': UserCheck,
  'fa-spinner': Loader2,
  'fa-question-circle': HelpCircle,
  'fa-pause-circle': PauseCircle,
  'fa-check-circle': CheckCircle2,
  'fa-times-circle': XCircle,
}

// The classic list's quick status menu (its Actions column) — same codes,
// labels and icons; closed (8) and cancelled (9) tickets show a lock instead.
const QUICK_STATUSES: Array<{ code: number; label: string; icon: ComponentType<{ size?: number; className?: string }> }> = [
  { code: 0, label: 'Unread', icon: Mail },
  { code: 1, label: 'Read', icon: MailOpen },
  { code: 2, label: 'Assigned', icon: UserCheck },
  { code: 3, label: 'In Progress', icon: PlayCircle },
  { code: 5, label: 'Waiting for feedback', icon: HelpCircle },
  { code: 7, label: 'On Hold', icon: PauseCircle },
  { code: 8, label: 'Solved/Closed', icon: CheckCircle2 },
  { code: 9, label: 'Cancelled', icon: XCircle },
]

function QuickStatus({ ticket }: { ticket: TicketRow }) {
  const [open, setOpen] = useState(false)
  const change = useChangeTicketStatus()
  if (ticket.statusCode === 8 || ticket.statusCode === 9) {
    return (
      <span title="Closed tickets can't be changed here" className="inline-flex p-1 text-text-faint">
        <Lock size={13} />
      </span>
    )
  }
  const current = QUICK_STATUSES.find((s) => s.code === ticket.statusCode)
  const CurrentIcon = current?.icon ?? List
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button
        type="button"
        title="Change status"
        aria-label={`Change status of ${ticket.ref}`}
        disabled={change.isPending}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-0.5 rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text disabled:opacity-50"
      >
        {change.isPending ? <Loader2 size={14} className="animate-spin" /> : <CurrentIcon size={14} />}
        <ChevronDown size={11} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-52 rounded-lg border border-border bg-surface py-1 text-left shadow-xl">
          {QUICK_STATUSES.map((s) => {
            const isCurrent = s.code === ticket.statusCode
            return (
              <button
                key={s.code}
                type="button"
                disabled={isCurrent}
                onClick={() => {
                  setOpen(false)
                  change.mutate(
                    { trackId: ticket.trackId, status: s.code },
                    { onError: (err) => window.alert(`Could not change status: ${err instanceof Error ? err.message : 'Unknown error'}`) },
                  )
                }}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-xs ${isCurrent ? 'font-semibold text-brand cursor-default' : 'text-text hover:bg-surface-hover'}`}
              >
                <span style={{ color: STATUS_COLOR[s.code] }} className="inline-flex">
                  <s.icon size={13} />
                </span>
                {s.label}
                {isCurrent && <span className="text-text-faint">(current)</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Request Type (c_ticket_type) is an open, admin-configurable dictionary
// with no confirmed JSON API (see TicketCreateForm.tsx's own header
// comment) — so instead of a fixed label→color lookup that breaks the
// moment a new type is added, this derives a stable color from the real
// label text itself, the same "deterministic, not fabricated" approach
// Avatar.tsx already uses for its per-row initials color.
const TYPE_PALETTE = ['#6366f1', '#f59e0b', '#3b82f6', '#ef4444', '#10b981', '#ec4899', '#14b8a6', '#a855f7']
function typeColor(label: string): string {
  let hash = 0
  for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) >>> 0
  return TYPE_PALETTE[hash % TYPE_PALETTE.length]
}

const ticketPath = (t: TicketRow) => ROUTES.ticketDetail.replace(':id', String(t.id))
const dash = <span className="text-text-faint">—</span>
// A link or button inside a row must not also open the ticket (the row's own click).
const own = (e: { stopPropagation: () => void }) => e.stopPropagation()

function Person({ name, userId }: { name: string; userId: string | null }) {
  if (!name) return dash
  const inner = (
    <>
      <Avatar name={name} size={22} color="bg-indigo-500" /> {name}
    </>
  )
  return userId ? (
    <Link to={ROUTES.userDetail.replace(':id', userId)} onClick={own} className="inline-flex items-center gap-2 whitespace-nowrap text-brand hover:underline">
      {inner}
    </Link>
  ) : (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-text-muted">{inner}</span>
  )
}

const COLUMNS: DataColumn<TicketRow>[] = [
  {
    key: 'ref',
    header: 'Ref',
    sort: 'ticket_ref',
    fit: true,
    cell: (t) => (
      <Link to={ticketPath(t)} onClick={own} className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline">
        <TicketIcon size={13} className="shrink-0" /> {t.ref}
      </Link>
    ),
  },
  { key: 'author', header: 'Author', cell: (t) => <Person name={t.author} userId={t.authorUserId} /> },
  { key: 'subject', header: 'Subject', sort: 'subject' },
  {
    key: 'type',
    header: 'Request Type',
    cell: (t) =>
      t.type ? (
        <span style={{ backgroundColor: `${typeColor(t.type)}22`, color: typeColor(t.type) }} className="inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium">
          {t.type}
        </span>
      ) : (
        dash
      ),
  },
  {
    key: 'thirdParty',
    header: 'Third-Party',
    cell: (t) => {
      if (!t.thirdParty) return dash
      const inner = (
        <>
          <Avatar name={t.thirdParty} size={22} color="bg-brand" /> {t.thirdParty}
          {t.thirdPartySubtitle && <span className="text-xs text-text-faint">({t.thirdPartySubtitle})</span>}
        </>
      )
      return t.thirdPartySocid ? (
        <Link to={ROUTES.customerDetail.replace(':id', t.thirdPartySocid)} onClick={own} className="inline-flex items-center gap-2 whitespace-nowrap text-brand hover:underline">
          {inner}
        </Link>
      ) : (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-text-muted">{inner}</span>
      )
    },
  },
  {
    key: 'jobcards',
    header: 'Jobcards',
    // Every linked job card, as the classic list prints them.
    cell: (t) =>
      t.jobcards ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-text-muted">
          <Truck size={12} className="text-text-faint" /> {t.jobcards}
        </span>
      ) : (
        dash
      ),
  },
  { key: 'dateCreate', header: 'Creation Date', sort: 'datec', fit: true },
  { key: 'dateClose', header: 'Close Date', fit: true, cell: (t) => t.dateClose || dash },
  { key: 'assignedTo', header: 'Assigned To', cell: (t) => <Person name={t.assignedTo} userId={t.assignedToUserId} /> },
  {
    key: 'status',
    header: 'Status',
    fit: true,
    cell: (t) => (
      <span style={{ backgroundColor: `${STATUS_COLOR[t.statusCode] ?? '#6c757d'}22`, color: STATUS_COLOR[t.statusCode] ?? '#6c757d' }} className="inline-block rounded px-2 py-0.5 text-xs font-medium">
        {t.status}
      </span>
    ),
  },
  {
    key: 'actions',
    header: 'Actions',
    fit: true,
    cell: (t) => (
      <div className="flex justify-center" onClick={own}>
        <QuickStatus ticket={t} />
      </div>
    ),
  },
]

// The rows come from ticket/fapi/ticket_list.php (every filter is its own parameter, mode=mine for My Tickets, server-side paging and sorting);
// the cards and the per-status pills from ticket/fapi/ticket_stats.php (colors, icons and counts). See tickets.queries.ts.
export function TicketsList({ defaultMine = false, projectId, embedded = false }: { defaultMine?: boolean; projectId?: number; embedded?: boolean }) {
  const navigate = useNavigate()
  // "Open (All)" first, as the classic Ticket / List / My Tickets menu entries open it.
  const [fields, setFields] = useState<TicketFilterFields>(DEFAULT_TICKET_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: PAGE_SIZES[0], q: '', sort: 'datec', dir: 'desc' })
  const dateRange = useDateRange()

  const apply = (next: TicketFilterFields) => {
    setFields(next)
    setQuery((q) => ({ ...q, page: 1 }))
  }
  const clearFilters = () => {
    apply(DEFAULT_TICKET_FILTERS)
    dateRange.clear()
  }

  const { data: stats } = useTicketStats(projectId)
  const { data: options } = useTicketFormOptions()
  const filters: TicketListFilters = {
    ...fields,
    mine: defaultMine,
    dateFrom: dateRange.iso?.from,
    dateTo: dateRange.iso?.to,
    search: query.q.trim(),
    sortField: SORT_FIELDS.find((s) => s === query.sort),
    sortOrder: query.dir,
    projectId,
  }
  const { data, isLoading, isFetching, error, refetch } = useTicketsList(filters, query.page - 1, query.per)
  const count = ticketFilterCount(fields, Boolean(dateRange.iso))
  const pageInfo = useMemo(() => (data ? { page: query.page, filtered: data.filtered, pages: query.per > 0 ? Math.max(1, Math.ceil(data.filtered / query.per)) : 1 } : undefined), [data, query.page, query.per])

  const content = (
    <>
      {/* the classic title row (title + New); where the page banner is shown it takes this row over */}
      {!embedded && (
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold text-text!">
            <TicketIcon size={20} className="text-brand" /> {defaultMine ? 'My Tickets' : 'List of tickets'}
          </h2>
          <Link to={ROUTES.ticketNew} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            <Plus size={15} /> New Ticket
          </Link>
        </div>
      )}
      {embedded && (
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text! underline underline-offset-4 decoration-text-faint/50">
            <TicketIcon size={15} className="text-brand" /> List of tickets
          </h3>
          <Link to={ROUTES.ticketNew} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-hover">
            <Plus size={13} /> New
          </Link>
        </div>
      )}

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(
            [
              { label: 'Total Tickets', value: stats.total, icon: ClipboardList, color: 'bg-blue-500' },
              { label: 'Created Today', value: stats.today, icon: CalendarDays, color: 'bg-emerald-500' },
              { label: 'My Tickets', value: stats.createdByMe, today: stats.createdByMeToday, icon: PencilLine, color: 'bg-amber-500' },
              { label: 'Assigned to Me', value: stats.assignedToMe, today: stats.assignedToMeToday, icon: UserCheck, color: 'bg-violet-500' },
            ] as const
          ).map((s) => (
            <Card key={s.label} className="!p-3 !flex-row items-center justify-between gap-3 !h-auto">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">{s.label}</p>
                <p className="mt-1 text-xl font-bold text-text!">{s.value}</p>
                {'today' in s && <p className="mt-0.5 text-xs text-text-faint">Today: {s.today}</p>}
              </div>
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white ${s.color}`}>
                <s.icon size={20} />
              </span>
            </Card>
          ))}
        </div>
      )}

      {stats && (
        <div className="flex flex-wrap gap-2">
          {stats.byStatus.map((s) => {
            const value = s.code === 'all' ? '-1' : String(s.code)
            const active = fields.status === value
            const Icon = STATUS_ICON[s.icon] ?? List
            return (
              <button
                key={s.code}
                type="button"
                onClick={() => apply({ ...fields, status: value })}
                style={active ? { backgroundColor: s.color, borderColor: s.color } : { borderColor: s.color, color: s.color }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${active ? 'text-white' : 'bg-transparent'}`}
              >
                <Icon size={12} /> {s.label} <span className={`rounded-full px-1.5 ${active ? 'bg-white/25' : 'bg-current/10'}`}>{s.count}</span>
              </button>
            )
          })}
        </div>
      )}

      <DataTable
        mode="server"
        columns={COLUMNS}
        rows={data?.rows}
        query={query}
        onQueryChange={setQuery}
        pageInfo={pageInfo}
        perPageOptions={PAGE_SIZES}
        loading={isLoading}
        loadingText="Loading tickets…"
        fetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        getRowId={(t) => String(t.id)}
        onRowClick={(t) => navigate(ticketPath(t))}
        searchPlaceholder="Search"
        emptyTitle="No tickets found."
        canClear={count > 0}
        onClear={clearFilters}
        filters={
          <button type="button" onClick={() => setShowFilters(true)} className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover">
            <Filter size={13} /> Filter
            {count > 0 && <span className="rounded-full bg-brand px-1.5 text-xs font-bold text-white">{count}</span>}
          </button>
        }
        exportTitle="List of Tickets"
        exportData={(list) => ({
          headers: HEADERS,
          rows: list.map((t) => [t.ref, t.author, t.subject, t.type, t.thirdParty, t.jobcards, t.dateCreate, t.dateClose, t.assignedTo, t.status]),
        })}
      />

      {showFilters && (
        <TicketFiltersDialog
          applied={fields}
          options={options}
          dateRange={dateRange}
          onApply={(next) => {
            apply(next)
            setShowFilters(false)
          }}
          onClear={clearFilters}
          onClose={() => setShowFilters(false)}
        />
      )}
    </>
  )

  if (embedded) return <div className="flex flex-col space-y-4">{content}</div>
  return (
    // -m-6 + flex-1 flex-col: same pattern as the other list pages (OrdersList.tsx).
    <div className="-m-6 flex min-h-0 flex-1 flex-col">
      <BannerNote>Manage and track all your support tickets in one place.</BannerNote>
      <div className="flex min-h-0 flex-1 flex-col space-y-4 px-[16px] py-4">{content}</div>
    </div>
  )
}
