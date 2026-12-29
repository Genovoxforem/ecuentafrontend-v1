// Loads the code of every Salon screen in the background once the Salon layout is on screen, so moving between menu entries does not wait for a download.
// The specifiers are the ones salonSuiteRoutes.tsx lazy-loads, so the browser reuses the same files.
const LOADERS: Array<() => Promise<unknown>> = [
  () => import('./components/SalonDashboard'),
  () => import('./components/SalonCalendar'),
  () => import('./components/SalonReception'),
  () => import('./components/SalonBookings'),
  () => import('./components/SalonWaitlist'),
  () => import('./components/SalonFrontDesk'),
  () => import('./components/SalonInvoices'),
  () => import('./components/SalonAttendance'),
  () => import('./components/SalonClients'),
  () => import('./components/SalonServices'),
  () => import('./components/SalonProducts'),
  () => import('./components/SalonSetupScreens'),
  () => import('./components/SalonStock'),
  () => import('./components/SalonResources'),
  () => import('./components/SalonRosters'),
  () => import('./components/SalonTeam'),
  () => import('./components/SalonMessaging'),
  () => import('./components/SalonCommissions'),
  () => import('./components/SalonReports'),
]

export function prefetchSalonScreens(): () => void {
  let cancelled = false
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
  const queue = [...LOADERS]
  const next = () => {
    if (cancelled) return
    const load = queue.shift()
    if (!load) return
    load().catch(() => undefined)
    ;(ric ? ric : (cb: () => void) => window.setTimeout(cb, 150))(next)
  }
  const t = window.setTimeout(next, 1500)
  return () => {
    cancelled = true
    window.clearTimeout(t)
  }
}
