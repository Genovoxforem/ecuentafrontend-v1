import { useSearchParams } from 'react-router-dom'
import { JobCardDashboard } from './JobCardDashboard'
import { JobCardRecurring, JobCardSettings } from './JobCardSetup'
import { JobCardsList } from './JobCardsList'
import { JobCardStatistics } from './JobCardStatistics'

// The Ticket menu's "Intervention": one page, the tab in ?view= (the live app's #dashboard, #list, #recurring, #stats, #settings).
export function JobCardsDesk() {
  const [params] = useSearchParams()
  const view = params.get('view')
  if (view === 'dashboard') return <JobCardDashboard />
  if (view === 'recurring') return <JobCardRecurring />
  if (view === 'stats') return <JobCardStatistics />
  if (view === 'settings') return <JobCardSettings />
  return <JobCardsList />
}
