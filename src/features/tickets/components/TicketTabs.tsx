import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ROUTES } from '../../../routes'

export type TicketView = 'dashboard' | 'list' | 'mine' | 'all' | 'create' | 'stats' | 'settings'

// The live app's tab row (ticket/app.php) and the line it prints under "Tickets" on each tab.
const TABS: Array<{ view: TicketView; label: string; to: string; note: string }> = [
  { view: 'dashboard', label: 'Dashboard', to: `${ROUTES.ticketDesk}?view=dashboard`, note: 'Helpdesk overview — open work, SLA and workload.' },
  { view: 'list', label: 'Open tickets', to: ROUTES.ticketList, note: 'Open tickets (not closed).' },
  { view: 'mine', label: 'My tickets', to: ROUTES.ticketMyAssigned, note: 'Open tickets assigned to or created by me.' },
  { view: 'all', label: 'All tickets', to: ROUTES.ticketAll, note: 'Every ticket, any status.' },
  { view: 'create', label: '+ New ticket', to: ROUTES.ticketNew, note: 'Create a new ticket.' },
  { view: 'stats', label: 'Statistics', to: ROUTES.ticketStatistics, note: 'Ticket statistics by month, year, status and team.' },
  { view: 'settings', label: 'Settings', to: ROUTES.ticketSettings, note: 'Display preferences and module setup.' },
]

export function TicketTabs({ view }: { view: TicketView }) {
  const navigate = useNavigate()
  const [find, setFind] = useState('')

  // as the live quick box: a number opens that ticket, anything else searches all tickets
  function submit(e: React.FormEvent) {
    e.preventDefault()
    const q = find.trim()
    if (!q) return
    navigate(/^\d+$/.test(q) ? ROUTES.ticketDetail.replace(':id', q) : `${ROUTES.ticketAll}?search=${encodeURIComponent(q)}`)
  }

  return (
    <>
      <BannerNote>{TABS.find((t) => t.view === view)?.note}</BannerNote>
      <div className="flex flex-wrap items-center justify-between gap-2" data-no-banner>
        <nav aria-label="Tickets" className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5">
          {TABS.map((t) => (
            <Link
              key={t.view}
              to={t.to}
              aria-current={t.view === view ? 'page' : undefined}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${t.view === view ? 'bg-brand !text-white' : 'text-text-muted hover:bg-surface-hover hover:text-text'}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <form onSubmit={submit} role="search" className="flex h-9 w-full max-w-xs items-center gap-2 rounded-md border border-input-border bg-input-bg px-3">
          <Search size={14} className="shrink-0 text-text-faint" />
          <input
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            aria-label="Find ticket"
            placeholder="Find ticket (ref, subject, customer)…"
            className="min-w-0 flex-1 bg-transparent text-sm text-text outline-none placeholder:text-text-faint"
          />
        </form>
      </div>
    </>
  )
}
