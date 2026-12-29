import { useState } from 'react'
import { Layers, Scissors, Search, Users as UsersIcon } from 'lucide-react'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { Empty, Panel, QueryGate, SALON_INPUT, SalonPager, TD, TH } from './SalonUi'

// Salon & Spa > Team (classic #/staff): Stylists | Users | User groups. Stylists come from the user group(s) chosen for bookings (staffList.stylist_groups,
// stylistConfig); Users = all users of the company (userList); User groups (groupList). Read-only here: Add stylist, Change groups, Edit, Remove, New user,
// New group, opening a user or a group and the stylist-colour form are writes (staffSave, groupMember, userUpdate ...) and are not wired yet.
interface StaffRow {
  id: number
  user_id: number
  name: string
  color: string
  bookable: boolean
  active: boolean
  user_login?: string | null
  user_name?: string | null
  user_active?: boolean
}
interface UserRow {
  id: number
  login: string
  name: string
  email?: string
  job?: string
  admin: boolean
  superadmin: boolean
  active: boolean
  groups: string[]
  team: { name: string; active: boolean } | null
  is_self: boolean
}
interface GroupRow {
  id: number
  name: string
  note?: string
  shared: boolean
  members: number
  salon_rights: number
}

const BADGE = 'inline-block rounded-full px-2 py-0.5 text-xs font-medium'
const ON = `${BADGE} bg-success-bg text-success-fg`
const OFF = `${BADGE} bg-surface-hover text-text-muted`
const WARN = `${BADGE} bg-warning-bg text-warning-fg`
const GOLD = `${BADGE} bg-warning-bg text-warning-fg`

function Avatar({ name }: { name: string }) {
  return <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand">{(name || '?').trim().slice(0, 1).toUpperCase()}</span>
}

function Head({ head, right }: { head: string[]; right?: string[] }) {
  return (
    <thead>
      <tr className="border-b border-border bg-surface-alt">
        {head.map((h) => (
          <th key={h} className={`${TH} ${right?.includes(h) ? 'text-right' : ''}`}>
            {h}
          </th>
        ))}
      </tr>
    </thead>
  )
}

function StylistsTab() {
  const q = useSalonQuery<{ staff: StaffRow[]; stylist_groups?: number[] }>('staffList')
  const cfg = useSalonQuery<{ group_ids: number[]; groups: Array<{ id: number; name: string; members: number }>; plan: { members: number } }>('stylistConfig').data
  const [showOff, setShowOff] = useState(false)
  const all = q.data?.staff ?? []
  const mode = !!q.data?.stylist_groups?.length
  const offN = all.filter((r) => !r.active).length
  const rows = all.filter((r) => !mode || showOff || r.active)
  const gname = (id: number) => cfg?.groups.find((g) => g.id === id)?.name ?? `#${id}`
  return (
    <QueryGate q={q} label="Loading…">
      <div className="space-y-4">
        {cfg && (
          <Panel title="Stylists for bookings">
            <div className="space-y-1 p-4 text-sm text-text">
              {cfg.group_ids.length ? (
                <p>
                  Stylists are the members of{' '}
                  {cfg.group_ids.map((id, n) => (
                    <span key={id}>
                      {n ? (n === cfg.group_ids.length - 1 ? ' and ' : ', ') : ''}
                      <span className={GOLD}>{gname(id)}</span>
                    </span>
                  ))}
                  : <b>{cfg.plan.members}</b> {cfg.plan.members === 1 ? 'person' : 'people'}. They are the ones offered in bookings, service prices and durations. Everyone else is marked in Clock in / out.
                </p>
              ) : (
                <p>Stylists are picked by hand below. Choose a user group instead (for example &quot;Stylists&quot;): its members are offered in bookings, service prices and durations, and everyone else is marked in Clock in / out.</p>
              )}
            </div>
          </Panel>
        )}
        <Panel
          title={mode ? 'Stylists' : 'Team'}
          action={
            mode && offN ? (
              <label className="flex items-center gap-2 text-sm text-text">
                <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Show switched off ({offN})
              </label>
            ) : undefined
          }
        >
          {!rows.length ? (
            <Empty big={mode ? 'No stylists yet.' : 'No team members yet.'} />
          ) : (
            <table className="w-full text-sm">
              <Head head={mode ? ['Stylist', 'User', 'Status'] : ['Name', 'Ecuenta user', 'Bookable', 'Status']} />
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={`border-b border-border last:border-0 ${r.active ? '' : 'opacity-60'}`}>
                    <td className={TD}>
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: r.color }} aria-hidden="true" />
                      <b>{r.name}</b>
                    </td>
                    <td className={TD}>
                      {r.user_name || r.user_login || `#${r.user_id}`}
                      {r.user_login && (
                        <div className="text-xs text-text-muted">
                          {r.user_login}
                          {r.user_active === false ? ' · user disabled' : ''}
                        </div>
                      )}
                    </td>
                    {!mode && <td className={TD}>{r.bookable ? 'Yes' : 'No'}</td>}
                    <td className={TD}>
                      {r.active ? mode && !r.bookable ? <span className={WARN}>No new bookings</span> : <span className={ON}>{mode ? 'Takes bookings' : 'Active'}</span> : <span className={OFF}>{mode ? 'Switched off' : 'Off'}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </QueryGate>
  )
}

function UsersTab({ mode }: { mode: boolean }) {
  const q = useSalonQuery<{ users: UserRow[] }>('userList')
  const [text, setText] = useState('')
  const [stat, setStat] = useState<'active' | 'disabled' | 'all'>('active')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const all = q.data?.users ?? []
  const t = text.trim().toLowerCase()
  const cnt = (k: string) => all.filter((u) => k === 'all' || (k === 'active' ? u.active : !u.active)).length
  const list = all
    .filter((u) => (stat === 'all' || (stat === 'active' ? u.active : !u.active)) && (!t || [u.name, u.login, u.email, u.job, ...u.groups].join(' ').toLowerCase().includes(t)))
    // real names first, number-only placeholder users last (as the classic list)
    .sort((x, y) => Number(/^[^a-z]/i.test(x.name)) - Number(/^[^a-z]/i.test(y.name)) || x.name.localeCompare(y.name, undefined, { sensitivity: 'base' }))
  const pages = Math.max(1, Math.ceil(list.length / limit))
  const pg = Math.min(page, pages)
  const type = (u: UserRow) => (u.superadmin ? <span className={GOLD}>Super admin</span> : u.admin ? <span className={ON}>Admin user</span> : <span className={OFF}>No login</span>)
  return (
    <Panel
      title="Users"
      action={
        <div className="flex items-center gap-2">
          <label className="relative w-60">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Find a user…" aria-label="Find a user by name, login, email, designation or group" value={text} onChange={(e) => { setText(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <select aria-label="Show users" className={SALON_INPUT} value={stat} onChange={(e) => { setStat(e.target.value as typeof stat); setPage(1) }}>
            <option value="active">{`Active (${cnt('active')})`}</option>
            <option value="disabled">{`Disabled (${cnt('disabled')})`}</option>
            <option value="all">{`All (${cnt('all')})`}</option>
          </select>
        </div>
      }
    >
      {q.isError ? (
        <Empty big="Couldn't load the users" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
      ) : !q.data ? (
        <Empty big="Loading…" />
      ) : !list.length ? (
        <Empty big={t ? `No user matches "${text}".` : 'No users.'} />
      ) : (
        <table className="w-full text-sm">
          <Head head={['User', 'Designation', 'Type', 'Groups', mode ? 'Stylist' : 'Salon team']} />
          <tbody>
            {list.slice((pg - 1) * limit, pg * limit).map((u) => (
              <tr key={u.id} className={`border-b border-border last:border-0 ${u.active ? '' : 'opacity-60'}`}>
                <td className={TD}>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={u.name} />
                    <span>
                      <b>{u.name}</b>
                      <span className="block text-xs text-text-muted">
                        {u.login}
                        {u.is_self ? ' · you' : ''}
                        {!u.active ? ' · disabled' : ''}
                      </span>
                    </span>
                  </div>
                </td>
                <td className={TD}>{u.job || <span className="text-text-muted">—</span>}</td>
                <td className={TD}>{type(u)}</td>
                <td className={TD}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {u.groups.length ? u.groups.slice(0, 2).map((g) => <span key={g} className={GOLD}>{g}</span>) : <span className="text-text-muted">—</span>}
                    {u.groups.length > 2 && (
                      <span className="text-xs text-text-muted" title={u.groups.slice(2).join(', ')}>
                        +{u.groups.length - 2} more
                      </span>
                    )}
                  </div>
                </td>
                <td className={TD}>{u.team ? <span title={`Team member: ${u.team.name}`}>{u.team.active ? 'Yes' : 'Yes (off)'}</span> : <span className="text-text-muted">No</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.data && list.length > 0 && <SalonPager page={pg} pages={pages} limit={limit} total={list.length} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} sizes={[10, 20, 50, 100]} />}
    </Panel>
  )
}

function GroupsTab() {
  const q = useSalonQuery<{ groups: GroupRow[] }>('groupList')
  const [text, setText] = useState('')
  const all = q.data?.groups ?? []
  const t = text.trim().toLowerCase()
  const rows = all.filter((g) => !t || g.name.toLowerCase().includes(t) || (g.note || '').toLowerCase().includes(t))
  return (
    <Panel
      title="User groups"
      action={
        all.length > 6 ? (
          <label className="relative w-60">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Find a group…" aria-label="Find a group" value={text} onChange={(e) => setText(e.target.value)} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
        ) : undefined
      }
    >
      <p className="px-4 pt-3 text-sm text-text-muted">Everyone in a group gets the group&apos;s Spa permissions on top of their own.</p>
      {q.isError ? (
        <Empty big="Couldn't load the groups" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
      ) : !q.data ? (
        <Empty big="Loading…" />
      ) : !rows.length ? (
        <Empty big={t ? `No group matches "${text}".` : 'No groups yet.'} />
      ) : (
        <table className="mt-3 w-full text-sm">
          <Head head={['Group', 'Members', 'Spa permissions']} right={['Members', 'Spa permissions']} />
          <tbody>
            {rows.map((g) => (
              <tr key={g.id} className="border-b border-border last:border-0">
                <td className={TD}>
                  <b>{g.name}</b>
                  {g.shared && <span className={`${GOLD} ml-2`}>All companies</span>}
                  {g.note && <div className="text-xs text-text-muted">{g.note}</div>}
                </td>
                <td className={`${TD} text-right tabular-nums`}>{g.members}</td>
                <td className={`${TD} text-right tabular-nums`}>{g.salon_rights}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}

export function SalonTeam() {
  const boot = useSalonBoot().data
  const rights = (boot?.rights ?? {}) as Record<string, unknown>
  // Administrator = boot.user.admin (the key API's boot carries it since the backend fix of 22 Dec 2026).
  const canUsers = !!boot?.user?.admin || rights.menu_mode === 'super' || !!rights['ecuenta.user.read']
  const [saved, setSaved] = useState<string>(() => {
    try {
      return sessionStorage.getItem('salon.teamTab') || 'stylists'
    } catch {
      return 'stylists'
    }
  })
  const staff = useSalonQuery<{ staff: StaffRow[]; stylist_groups?: number[] }>('staffList').data
  const mode = !!staff?.stylist_groups?.length
  const onN = staff ? staff.staff.filter((r) => r.active).length : null
  const tab = canUsers ? saved : 'stylists'
  const go = (t: string) => {
    setSaved(t)
    try {
      sessionStorage.setItem('salon.teamTab', t)
    } catch {
      /* storage blocked */
    }
  }
  const TABS: Array<[string, string, typeof Scissors, number | null]> = [
    ['stylists', mode ? 'Stylists' : 'Team', Scissors, onN],
    ['users', 'Users', UsersIcon, null],
    ['groups', 'User groups', Layers, null],
  ]
  return (
    <div className="space-y-4">
      {canUsers && (
        <div role="tablist" aria-label="Team sections" className="inline-flex gap-1 rounded-xl border border-border bg-surface p-1">
          {TABS.map(([k, l, Ic, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${tab === k ? 'bg-surface-hover text-text!' : 'text-text-muted hover:text-text!'}`}>
              <Ic size={14} />
              {l}
              {n != null && <span className="rounded-full bg-surface-alt px-2 text-xs">{n}</span>}
            </button>
          ))}
        </div>
      )}
      {tab === 'users' ? <UsersTab mode={mode} /> : tab === 'groups' ? <GroupsTab /> : <StylistsTab />}
    </div>
  )
}
