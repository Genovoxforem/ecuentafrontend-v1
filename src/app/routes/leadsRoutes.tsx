import { lazy, type ComponentType } from 'react'
import { Route } from 'react-router-dom'
import { ROUTES } from '../../routes'
import { RouteBoundary } from '../RouteBoundary'

const load = () => import('../../modules/leads/LeadsModules')
const LeadsDashboardModule = lazy(() => load().then((m) => ({ default: m.LeadsDashboardModule })))
const LeadsListModule = lazy(() => load().then((m) => ({ default: m.LeadsListModule })))
const LeadCardModule = lazy(() => load().then((m) => ({ default: m.LeadCardModule })))
const DealsModule = lazy(() => load().then((m) => ({ default: m.DealsModule })))
const DealCardModule = lazy(() => load().then((m) => ({ default: m.DealCardModule })))
const LeadsActivitiesModule = lazy(() => load().then((m) => ({ default: m.LeadsActivitiesModule })))
const LeadsCalendarModule = lazy(() => load().then((m) => ({ default: m.LeadsCalendarModule })))
const LeadsSettingsModule = lazy(() => load().then((m) => ({ default: m.LeadsSettingsModule })))

// Routes of the Lead Management area (leads/index.php on newecuenta), rendered inside the app layout (see src/App.tsx).
const PAGES: Array<[string, ComponentType]> = [
  [ROUTES.leadsDashboard, LeadsDashboardModule],
  [ROUTES.leadsLeads, LeadsListModule],
  [ROUTES.leadDetailPattern, LeadCardModule],
  [ROUTES.leadsDeals, DealsModule],
  [ROUTES.dealDetailPattern, DealCardModule],
  [ROUTES.leadsActivities, LeadsActivitiesModule],
  [ROUTES.leadsCalendar, LeadsCalendarModule],
  [ROUTES.leadsSettings, LeadsSettingsModule],
  [ROUTES.leadsSettingsTab, LeadsSettingsModule],
]

export function leadsRoutes() {
  return (
    <>
      {PAGES.map(([path, Page]) => (
        <Route
          key={path}
          path={path}
          element={
            <RouteBoundary>
              <Page />
            </RouteBoundary>
          }
        />
      ))}
    </>
  )
}
