import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import { Segmented } from '../../fixedAsset/components/AssetUi'
import { GHOST_BTN, PRIMARY_BTN } from '../../fixedAsset/assetUiHelpers'
import { useCalendar } from '../leads.data'
import { scheduleOnDateSpec } from '../leadsDialogs'
import { KIND_COLOR, addDays, mondayOf, originPath, ymd } from '../leadsHelpers'
import type { Activity } from '../leadsModels'
import { useLeadsWorkspace, type LeadsWorkspace } from '../useLeadsWorkspace'
import { ActivityItem, LeadsShell, QueryBox } from './LeadsUi'
import { SELECT_CLS } from './ListParts'

// #calendar of leads/index.php (leads-calendar.js): scheduled calls, meetings and tasks of leads and deals from
// activities_ajax.php?action=calendar&from&to&owner&team, as a Monday-first month (6 weeks), a week or a day (07:00-20:00). A click on an
// event shows it with its actions; a click on a day or an hour schedules a new activity on a lead picked from a search.

type View = 'month' | 'week' | 'day'
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function range(view: View, a: Date): [Date, Date] {
  if (view === 'day') return [new Date(a.getFullYear(), a.getMonth(), a.getDate()), new Date(a.getFullYear(), a.getMonth(), a.getDate())]
  if (view === 'week') {
    const mo = mondayOf(a)
    return [mo, addDays(mo, 6)]
  }
  const start = mondayOf(new Date(a.getFullYear(), a.getMonth(), 1))
  return [start, addDays(start, 41)]
}

function title(view: View, a: Date): string {
  const [from, to] = range(view, a)
  if (view === 'month') return a.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  if (view === 'day') return a.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return `${from.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} - ${to.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
}

const evColor = (e: Activity) => (e.overdue ? '#dc2626' : e.status === 'done' ? '#94a3b8' : e.type_color || KIND_COLOR[e.type] || '#64748b')

function Chip({ e, onOpen, wrap }: { e: Activity; onOpen: (e: Activity) => void; wrap?: boolean }) {
  const t = String(e.start ?? '').slice(11, 16)
  const c = evColor(e)
  return (
    <button
      type="button"
      title={`${e.subject ?? ''} - ${e.origin_name ?? ''} (${e.user ?? ''})`}
      onClick={(ev) => {
        ev.stopPropagation()
        onOpen(e)
      }}
      className={`mt-[3px] block w-full overflow-hidden rounded px-1.5 py-0.5 text-left text-[11.5px] leading-snug text-text ${wrap ? 'whitespace-normal' : 'truncate whitespace-nowrap'} ${e.status === 'done' ? 'line-through' : ''}`}
      style={{ borderLeft: `3px solid ${c}`, background: `${c}14` }}
    >
      {t && t !== '00:00' && <b>{t} </b>}
      {e.subject}
    </button>
  )
}

function EventDialog({ e, ws, onClose }: { e: Activity; ws: LeadsWorkspace; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Activity" className="w-full max-w-2xl rounded-2xl border border-border bg-surface-alt shadow-xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
          <h3 className="text-base font-bold text-text!">{e.type_label || 'Activity'}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-1.5 text-text-faint hover:bg-surface-hover">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 py-3">
          <ActivityItem a={e} ws={ws} showOrigin />
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-3.5">
          <Link to={originPath(e.origin, e.origin_id)} className={GHOST_BTN} onClick={onClose}>
            Open {e.origin === 'deal' ? 'deal' : 'lead'}
          </Link>
          <button type="button" className={PRIMARY_BTN} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export function LeadsCalendarPage() {
  const ws = useLeadsWorkspace()
  const [view, setView] = useState<View>('month')
  const [anchor, setAnchor] = useState(() => new Date())
  const [owner, setOwner] = useState('me')
  const [team, setTeam] = useState('')
  const [event, setEvent] = useState<Activity | null>(null)
  const [from, to] = range(view, anchor)
  const cal = useCalendar(ymd(from), ymd(to), owner, team)
  const events = cal.data ?? []
  const canWrite = ws.rights.write
  const todayK = ymd(new Date())

  // an action on the event opens its form: the event window gives way to it (the classic page closes it and reloads)
  useEffect(() => {
    if (ws.dialog) setEvent(null)
  }, [ws.dialog])

  const byDay: Record<string, Activity[]> = {}
  for (const e of events) (byDay[String(e.start ?? '').slice(0, 10)] ??= []).push(e)
  const newOn = (date: string, time: string) => canWrite && ws.open(scheduleOnDateSpec(ws.ctx, date, time, () => undefined))

  function nav(n: number) {
    if (n === 0) setAnchor(new Date())
    else if (view === 'month') setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + n, 1))
    else setAnchor(addDays(anchor, n * (view === 'week' ? 7 : 1)))
  }

  const ownerOpts: Array<[string, string]> = [['me', 'My calendar'], ['all', 'Everyone'], ...(ws.ctx.meta?.users ?? []).map((u): [string, string] => [String(u.id), u.name])]
  const teamOpts: Array<[string, string]> = [['', 'All teams'], ...(ws.ctx.meta?.teams ?? []).map((t): [string, string] => [String(t.id), t.label])]

  let body
  if (view === 'month') {
    const month = anchor.getMonth()
    body = (
      <div className="overflow-x-auto">
        <div className="grid min-w-[770px] grid-cols-7 overflow-hidden rounded-lg border border-border">
          {DAYS.map((d) => (
            <div key={d} className="border-b border-border bg-surface-alt px-2 py-1.5 text-[11px] font-bold uppercase tracking-wide text-text-muted">
              {d}
            </div>
          ))}
          {Array.from({ length: 42 }, (_, i) => {
            const d = addDays(from, i)
            const k = ymd(d)
            const list = byDay[k] ?? []
            return (
              <div key={k} role={canWrite ? 'button' : undefined} onClick={() => newOn(k, '10:00')} className={`min-h-[104px] cursor-pointer border-b border-r border-border px-1.5 py-1 ${d.getMonth() !== month ? 'bg-surface-hover opacity-75' : ''}`}>
                <div className={`text-xs font-semibold ${k === todayK ? 'inline-block rounded-full bg-brand px-1.5 text-white' : 'text-text'}`}>{d.getDate()}</div>
                {list.slice(0, 3).map((e) => (
                  <Chip key={e.id} e={e} onOpen={setEvent} />
                ))}
                {list.length > 3 && (
                  <button
                    type="button"
                    className="mt-0.5 rounded px-1 text-[11px] text-text-muted hover:bg-surface-hover"
                    onClick={(ev) => {
                      ev.stopPropagation()
                      setView('day')
                      setAnchor(new Date(`${k}T00:00:00`))
                    }}
                  >
                    +{list.length - 3} more
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    )
  } else if (view === 'week') {
    body = (
      <div className="overflow-x-auto">
        <div className="grid min-w-[910px] grid-cols-7 gap-2">
          {Array.from({ length: 7 }, (_, i) => {
            const d = addDays(from, i)
            const k = ymd(d)
            const list = [...(byDay[k] ?? [])].sort((x, y) => String(x.start).localeCompare(String(y.start)))
            return (
              <div key={k} role={canWrite ? 'button' : undefined} onClick={() => newOn(k, '10:00')} className="min-h-[220px] cursor-pointer rounded-lg border border-border p-1.5" style={k === todayK ? { boxShadow: 'inset 0 3px 0 var(--color-brand, #2563eb)' } : undefined}>
                <div className="mb-1 text-xs font-bold text-text">
                  {DAYS[i]} {d.getDate()}/{d.getMonth() + 1}
                </div>
                {list.length ? list.map((e) => <Chip key={e.id} e={e} onOpen={setEvent} />) : <div className="text-[11.5px] text-text-muted">Free</div>}
              </div>
            )
          })}
        </div>
      </div>
    )
  } else {
    const k = ymd(anchor)
    const list = events.filter((e) => String(e.start).slice(0, 10) === k)
    const hourOf = (e: Activity) => new Date(String(e.start).replace(' ', 'T')).getHours()
    const outside = list.filter((e) => hourOf(e) < 7 || hourOf(e) > 20)
    body = (
      <div className="overflow-hidden rounded-lg border border-border">
        {Array.from({ length: 14 }, (_, n) => {
          const h = n + 7
          const hh = String(h).padStart(2, '0')
          return (
            <div key={h} role={canWrite ? 'button' : undefined} onClick={() => newOn(k, `${hh}:00`)} className="grid min-h-[44px] cursor-pointer grid-cols-[64px_1fr] border-b border-border">
              <div className="border-r border-border px-2 py-1.5 text-[11.5px] text-text-muted">{hh}:00</div>
              <div className="px-1.5 py-0.5">
                {list
                  .filter((e) => hourOf(e) === h)
                  .map((e) => (
                    <Chip key={e.id} e={e} onOpen={setEvent} wrap />
                  ))}
              </div>
            </div>
          )
        })}
        {outside.length > 0 && (
          <div className="px-2 py-1.5">
            <span className="text-[11.5px] text-text-muted">Outside 07:00-20:00</span>
            {outside.map((e) => (
              <Chip key={e.id} e={e} onOpen={setEvent} />
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <LeadsShell ws={ws} active="calendar">
      <div className="rounded-xl border border-border bg-surface p-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" className={GHOST_BTN} aria-label="Previous" onClick={() => nav(-1)}>
            <ChevronLeft size={14} />
          </button>
          <button type="button" className={GHOST_BTN} onClick={() => nav(0)}>
            Today
          </button>
          <button type="button" className={GHOST_BTN} aria-label="Next" onClick={() => nav(1)}>
            <ChevronRight size={14} />
          </button>
          <b className="mx-2 text-[15px] text-text">{title(view, anchor)}</b>
          <span className="flex-1" />
          <select aria-label="Calendar owner" className={SELECT_CLS} value={owner} onChange={(e) => setOwner(e.target.value)}>
            {ownerOpts.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <select aria-label="Team" className={SELECT_CLS} value={team} onChange={(e) => setTeam(e.target.value)}>
            {teamOpts.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <Segmented
            label="Calendar view"
            options={[
              ['month', 'Month'],
              ['week', 'Week'],
              ['day', 'Day'],
            ]}
            value={view}
            onChange={setView}
          />
          {canWrite && (
            <button type="button" className={PRIMARY_BTN} onClick={() => newOn(ymd(anchor), '10:00')}>
              <Plus size={14} /> Schedule
            </button>
          )}
        </div>
        <div aria-live="polite">
          <QueryBox loading={cal.isLoading} error={cal.error} onRetry={() => void cal.refetch()} what="the calendar">
            {body}
          </QueryBox>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-3.5 text-[11.5px] text-text-muted">
          {(
            [
              ['call', 'Call'],
              ['meeting', 'Meeting'],
              ['task', 'Task'],
            ] as const
          ).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <i className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: KIND_COLOR[k] }} />
              {l}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#dc2626]" />
            Overdue
          </span>
        </div>
      </div>
      {event && <EventDialog e={event} ws={ws} onClose={() => setEvent(null)} />}
    </LeadsShell>
  )
}
