import { useState } from 'react'
import { useSalonBoot, useSalonQuery } from '../salon.queries'
import { Empty, Panel, QueryGate, SALON_INPUT, StatusBadge, TD, TH, fmtD, money } from './SalonUi'

// Salon & Spa > Checkout (classic #/checkout) and Clock in / out (classic #/attendance).
// Checkout: "Ready to check out · today" (the arrived, in-service and completed visits of action=todayBoard) and the "Daily cash closing" drawer
// (action=cashCurrent). Opening a bill, taking payments, tips, discounts, refunds, receipts and counting / closing the drawer are not wired yet.
// Clock in / out: the attendance records of a period (action=attendanceList, shown to users with the report right). The PIN pad and "Mark attendance" are not wired yet.
interface BoardAppt {
  id: number
  client_name?: string | null
  start: string
  end: string
  total?: number
  status?: string
}
const STAGES = ['arrived', 'in_progress', 'completed']

export function SalonCheckout() {
  const board = useSalonQuery<{ date: string; board: Record<string, BoardAppt[]> }>('todayBoard')
  const branches = useSalonQuery<{ branches: Array<{ id: number }> }>('branches').data?.branches ?? []
  const drawer = useSalonQuery<{ session: { opening_float: number; cash_taken: number; expected: number; by_method?: Record<string, number> } | null; close_time: string }>('cashCurrent', { branch_id: branches[0]?.id }, !!branches[0])
  const guests = STAGES.flatMap((k) => (board.data?.board[k] ?? []).map((a) => ({ ...a, status: k })))
  const sess = drawer.data?.session
  return (
    <div className="space-y-4">
      <QueryGate q={board} label="Loading…">
        <Panel title="Ready to check out · today" action={<span className="text-xs text-text-muted">{guests.length} guest{guests.length === 1 ? '' : 's'}</span>}>
          {guests.length ? (
            <ul role="list" className="divide-y divide-border">
              {guests.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-24 text-sm font-semibold text-text-muted">
                    {a.start}–{a.end}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text!">{a.client_name || 'Walk-in'}</span>
                  <StatusBadge status={a.status ?? ''} />
                  <b className="w-24 text-right text-sm">K{money(a.total)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <Empty big="Nobody is ready to check out." text="Guests appear here once they have arrived." />
          )}
        </Panel>
      </QueryGate>
      <Panel title="Daily cash closing">
        {!drawer.data ? (
          <Empty big={drawer.isError ? "Couldn't load the drawer" : 'Loading…'} text={drawer.error instanceof Error ? drawer.error.message : undefined} />
        ) : sess ? (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            {[
              ['Opening float', sess.opening_float],
              ['Cash taken', sess.cash_taken],
              ['Expected in drawer', sess.expected],
              ['Total taken', sess.by_method?.total ?? 0],
            ].map(([l, v]) => (
              <div key={l as string} className="rounded-xl border border-border p-3">
                <div className="text-xs text-text-muted">{l}</div>
                <div className="text-lg font-bold text-text!">K{money(v)}</div>
              </div>
            ))}
          </div>
        ) : (
          <Empty big="No drawer is open." text={`The drawer closes at ${drawer.data.close_time}.`} />
        )}
      </Panel>
    </div>
  )
}

interface AttendanceRow {
  id: number
  date: string
  staff: string
  in: string
  out?: string | null
  scheduled?: string | null
  late?: number
  overtime?: number
  worked?: number
}
const dur = (m?: number) => {
  const n = Math.round(Number(m) || 0)
  return n >= 60 ? `${Math.floor(n / 60)}h${n % 60 ? ` ${n % 60}m` : ''}` : `${n}m`
}

export function SalonAttendance() {
  const boot = useSalonBoot()
  const canSee = !!boot.data?.rights['report.view']
  const today = new Date().toISOString().slice(0, 10)
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const q = useSalonQuery<{ items: AttendanceRow[] }>('attendanceList', { from, to }, canSee)
  return (
    <QueryGate q={boot} label="Loading…">
      {canSee ? (
        <Panel
          title="Attendance"
          action={
            <div className="flex items-center gap-2">
              <input type="date" aria-label="From" className={`${SALON_INPUT} w-40`} value={from} onChange={(e) => e.target.value && (setFrom(e.target.value), e.target.value > to && setTo(e.target.value))} />
              <input type="date" aria-label="To" className={`${SALON_INPUT} w-40`} value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
            </div>
          }
        >
          {q.isError ? (
            <Empty big="Couldn't load the attendance" text={q.error instanceof Error ? q.error.message : 'Unknown error.'} />
          ) : !q.data ? (
            <Empty big="Loading…" />
          ) : !q.data.items.length ? (
            <Empty big="Nobody has clocked in for these dates." text={`${fmtD(from)}${to !== from ? ` – ${fmtD(to)}` : ''}`} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt">
                  <th className={TH}>Date</th>
                  <th className={TH}>Staff</th>
                  <th className={TH}>In</th>
                  <th className={TH}>Out</th>
                  <th className={TH}>Late</th>
                  <th className={TH}>Overtime</th>
                  <th className={TH}>Worked</th>
                </tr>
              </thead>
              <tbody>
                {q.data.items.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0">
                    <td className={`${TD} text-text-muted`}>{a.date}</td>
                    <td className={TD}>
                      <b>{a.staff}</b>
                    </td>
                    <td className={TD}>
                      {a.in}
                      {a.scheduled && <div className="text-[11px] text-text-muted">shift {a.scheduled}</div>}
                    </td>
                    <td className={TD}>{a.out || <span className="rounded-full bg-success-bg px-2 py-0.5 text-xs text-success-fg">on duty</span>}</td>
                    <td className={TD}>{a.late ? <span className="rounded-full bg-surface-hover px-2 py-0.5 text-xs">{dur(a.late)}</span> : <span className="text-text-muted">—</span>}</td>
                    <td className={TD}>{a.overtime ? dur(a.overtime) : '—'}</td>
                    <td className={TD}>{a.out ? dur(a.worked) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      ) : (
        <Panel title="Clock in / out">
          <Empty big="The attendance list is for users with the report right." />
        </Panel>
      )}
    </QueryGate>
  )
}
