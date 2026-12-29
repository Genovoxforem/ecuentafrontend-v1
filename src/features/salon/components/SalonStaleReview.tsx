import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import { SALON_BTN, SALON_BTN_PRIMARY, SalonModal, StatusBadge, fmtD } from './SalonUi'

// End-of-day review bar of the Calendar and Reception screens (classic StaleReview): bookings from earlier days that are still Booked, Confirmed,
// Arrived or In service (action=appointmentStaleList). The classic Review box also closes each one (Completed / No-show / Cancel / Check out);
// those are writes and are not wired here, so the list is read-only.
interface Stale {
  id: number
  ref: string
  client?: string | null
  date: string
  start: string
  status: string
  total?: number
  services?: string
  staff?: string
  bill_state?: string
}

export function SalonStaleReview({ branch }: { branch?: number | string }) {
  const [open, setOpen] = useState(false)
  const q = useSalonQuery<{ items: Stale[] }>('appointmentStaleList', { branch_id: branch ?? '' })
  const items = q.data?.items ?? []
  if (!items.length) return null
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 rounded-xl border border-warning-fg/40 bg-warning-bg px-4 py-3">
      <AlertTriangle size={16} className="shrink-0 text-warning-fg" />
      <span className="min-w-0 flex-1 text-sm text-text">
        <b>
          {items.length} booking{items.length === 1 ? '' : 's'} from earlier days {items.length === 1 ? 'is' : 'are'} still open
        </b>{' '}
        (Booked, Confirmed, Arrived or In service).
      </span>
      <button type="button" className={SALON_BTN} onClick={() => setOpen(true)}>
        Review
      </button>
      {open && (
        <SalonModal title="Open bookings from earlier days" wide onClose={() => setOpen(false)} footer={<button type="button" className={SALON_BTN_PRIMARY} onClick={() => setOpen(false)}>Done</button>}>
          <ul className="divide-y divide-border">
            {items.map((x) => (
              <li key={x.id} className="py-2.5">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <b>{x.client}</b>
                  <span className="font-mono text-xs text-text-muted">{x.ref}</span>
                  <StatusBadge status={x.status} />
                  <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning-fg">Stale</span>
                </div>
                <div className="mt-0.5 text-xs text-text-muted">
                  {fmtD(x.date)} · {x.start}
                  {x.services ? ` · ${x.services}` : ''}
                  {x.staff ? ` · ${x.staff}` : ''}
                  {x.bill_state ? ` · bill ${x.bill_state.toLowerCase()}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </SalonModal>
      )}
    </div>
  )
}
