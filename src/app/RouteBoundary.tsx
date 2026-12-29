import { Suspense, type ReactNode } from 'react'
import { ErrorBoundary } from '../shared/components/ErrorBoundary'
import { RouteFallback } from '../shared/components/RouteFallback'
import { useInRouteSuspenseScope } from './routeSuspenseScope'

// Wraps every route's element: Suspense covers the lazy-chunk download (a
// no-op for the eager login route below), ErrorBoundary means a crash in one
// module blanks only that route's content, not the sidebar/navbar chrome
// around it or the rest of the app.
//
// Inside the signed-in shell the Suspense is the shell's own, which stays mounted from one page to the next (see routeSuspenseScope.ts), so moving
// from page to page keeps the current page on screen until the next one is ready instead of blanking the area. Routes outside the shell (login,
// POS, Hotel Suite) keep a boundary of their own here.
export function RouteBoundary({ children }: { children: ReactNode }) {
  const inShell = useInRouteSuspenseScope()
  return <ErrorBoundary>{inShell ? children : <Suspense fallback={<RouteFallback />}>{children}</Suspense>}</ErrorBoundary>
}
