import { Link } from 'react-router-dom'
import { Bell, ChevronRight, CreditCard, Gift, LineChart, Plus, Scissors, User, Clock, Calendar } from 'lucide-react'
import { LegacyErrorCard, LegacyLoadingCard } from '../../products/components/LegacyReportStates'
import { useAuth } from '../../auth/AuthContext'
import { useSalonBoot, useSalonDashboard, useSalonDay, useSalonInventory, useSalonRequests, useSalonReviewStats, useSalonWaitlist } from '../salon.queries'

// Salon & Spa > Dashboard (classic custom/salon/app.php #/dashboard). Reads the same calls as the classic page, in its order and with its wording:
// action=dashboard (the four counters), calendar for today (the schedule), inventory (low stock), and reviewStats / requestList / waitlistList (needs attention).
const STATUS_NAME: Record<string, string> = { booked: 'Booked', confirmed: 'Confirmed', arrived: 'Arrived', in_progress: 'In service', completed: 'Completed', no_show: 'No-show', cancelled: 'Cancelled' }
const STATUS_COLOR: Record<string, string> = { booked: '#2f6fe4', confirmed: '#6d3beb', arrived: '#b4852f', in_progress: '#e08a1e', completed: '#12835f', no_show: '#d33f4c', cancelled: '#99a0b4' }

const money = (n: number) => (Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const toMin = (t: string) => {
  const p = String(t || '0:0').split(':')
  return Number(p[0]) * 60 + (Number(p[1]) || 0)
}
const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Stat({ value, label, sub, tone }: { value: string | number; label: string; sub?: string; tone?: 'gold' | 'warn' }) {
  return (
    <div className="flex-1 min-w-40 px-5 py-4 border-r border-border last:border-r-0">
      <div className={`text-3xl font-bold ${tone === 'gold' ? 'text-warning-fg' : tone === 'warn' ? 'text-danger-fg' : 'text-text!'}`}>{value}</div>
      <div className="mt-1 text-xs font-semibold text-text-muted">{label}</div>
      {sub && <div className="text-xs text-text-faint">{sub}</div>}
    </div>
  )
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-border bg-surface-alt px-4 py-3">
        <h3 className="text-sm font-bold text-text!">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  )
}

const Empty = ({ big, text }: { big: string; text: string }) => (
  <div className="px-4 py-10 text-center">
    <p className="text-sm font-semibold text-text!">{big}</p>
    <p className="mt-1 text-sm text-text-muted">{text}</p>
  </div>
)

function NeedsAttention() {
  const rev = useSalonReviewStats()
  const req = useSalonRequests()
  const wl = useSalonWaitlist()
  const inv = useSalonInventory()
  const items: Array<{ tone: 'bad' | 'warn' | 'info'; label: string; n: number; to: string }> = []
  const pend = rev.data?.pending_moderation
  if (pend) items.push({ tone: 'warn', label: 'Reviews to moderate', n: pend, to: 'messaging' })
  const reqN = req.data?.requests.length
  if (reqN) items.push({ tone: 'info', label: 'Online booking requests', n: reqN, to: 'online' })
  const wlN = wl.data?.waitlist.length
  if (wlN) items.push({ tone: 'info', label: 'Waitlist waiting', n: wlN, to: 'messaging' })
  const low = (inv.data?.items ?? []).filter((i) => i.low)
  if (low.length) items.unshift({ tone: 'bad', label: `Low stock: ${low.slice(0, 2).map((i) => `only ${i.stock} ${i.label}`).join(', ')}${low.length > 2 ? ` +${low.length - 2} more` : ''}`, n: low.length, to: 'stock' })
  const noAlert = (inv.data?.items ?? []).filter((i) => i.type === 'product' && !((i.alert ?? 0) > 0)).length
  if (noAlert) items.push({ tone: 'info', label: 'Salon products without a low-stock alert level', n: noAlert, to: 'stock' })
  const loading = rev.isLoading || req.isLoading || wl.isLoading || inv.isLoading
  const dot = { bad: 'bg-danger-fg', warn: 'bg-warning-fg', info: 'bg-brand' }
  return (
    <Panel title="Needs attention">
      {items.length ? (
        <div className="divide-y divide-border">
          {items.map((i) => (
            <Link key={i.label} to={`/salon/${i.to}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-hover">
              <span className={`h-2 w-2 rounded-full ${dot[i.tone]}`} />
              <span className="flex-1 text-sm text-text!">{i.label}</span>
              <span className="text-sm font-bold text-text!">{i.n}</span>
              <ChevronRight size={14} className="text-text-faint" />
            </Link>
          ))}
        </div>
      ) : (
        <Empty big={loading ? 'Checking…' : 'Nothing needs you'} text={loading ? '' : "You're all caught up for now."} />
      )}
    </Panel>
  )
}

export function SalonDashboard() {
  const { user } = useAuth()
  const boot = useSalonBoot()
  const stats = useSalonDashboard()
  const day = useSalonDay(todayStr())
  const inv = useSalonInventory()

  if (boot.isLoading || stats.isLoading) return <LegacyLoadingCard label="Loading workspace…" />
  if (boot.isError) return <LegacyErrorCard title="Could not start the salon workspace" message={boot.error instanceof Error ? boot.error.message : 'Unknown error.'} onRetry={() => boot.refetch()} />
  if (stats.isError) return <LegacyErrorCard title="Couldn't load the dashboard" message={stats.error instanceof Error ? stats.error.message : 'Unknown error.'} onRetry={() => stats.refetch()} />

  const d = stats.data
  const uname = boot.data?.user.name || user?.login || ''
  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  const appts = [...(day.data?.appointments ?? [])].sort((a, b) => toMin(a.start) - toMin(b.start))
  const upcoming = appts.filter((a) => a.status !== 'completed' && a.status !== 'cancelled' && a.status !== 'no_show')
  const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:bg-surface-hover'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-text!">
            {greet}, {uname.split(' ')[0] || 'there'}
          </h2>
          <p className="text-sm text-text-muted">Here&apos;s how your salon is doing — {today}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/salon/calendar" className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-hover">
            <Plus size={14} /> New booking
          </Link>
          <Link to="/salon/checkout" className={btn}>
            <CreditCard size={14} /> Checkout
          </Link>
          <Link to="/salon/reception" className={btn}>
            <Clock size={14} /> Reception
          </Link>
          <Link to="/salon/reports" className={btn}>
            <LineChart size={14} /> Reports
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap rounded-2xl border border-border bg-surface">
        <Stat value={d?.today_appointments ?? '—'} label="Today's appointments" sub={`${d?.upcoming ?? 0} still upcoming`} />
        <Stat value={d?.completed_today ?? '—'} label="Completed today" />
        <Stat value={d?.booked_value_today != null ? money(d.booked_value_today) : '—'} label="Today's value" sub="booked service value" tone="gold" />
        <Stat value={d?.staff ?? '—'} label="Team on deck" sub={`${d?.services ?? 0} services`} />
        {inv.data && inv.data.low_count > 0 && <Stat value={inv.data.low_count} label="Low stock" sub={`${inv.data.total_count} items tracked`} tone="warn" />}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Today's schedule"
          action={
            <Link to="/salon/calendar" className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text hover:bg-surface-hover">
              <Calendar size={12} /> Calendar
            </Link>
          }
        >
          {day.isError ? (
            <Empty big="Couldn't load today's schedule" text={day.error instanceof Error ? day.error.message : 'Unknown error.'} />
          ) : upcoming.length ? (
            <div className="divide-y divide-border">
              {upcoming.slice(0, 9).map((a) => (
                <div key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-12 text-sm font-semibold text-text-muted">{a.start}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-text!">{a.client_name || 'Walk-in'}</p>
                    <p className="truncate text-xs text-text-muted">{(a.lines ?? []).map((l) => l.label).join(', ') || 'No services'}</p>
                  </div>
                  <span className="rounded-full px-2 py-0.5 text-xs font-medium" style={{ background: `${STATUS_COLOR[a.status] ?? '#99a0b4'}22`, color: STATUS_COLOR[a.status] ?? '#697189' }}>
                    {STATUS_NAME[a.status] ?? a.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty big="Nothing on the books yet today" text="Open the calendar to take the first booking." />
          )}
        </Panel>
        <div className="space-y-4">
          <Panel title="Jump to">
            <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
              {[
                ['clients', 'Clients', User],
                ['services', 'Services', Scissors],
                ['packages', 'Packages', Gift],
                ['messaging', 'Messaging', Bell],
              ].map(([id, label, Icon]) => {
                const I = Icon as typeof User
                return (
                  <Link key={id as string} to={`/salon/${id as string}`} className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-3 text-sm font-medium text-text hover:bg-surface-hover">
                    <I size={16} className="text-brand" /> {label as string}
                  </Link>
                )
              })}
            </div>
          </Panel>
          <NeedsAttention />
        </div>
      </div>
    </div>
  )
}
