import { Link } from 'react-router-dom'
import { Network } from 'lucide-react'
import { BannerNote } from '../../../shared/components/layout/bannerSlot'
import { ROUTES } from '../../../routes'

export type ProjectView = 'dashboard' | 'list' | 'leads' | 'create' | 'tasks' | 'timesheet' | 'gantt' | 'stats' | 'settings'

// The live Projects app (projet/app.php): its tab row, and the title and line it prints on each tab.
const TABS: Array<{ view: ProjectView; label: string; to: string; title: string; note: string }> = [
  { view: 'dashboard', label: 'Dashboard', to: ROUTES.projectDashboard, title: 'Projects dashboard', note: 'Where every project, lead and task stands today.' },
  { view: 'list', label: 'Projects', to: ROUTES.projectList, title: 'Projects', note: 'Every project you can see, with the classic list filters and columns.' },
  { view: 'leads', label: 'Leads', to: ROUTES.projectOpenLeadsList, title: 'Leads', note: 'Open opportunities with their status, amount and probability.' },
  { view: 'create', label: '+ New project', to: ROUTES.projectCreate, title: 'New project', note: 'The project is created as a draft; validate it to record time.' },
  { view: 'tasks', label: 'Tasks', to: ROUTES.projectTaskList, title: 'Tasks', note: 'All tasks of the projects you can see.' },
  { view: 'timesheet', label: 'Timesheet', to: ROUTES.projectTimeSpent, title: 'Timesheet', note: 'Record the time you spent on your tasks, a week at a time.' },
  { view: 'gantt', label: 'Gantt', to: ROUTES.projectGantt, title: 'Gantt', note: '' },
  { view: 'stats', label: 'Statistics', to: ROUTES.projectStats, title: 'Statistics', note: 'Projects and opportunities per month and per year.' },
  { view: 'settings', label: 'Settings', to: ROUTES.projectSettings, title: 'Settings', note: '' },
]

export function ProjectTabs({ view, title }: { view: ProjectView; title?: string }) {
  const tab = TABS.find((t) => t.view === view)!
  return (
    <div className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Network size={20} className="text-brand" /> {title ?? tab.title}
        </h2>
        {tab.note && <BannerNote>{tab.note}</BannerNote>}
      </div>
      <nav aria-label="Projects" className="flex w-fit max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5" data-no-banner>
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
