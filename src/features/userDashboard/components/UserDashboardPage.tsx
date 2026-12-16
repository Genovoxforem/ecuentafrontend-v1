import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Banknote,
  Briefcase,
  Cake,
  CalendarCheck,
  ChevronRight,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  ExternalLink,
  Hourglass,
  IdCard,
  LogIn,
  Mail,
  MapPin,
  Moon,
  Network,
  Pencil,
  Phone,
  RefreshCw,
  SquareCheck,
  Sun,
  Sunrise,
  Sunset,
  Trophy,
  User,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Card } from '../../../shared/components/dashboard/DashboardKit'
import { resolveLegacyRoute } from '../../../shared/legacyRoute'
import {
  fmtDate,
  fmtDay,
  fmtSignIn,
  greeting,
  loadWeather,
  placeLabel,
  storeCity,
  storedCity,
  usePeople,
  useWeather,
  type PeopleData,
  type Person,
  type Presence,
  type WeatherIcon,
} from '../userDashboard.data'

// "User Dashboard" (classic /userdashboard.php, My Dashboard tab): the greeting with the live date and time, the weather card, "My details"
// and "Team & people", from userdashboard/fapi/people.php and weather.php (userDashboard.data.ts). The other cards of the classic tab (pay,
// leave, attendance, requests, Core HR) come from userdashboard/fapi/me.php (Payroll data, another owner) and are not built here.

const FACE_COLORS = ['#1677FF', '#7A5AF8', '#12B76A', '#F79009', '#0BA5C7', '#EE46BC', '#F04438', '#6172F3', '#15B79E']
const faceColor = (name: string) => {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return FACE_COLORS[h % FACE_COLORS.length]
}

function Face({ p, size = 36, presence }: { p: Person; size?: number; presence?: Presence | null }) {
  const dot = presence ? { in: 'bg-success', out: 'bg-text-faint', leave: 'bg-warning', away: 'bg-border' }[presence.state] : null
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold text-white" style={{ width: size, height: size, background: faceColor(p.name) }} aria-hidden="true">
      {p.photo_url ? <img src={p.photo_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : p.initials || '?'}
      {dot && <span className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface-alt ${dot}`} />}
    </span>
  )
}

// A classic link (/user/card.php?id=1 ...) opened as its React page; nothing when the app has no page for it.
function LinkBtn({ href, label, icon: Icon, primary }: { href?: string | null; label: string; icon: LucideIcon; primary?: boolean }) {
  const to = resolveLegacyRoute(href)
  if (!to) return null
  return (
    <Link to={to} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${primary ? 'border-brand bg-brand text-white' : 'border-border text-text-muted hover:text-text'}`}>
      <Icon size={13} /> {label}
    </Link>
  )
}

function CardHead({ icon: Icon, title, actions }: { icon: LucideIcon; title: string; actions?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-text!">
        <Icon size={16} className="text-brand" /> {title}
      </h2>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

function MiniEmpty({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-1 py-6 text-center">
      <Icon size={22} className="text-text-faint" />
      <strong className="text-sm text-text">{title}</strong>
      <span className="text-xs text-text-faint">{text}</span>
    </div>
  )
}

// ---- hero ---------------------------------------------------------------------------------------------------------------------------
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])
  return now
}

const LONG_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function Hero({ name }: { name: string }) {
  const now = useNow()
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = now.getHours()
  let zone = ''
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone?.replace(/_/g, ' ') ?? ''
  } catch {
    zone = ''
  }
  const off = -now.getTimezoneOffset()
  const gmt = `GMT${off >= 0 ? '+' : '-'}${Math.floor(Math.abs(off) / 60)}${Math.abs(off) % 60 ? `:${pad(Math.abs(off) % 60)}` : ''}`
  const dayPct = ((h * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 864).toFixed(1)
  return (
    <Card className="!h-auto">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl font-bold text-text!">
          {greeting(h)}, {name.split(' ')[0]}
        </h1>
        <div className="text-right">
          <p className="text-2xl font-semibold tabular-nums text-text" aria-label="Time">
            {pad(h % 12 || 12)}:{pad(now.getMinutes())}
            <span className="text-base text-text-faint">:{pad(now.getSeconds())}</span> <span className="text-sm">{h < 12 ? 'AM' : 'PM'}</span>
          </p>
          <p className="text-xs text-text-muted">
            {LONG_DAYS[now.getDay()]}, {now.getDate()} {LONG_MONTHS[now.getMonth()]} {now.getFullYear()} · {zone ? `${zone} · ` : ''}
            {gmt}
          </p>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border" title={`${dayPct}% of the day has passed`}>
        <div className="h-full bg-brand" style={{ width: `${dayPct}%` }} />
      </div>
    </Card>
  )
}

// ---- weather ------------------------------------------------------------------------------------------------------------------------
function WxIcon({ icon, isDay, size }: { icon: WeatherIcon | undefined; isDay: boolean; size: number }) {
  const map: Record<WeatherIcon, LucideIcon> = { clear: isDay ? Sun : Moon, partly: isDay ? CloudSun : CloudMoon, cloudy: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning }
  const Icon = icon ? map[icon] ?? Cloud : Cloud
  return <Icon size={size} className={icon === 'clear' && isDay ? 'text-warning' : 'text-info-fg'} aria-hidden="true" />
}

function WeatherCard() {
  const [city, setCity] = useState(storedCity)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [formError, setFormError] = useState('')
  const queryClient = useQueryClient()
  const q = useWeather(city)

  // A remembered city that no longer resolves (404): back to the office town, as the classic card.
  useEffect(() => {
    if (q.isError && city && !editing && /could not find/i.test(String((q.error as Error)?.message))) {
      storeCity('')
      setCity('')
    }
  }, [q.isError, q.error, city, editing])

  const show = async (next: string) => {
    setFormError('')
    try {
      // the city is kept only when the backend finds it (404 "We could not find ..." stays in the form)
      queryClient.setQueryData(['userDashboard', 'weather', next], await loadWeather(next))
      storeCity(next)
      setCity(next)
      setEditing(false)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'The weather could not be loaded.')
    }
  }

  const d = q.data
  const form = editing && (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void show(draft.trim())
      }}
      className="mb-3 flex flex-wrap items-center gap-2"
    >
      <label htmlFor="udWxCity" className="sr-only">
        City for the weather
      </label>
      <input id="udWxCity" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} placeholder="City, e.g. Ndola" className="h-8 flex-1 rounded-md border border-input-border bg-input-bg px-2 text-sm text-text" />
      <button type="submit" className="h-8 rounded-md bg-brand px-3 text-xs font-medium text-white">
        Show
      </button>
      {city && (
        <button type="button" title="Back to the office town" onClick={() => void show('')} className="h-8 rounded-md border border-border px-3 text-xs">
          Office
        </button>
      )}
      <button type="button" onClick={() => setEditing(false)} className="h-8 rounded-md border border-border px-3 text-xs">
        Cancel
      </button>
      {formError && (
        <p role="alert" className="w-full text-xs text-danger">
          {formError}
        </p>
      )}
    </form>
  )

  if (!d) {
    return (
      <Card className="!h-auto">
        {form}
        {q.isLoading ? (
          <p className="text-sm text-text-faint">Loading the weather…</p>
        ) : (
          <div className="flex items-center gap-3">
            <WxIcon icon="cloudy" isDay size={40} />
            <div>
              <p className="text-sm font-semibold text-text">Weather unavailable</p>
              <p className="text-xs text-text-muted">{q.error instanceof Error ? q.error.message : 'The weather could not be loaded.'}</p>
              {!editing && (
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void q.refetch()} className="inline-flex items-center gap-1 text-xs text-brand">
                    <RefreshCw size={12} /> Try again
                  </button>
                  <button type="button" onClick={() => { setDraft(city); setEditing(true) }} className="text-xs text-brand">
                    Choose city
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </Card>
    )
  }

  const c = d.current
  const t = d.today
  const unit = d.units?.temperature || '°C'
  const round = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}°`)
  const facts: Array<[string, string]> = [
    ['Feels like', round(c.feels_like)],
    ['Humidity', c.humidity != null ? `${c.humidity}%` : '—'],
    ['Wind', c.wind_kmh != null ? `${Math.round(c.wind_kmh)} km/h ${c.wind_dir || ''}`.trim() : '—'],
    ['Rain today', t.rain_chance != null ? `${t.rain_chance}%` : '—'],
  ]
  const hm = /T(\d{2}):(\d{2})/.exec(c.time ?? '')
  const updated = `${d.stale ? 'Last known · ' : ''}${hm ? `Updated ${hm[1]}:${hm[2]}` : ''}`
  return (
    <Card className="!h-auto">
      {form || (
        <button type="button" title="Show the weather for another city" onClick={() => { setDraft(city); setEditing(true) }} className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text">
          <MapPin size={13} /> {placeLabel(d.location)} <Pencil size={11} />
        </button>
      )}
      <div className="flex items-center gap-4">
        <WxIcon icon={c.icon} isDay={c.is_day} size={52} />
        <div>
          <p className="text-3xl font-semibold text-text">
            {c.temperature != null ? Math.round(c.temperature) : '—'}
            <sup className="text-sm">{unit}</sup>
          </p>
          <p className="text-sm text-text">{c.label}</p>
          <p className="text-xs text-text-muted">
            H {round(t.max)} · L {round(t.min)}
            {t.uv_index != null ? ` · UV ${Math.round(t.uv_index)}` : ''}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {facts.map(([k, v]) => (
          <div key={k} className="rounded-md bg-surface px-2 py-1.5">
            <small className="block text-sm text-text-faint">{k}</small>
            <strong className="text-xs text-text">{v}</strong>
          </div>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1 text-center" aria-label="Next days">
        {d.days.map((x) => (
          <div key={x.date} title={`${x.label}${x.rain_chance != null ? ` · rain ${x.rain_chance}%` : ''}`} className="flex flex-col items-center gap-1 text-xs">
            <b className="text-text">{x.weekday}</b>
            <WxIcon icon={x.icon} isDay size={18} />
            <span className="text-text-muted">
              {x.max != null ? `${Math.round(x.max)}°` : ''} / {x.min != null ? `${Math.round(x.min)}°` : ''}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-sm text-text-faint">
        <span className="flex items-center gap-2">
          {t.sunrise && (
            <>
              <Sunrise size={12} /> {t.sunrise} <Sunset size={12} /> {t.sunset}
            </>
          )}
        </span>
        <span>{updated}</span>
      </div>
    </Card>
  )
}

// ---- My details -----------------------------------------------------------------------------------------------------------------------
function PersonChip({ p }: { p: Person | null }) {
  if (!p) return null
  return (
    <span className="inline-flex items-center gap-2">
      <Face p={p} size={24} />
      <span>
        {p.name}
        {p.job && <small className="block text-sm text-text-faint">{p.job}</small>}
      </span>
    </span>
  )
}

function MyDetailsCard({ d }: { d: PeopleData }) {
  const me = d.me
  const comp = me.completeness ?? { percent: 0, missing: [] }
  const missing = (comp.missing ?? []).map((x) => x.label)
  const phone = me.mobile || me.office_phone || ''
  const place = [me.town, me.country].filter(Boolean).join(', ')
  const rows: Array<{ icon: LucideIcon; label: string; value: ReactNode }> = []
  const add = (icon: LucideIcon, label: string, value: ReactNode, always: boolean) => {
    if (value || always) rows.push({ icon, label, value })
  }
  add(Briefcase, 'Job title', me.job, true)
  add(CalendarCheck, 'Employee since', me.employment_start ? <>{fmtDate(me.employment_start, true)}{me.tenure && <small className="block text-sm text-text-faint">{me.tenure} with the company</small>}</> : null, true)
  if (me.employment_end)
    add(Hourglass, 'Contract ends', <>{fmtDate(me.employment_end, true)}{me.contract_days_left != null && <small className="block text-sm text-text-faint">in {me.contract_days_left} day{me.contract_days_left === 1 ? '' : 's'}</small>}</>, false)
  add(Clock, 'Weekly hours', me.weekly_hours ? `${me.weekly_hours} h` : null, false)
  add(Network, 'Line manager', me.manager ? <PersonChip p={me.manager} /> : null, true)
  add(SquareCheck, 'Leave approver', me.leave_approver ? <PersonChip p={me.leave_approver} /> : null, false)
  add(Banknote, 'Expense approver', me.expense_approver ? <PersonChip p={me.expense_approver} /> : null, false)
  add(Users, 'Groups', me.groups?.length ? <span className="flex flex-wrap gap-1">{me.groups.map((g) => <span key={g} className="rounded bg-surface px-1.5 py-0.5 text-sm">{g}</span>)}</span> : null, false)
  add(Mail, 'Work email', me.email, true)
  add(Phone, 'Phone', phone, true)
  add(Cake, 'Birthday', me.birthday ? fmtDate(`2000-${me.birthday}`, false) : null, true)
  add(MapPin, 'Location', place, false)
  add(User, 'Login', me.login, true)
  add(LogIn, 'Previous sign-in', fmtSignIn(me.previous_login), false)

  const ringColor = comp.percent >= 85 ? 'var(--color-success, #12B76A)' : comp.percent >= 50 ? 'var(--color-brand, #1677FF)' : '#F79009'
  return (
    <Card className="!h-auto">
      <CardHead icon={IdCard} title="My details" actions={<LinkBtn href={d.links.profile} label="My profile" icon={ExternalLink} />} />
      <div className="mb-3 flex items-center gap-3">
        <div role="img" aria-label={`Profile ${comp.percent}% complete`} className="grid h-14 w-14 shrink-0 place-items-center rounded-full text-xs font-semibold text-text" style={{ background: `conic-gradient(${ringColor} ${comp.percent * 3.6}deg, var(--color-border, #e5e7eb) 0)` }}>
          <span className="grid h-11 w-11 place-items-center rounded-full bg-surface-alt">{comp.percent}%</span>
        </div>
        <div className="flex flex-col gap-1">
          <strong className="text-sm text-text">{comp.percent >= 100 ? 'Your profile is complete' : `Profile ${comp.percent}% complete`}</strong>
          <small className="text-xs text-text-muted">{missing.length ? `Missing: ${missing.join(', ')}.` : 'HR and your colleagues see up-to-date details.'}</small>
          {missing.length > 0 && <LinkBtn href={d.links.edit_profile} label="Complete profile" icon={Pencil} primary />}
        </div>
      </div>
      <dl className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.label} className="flex items-start gap-3 py-2 text-sm">
            <r.icon size={14} className="mt-0.5 shrink-0 text-text-faint" />
            <dt className="w-32 shrink-0 text-text-muted">{r.label}</dt>
            <dd className={r.value ? 'text-text' : 'italic text-text-faint'}>{r.value || 'Not set'}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

// ---- Team & people ---------------------------------------------------------------------------------------------------------------------
function PresenceBadge({ p }: { p: Presence | null }) {
  if (!p) return null
  const cls = 'rounded-full px-2 py-0.5 text-sm'
  if (p.state === 'in') return <span className={`${cls} bg-success-bg text-success-fg`}>In{p.since ? ` since ${p.since}` : ''}</span>
  if (p.state === 'out') return <span className={`${cls} bg-surface text-text-muted`}>Out{p.since ? ` at ${p.since}` : ''}</span>
  if (p.state === 'leave') return <span className={`${cls} bg-warning-bg text-warning-fg`}>On leave</span>
  return <span className={`${cls} bg-surface text-text-muted`}>Not in yet</span>
}

function WhenBadge({ days, date }: { days: number; date: string }) {
  const cls = 'rounded-full px-2 py-0.5 text-sm bg-brand/10 text-brand'
  return <span className={cls}>{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : fmtDay(date)}</span>
}

type Pane = 'team' | 'party' | 'join'

function TeamCard({ d }: { d: PeopleData }) {
  const [pane, setPane] = useState<Pane>('team')
  const c = d.company
  const tracked = !!c.attendance_tracked
  const kpis: Array<[number | null, string]> = [
    [c.headcount, 'Employees'],
    [tracked ? c.clocked_in_today : null, 'Clocked in today'],
    [tracked ? c.on_leave_today : null, 'On leave today'],
    [c.new_this_month, 'Joined this month'],
  ]
  const team = d.team
  const panes: Array<{ key: Pane; label: string; count: number }> = [
    { key: 'team', label: 'Team', count: team.total || 0 },
    { key: 'party', label: 'Celebrations', count: d.celebrations.length },
    { key: 'join', label: 'New joiners', count: d.new_joiners.length },
  ]
  const roles: Record<string, string> = { manager: 'Your manager', report: 'Reports to you', peer: 'Same manager' }
  const li = 'flex items-center gap-3 py-2'

  let body: ReactNode
  if (pane === 'team') {
    body =
      team.members.length === 0 ? (
        team.scope === 'none' ? (
          <MiniEmpty icon={Network} title="No team set yet" text="Your team shows here once HR sets your line manager on your user card." />
        ) : (
          <MiniEmpty icon={UserPlus} title="Nobody else here yet" text="Colleagues appear here as soon as HR adds them as employees." />
        )
      ) : (
        <>
          <ul className="divide-y divide-border">
            {team.members.map((p) => (
              <li key={p.id} className={li}>
                <Face p={p} presence={team.presence_visible ? p.presence : null} />
                <span className="flex-1">
                  <strong className="block text-sm text-text">{p.name}</strong>
                  <small className="text-xs text-text-muted">{[p.role && roles[p.role] ? roles[p.role] : '', p.job || ''].filter(Boolean).join(' · ') || 'Employee'}</small>
                </span>
                {team.presence_visible && <PresenceBadge p={p.presence} />}
              </li>
            ))}
          </ul>
          {team.total > team.members.length && (
            <div className="mt-2">
              <LinkBtn href={team.more_url} label={`See all ${team.total}`} icon={ChevronRight} />
            </div>
          )}
        </>
      )
  } else if (pane === 'party') {
    body =
      d.celebrations.length === 0 ? (
        <MiniEmpty icon={Cake} title="Nothing to celebrate yet" text="Birthdays and work anniversaries in the next 30 days show here." />
      ) : (
        <ul className="divide-y divide-border">
          {d.celebrations.map((p) => (
            <li key={`${p.type}-${p.id}`} className={li}>
              <Face p={p} />
              <span className="flex-1">
                <strong className="block text-sm text-text">{p.is_me ? 'You' : p.name}</strong>
                <small className="inline-flex items-center gap-1 text-xs text-text-muted">
                  {p.type === 'birthday' ? (
                    <>
                      <Cake size={12} /> Birthday
                    </>
                  ) : (
                    <>
                      <Trophy size={12} /> {p.years} year{p.years === 1 ? '' : 's'} with the company
                    </>
                  )}
                </small>
              </span>
              <WhenBadge days={p.in_days} date={p.date} />
            </li>
          ))}
        </ul>
      )
  } else {
    body =
      d.new_joiners.length === 0 ? (
        <MiniEmpty icon={UserPlus} title="No new joiners" text="People who joined in the last 60 days show here." />
      ) : (
        <ul className="divide-y divide-border">
          {d.new_joiners.map((p) => (
            <li key={p.id} className={li}>
              <Face p={p} />
              <span className="flex-1">
                <strong className="block text-sm text-text">{p.is_me ? 'You' : p.name}</strong>
                <small className="text-xs text-text-muted">{p.job || 'Employee'}</small>
              </span>
              <span className="text-xs text-text-muted">{p.days_ago === 0 ? 'Joined today' : `Joined ${fmtDate(p.date, true)}`}</span>
            </li>
          ))}
        </ul>
      )
  }

  return (
    <Card className="!h-auto">
      <CardHead icon={Users} title={team.scope === 'company' ? 'People' : 'Team & people'} actions={<LinkBtn href={d.links.users} label="All users" icon={ExternalLink} />} />
      <div className="mb-3 grid grid-cols-4 gap-2 text-center">
        {kpis.map(([v, label]) => (
          <div key={label} className="rounded-md bg-surface px-1 py-2">
            <strong className="block text-lg text-text">{v == null ? '—' : v}</strong>
            <small className="text-sm text-text-faint">{label}</small>
          </div>
        ))}
      </div>
      <div role="tablist" aria-label="Team views" className="mb-2 grid grid-cols-3 gap-1 rounded-lg bg-surface p-1">
        {panes.map((p) => (
          <button key={p.key} type="button" role="tab" aria-selected={pane === p.key} onClick={() => setPane(p.key)} className={`rounded-md px-2 py-1 text-xs font-medium ${pane === p.key ? 'bg-surface-alt text-text shadow-sm' : 'text-text-muted'}`}>
            {p.label} <span className="ml-1 rounded-full bg-border px-1.5 text-xs">{p.count}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel">{body}</div>
    </Card>
  )
}

function PeopleError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="!h-auto">
      <div role="alert" className="flex flex-col items-center gap-2 py-6 text-center">
        <strong className="text-sm text-text">Could not load</strong>
        <span className="text-xs text-text-muted">{message}</span>
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white">
          <RefreshCw size={12} /> Try again
        </button>
      </div>
    </Card>
  )
}

export function UserDashboardPage() {
  const people = usePeople()
  return (
    <div className="space-y-4">
      <Hero name={people.data?.me.name ?? ''} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <WeatherCard />
        {people.isLoading && (
          <Card className="!h-auto lg:col-span-2">
            <p className="text-sm text-text-faint">Loading your details…</p>
          </Card>
        )}
        {people.isError && (
          <div className="lg:col-span-2">
            <PeopleError message={people.error instanceof Error ? people.error.message : 'Your employee details could not be loaded.'} onRetry={() => void people.refetch()} />
          </div>
        )}
        {people.data && (
          <>
            <MyDetailsCard d={people.data} />
            <TeamCard d={people.data} />
          </>
        )}
      </div>
    </div>
  )
}
