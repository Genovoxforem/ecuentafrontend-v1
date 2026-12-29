import { useSearchParams } from 'react-router-dom'
import { AgendaOverview } from '../../features/agenda/components/AgendaOverview'
import { EventWorkspacePage } from '../../features/agenda/components/EventWorkspacePage'

// Live Agenda menu: Events / New Event / List (and its 4 filtered entries) open the Event Workspace (comm/action/workspace/index.php
// #/, #/new, #/list...); Calendar opens the calendar (comm/action/index.php).
export function AgendaModule() {
  const [params] = useSearchParams()
  const view = params.get('view')
  if (params.get('new') === '1') return <EventWorkspacePage tab="new" />
  if (view === 'list') return <EventWorkspacePage tab="list" />
  if (view === 'recent') return <EventWorkspacePage tab="recent" />
  return <AgendaOverview />
}
