import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { Navigate, Route } from 'react-router-dom'
import { RouteBoundary } from '../RouteBoundary'
import { RouteFallback } from '../../shared/components/RouteFallback'
import { SALON_NAV, SALON_SETUP_PAGES } from '../../features/salon/salonNav'
import { ROUTES } from '../../routes'
import { isModuleSwitchedOff } from '../../shared/switchedOffModules'

const SalonLayout = lazy(() => import('../../shared/components/layout/SalonLayout').then((m) => ({ default: m.SalonLayout })))

// One lazy component per screen of the classic menu (salonNav.ts), keyed by the screen id.
const screen = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K): LazyExoticComponent<ComponentType> => lazy(() => load().then((m) => ({ default: m[name] })))
const SCREENS: Record<string, LazyExoticComponent<ComponentType>> = {
  dashboard: screen(() => import('../../features/salon/components/SalonDashboard'), 'SalonDashboard'),
  bookings: screen(() => import('../../features/salon/components/SalonBookings'), 'SalonBookings'),
  calendar: screen(() => import('../../features/salon/components/SalonCalendar'), 'SalonCalendar'),
  reception: screen(() => import('../../features/salon/components/SalonReception'), 'SalonReception'),
  invoices: screen(() => import('../../features/salon/components/SalonInvoices'), 'SalonInvoices'),
  clients: screen(() => import('../../features/salon/components/SalonClients'), 'SalonClients'),
  services: screen(() => import('../../features/salon/components/SalonServices'), 'SalonServices'),
  products: screen(() => import('../../features/salon/components/SalonProducts'), 'SalonProducts'),
  staff: screen(() => import('../../features/salon/components/SalonTeam'), 'SalonTeam'),
  resources: screen(() => import('../../features/salon/components/SalonResources'), 'SalonResources'),
  settings: screen(() => import('../../features/salon/components/SalonSetupScreens'), 'SalonSettings'),
  stock: screen(() => import('../../features/salon/components/SalonStock'), 'SalonStock'),
  waitlist: screen(() => import('../../features/salon/components/SalonWaitlist'), 'SalonWaitlist'),
  messaging: screen(() => import('../../features/salon/components/SalonMessaging'), 'SalonMessaging'),
  online: screen(() => import('../../features/salon/components/SalonMessaging'), 'SalonOnline'),
  commissions: screen(() => import('../../features/salon/components/SalonCommissions'), 'SalonCommissions'),
  reports: screen(() => import('../../features/salon/components/SalonReports'), 'SalonReports'),
  payroll: screen(() => import('../../features/salon/components/SalonPayroll'), 'SalonPayroll'),
  rosters: screen(() => import('../../features/salon/components/SalonRosters'), 'SalonRosters'),
  forms: screen(() => import('../../features/salon/components/SalonRosters'), 'SalonForms'),
  checkout: screen(() => import('../../features/salon/components/SalonFrontDesk'), 'SalonCheckout'),
  attendance: screen(() => import('../../features/salon/components/SalonAttendance'), 'SalonAttendance'),
  creditnotes: screen(() => import('../../features/salon/components/SalonCreditNotes'), 'SalonCreditNotes'),
  customergroups: screen(() => import('../../features/salon/components/SalonCustomerGroups'), 'SalonCustomerGroups'),
  purchases: screen(() => import('../../features/salon/components/SalonPurchases'), 'SalonPurchases'),
  bank: screen(() => import('../../features/salon/components/SalonBank'), 'SalonBank'),
  zra: screen(() => import('../../features/salon/components/SalonZra'), 'SalonZra'),
  expenses: screen(() => import('../../features/salon/components/SalonExpenses'), 'SalonExpenseReports'),
  expensetypes: screen(() => import('../../features/salon/components/SalonExpenses'), 'SalonExpenseTypes'),
  company: screen(() => import('../../features/salon/components/SalonSetupPages'), 'SalonCompany'),
  invoicesetup: screen(() => import('../../features/salon/components/SalonSetupPages'), 'SalonInvoiceSetup'),
  adminsetup: screen(() => import('../../features/salon/components/SalonSetupPages'), 'SalonAdminSetup'),
}

const el = (node: React.ReactNode) => <RouteBoundary>{node}</RouteBoundary>

// The Salon & Spa workspace (custom/salon/app.php): its own full-screen app mounted outside AppLayout like the Hotel and Pharmacy suites (see App.tsx).
// The Setup page of the backend menu (/salon/setup) stays in the main layout (salonRoutes.tsx). Child paths are absolute (/salon/<id>) so the route-table
// test can tell them from the Pharmacy suite's screens of the same name.
export const SALON_SCREEN_IDS = Object.keys(SCREENS)

export function salonSuiteRoutes() {
  const items = [...SALON_NAV.flatMap((g) => g.items), ...SALON_SETUP_PAGES]
  return (
    <Route
      path="/salon"
      element={
        isModuleSwitchedOff('salon') ? (
          <Navigate to={ROUTES.home} replace />
        ) : (
          <Suspense fallback={<RouteFallback />}>
            <SalonLayout />
          </Suspense>
        )
      }
    >
      {items.map((i) => {
        const Screen = SCREENS[i.id]
        return <Route key={i.id} path={i.id === 'dashboard' ? ROUTES.salonDashboard : i.path} element={el(<Screen />)} />
      })}
    </Route>
  )
}
