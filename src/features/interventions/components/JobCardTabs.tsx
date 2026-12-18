import { Link } from 'react-router-dom'
import { Wrench } from 'lucide-react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ROUTES } from '../../../routes'

export type JobCardView = 'dashboard' | 'list' | 'create' | 'recurring' | 'stats' | 'settings'

// The live app's title, line and tab row (fichinter/app.php). The Ticket menu's "Intervention" opens the Job cards tab.
const TABS: Array<{ view: JobCardView; label: string; to: string }> = [
  { view: 'dashboard', label: 'Dashboard', to: `${ROUTES.ticketIntervention}?view=dashboard` },
  { view: 'list', label: 'Job cards', to: ROUTES.ticketIntervention },
  { view: 'create', label: '+ New job card', to: ROUTES.jobCardCreate },
  { view: 'recurring', label: 'Recurring', to: `${ROUTES.ticketIntervention}?view=recurring` },
  { view: 'stats', label: 'Statistics', to: `${ROUTES.ticketIntervention}?view=stats` },
  { view: 'settings', label: 'Settings', to: `${ROUTES.ticketIntervention}?view=settings` },
]

export function JobCardTabs({ view }: { view: JobCardView }) {
  return (
    <div className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Wrench size={20} className="text-brand" /> Job Cards
        </h2>
        <BannerNote>Interventions — create, track, invoice and report workshop / field jobs.</BannerNote>
      </div>
      <nav aria-label="Job cards" className="flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5" data-no-banner>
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
    </div>
  )
}
