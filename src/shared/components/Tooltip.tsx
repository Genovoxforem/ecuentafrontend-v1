import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Side = 'top' | 'bottom'

const OPEN_DELAY_MS = 250
const GAP = 8
const EDGE = 8

// A white hover card with an arrow (the server's own tooltip look: white, rounded, shadowed, dark text) that fades in above (or below, when there is no room) whatever it wraps. Shown on hover and on keyboard
// focus, hidden on leave, blur, Escape and scroll. Drawn in a portal on document.body, so a table's scroll box or a card's overflow never
// cuts it off. The wrapped element is described by the tooltip text (aria-describedby on the wrapper).
export function Tooltip({
  content,
  children,
  side = 'top',
  className = 'inline-flex',
  disabled = false,
}: {
  content: ReactNode
  children: ReactNode
  side?: Side
  /** classes of the wrapping span: inline-flex by default, `block w-full` for a full-width child such as a card */
  className?: string
  disabled?: boolean
}) {
  const id = useId()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; side: Side; arrow: number } | null>(null)

  const show = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS)
  }, [])
  const hide = useCallback(() => {
    window.clearTimeout(timer.current)
    setOpen(false)
    setPos(null)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide()
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [open, hide])

  // Measured after the tooltip is in the page: centred on the anchor, kept inside the window, flipped below when there is no room above.
  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return
    const a = anchorRef.current.getBoundingClientRect()
    const t = tipRef.current.getBoundingClientRect()
    let placed: Side = side
    if (placed === 'top' && a.top - t.height - GAP < EDGE) placed = 'bottom'
    else if (placed === 'bottom' && a.bottom + t.height + GAP > window.innerHeight - EDGE) placed = 'top'
    const centre = a.left + a.width / 2
    const left = Math.min(Math.max(centre - t.width / 2, EDGE), window.innerWidth - t.width - EDGE)
    const top = placed === 'top' ? a.top - t.height - GAP : a.bottom + GAP
    setPos({ left, top, side: placed, arrow: Math.min(Math.max(centre - left, 10), t.width - 10) })
  }, [open, side, content])

  if (disabled || content === null || content === undefined || content === '') return <>{children}</>

  return (
    <span ref={anchorRef} className={className} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} aria-describedby={open ? id : undefined}>
      {children}
      {open &&
        createPortal(
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
            className={`app-tooltip pointer-events-none fixed z-[1000] max-w-sm rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-medium leading-snug text-gray-900 shadow-xl shadow-black/20 ${pos ? 'app-tooltip--in' : 'opacity-0'}`}
            data-side={pos?.side ?? side}
          >
            {content}
            <span aria-hidden="true" className="app-tooltip-arrow" style={{ left: pos?.arrow ?? 0 }} />
          </div>,
          document.body,
        )}
    </span>
  )
}
