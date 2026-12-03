import { UserRoundSearch } from 'lucide-react'
import { ROUTES } from '../../routes'
import type { NavSection } from '../navTypes'

// Mirrors the left menu of newecuenta for mainmenu=leads (core/fapi/menu.php, checked 3 Dec 2026): Dashboard, Leads, Deals,
// Tasks/activities, Calendar, Settings - each one a #fragment of leads/index.php. The sidebar shows the backend's own labels; this file gives
// each label its React page (labels are matched by name). A lead or deal record opens from the lists.
export const nav: NavSection = {
  key: 'leads',
  label: 'Leads',
  icon: UserRoundSearch,
  items: [
    { label: 'Dashboard', path: ROUTES.leadsDashboard },
    { label: 'Leads', path: ROUTES.leadsLeads },
    { label: 'Deals', path: ROUTES.leadsDeals },
    { label: 'Tasks/activities', path: ROUTES.leadsActivities },
    { label: 'Calendar', path: ROUTES.leadsCalendar },
    { label: 'Settings', path: ROUTES.leadsSettings },
  ],
}
