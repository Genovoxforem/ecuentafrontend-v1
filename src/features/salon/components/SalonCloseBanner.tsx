import { useEffect } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { salonGet } from '../salon.api'
import { useSalonQuery } from '../salon.queries'

// The classic app's close banner (CloseBanner in app.js): on every page except Checkout, once the closing time has passed or a drawer was left open
// from an earlier day, it says so and links to Checkout ("Close now"). Reads action=branches and action=cashCurrent per branch; re-checked every 5 minutes.
interface Drawer {
  session: { opened_at: string } | null
  close_time?: string
}
const pad = (n: number) => String(n).padStart(2, '0')
// opened_at is UTC; show it on this device's clock
const openedDate = (v: string) => {
  const d = new Date(String(v || '').replace(' ', 'T') + 'Z')
  return isNaN(d.getTime()) ? null : d
}
const openedDays = (v: string) => {
  const d = openedDate(v)
  if (!d) return 0
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const n = new Date()
  return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - a.getTime()) / 86_400_000)
}
const openedLabel = (v: string) => {
  const d = openedDate(v)
  if (!d) return String(v || '')
  const t = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return openedDays(v) > 0 ? `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} ${t}` : t // browser date format, like the classic openedLabel
}

export function SalonCloseBanner() {
  const branches = useSalonQuery<{ branches: Array<{ id: number; label: string }> }>('branches').data?.branches ?? []
  const drawers = useQueries({
    queries: branches.map((b) => ({
      queryKey: ['salon', 'cashCurrent', { branch_id: b.id }],
      queryFn: () => salonGet<Drawer>('cashCurrent', { branch_id: b.id }),
      staleTime: 30_000,
      refetchInterval: 5 * 60_000,
      retry: false,
    })),
  })
  const now = new Date()
  const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`
  const due = branches
    .map((b, i) => ({ b, d: drawers[i]?.data }))
    .filter((x): x is { b: (typeof branches)[number]; d: Drawer & { session: { opened_at: string } } } => !!x.d?.session && (hhmm >= (x.d.close_time || '19:30') || openedDays(x.d.session.opened_at) > 0))
  const shown = due.length > 0
  // The cards below fill the room left in the window (SalonUi useFillHeight, which re-measures on a window resize): tell them this banner came or went.
  useEffect(() => {
    window.dispatchEvent(new Event('resize'))
  }, [shown])
  if (!shown) return null
  const old = due.find((x) => openedDays(x.d.session.opened_at) > 0)
  return (
    <div className="flex shrink-0 items-center gap-3 rounded-xl border border-warning-fg/40 bg-warning-bg px-4 py-3">
      <Clock size={16} className="shrink-0 text-warning-fg" />
      <div className="min-w-0 flex-1">
        <b className="block text-sm text-text!">
          {old ? `The cash drawer has been open since ${openedLabel(old.d.session.opened_at)} — it was not closed.` : `It is past ${due[0].d.close_time || '19:30'} — time for daily cash closing.`}
        </b>
        <span className="block text-xs text-text-muted">{due.map((x) => x.b.label).join(', ')}: count the cash and close the drawer.</span>
      </div>
      <Link to="/salon/checkout" className="shrink-0 rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-text! shadow-sm hover:bg-surface-hover">
        Close now
      </Link>
    </div>
  )
}
