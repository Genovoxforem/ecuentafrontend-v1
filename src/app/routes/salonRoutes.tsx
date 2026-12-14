import { lazy } from 'react'
import { Navigate, Route } from 'react-router-dom'
import { ROUTES } from '../../routes'
import { RouteBoundary } from '../RouteBoundary'
import { isModuleSwitchedOff } from '../../shared/switchedOffModules'

const SalonSetupModule = lazy(() => import('../../modules/salon/SalonSetupModule').then((m) => ({ default: m.SalonSetupModule })))

// Salon & Spa (the backend's custom/salon module). Only its Setup page is built; the Workspace entry has no React page yet.
export function salonRoutes() {
  return (
    <Route
      path={ROUTES.salonSetup}
      element={
        isModuleSwitchedOff('salon') ? (
          <Navigate to={ROUTES.home} replace />
        ) : (
          <RouteBoundary>
            <SalonSetupModule />
          </RouteBoundary>
        )
      }
    />
  )
}
