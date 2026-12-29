import { createContext, useContext } from 'react'

// True inside AppShell, which keeps one Suspense boundary of its own around the routed page. A route's RouteBoundary then adds no boundary of its
// own: a click on a link starts a React transition, and a transition keeps the page on screen while the next page's file downloads only when the
// boundary that waits is already showing content. A boundary that appears together with the new page would blank the content area first.
const RouteSuspenseScope = createContext(false)

export const RouteSuspenseScopeProvider = RouteSuspenseScope.Provider
export const useInRouteSuspenseScope = () => useContext(RouteSuspenseScope)
