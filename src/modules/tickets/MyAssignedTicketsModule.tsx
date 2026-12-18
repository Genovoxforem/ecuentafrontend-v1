import { useLocation } from 'react-router-dom'
import { TicketsList } from '../../features/tickets/components/TicketsList'

export function MyAssignedTicketsModule() {
  // a new key per address, so a link with another filter starts from it
  return <TicketsList key={useLocation().search} view="mine" />
}
