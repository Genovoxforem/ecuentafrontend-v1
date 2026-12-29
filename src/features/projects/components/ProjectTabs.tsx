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
  { view: 'gantt', label: 'Gantt', to: ROUTES.projectGantt, title: 'Gantt', note: 'Task schedule of a project.' },
  { view: 'stats', label: 'Statistics', to: ROUTES.projectStats, title: 'Statistics', note: 'Projects and opportunities per month and per year.' },
  { view: 'settings', label: 'Settings', to: ROUTES.projectSettings, title: 'Projects settings', note: 'How the module is configured on this instance.' },
]

export function ProjectTabs({ view, title }: { view: ProjectView; title?: string }) {
  const tab = TABS.find((t) => t.view === view)!
  return (
    <div className="space-y-3">
      {/* the app banner already prints the title, and BannerNote moves the line into it: the live page shows one title, so this block is only for the
          themes without a banner */}
      <div className="[[data-page-banner=true]_&]:hidden">
        <h2 className="flex items-center gap-2 text-lg font-bold text-text!">
          <Network size={20} className="text-brand" /> {title ?? tab.title}
        </h2>
        {tab.note && <BannerNote>{tab.note}</BannerNote>}
      </div>
      {/* the live tab row: a full-width bar that starts with the upper-case module name; links in the brand colour, the open tab on a light chip */}
      <nav aria-label="Projects" className="flex w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface-hover/60 p-1" data-no-banner>
        <span className="px-2 text-xs font-bold uppercase tracking-wide text-text-muted">Projects</span>
        {TABS.map((t) => (
          <Link
            key={t.view}
            to={t.to}
            aria-current={t.view === view ? 'page' : undefined}
            // the list pages hide /create links in the content when the banner has its own New button (index.css); the live tab row keeps it
            data-keep-visible
            // border-transparent: keeps the app-wide underline of brand links off the tabs
            className={`whitespace-nowrap rounded-md border border-transparent px-3 py-1.5 text-sm font-medium ${t.view === view ? 'bg-surface text-text! shadow-sm' : 'text-brand hover:bg-surface'}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
