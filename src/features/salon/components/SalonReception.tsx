import { useSalonQuery } from '../salon.queries'
import { Empty, QueryGate, money } from './SalonUi'

// Salon & Spa > Reception (classic #/reception): today's board, one column per stage of the visit, from action=todayBoard.
// Read-only here: the stage buttons (Confirm / Check in / Start / Complete / No-show) are not wired yet.
interface BoardAppt {
  id: number
  client_name?: string | null
  start: string
  end: string
  total?: number
}
const ORDER: Array<[string, string]> = [['booked', 'Booked'], ['confirmed', 'Confirmed'], ['arrived', 'Arrived'], ['in_progress', 'In service'], ['completed', 'Completed']]

export function SalonReception() {
  const q = useSalonQuery<{ date: string; board: Record<string, BoardAppt[]> }>('todayBoard')
  const board = q.data?.board ?? {}
  const day = q.data?.date ? new Date(`${q.data.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : ''
  return (
    <QueryGate q={q} label="Loading…">
      <div className="space-y-4">
        <p className="rounded-xl border border-border bg-surface-alt px-4 py-3 text-sm text-text-muted">Today — {day}. Move guests through their visit.</p>
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          {ORDER.map(([key, label]) => {
            const items = board[key] ?? []
            return (
              <section key={key} className="rounded-2xl border border-border bg-surface">
                <header className="flex items-center justify-between border-b border-border bg-surface-alt px-3 py-2.5">
                  <h3 className="text-sm font-bold text-text!">{label}</h3>
                  <span className="rounded-full bg-surface-hover px-2 text-xs font-semibold text-text-muted">{items.length}</span>
                </header>
                <div className="space-y-2 p-2">
                  {items.length ? (
                    items.map((a) => (
                      <div key={a.id} className="rounded-xl border border-border p-3">
                        <div className="text-sm font-semibold text-text!">{a.client_name || 'Walk-in'}</div>
                        <div className="text-xs text-text-muted">
                          {a.start}–{a.end} · {money(a.total)}
                        </div>
                      </div>
                    ))
                  ) : (
                    <Empty big="—" />
                  )}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </QueryGate>
  )
}
