import { useEffect, useMemo, useState, type ComponentType } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ChevronDown, Filter, HelpCircle, List, Loader2, Lock, Mail, MailOpen, PauseCircle, PlayCircle, Plus, Ticket as TicketIcon, UserCheck, XCircle } from 'lucide-react'
import { Avatar } from '../../../shared/components/Avatar'
import { ListKpiCard, ListKpiRow } from '../../../shared/components/ListKpiCard'
import { StatusTabs } from '../../../shared/components/StatusTabs'
import { DataTable, type DataColumn, type DataTableQuery } from '../../../shared/components/table/DataTable'
import { setTicketStatus, useChangeTicketStatus, useTicketFormOptions, useTicketsList, type TicketListFilters, type TicketRow } from '../tickets.queries'
import { ageHours, ageText, countTickets, DEFAULT_SLA, isOpen, isOverdue, isUnreadLate, useAllTickets, useTicketConfig, type TicketSla } from '../ticketOverview.data'
import { TICKET_COLUMN_CHOICES, useTicketPrefs } from '../ticketPrefs'
import { DEFAULT_TICKET_FILTERS, hasTicketFilters, ticketDateRange, type TicketFilterFields } from '../ticketFilters'
import { TicketFilterPanel } from './TicketFilterPanel'
import { TicketTabs } from './TicketTabs'
import { ROUTES } from '../../../routes'

// The live rows-per-page choices, plus "All".
const PAGE_SIZES = [10, 25, 50, 100, 200, -1]
// The server sorts on these three only.
const SORT_FIELDS = ['ticket_ref', 'subject', 'datec'] as const

// The live list's status tabs: the value ticket_list.php takes, and the status codes each one counts.
const SEGMENTS: Array<{ key: string; label: string; codes?: number[] }> = [
  { key: 'openall', label: 'Open', codes: [0, 1, 2, 3, 5, 7] },
  { key: '0', label: 'Unread', codes: [0] },
  { key: '1', label: 'Read', codes: [1] },
  { key: '2', label: 'Assigned', codes: [2] },
  { key: '3', label: 'In progress', codes: [3] },
  { key: '5', label: 'Waiting requester', codes: [5] },
  { key: '7', label: 'On hold', codes: [7] },
  { key: 'closeall', label: 'Closed', codes: [8, 9] },
  { key: '-1', label: 'All' },
]

const STATUS_COLOR: Record<number, string> = { 0: '#6c757d', 1: '#17a2b8', 2: '#fd7e14', 3: '#007bff', 5: '#ffc107', 7: '#e83e8c', 8: '#28a745', 9: '#dc3545' }

// The quick status menu — closed (8) and cancelled (9) tickets show a lock instead (status.php refuses them).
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
  const CurrentIcon = QUICK_STATUSES.find((s) => s.code === ticket.statusCode)?.icon ?? List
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
                  change.mutate({ trackId: ticket.trackId, status: s.code }, { onError: (err) => window.alert(`Could not change status: ${err instanceof Error ? err.message : 'Unknown error'}`) })
                }}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-xs ${isCurrent ? 'cursor-default font-semibold text-brand' : 'text-text hover:bg-surface-hover'}`}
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

// Every column the API sends a value for, under its live heading; which ones show comes from the Settings tab.
function ticketColumns(sla: TicketSla): Record<string, DataColumn<TicketRow>> {
  return {
    ref: {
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
    subject: { key: 'subject', header: 'Subject', sort: 'subject' },
    type: { key: 'type', header: 'Type', cell: (t) => t.type || dash },
    thirdparty: {
      key: 'thirdparty',
      header: 'Third party',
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
    author: { key: 'author', header: 'Author', cell: (t) => <Person name={t.author} userId={t.authorUserId} /> },
    assigned: { key: 'assigned', header: 'Assigned to', cell: (t) => <Person name={t.assignedTo} userId={t.assignedToUserId} /> },
    datec: { key: 'datec', header: 'Created', sort: 'datec', fit: true, cell: (t) => t.dateCreate || dash },
    date_close: { key: 'date_close', header: 'Closed on', fit: true, cell: (t) => t.dateClose || dash },
    age: {
      key: 'age',
      header: 'Age / SLA',
      fit: true,
      cell: (t) => {
        if (!isOpen(t)) return dash
        const late = isOverdue(t, sla) ? 'Overdue' : isUnreadLate(t, sla) ? 'Unread late' : ''
        return (
          <span className="whitespace-nowrap tabular-nums">
            {ageText(ageHours(t))}
            {late && <span className="ml-1.5 rounded bg-danger-bg px-1.5 py-0.5 text-xs font-medium text-danger-fg">{late}</span>}
          </span>
        )
      },
    },
    jobcards: { key: 'jobcards', header: 'Jobcards', cell: (t) => t.jobcards || dash },
    status: {
      key: 'status',
      header: 'Status',
      fit: true,
      cell: (t) => (
        <span style={{ backgroundColor: `${STATUS_COLOR[t.statusCode] ?? '#6c757d'}22`, color: STATUS_COLOR[t.statusCode] ?? '#6c757d' }} className="inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium">
          {t.status}
        </span>
      ),
    },
  }
}

const exportValue: Record<string, (t: TicketRow) => string> = {
  ref: (t) => t.ref,
  subject: (t) => t.subject,
  type: (t) => t.type,
  thirdparty: (t) => t.thirdParty,
  author: (t) => t.author,
  assigned: (t) => t.assignedTo,
  datec: (t) => t.dateCreate,
  date_close: (t) => t.dateClose,
  age: (t) => (isOpen(t) ? ageText(ageHours(t)) : ''),
  jobcards: (t) => t.jobcards,
  status: (t) => t.status,
}

// The live bulk bar. Status changes go through status.php, one ticket at a time; assign, reopen and delete have no API.
function SelectionBar({ selected, onClear }: { selected: TicketRow[]; onClear: () => void }) {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)

  async function run(status: number) {
    setBusy(true)
    const failed: string[] = []
    for (const t of selected) {
      try {
        await setTicketStatus(t.trackId, status)
      } catch (e) {
        failed.push(`${t.ref}: ${e instanceof Error ? e.message : 'Unknown error'}`)
      }
    }
    setBusy(false)
    await queryClient.invalidateQueries({ queryKey: ['tickets'] })
    onClear()
    if (failed.length) window.alert(`${selected.length - failed.length} done, ${failed.length} failed\n${failed.join('\n')}`)
  }

  const btn = 'rounded-md border border-border bg-surface px-3 py-1 text-sm font-medium text-text hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <div role="toolbar" aria-label="Selected tickets" className="flex flex-wrap items-center gap-2 rounded-lg border border-brand/40 bg-brand/5 px-3 py-2 text-sm">
      <b className="text-text">{selected.length}</b> selected
      <button type="button" className={btn} disabled={busy} onClick={() => run(1)}>
        Mark read
      </button>
      <button type="button" className={btn} disabled title="Not available yet: the ticket API cannot assign">
        Assign…
      </button>
      <select
        aria-label="Set status"
        value=""
        disabled={busy}
        onChange={(e) => e.target.value !== '' && run(Number(e.target.value))}
        className="rounded-md border border-input-border bg-input-bg px-2 py-1 text-sm text-text"
      >
        <option value="">Set status…</option>
        {QUICK_STATUSES.filter((s) => s.code < 8).map((s) => (
          <option key={s.code} value={s.code}>
            {s.label}
          </option>
        ))}
      </select>
      <button type="button" className={btn} disabled={busy} onClick={() => window.confirm(`Close ${selected.length} ticket(s) as solved?`) && run(8)}>
        Close
      </button>
      <button type="button" className={btn} disabled title="Not available yet: the ticket API cannot reopen">
        Reopen
      </button>
      <button type="button" className={btn} disabled title="Not available yet: the ticket API cannot delete">
        Delete
      </button>
      <button type="button" className={btn} onClick={onClear}>
        Clear selection
      </button>
      {busy && <Loader2 size={14} className="animate-spin text-brand" />}
    </div>
  )
}

export type TicketListView = 'list' | 'mine' | 'all'

// The live Open tickets / My tickets / All tickets tabs. Rows come from ticket/fapi/ticket_list.php (server paging and sorting); the cards, the tab
// counts and the export from every row that matches the same filters (ticketOverview.data.ts).
export function TicketsList({ view = 'list', projectId, embedded = false }: { view?: TicketListView; projectId?: number; embedded?: boolean }) {
  const navigate = useNavigate()
  const { search: urlQuery } = useLocation()
  const fromUrl = new URLSearchParams(embedded ? '' : urlQuery)
  const { prefs, save } = useTicketPrefs()
  const [status, setStatus] = useState(fromUrl.get('status') ?? (view === 'all' ? '-1' : 'openall'))
  const [fields, setFields] = useState<TicketFilterFields>({ ...DEFAULT_TICKET_FILTERS, assignedToUserId: fromUrl.get('assigned') ?? '' })
  const [showFilters, setShowFilters] = useState(Boolean(fromUrl.get('assigned')))
  const [query, setQuery] = useState<DataTableQuery>({ page: 1, per: prefs.limit, q: fromUrl.get('search') ?? '', sort: 'datec', dir: 'desc' })
  const [selection, setSelection] = useState<Map<string, TicketRow>>(new Map())
  // wait for the typing to stop before the server is asked again
  const [applied, setApplied] = useState(fields)
  useEffect(() => {
    const t = setTimeout(() => setApplied(fields), 300)
    return () => clearTimeout(t)
  }, [fields])

  const { data: options } = useTicketFormOptions()
  const sla = useTicketConfig().data?.sla ?? DEFAULT_SLA
  const scope = {
    ref: applied.ref,
    subject: applied.subject,
    typeCode: applied.typeCode,
    societe: applied.societe,
    createdByUserId: applied.createdByUserId,
    assignedToUserId: applied.assignedToUserId,
    ...ticketDateRange(applied),
    mine: view === 'mine',
    search: query.q.trim(),
    projectId,
  }
  const filters: TicketListFilters = { ...scope, status, sortField: SORT_FIELDS.find((s) => s === query.sort), sortOrder: query.dir }
  const refetchMs = prefs.refresh * 1000
  const { data, isLoading, isFetching, error, refetch } = useTicketsList(filters, query.page - 1, query.per, refetchMs)
  const all = useAllTickets(scope, refetchMs)

  const counts = all.data ? countTickets(all.data, sla) : null
  const codes = SEGMENTS.find((s) => s.key === status)?.codes
  const viewRows = (all.data ?? []).filter((t) => !codes || codes.includes(t.statusCode))
  // live: every tab shows its count on "All", otherwise only the open tab does
  const tabs = SEGMENTS.map((s) => {
    const n = counts && (status === '-1' || status === s.key) ? (s.codes ? s.codes.reduce((sum, c) => sum + (counts.byStatus[c] ?? 0), 0) : counts.total) : null
    return { key: s.key, label: n === null ? s.label : `${s.label} (${n})` }
  })
  const figure = (n: number | undefined) => (n === undefined ? '…' : String(n))

  const pageInfo = useMemo(() => (data ? { page: query.page, filtered: data.filtered, pages: query.per > 0 ? Math.max(1, Math.ceil(data.filtered / query.per)) : 1 } : undefined), [data, query.page, query.per])
  const firstPage = () => setQuery((q) => ({ ...q, page: 1 }))
  const pickStatus = (next: string) => {
    setStatus(next)
    setSelection(new Map())
    firstPage()
  }

  const shownKeys = TICKET_COLUMN_CHOICES.filter((c) => c.ready && prefs.cols.includes(c.key)).map((c) => c.key)
  const byKey = ticketColumns(sla)
  const pageRows = data?.rows ?? []
  const allTicked = pageRows.length > 0 && pageRows.every((t) => selection.has(t.trackId))
  const toggle = (rows: TicketRow[], on: boolean) =>
    setSelection((current) => {
      const next = new Map(current)
      for (const t of rows) {
        if (on) next.set(t.trackId, t)
        else next.delete(t.trackId)
      }
      return next
    })
  const columns: DataColumn<TicketRow>[] = [
    {
      key: 'pick',
      header: <input type="checkbox" aria-label="Select all" checked={allTicked} onChange={(e) => toggle(pageRows, e.target.checked)} />,
      fit: true,
      cell: (t) => (
        <span onClick={own} className="inline-flex">
          <input type="checkbox" aria-label={`Select ${t.ref}`} checked={selection.has(t.trackId)} onChange={(e) => toggle([t], e.target.checked)} />
        </span>
      ),
    },
    ...shownKeys.map((k) => byKey[k]),
    {
      key: 'actions',
      header: '',
      fit: true,
      cell: (t) => (
        <div className="flex items-center justify-end gap-2" onClick={own}>
          <Link to={ticketPath(t)} className="rounded-md border border-border px-2 py-0.5 text-xs font-medium text-text hover:bg-surface-hover">
            View
          </Link>
          <QuickStatus ticket={t} />
        </div>
      ),
    },
  ]

  const newTicket = (
    <Link to={ROUTES.ticketNew} className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-brand px-3 py-1.5 text-sm font-medium !text-white hover:bg-brand-hover">
      <Plus size={14} /> New ticket
    </Link>
  )

  const content = (
    <>
      {!embedded && <TicketTabs view={view} />}
      {embedded && (
        <h3 className="flex items-center gap-2 text-sm font-semibold text-text! underline decoration-text-faint/50 underline-offset-4">
          <TicketIcon size={15} className="text-brand" /> List of tickets
        </h3>
      )}

      <ListKpiRow count={5}>
        <ListKpiCard label="Tickets" value={figure(data?.filtered)} caption="in this view" />
        <ListKpiCard label="Open" value={figure(counts?.open)} caption={`${counts?.unread ?? 0} unread`} />
        <ListKpiCard label="Overdue (SLA)" value={figure(counts?.overdue)} caption={`open > ${sla.hours} h`} tone={counts?.overdue ? 'warn' : 'ok'} />
        <ListKpiCard label="Unassigned" value={figure(counts?.unassigned)} caption="open, nobody assigned" tone={counts?.unassigned ? 'warn' : 'ok'} />
        <ListKpiCard label="Closed" value={figure(counts ? counts.solved + counts.abandoned : undefined)} caption={`${counts?.solved ?? 0} solved · ${counts?.abandoned ?? 0} abandoned`} tone="ok" />
      </ListKpiRow>

      {showFilters && (
        <TicketFilterPanel
          value={fields}
          options={options}
          onChange={(key, next) => {
            setFields((f) => ({ ...f, [key]: next }))
            firstPage()
          }}
        />
      )}

      {selection.size > 0 && <SelectionBar selected={[...selection.values()]} onClear={() => setSelection(new Map())} />}

      <DataTable
        mode="server"
        columns={columns}
        rows={data?.rows}
        query={query}
        onQueryChange={(next) => {
          // the chosen page size is the one the Settings tab keeps
          if (next.per !== query.per && next.per > 0) save({ ...prefs, limit: next.per })
          setQuery(next)
        }}
        pageInfo={pageInfo}
        perPageOptions={PAGE_SIZES}
        loading={isLoading}
        loadingText="Loading tickets…"
        fetching={isFetching}
        error={error ?? all.error}
        onRetry={() => {
          refetch()
          all.refetch()
        }}
        getRowId={(t) => String(t.id)}
        onRowClick={(t) => navigate(ticketPath(t))}
        rowClassName={(t) => `${isOverdue(t, sla) || isUnreadLate(t, sla) ? 'bg-danger-bg/30' : ''} ${prefs.compact ? '[&>td]:!py-1' : ''}`}
        searchPlaceholder="Search ref, track id, subject, message, customer, email…"
        emptyView={
          <div className="px-4 py-10 text-center">
            <TicketIcon size={28} className="mx-auto text-text-faint" />
            <p className="mt-2 font-semibold text-text">No ticket matches</p>
            <p className="text-sm text-text-muted">
              Change the filters or{' '}
              <Link to={ROUTES.ticketNew} className="text-brand hover:underline">
                create a ticket
              </Link>
              .
            </p>
          </div>
        }
        canClear={hasTicketFilters(fields)}
        onClear={() => {
          setFields(DEFAULT_TICKET_FILTERS)
          firstPage()
        }}
        leading={<StatusTabs tabs={tabs} value={status} onChange={pickStatus} />}
        filters={
          <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)} className="flex items-center gap-1.5 rounded-md border border-input-border bg-input-bg px-3 py-1.5 text-sm font-medium text-text-muted hover:bg-surface-hover">
            <Filter size={13} /> Filters
          </button>
        }
        actions={newTicket}
        exportTitle="List of Tickets"
        // every matching row, not only the page on screen (as the live CSV)
        exportData={() => ({ headers: shownKeys.map((k) => String(byKey[k].header)), rows: viewRows.map((t) => shownKeys.map((k) => exportValue[k](t))) })}
      />
    </>
  )

  if (embedded) return <div className="flex flex-col space-y-4">{content}</div>
  return (
    // -m-6 + flex-1 flex-col: same pattern as the other list pages (OrdersList.tsx).
    <div className="-m-6 flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col space-y-4 px-[16px] py-4">{content}</div>
    </div>
  )
}
