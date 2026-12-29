import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

// Top progress bar for a page change. It starts the moment the address changes (history.pushState / popstate: the page on screen stays until the next
// one is ready, so the bar is the only sign that the click was taken), creeps towards 90% while the page's file and first render are pending, and
// fills and hides when the new page is on screen (the router location changes only when it commits). A link to the page already open, or a change
// of the query string alone, does not start it.
const STEPS: Array<[number, number]> = [
  [0, 30],
  [150, 55],
  [600, 72],
  [1500, 83],
  [3500, 90],
]
const GIVE_UP_MS = 20000

export function RouteProgress() {
  const location = useLocation()
  const [progress, setProgress] = useState(0)
  const [visible, setVisible] = useState(false)
  const timersRef = useRef<number[]>([])
  const shownPath = useRef(location.pathname)
  const pending = useRef(false)

  const clear = () => {
    timersRef.current.forEach((t) => clearTimeout(t))
    timersRef.current = []
  }

  // The address changed to a page other than the one on screen.
  useEffect(() => {
    const start = () => {
      if (window.location.pathname === shownPath.current) {
        // back to the page that is still on screen before the other one arrived: nothing is pending any more
        if (pending.current) {
          pending.current = false
          clear()
          setVisible(false)
          setProgress(0)
        }
        return
      }
      if (pending.current) return
      pending.current = true
      clear()
      setVisible(true)
      for (const [delay, value] of STEPS) timersRef.current.push(window.setTimeout(() => setProgress(value), delay))
      timersRef.current.push(
        window.setTimeout(() => {
          pending.current = false
          setVisible(false)
          setProgress(0)
        }, GIVE_UP_MS),
      )
    }
    const { pushState, replaceState } = window.history
    window.history.pushState = function patched(this: History, ...args: Parameters<History['pushState']>) {
      const r = pushState.apply(this, args)
      start()
      return r
    }
    window.history.replaceState = function patched(this: History, ...args: Parameters<History['replaceState']>) {
      const r = replaceState.apply(this, args)
      start()
      return r
    }
    window.addEventListener('popstate', start)
    return () => {
      window.history.pushState = pushState
      window.history.replaceState = replaceState
      window.removeEventListener('popstate', start)
      clear()
    }
  }, [])

  // The new page is on screen: fill the bar and hide it.
  useEffect(() => {
    if (shownPath.current === location.pathname) return
    shownPath.current = location.pathname
    if (!pending.current) return
    pending.current = false
    clear()
    setProgress(100)
    timersRef.current.push(
      window.setTimeout(() => {
        setVisible(false)
        setProgress(0)
      }, 250),
    )
  }, [location.pathname])

  if (!visible && progress === 0) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-[9999] pointer-events-none">
      <div
        className="h-0.5 bg-brand transition-all duration-300 ease-out"
        style={{
          width: `${progress}%`,
          opacity: visible ? 1 : 0,
          boxShadow: '0 0 8px var(--color-accent-cyan-2), 0 0 4px var(--color-accent-teal-2)',
        }}
      />
    </div>
  )
}

// Wraps the routed page. A click used to blank the content out for a fixed
// 400ms and show a spinner in its place, which read as a flash even when the
// next page was already loaded. The page now stays mounted and the new one
// fades in, so a fast route feels instant and a slow one still animates.
// It adds no element of its own: several layout rules select the page root as a
// direct child of #route-page-content, and the fade is run on that container by
// AppShell instead (see its scroll-reset effect).
export function ContentLoader({ children }: { children: ReactNode }) {
  return <>{children}</>
}
