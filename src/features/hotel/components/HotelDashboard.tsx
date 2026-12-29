import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { Gauge, Gem, TrendingUp, DoorOpen, Moon, CalendarCheck, Ban, Repeat, HandCoins, Brush, LogIn, AlertTriangle, Wrench } from 'lucide-react'
import { Card, ICON_STYLES, type IconColor } from '../../../shared/components/dashboard/DashboardKit'
import { LegacyLoadingCard, LegacyErrorCard } from '../../products/components/LegacyReportStates'
import { avatarColorFor, initialsFor } from '../../../shared/avatarColor'
import { useHotelDashboard, useHotelDashKpi, useHotelTrends, useHotelArrivals, type HotelRackRoom } from '../hotel.queries'

const STATUS_STYLES: Record<string, { label: string; dot: string; chip: string }> = {
  occupied: { label: 'Occupied', dot: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ready: { label: 'Ready', dot: 'bg-sky-400', chip: 'bg-sky-50 text-sky-700 border-sky-200' },
  dirty: { label: 'To service', dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-700 border-amber-200' },
  arriving: { label: 'Arriving', dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-700 border-violet-200' },
  ooo: { label: 'Out of service', dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-700 border-rose-200' },
}

function KpiCard({ label, value, sub, icon: Icon, color }: { label: string; value: string; sub: string; icon: typeof Gauge; color: IconColor }) {
  return (
    <Card className="!p-4 flex flex-col gap-2">
      <span className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${ICON_STYLES[color]}`}>
        <Icon size={18} />
      </span>
      <p className="text-xs font-semibold text-text-muted">{label}</p>
      <p className="text-2xl font-bold text-text! leading-tight">{value}</p>
      <p className="text-xs text-text-faint">{sub}</p>
    </Card>
  )
}

function RackPreview({ rack }: { rack: HotelRackRoom[] }) {
  const byFloor = new Map<string, HotelRackRoom[]>()
  for (const r of rack) {
    const key = r.floor || '—'
    if (!byFloor.has(key)) byFloor.set(key, [])
    byFloor.get(key)!.push(r)
  }
  const floors = Array.from(byFloor.entries()).sort((a, b) => Number(a[0]) - Number(b[0]))

  if (rack.length === 0) return <p className="text-sm text-text-faint italic py-4">No suites configured yet.</p>

  return (
    <div className="space-y-2">
      {floors.map(([floor, rooms]) => (
        <div key={floor} className="flex items-center gap-2">
          <span className="w-14 shrink-0 text-xs text-text-faint">{rooms[0]?.floorname || `Floor ${floor}`}</span>
          <div className="flex flex-wrap gap-1.5">
            {rooms
              .sort((a, b) => a.no.localeCompare(b.no, undefined, { numeric: true }))
              .map((r) => {
                const s = STATUS_STYLES[r.status] ?? STATUS_STYLES.ready
                return (
                  <span key={r.id} title={`${r.type} · ${r.status}`} className={`w-10 h-9 rounded-md border grid place-items-center text-sm font-medium ${s.chip}`}>
                    {r.no}
                  </span>
                )
              })}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-3 pt-2">
        {Object.entries(STATUS_STYLES).map(([k, s]) => (
          <span key={k} className="flex items-center gap-1.5 text-xs text-text-muted">
            <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} /> {s.label}
          </span>
        ))}
      </div>
    </div>
  )
}

// Live dashboard Alerts card (app.php loadDashKpi, dashkpi.alerts): one line per alert that is above 0, hidden when none.
function AlertsCard({ alerts }: { alerts?: { cleaning?: number; checkins?: number; overdue?: number; overdue_amt?: number; maintenance?: number } }) {
  const a = alerts || {}
  const list: { icon: typeof Gauge; color: IconColor; text: string; sub: string }[] = []
  if ((a.cleaning || 0) > 0) list.push({ icon: Brush, color: 'amber', text: `${a.cleaning} suite(s) need cleaning`, sub: 'Housekeeping' })
  if ((a.checkins || 0) > 0) list.push({ icon: LogIn, color: 'green', text: `${a.checkins} check-in(s) due today`, sub: 'Front desk' })
  if ((a.overdue || 0) > 0) list.push({ icon: AlertTriangle, color: 'rose', text: `${a.overdue} overdue invoice(s) - K${(a.overdue_amt || 0).toLocaleString()}`, sub: 'Billing' })
  if ((a.maintenance || 0) > 0) list.push({ icon: Wrench, color: 'indigo', text: `${a.maintenance} open maintenance ticket(s)`, sub: 'Maintenance' })
  if (!list.length) return null
  return (
    <Card className="!p-4">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <h3 className="font-semibold text-text!">Alerts</h3>
        <span className="text-xs uppercase tracking-wide text-text-faint">{list.length} need attention</span>
      </div>
      {list.map((x) => (
        <div key={x.text} className="flex items-center gap-3 border-b border-border py-2.5 last:border-0">
          <span className={`shrink-0 w-9 h-9 rounded-xl grid place-items-center ${ICON_STYLES[x.color]}`}>
            <x.icon size={16} />
          </span>
          <div>
            <div className="text-sm text-text!">{x.text}</div>
            <div className="text-xs text-text-faint">{x.sub}</div>
          </div>
        </div>
      ))}
    </Card>
  )
}

// Real Dashboard view (r=dashboard|dashkpi|trends|arrivals), ported to this
// app's design system. Bookings/Revenue are separate 6-month charts (both
// from r=trends); Occupancy (dashboard.counts) sits beside Suite Rack.
export function HotelDashboard() {
  const { data: dashboard, isLoading, isError, error, refetch } = useHotelDashboard()
  const { data: kpi } = useHotelDashKpi()
  const { data: trends } = useHotelTrends()
  const { data: arrivals } = useHotelArrivals()

  if (isLoading) return <LegacyLoadingCard label="Loading dashboard…" />
  if (isError) return <LegacyErrorCard title="Couldn't load the Hotel Suite dashboard" message={error instanceof Error ? error.message : 'Unknown error.'} onRetry={() => refetch()} />
  if (!dashboard) return null

  return (
    <div className="space-y-4">

      {kpi && <AlertsCard alerts={kpi.alerts} />}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Occupancy" value={`${dashboard.occupancy}%`} sub={`of ${dashboard.total - dashboard.counts.ooo} sellable suites`} icon={Gauge} color="blue" />
        <KpiCard label="ADR" value={`K${dashboard.adr.toLocaleString()}`} sub="average daily rate" icon={Gem} color="violet" />
        <KpiCard label="RevPAR" value={`K${dashboard.revpar.toLocaleString()}`} sub="revenue per available room" icon={TrendingUp} color="green" />
        <KpiCard label="Arrivals · Departures" value={`${dashboard.arrivals} · ${dashboard.departures}`} sub={`${dashboard.inhouse} in residence`} icon={DoorOpen} color="amber" />
      </div>

      {kpi && (
        <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
          <KpiCard label="Avg length of stay" value={`${kpi.alos || 0} nts`} sub="per booking" icon={Moon} color="cyan" />
          <KpiCard label="This month" value={`K${(kpi.monthrev || 0).toLocaleString()}`} sub="revenue collected" icon={CalendarCheck} color="green" />
          <KpiCard label="Cancellation rate" value={`${kpi.canrate || 0}%`} sub="cancelled + no-show" icon={Ban} color="rose" />
          <KpiCard label="Repeat guests" value={`${kpi.reprate || 0}%`} sub="returning customers" icon={Repeat} color="indigo" />
          <KpiCard label="Outstanding" value={`K${(kpi.outstanding || 0).toLocaleString()}`} sub="unpaid invoices" icon={HandCoins} color="amber" />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="!h-auto">
          <h3 className="font-semibold text-text! mb-3">Bookings — last 6 months</h3>
          {trends && trends.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={trends} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                <XAxis dataKey="label" stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} />
                <Tooltip />
                <Bar dataKey="bookings" name="Bookings" fill="var(--color-chart-1)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-text-faint italic py-8 text-center">No booking history yet.</p>
          )}
        </Card>

        <Card className="!h-auto">
          <h3 className="font-semibold text-text! mb-3">Revenue collected — last 6 months</h3>
          {trends && trends.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={trends} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 6" stroke="var(--color-border)" vertical={false} opacity={0.5} />
                <XAxis dataKey="label" stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-text-faint)" fontSize={11.55} tickLine={false} axisLine={false} tickFormatter={(v) => `K${v}`} />
                <Tooltip formatter={(v) => [`K${Number(v).toLocaleString()}`, 'Revenue']} />
                <Bar dataKey="revenue" name="Revenue" fill="var(--color-chart-2)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-text-faint italic py-8 text-center">No revenue history yet.</p>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="!h-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-text!">Occupancy</h3>
            <span className="text-xs font-medium text-text-faint uppercase tracking-wide">Today</span>
          </div>
          <div className="flex items-center gap-6">
            <div
              className="shrink-0 w-32 h-32 rounded-full grid place-items-center"
              style={{ background: `conic-gradient(var(--color-chart-1) ${dashboard.occupancy * 3.6}deg, var(--color-border) 0deg)` }}
            >
              <div className="w-24 h-24 rounded-full bg-surface-alt grid place-items-center flex-col">
                <span className="text-xl font-bold text-text!">{dashboard.occupancy}%</span>
                <span className="text-xs text-text-faint uppercase tracking-wide">Occupied</span>
              </div>
            </div>
            <div className="flex-1 space-y-2">
              {[
                { label: 'Occupied', n: dashboard.counts.occupied, dot: 'bg-emerald-500' },
                { label: 'Ready', n: dashboard.counts.ready, dot: 'bg-sky-400' },
                { label: 'To service', n: dashboard.counts.dirty, dot: 'bg-amber-500' },
                { label: 'Arriving', n: dashboard.counts.arriving, dot: 'bg-violet-500' },
                { label: 'Out of service', n: dashboard.counts.ooo, dot: 'bg-rose-500' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-text-muted">
                    <span className={`w-2.5 h-2.5 rounded-full ${row.dot}`} /> {row.label}
                  </span>
                  <span className="font-medium text-text!">{row.n}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="!h-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-text!">Suite Rack</h3>
            <span className="text-xs uppercase tracking-wide text-text-faint">{dashboard.total} keys</span>
          </div>
          <RackPreview rack={dashboard.rack} />
        </Card>
      </div>

      <Card className="!h-auto">
        <h3 className="font-semibold text-text! mb-3">Arrivals Today</h3>
        {arrivals && arrivals.length > 0 ? (
          <div className="divide-y divide-border">
            {arrivals.map((a) => (
              <div key={a.num} className="flex items-center gap-3 py-2.5">
                <span className={`shrink-0 w-8 h-8 rounded-full grid place-items-center text-xs font-bold ${ICON_STYLES[avatarColorFor(a.guest)]}`}>{initialsFor(a.guest)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-text!">{a.guest || 'Guest'}</p>
                  <p className="text-xs text-text-faint">
                    {a.btype || '—'} · {a.rooms ? `Suite ${a.rooms}` : 'unassigned'}
                  </p>
                </div>
                <span className="text-xs text-text-muted">ETA {a.eta}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-text-faint italic py-4 text-center">No arrivals today.</p>
        )}
      </Card>
    </div>
  )
}
