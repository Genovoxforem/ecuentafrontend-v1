import { useState } from 'react'
import { Check, Download, Search, User, CreditCard, Scissors, ClipboardList } from 'lucide-react'
import { useSalonQuery } from '../salon.queries'
import {
  BOOKING_STATUSES, Empty, Field, KeyValue, PAY_NAME, Panel, SALON_BTN, SALON_INPUT, SalonModal, SalonPager, ScreenHead, STATUS_COLOR, STATUS_NAME, StatusBadge, TD, TDR, TH, THR, downloadCsv, fmtD, fmtDT, money, useDebounced,
} from './SalonUi'

// Salon & Spa > Bookings (classic #/bookings): every booking with filters, sort, paging and a details window. Reads action=bookingList / bookingDetail
// (and staffList, menu for the Staff and Service filters), with the classic page's parameters, wording and "K" prefix on amounts.
interface BookingRow {
  id: number
  identifier: string
  client: string
  phone?: string | null
  staff: string[]
  services: string[]
  retail?: string[]
  removed?: string[]
  qty: number
  total: number
  paid?: boolean
  booked_at?: string
  booked_by?: string | null
  service_date: string
  start: string
  end: string
  status: string
}
interface BookingList {
  items: BookingRow[]
  pagination: { page: number; limit: number; total: number; pages: number }
  sum_total: number
  status_counts: Record<string, number> | []
}
interface BookingDetailData {
  booking: { identifier: string; status: string; service_date: string; start: string; end: string; booked_at?: string; booked_by?: string | null; total: number; qty: number; lines_total: number; notes?: string | null }
  client: { name: string; code?: string | null; soc_id?: number | null; phone?: string | null; email?: string | null; tpin?: string | null; address?: string | null; completed: number; no_shows: number; visits: number; last_visit?: string | null; total_spend: number }
  bill?: { number: string; state: string; discount?: number; tip?: number; total: number; paid: number; payments: Array<{ method: string; amount: number }>; balance: number; refunded?: number; receipt_at?: string | null } | null
  lines: Array<{ id: number; label: string; ref?: string | null; staff?: string | null; duration: number; qty: number; price: number }>
}

const BLANK = { status: '', staff_id: '', service_id: '', date_from: '', date_to: '', booked_from: '', booked_to: '', payment: '' }
type Filters = typeof BLANK
// Moving "from" past "to" (or "to" before "from") pulls the other end along, as the classic page does.
const PAIRS: Record<string, [string, 1 | -1]> = { date_from: ['date_to', 1], date_to: ['date_from', -1], booked_from: ['booked_to', 1], booked_to: ['booked_from', -1] }

function BookingDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const q = useSalonQuery<BookingDetailData>('bookingDetail', { id })
  const d = q.data
  const b = d?.booking
  const c = d?.client
  const bill = d?.bill
  return (
    <SalonModal wide title={b ? `Booking ${b.identifier}` : 'Booking'} onClose={onClose} footer={<button type="button" className={SALON_BTN} onClick={onClose}>Close</button>}>
      {q.isError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-fg">
          {q.error instanceof Error ? q.error.message : 'Unknown error.'}
        </p>
      ) : !d || !b || !c ? (
        <Empty big="Loading…" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <StatusBadge status={b.status} />
            <span>
              <span className="text-text-muted">Service date </span>
              <b>{fmtD(b.service_date)}</b> <span className="text-text-muted">{b.start}–{b.end}</span>
            </span>
            <span>
              <span className="text-text-muted">Booked </span>
              {fmtDT(b.booked_at)}
              {b.booked_by && <span className="text-text-muted"> by {b.booked_by}</span>}
            </span>
            <span>
              <span className="text-text-muted">Total </span>
              <b>K{money(b.total)}</b>
            </span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="rounded-xl border border-border p-4">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-text!">
                <User size={14} /> Client
              </h4>
              <p className="text-sm font-semibold text-text!">{c.name}</p>
              {c.code && <p className="mb-2 text-xs text-text-muted">{c.code}</p>}
              {c.soc_id ? (
                <KeyValue
                  rows={[
                    ['Phone', c.phone ? <a key="tel" href={`tel:${c.phone}`}>{c.phone}</a> : '—'],
                    ['Email', c.email ? <a key="mail" href={`mailto:${c.email}`}>{c.email}</a> : '—'],
                    ['TPIN', c.tpin || '—'],
                    ['Address', c.address || '—'],
                    ['Visits', <>{c.completed} completed{c.no_shows ? <span className="text-danger-fg"> · {c.no_shows} no-show</span> : ''} · {c.visits} total</>],
                    ['Last visit', c.last_visit ? fmtD(c.last_visit) : '—'],
                    ['Total spend', <b key="s">K{money(c.total_spend)}</b>],
                  ]}
                />
              ) : (
                <p className="text-sm text-text-muted">Walk-in — not linked to a client record.</p>
              )}
            </section>
            <section className="rounded-xl border border-border p-4">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-text!">
                <CreditCard size={14} /> Payment
              </h4>
              {bill ? (
                <KeyValue
                  rows={[
                    ['Bill', `${bill.number} · ${bill.state}`],
                    ...(bill.discount ? ([['Discount', `− K${money(bill.discount)}`]] as Array<[string, string]>) : []),
                    ...(bill.tip ? ([['Tip', `K${money(bill.tip)}`]] as Array<[string, string]>) : []),
                    ['Bill total', <b key="t">K{money(bill.total)}</b>],
                    ['Paid', <>K{money(bill.paid)}{bill.payments.length ? <span className="text-text-muted"> ({bill.payments.map((p) => `${PAY_NAME[p.method] ?? p.method} ${money(p.amount)}`).join(', ')})</span> : ''}</>],
                    ['Balance', <b key="b" className={bill.balance > 0.001 ? 'text-danger-fg' : 'text-success-fg'}>K{money(bill.balance)}</b>],
                    ...(bill.refunded ? ([['Refunded', `K${money(bill.refunded)}`]] as Array<[string, string]>) : []),
                    ['Receipt', bill.receipt_at ? fmtDT(bill.receipt_at) : <span key="r" className="text-warning-fg">not issued</span>],
                  ]}
                />
              ) : (
                <p className="text-sm text-text-muted">Not checked out yet — no bill.</p>
              )}
            </section>
          </div>
          <section className="rounded-xl border border-border">
            <h4 className="flex items-center gap-2 px-4 pt-3 text-sm font-bold text-text!">
              <Scissors size={14} /> Services ({b.qty})
            </h4>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Service</th>
                  <th className={TH}>Staff</th>
                  <th className={TH}>Duration</th>
                  <th className={THR}>Qty</th>
                  <th className={THR}>Price</th>
                </tr>
              </thead>
              <tbody>
                {d.lines.length ? (
                  d.lines.map((l) => (
                    <tr key={l.id} className="border-b border-border last:border-0">
                      <td className={TD}>
                        <b>{l.label}</b>
                        {l.ref && <div className="text-xs text-text-muted">{l.ref}</div>}
                      </td>
                      <td className={TD}>{l.staff || <span className="text-text-muted">Unassigned</span>}</td>
                      <td className={TD}>{l.duration} min</td>
                      <td className={TDR}>{l.qty}</td>
                      <td className={TDR}>{money(l.price)}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className={`${TD} text-text-muted`}>
                      No services.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <th colSpan={3} className={TH}>
                    Total
                  </th>
                  <th className={THR}>{b.qty}</th>
                  <th className={THR}>K{money(b.lines_total)}</th>
                </tr>
              </tfoot>
            </table>
          </section>
          {b.notes && (
            <section className="rounded-xl border border-border p-4">
              <h4 className="mb-1 flex items-center gap-2 text-sm font-bold text-text!">
                <ClipboardList size={14} /> Notes
              </h4>
              <p className="whitespace-pre-wrap text-sm text-text!">{b.notes}</p>
            </section>
          )}
        </div>
      )}
    </SalonModal>
  )
}

export function SalonBookings() {
  const [f, setF] = useState<Filters>(BLANK)
  const [qDraft, setQDraft] = useState('')
  const q = useDebounced(qDraft)
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [sort, setSort] = useState({ by: 'service_date', dir: 'desc' as 'asc' | 'desc' })
  const [open, setOpen] = useState<number | null>(null)

  const staff = useSalonQuery<{ staff: Array<{ id: number; name: string }> }>('staffList').data?.staff ?? []
  const services = useSalonQuery<{ services: Array<{ product_id: number; label: string }> }>('menu').data?.services ?? []
  const list = useSalonQuery<BookingList>('bookingList', { ...f, q, page, limit, sort: sort.by, dir: sort.dir })
  const d = list.data
  const p = d?.pagination
  const counts = (d?.status_counts ?? {}) as Record<string, number>
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0)
  const active = (Object.keys(BLANK) as Array<keyof Filters>).filter((k) => k !== 'status' && f[k]).length + (f.status ? 1 : 0) + (q ? 1 : 0)

  const setFilter = (k: keyof Filters, v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v }
      const pr = PAIRS[k]
      if (pr && v && n[pr[0] as keyof Filters] && (pr[1] > 0 ? n[pr[0] as keyof Filters] < v : n[pr[0] as keyof Filters] > v)) n[pr[0] as keyof Filters] = v
      return n
    })
    setPage(1)
  }
  const clear = () => {
    setF(BLANK)
    setQDraft('')
    setPage(1)
  }
  const sortBy = (by: string) => setSort((s) => ({ by, dir: s.by === by && s.dir === 'desc' ? 'asc' : 'desc' }))
  const th = (label: string, by: string, right?: boolean) => (
    <th className={right ? THR : TH} aria-sort={sort.by === by ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => sortBy(by)} className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-text">
        {label}
        {sort.by === by ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
      </button>
    </th>
  )
  const exportCsv = () =>
    d &&
    downloadCsv(
      'salon-bookings.csv',
      ['Booking', 'Client', 'Phone', 'Staff', 'Services', 'Qty', 'Price', 'Booked', 'Service date', 'Time', 'Status', 'Paid'],
      d.items.map((r) => [r.identifier, r.client, r.phone ?? '', r.staff.join(' & '), r.services.join(', '), r.qty, r.total, (r.booked_at ?? '') + (r.booked_by ? ` by ${r.booked_by}` : ''), r.service_date, `${r.start}-${r.end}`, STATUS_NAME[r.status] ?? r.status, r.paid ? 'yes' : 'no']),
    )
  const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${on ? 'border-brand bg-brand/10 text-brand' : 'border-border text-text-muted hover:bg-surface-hover'}`

  return (
    <div className="space-y-4">
      <ScreenHead
        title="Bookings"
        sub={p && d ? `${p.total} booking${p.total === 1 ? '' : 's'} · K${money(d.sum_total)} booked value` : 'Loading…'}
        actions={
          <button type="button" className={SALON_BTN} disabled={!d || !d.items.length} onClick={exportCsv}>
            <Download size={14} /> Export CSV
          </button>
        }
      />
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
        <button type="button" className={chip(f.status === '')} aria-pressed={f.status === ''} onClick={() => setFilter('status', '')}>
          All <span className="text-text-faint">{allCount}</span>
        </button>
        {BOOKING_STATUSES.map((s) => (
          <button key={s} type="button" className={chip(f.status === s)} aria-pressed={f.status === s} onClick={() => setFilter('status', s)}>
            <i className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[s] ?? '#99a0b4' }} aria-hidden="true" />
            {STATUS_NAME[s]} <span className="text-text-faint">{counts[s] ?? 0}</span>
          </button>
        ))}
      </div>

      <Panel>
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="relative sm:col-span-2 lg:col-span-4">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
            <input type="search" placeholder="Client, phone, booking no. or service…" aria-label="Search bookings" value={qDraft} onChange={(e) => { setQDraft(e.target.value); setPage(1) }} className={`${SALON_INPUT} w-full pl-9`} />
          </label>
          <Field label="Staff">
            <select value={f.staff_id} onChange={(e) => setFilter('staff_id', e.target.value)} className={SALON_INPUT} aria-label="All staff">
              <option value="">All staff</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Service">
            <select value={f.service_id} onChange={(e) => setFilter('service_id', e.target.value)} className={SALON_INPUT} aria-label="All services">
              <option value="">All services</option>
              {services.map((s) => (
                <option key={s.product_id} value={s.product_id}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Payment">
            <select value={f.payment} onChange={(e) => setFilter('payment', e.target.value)} className={SALON_INPUT}>
              <option value="">Any</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Not paid</option>
            </select>
          </Field>
          <span />
          <Field label="Service date from">
            <input type="date" max={f.date_to || undefined} value={f.date_from} onChange={(e) => setFilter('date_from', e.target.value)} className={SALON_INPUT} />
          </Field>
          <Field label="to">
            <input type="date" min={f.date_from || undefined} value={f.date_to} onChange={(e) => setFilter('date_to', e.target.value)} className={SALON_INPUT} />
          </Field>
          <Field label="Booked from">
            <input type="date" max={f.booked_to || undefined} value={f.booked_from} onChange={(e) => setFilter('booked_from', e.target.value)} className={SALON_INPUT} />
          </Field>
          <Field label="to">
            <input type="date" min={f.booked_from || undefined} value={f.booked_to} onChange={(e) => setFilter('booked_to', e.target.value)} className={SALON_INPUT} />
          </Field>
        </div>
        {active > 0 && (
          <div className="flex items-center gap-3 border-t border-border px-4 py-2 text-sm text-text-muted">
            <span>
              {active} filter{active === 1 ? '' : 's'} on
            </span>
            <button type="button" onClick={clear} className="text-brand hover:underline">
              Clear all
            </button>
          </div>
        )}
      </Panel>

      <Panel>
        <div className={`overflow-x-auto ${list.isFetching && d ? 'opacity-60' : ''}`} aria-busy={list.isFetching}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-alt">
                {th('Booking / client', 'client')}
                <th className={TH}>Assigned staff</th>
                <th className={TH}>Services</th>
                <th className={THR}>Qty</th>
                {th('Price', 'total', true)}
                {th('Booked (by)', 'booked')}
                {th('Service date', 'service_date')}
                {th('Status', 'status')}
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.isError ? (
                <tr>
                  <td colSpan={9}>
                    <Empty big="Couldn't load the bookings" text={list.error instanceof Error ? list.error.message : 'Unknown error.'} />
                  </td>
                </tr>
              ) : !d ? (
                <tr>
                  <td colSpan={9}>
                    <Empty big="Loading bookings…" />
                  </td>
                </tr>
              ) : !d.items.length ? (
                <tr>
                  <td colSpan={9}>
                    <Empty big="No bookings match." />
                    {active > 0 && (
                      <p className="-mt-6 pb-6 text-center">
                        <button type="button" onClick={clear} className="text-sm text-brand hover:underline">
                          Clear filters
                        </button>
                      </p>
                    )}
                  </td>
                </tr>
              ) : (
                d.items.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0">
                    <td className={TD}>
                      <b>{r.client}</b>
                      <div className="text-xs text-text-muted">
                        {r.identifier}
                        {r.phone ? ` · ${r.phone}` : ''}
                      </div>
                    </td>
                    <td className={TD}>{r.staff.length ? r.staff.join(', ') : <span className="text-text-muted">Unassigned</span>}</td>
                    <td className={TD} title={r.services.join(', ')}>
                      <div className="max-w-56 truncate">{r.services.join(', ') || '—'}</div>
                      {!!r.retail?.length && (
                        <div className="max-w-56 truncate text-xs text-text-muted" title="Retail products added at checkout">
                          Retail: {r.retail.join(', ')}
                        </div>
                      )}
                      {!!r.removed?.length && (
                        <div className="max-w-56 truncate text-xs text-warning-fg" title="Taken off the bill at checkout - not charged">
                          Removed at checkout: <s>{r.removed.join(', ')}</s>
                        </div>
                      )}
                    </td>
                    <td className={TDR}>{r.qty}</td>
                    <td className={TDR}>
                      <b>{money(r.total)}</b>
                      {r.paid && (
                        <div className="inline-flex w-full items-center justify-end gap-1 text-xs text-success-fg">
                          <Check size={12} /> Paid
                        </div>
                      )}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {fmtDT(r.booked_at)}
                      {r.booked_by && <div className="text-xs text-text-muted">by {r.booked_by}</div>}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>
                      <b>{fmtD(r.service_date)}</b>
                      <div className="text-xs text-text-muted">
                        {r.start}–{r.end}
                      </div>
                    </td>
                    <td className={TD}>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className={TDR}>
                      <button type="button" className={`${SALON_BTN} !px-2.5 !py-1 text-xs`} onClick={() => setOpen(r.id)}>
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {p && <SalonPager page={p.page} pages={p.pages} limit={p.limit} total={p.total} onPage={setPage} onLimit={(n) => { setLimit(n); setPage(1) }} />}
      </Panel>
      {open != null && <BookingDetail id={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
